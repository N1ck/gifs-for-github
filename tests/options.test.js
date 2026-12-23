import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const distribution = new URL('../distribution/', import.meta.url);

async function openOptions(page, settings, duringRead = {}) {
  await page.route('https://example.invalid/*', async (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    await route.fulfill({ path: fileURLToPath(new URL(file, distribution)) });
  });
  await page.addInitScript(({ stored, duringRead }) => {
    const listeners = [];
    globalThis.writes = [];
    globalThis.browser = {
      storage: {
        sync: {
          async get(defaults) {
            const snapshot = { ...defaults, ...stored };
            if (Object.keys(duringRead).length > 0) {
              await this.set(duringRead);
            }
            return snapshot;
          },
          set: async (values) => {
            globalThis.writes.push(values);
            Object.assign(stored, values);
            for (const listener of listeners) {
              listener(Object.fromEntries(Object.keys(values).map(k => [k, { newValue: values[k] }])), 'sync');
            }
          },
        },
        onChanged: { addListener: listener => listeners.push(listener) },
      },
    };
    globalThis.saved = stored;
  }, { stored: settings, duringRead });
  await page.goto('https://example.invalid/options.html');
}

test('legacy settings, shortcut selection and context menu changes stay in sync', async ({ page }) => {
  await openOptions(page, { giphyApiKey: 'test', enableSlashCommand: true, gifWidth: '300' });
  await expect(page.locator('#gif-width')).toHaveValue('300');
  await expect(page.locator('#provider')).toHaveValue('GIPHY');
  await expect(page.locator('[value="slash"]')).toBeChecked();
  await page.locator('[value="bang"]').check();
  await page.locator('#gif-width').fill('0240');
  await page.keyboard.press('Enter');
  await page.locator('#collapsible').check();
  await page.locator('summary').click();
  await page.locator('#provider').selectOption('KLIPY');
  await expect(page.locator('#credentials')).toBeHidden();
  expect(await page.evaluate(() => globalThis.saved)).toMatchObject({
    inlineSearch: 'bang',
    gifWidth: '240',
    useCollapsibleGifs: true,
    gifProvider: 'KLIPY',
    giphyApiKey: 'test',
  });
  await page.evaluate(() => globalThis.browser.storage.sync.set({ useCollapsibleGifs: false }));
  await expect(page.locator('#collapsible')).not.toBeChecked();
});

test('options follow the browser theme without overflowing a narrow panel', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openOptions(page, {});
  await expect(page.locator('[value="off"]')).toBeChecked();
  await page.locator('summary').click();
  await page.locator('#provider').selectOption('GIPHY');
  await expect(page.locator('#giphy-api-key')).toBeVisible();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(13, 17, 23)');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('switching provider keeps the key until the user clears it', async ({ page }) => {
  await openOptions(page, {});
  await page.locator('summary').click();
  await page.locator('#provider').selectOption('GIPHY');
  const active = page.locator('#current-provider');
  await expect(active).toHaveText('KLIPY');
  const key = page.locator('#giphy-api-key');
  await key.fill(' test-key ');
  await key.press('Enter');
  await expect(active).toHaveText('GIPHY');
  await page.locator('#provider').selectOption('KLIPY');
  await expect(active).toHaveText('KLIPY');
  await page.locator('#provider').selectOption('GIPHY');
  await expect(key).toHaveValue('test-key');
  await key.clear();
  await key.press('Tab');
  await expect(active).toHaveText('KLIPY');
  expect(await page.evaluate(() => globalThis.saved.giphyApiKey)).toBe('');
});

test('an explicit Off overrides the old checkbox and storage failures are visible', async ({ page }) => {
  await openOptions(page, { enableSlashCommand: true, inlineSearch: 'off' });
  await expect(page.locator('[value="off"]')).toBeChecked();
  await page.evaluate(() => {
    globalThis.browser.storage.sync.set = async () => {
      throw new Error('Storage unavailable');
    };
  });
  await page.locator('[value="bang"]').click();
  await expect(page.getByRole('status')).toHaveText('Could not save settings. Please try again.');
  await expect(page.locator('[value="off"]')).toBeChecked();
  expect(await page.evaluate(() => globalThis.saved.inlineSearch)).toBe('off');
});

test('saving a GIF width with Enter keeps keyboard focus in the field', async ({ page }) => {
  await openOptions(page, {});
  const width = page.locator('#gif-width');
  await width.fill('275');
  await width.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Saved');
  await expect(width).toBeFocused();
  await width.press('Tab');
  expect(await page.evaluate(() => globalThis.writes)).toEqual([{ gifWidth: '275' }]);
});

test('editing the first digit keeps the rest of the width until commit', async ({ page }) => {
  await openOptions(page, { gifWidth: '300' });
  const width = page.locator('#gif-width');
  await width.focus();
  await width.evaluate(field => field.setSelectionRange(1, 1));
  await width.press('Backspace');
  await expect(width).toHaveValue('00');
  await page.keyboard.type('2');
  await width.press('Enter');
  await expect(width).toHaveValue('200');
  await width.fill('000');
  await width.press('Tab');
  await expect(width).toHaveValue('');
  expect(await page.evaluate(() => globalThis.writes)).toEqual([{ gifWidth: '200' }, { gifWidth: '' }]);
});

test('clearing a key after saving with Enter in the same field restores KLIPY', async ({ page }) => {
  await openOptions(page, { gifProvider: 'GIPHY' });
  await page.locator('summary').click();
  const key = page.locator('#giphy-api-key');
  await key.fill('sample');
  await key.press('Enter');
  await expect(key).toBeFocused();
  await expect(page.locator('#current-provider')).toHaveText('GIPHY');
  await key.clear();
  await key.press('Tab');
  await expect(page.locator('#current-provider')).toHaveText('KLIPY');
  expect(await page.evaluate(() => globalThis.writes)).toEqual([{ giphyApiKey: 'sample' }, { giphyApiKey: '' }]);
});

test('changes from the picker during the initial options read win over older settings', async ({ page }) => {
  await openOptions(page, { inlineSearch: 'slash', gifWidth: '300' }, { inlineSearch: 'off', gifWidth: '240' });
  await expect(page.locator('[value="off"]')).toBeChecked();
  await expect(page.locator('#gif-width')).toHaveValue('240');
});
