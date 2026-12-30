import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const bundle = fileURLToPath(new URL('../distribution/main.js', import.meta.url));
const popup = '.ghg-slash-popup';
const results = `${popup} .ghg-slash-popup-results`;
const images = `${results} img`;
let errors;

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.abort());
  await page.clock.install();
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

async function setup(page, settings = {}) {
  await page.setContent(`
    <style>
      body { margin: 20px; }
      textarea { width: 600px; height: 100px; }
      form { margin-bottom: 20px; }
    </style>
    <form id="one"><markdown-toolbar></markdown-toolbar><textarea id="a"></textarea></form>
    <form><textarea id="b"></textarea></form>
    <form data-testid="comment-composer"><div id="editable" contenteditable="true" role="textbox"></div></form>
  `);
  await page.evaluate((settings) => {
    const stored = { enableSlashCommand: true, giphyApiKey: 'test-key', ...settings };
    globalThis.requests = [];
    globalThis.pendingSettings = [];
    globalThis.holdSettings = false;
    globalThis.browser = { storage: { sync: {
      get: (defaults) => {
        const value = { ...defaults, ...stored };
        return globalThis.holdSettings ?
            new Promise(resolve => globalThis.pendingSettings.push(() => resolve(value))) :
            Promise.resolve(value);
      },
      set: async values => Object.assign(stored, values),
    }, onChanged: { addListener() {} } } };
    globalThis.fetch = url => new Promise((resolve, reject) => {
      globalThis.requests.push({ query: new URL(url).searchParams.get('q'), resolve, reject });
    });
  }, settings);
  await page.addScriptTag({ path: bundle });
  await expect(page.locator('.ghg-trigger')).toBeAttached();
}

async function resolveSearch(page, request = 0, count = 12) {
  await page.waitForFunction(index => globalThis.requests.length > index, request);
  await page.evaluate(({ request, count }) => {
    const gifs = Array.from({ length: count }, (_, index) => ({
      images: {
        original: { size: '1', url: `https://example.invalid/${request}-${index}.gif` },
        downsized: { url: `https://example.invalid/${request}-${index}.gif` },
        fixed_width: {
          width: '145',
          height: '90',
          url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        },
      },
    }));
    globalThis.requests[request].resolve({ status: 200, json: async () => ({ data: gifs }) });
  }, { request, count });
  await page.clock.runFor(20);
}

async function openSearch(page) {
  await page.locator('#a').fill('/gif cats');
  await resolveSearch(page);
  await expect(page.locator(images)).toHaveCount(12);
}

async function expectWithinViewport(page) {
  const bounds = await page.locator(popup).boundingBox();
  const viewport = page.viewportSize();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
  const scroller = await page.locator(results).boundingBox();
  expect(scroller.height).toBeGreaterThan(90);
  expect(scroller.y + scroller.height).toBeLessThanOrEqual(bounds.y + bounds.height);
}

test('Tab to another comment leaves its keyboard input alone', async ({ page }) => {
  await setup(page);
  await page.locator('#b').fill('Other comment');
  await openSearch(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('#b')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('#b')).toHaveValue('Other comment\n');
  await expect(page.locator('#a')).toHaveValue('/gif cats');
  await expect(page.locator(popup)).toBeHidden();
});

test('Enter selects the GIF reached by ArrowDown then Tab', async ({ page }) => {
  await setup(page);
  await openSearch(page);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(images).first()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator(images).nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#a')).toHaveValue('<img src="https://example.invalid/0-1.gif"/>');
  await expect(page.locator('#a')).toBeFocused();
});

test('Arrow keys follow the focused result and Space selects it', async ({ page }) => {
  await setup(page);
  await openSearch(page);
  await page.locator(images).nth(2).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(images).nth(3)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator(images).nth(2)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#a')).toHaveValue('<img src="https://example.invalid/0-2.gif"/>');
});

test('Escape from a result returns focus to the comment', async ({ page }) => {
  await setup(page);
  await openSearch(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(page.locator('#a')).toBeFocused();
  await expect(page.locator(popup)).toBeHidden();
  await expect(page.locator('#a')).toHaveValue('/gif cats');
});

test('tall textareas keep results inside the viewport', async ({ page }) => {
  await setup(page);
  await page.locator('#a').evaluate(element => element.style.height = '850px');
  await openSearch(page);
  await expectWithinViewport(page);
  await page.locator(images).first().click();
  await expect(page.locator('#a')).toHaveValue('<img src="https://example.invalid/0-0.gif"/>');
});

test('resizing keeps the final result reachable in the scroller', async ({ page }) => {
  await setup(page);
  await page.locator('#one').evaluate(element => element.style.marginTop = '250px');
  await page.locator('#a').evaluate(element => element.style.height = '300px');
  await openSearch(page);
  await page.setViewportSize({ width: 900, height: 700 });
  await page.clock.runFor(150);
  await expectWithinViewport(page);
  await page.locator(results).evaluate(element => element.scrollTop = element.scrollHeight);
  await page.clock.runFor(20);
  const last = await page.locator(images).last().boundingBox();
  const scroller = await page.locator(results).boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(scroller.y + scroller.height + 1);
  await page.locator(images).last().click();
  await expect(page.locator('#a')).toHaveValue('<img src="https://example.invalid/0-11.gif"/>');
});

test('a narrow viewport keeps the popup on screen', async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 320, height: 500 });
  await openSearch(page);
  await expectWithinViewport(page);
});

test('disabled slash commands preserve the existing toolbar insertion', async ({ page }) => {
  await setup(page, { enableSlashCommand: false });
  await page.locator('#a').fill('Hello /gif');
  await expect(page.locator(popup)).toHaveCount(0);
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  await page.locator('#one summary').click();
  await resolveSearch(page, 0, 1);
  await page.locator('#one .ghg-gif-selection').click();
  await expect(page.locator('#a')).toHaveValue('Hello /gif<img src="https://example.invalid/0-0.gif"/>');
});

test('a newline after a bare command preserves the following sentence', async ({ page }) => {
  await setup(page);
  await page.locator('#a').fill('/gif');
  await resolveSearch(page);
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('Keep this sentence');
  await page.clock.runFor(500);
  await expect(page.locator('#a')).toHaveValue('/gif\nKeep this sentence');
  await expect(page.locator(popup)).toBeHidden();
});

test('late results cannot overwrite a newer search', async ({ page }) => {
  await setup(page);
  await page.locator('#a').fill('/gif cats');
  await page.locator('#a').fill('/gif dogs');
  await page.clock.runFor(500);
  await resolveSearch(page, 1, 1);
  await resolveSearch(page, 0, 1);
  await expect(page.locator(images)).toHaveAttribute('data-full-size-url', 'https://example.invalid/1-0.gif');
});

test('changing focus cancels insertion while settings are pending', async ({ page }) => {
  await setup(page);
  await openSearch(page);
  await page.evaluate(() => globalThis.holdSettings = true);
  await page.locator(images).first().click();
  await page.waitForFunction(() => globalThis.pendingSettings.length === 1);
  await page.locator('#b').fill('Other comment');
  await page.evaluate(() => globalThis.pendingSettings.shift()());
  await page.clock.runFor(20);
  await expect(page.locator('#a')).toHaveValue('/gif cats');
  await expect(page.locator('#b')).toHaveValue('Other comment');
});

test('click insertion preserves surrounding text and undo', async ({ page }) => {
  await setup(page);
  await page.locator('#a').fill('Before\n/gif cats');
  await resolveSearch(page);
  await page.locator(images).first().click();
  await expect(page.locator('#a')).toHaveValue('Before\n<img src="https://example.invalid/0-0.gif"/>');
  await page.evaluate(() => document.execCommand('undo'));
  await expect(page.locator('#a')).toHaveValue('Before\n/gif cats');
});

test('contenteditable comments support keyboard insertion', async ({ page }) => {
  await setup(page);
  await page.locator('#editable').fill('/gif cats');
  await resolveSearch(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('#editable')).toHaveText('<img src="https://example.invalid/0-0.gif"/>');
});

test('slash command insertion applies the configured GIF width', async ({ page }) => {
  await setup(page, { gifWidth: '300' });
  await openSearch(page);
  await page.locator(images).first().click();
  await expect(page.locator('#a')).toHaveValue('<img src="https://example.invalid/0-0.gif" width="300"/>');
});

test('bang search waits for confirmation and leaves other shortcuts alone', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('!isReady');
  await page.clock.runFor(1000);
  await expect(page.locator('.ghg-bang-confirm')).toBeVisible();
  await page.keyboard.press('Escape');
  await editor.fill('Before\n!cats');
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.ghg-bang-confirm')).toBeFocused();
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  await page.keyboard.press('Enter');
  await resolveSearch(page);
  expect(await page.evaluate(() => globalThis.requests[0].query)).toBe('cats');
  await page.locator(images).first().click();
  await expect(editor).toHaveValue('Before\n<img src="https://example.invalid/0-0.gif"/>');
});

test('the existing slash preference never opts into bang search', async ({ page }) => {
  await setup(page);
  await page.locator('#a').fill('!cats');
  await expect(page.locator(popup)).toBeHidden();
  await openSearch(page);
});

for (const text of [
  '/gif cats',
  'hi!cats',
  '![alt](url)',
  '!!value',
  '~~~js\n!flag',
  '~~~~md\n~~~\n!flag',
  '~~~~md\n```\n!flag',
  '~~~~md\n~~~~ example\n!flag',
]) {
  test(`bang mode ignores ${JSON.stringify(text)}`, async ({ page }) => {
    await setup(page, { inlineSearch: 'bang' });
    await page.locator('#a').fill(text);
    await expect(page.locator(popup)).toBeHidden();
    expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  });
}

test('clicking the ! prompt keeps keyboard selection in the same editor', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('!cats');
  await page.locator('.ghg-bang-confirm').click();
  await resolveSearch(page);
  await expect(editor).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(editor).toHaveValue('<img src="https://example.invalid/0-0.gif"/>');
});

test('the toolbar, ! prompt and keyboard hint work after Turbo replaces the page body', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  await page.locator('#a').fill('!cats');
  await expect(page.locator('.ghg-bang-confirm')).toBeVisible();
  await page.evaluate(() => {
    const body = document.createElement('body');
    body.innerHTML = '<form><markdown-toolbar></markdown-toolbar><textarea class="js-comment-field"></textarea></form>';
    document.body.replaceWith(body);
    document.dispatchEvent(new CustomEvent('turbo:render'));
  });
  await page.locator('textarea').fill('!dogs');
  await expect(page.locator('.ghg-bang-confirm')).toContainText('dogs');
  await expect(page.getByRole('status')).toContainText('Down then Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await resolveSearch(page);
  expect(await page.evaluate(() => globalThis.requests.map(request => request.query))).toEqual(['dogs']);
  await expect(page.getByLabel('Insert a GIF')).toHaveCount(1);
});

test('moving the caret dismisses the ! prompt without sending a search', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  await page.locator('#a').fill('!isReady');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(popup)).toBeHidden();
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
});

test('moving the caret without typing dismisses a pending ! search', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('first line\n!isReady');
  await expect(page.locator('.ghg-bang-confirm')).toBeVisible();
  await editor.evaluate(field => field.setSelectionRange(3, 3));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  await expect(editor).toBeFocused();
  await expect(page.locator(popup)).toBeHidden();
});

test('selecting rich text dismisses the ! prompt without a keypress', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#editable');
  await editor.fill('!cats');
  await expect(page.locator('.ghg-bang-confirm')).toBeVisible();
  await editor.evaluate(element => globalThis.getSelection().selectAllChildren(element));
  await expect(page.locator(popup)).toBeHidden();
});

test('a changed ! query needs a fresh confirmation and ignores late results', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('!cats');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await editor.fill('!dogs');
  await resolveSearch(page);
  await expect(page.locator(images)).toHaveCount(0);
  await expect(page.locator('.ghg-bang-confirm')).toContainText('dogs');
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(1);
});

test('bang search ignores a textarea in an unrelated form', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  await page.locator('body').evaluate((body) => {
    body.insertAdjacentHTML('beforeend', '<form aria-label="Edit profile"><textarea name="user[bio]"></textarea></form>');
  });
  const bio = page.locator('[name="user[bio]"]');
  await bio.fill('!isReady');
  await bio.press('ArrowDown');
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  await expect(page.locator(popup)).toBeHidden();
});

test('bang search resumes after a matching or longer closing fence', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('~~~~md\n~~~\n~~~~~  \n!cats');
  await expect(page.locator('.ghg-bang-confirm')).toContainText('cats');
});

test('Tab then Enter confirms an inline search mid-draft and preserves both surrounding lines', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('before\n\nafter');
  await editor.evaluate(field => field.setSelectionRange(7, 7));
  await page.keyboard.insertText('!cats');
  const prompt = page.locator('.ghg-bang-confirm');
  await page.keyboard.press('Tab');
  await expect(prompt).toBeFocused();
  await expect(prompt).toContainText('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(editor).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  await page.keyboard.press('Enter');
  await resolveSearch(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(editor).toHaveValue('before\n<img src="https://example.invalid/0-0.gif"/>\nafter');
});

test('tabbing past a mid-draft prompt continues to the next control without searching', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('\nafter');
  await editor.evaluate(field => field.setSelectionRange(0, 0));
  await page.keyboard.insertText('!cats');
  await page.keyboard.press('Tab');
  await expect(page.locator('.ghg-bang-confirm')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#b')).toBeFocused();
  await expect(page.locator(popup)).toBeHidden();
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
});

test('down arrow can move to the following line without sending code', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('first line\n\nlast line');
  await editor.evaluate(field => field.setSelectionRange(11, 11));
  await page.keyboard.insertText('!isReady');
  await editor.press('ArrowDown');
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  expect(await editor.evaluate(field => field.selectionStart)).toBeGreaterThan(19);
});

test('pressing Escape on the focused search prompt returns to the draft without a request', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#a');
  await editor.fill('!isReady');
  await editor.press('ArrowDown');
  await expect(page.locator('.ghg-bang-confirm')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue('!isReady');
  await expect(page.locator(popup)).toBeHidden();
  expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
});

for (const html of [
  '<strong>Before</strong>!flag',
  '<strong>!cats</strong>!',
  '<code>!flag</code>',
  '<div>~~~</div><div>!flag</div>',
]) {
  test(`bang mode ignores formatted text in ${html}`, async ({ page }) => {
    await setup(page, { inlineSearch: 'bang' });
    await page.locator('#editable').evaluate((element, html) => {
      element.focus();
      element.innerHTML = html;
      const node = element.lastChild.lastChild ?? element.lastChild;
      globalThis.getSelection().collapse(node, node.length);
      element.dispatchEvent(new InputEvent('input', { bubbles: true }));
    }, html);
    await expect(page.locator(popup)).toBeHidden();
  });
}

for (const html of ['<div>!cat</div><div><br></div>', '!cat<br><br>']) {
  test(`Down can reach a trailing blank line in ${html}`, async ({ page }) => {
    await setup(page, { inlineSearch: 'bang' });
    const editor = page.locator('#editable');
    await editor.evaluate((element, html) => {
      element.focus();
      element.innerHTML = html;
      const node = element.firstChild.firstChild ?? element.firstChild;
      globalThis.getSelection().collapse(node, node.length);
    }, html);
    await page.keyboard.insertText('s');
    await expect(page.locator('.ghg-bang-confirm')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(editor).toBeFocused();
    await expect(page.locator(popup)).toBeHidden();
    expect(await page.evaluate(() => globalThis.requests.length)).toBe(0);
  });
}

test('a confirmed bang search works in rich text comments', async ({ page }) => {
  await setup(page, { inlineSearch: 'bang' });
  const editor = page.locator('#editable');
  await editor.fill('!cats');
  await expect(page.locator('.ghg-bang-confirm')).toContainText('cats');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await resolveSearch(page);
  await page.locator(images).first().click();
  await expect(editor).toHaveText('<img src="https://example.invalid/0-0.gif"/>');
});

for (const { inlineSearch, text } of [
  { inlineSearch: 'bang', text: '!cats' },
  { inlineSearch: 'slash', text: '/gif cats' },
]) {
  test(`keyboard selection works for ${text} in a dialog that traps focus`, async ({ page }) => {
    await setup(page, { inlineSearch });
    const editor = page.locator('#a');
    await page.locator('#one').evaluate((form) => {
      const dialog = document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      dialog.style.cssText = 'margin: 150px 0 0 200px; width: 700px; transform: translateX(10px)';
      form.replaceWith(dialog);
      dialog.append(form);
      // GitHub's dialogs return focus to the last focused child when it leaves.
      let lastFocused;
      document.addEventListener('focus', ({ target }) => {
        if (dialog.contains(target)) {
          lastFocused = target;
        } else {
          lastFocused?.focus();
        }
      }, true);
    });

    await editor.fill(text);
    await expect(page.locator(popup)).toBeVisible();
    const editorBounds = await editor.boundingBox();
    const popupBounds = await page.locator(popup).boundingBox();
    expect(popupBounds.x).toBeCloseTo(editorBounds.x, 0);
    expect(popupBounds.y + popupBounds.height <= editorBounds.y || popupBounds.y >= editorBounds.y + editorBounds.height).toBe(true);

    if (inlineSearch === 'bang') {
      await page.keyboard.press('ArrowDown');
      await expect(page.locator('.ghg-bang-confirm')).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await resolveSearch(page);
    await page.keyboard.press('ArrowDown');
    await expect(page.locator(images).first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(editor).toHaveValue('<img src="https://example.invalid/0-0.gif"/>');
    await expect(editor).toBeFocused();
  });
}
