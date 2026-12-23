import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const bundle = fileURLToPath(new URL('../distribution/main.js', import.meta.url));

function modernEditor(id, containerClass = 'CommentBoxContainer__9vE6Ia') {
  return `
    <slash-command-expander id="${id}">
      <fieldset class="fieldSet__Iyv63E">
        <div class="${containerClass} writeWrapper__4K2MB1">
          <div class="header__3BFPRT">
            <div class="toolbar__GIIR8l">
              <div data-component="ActionBar" class="prc-ActionBar-Nav-9spON">
                <div role="toolbar" aria-label="Formatting tools" class="prc-ActionBar-List-9uz46">
                  <button type="button">Bold</button>
                </div>
              </div>
              <button type="button">Saved replies</button>
            </div>
          </div>
          <textarea aria-label="Markdown value"></textarea>
        </div>
      </fieldset>
    </slash-command-expander>`;
}

const prDescription = `
  <fieldset id="description">
    <legend>Body input</legend>
    <div>
      <markdown-toolbar for="body" role="toolbar" style="display: none"></markdown-toolbar>
      <div class="writeWrapper__4K2MB1">
        <div class="header__3BFPRT">
          <div class="toolbar__GIIR8l">
            <div data-component="ActionBar">
              <div role="toolbar" aria-label="Formatting tools"><button>Bold</button></div>
            </div>
            <button>Saved replies</button>
          </div>
        </div>
        <textarea id="body" aria-label="Markdown value"></textarea>
      </div>
      <div data-testid="markdown-editor-footer"><button>Save</button></div>
    </div>
  </fieldset>`;

function classicEditor(id) {
  return `
    <form id="${id}" class="js-inline-comment-form">
      <tab-container class="js-previewable-comment-form write-selected Box CommentBox">
        <div class="tabnav CommentBox-header">
          <markdown-toolbar class="CommentBox-toolbar" for="${id}-field">
            <action-bar class="ActionBar overflow-visible">
              <div class="ActionBar-item-container" data-target="action-bar.itemContainer">
                <button type="button">Bold</button>
              </div>
            </action-bar>
          </markdown-toolbar>
        </div>
        <file-attachment role="tabpanel">
          <div class="js-write-bucket position-relative">
            <text-expander>
              <slash-command-expander>
                <div class="CommentBox-container">
                  <textarea id="${id}-field" name="comment[body]" class="js-comment-field CommentBox-input"></textarea>
                </div>
              </slash-command-expander>
            </text-expander>
          </div>
        </file-attachment>
      </tab-container>
    </form>`;
}

async function setup(page, markup, settings = {}) {
  await page.setContent(`
    <style>
      body { margin: 40px; }
      slash-command-expander, form { display: block; width: 650px; margin-bottom: 20px; }
      fieldset { border: 0; padding: 0; }
      textarea { width: 100%; height: 80px; }
      .writeWrapper__4K2MB1 { contain: layout style; }
      .toolbar__GIIR8l { display: flex; justify-content: flex-end; }
      .CommentBox-header { display: flex; justify-content: flex-end; }
      .CommentBox-toolbar { display: flex; }
      .CommentBox-container { overflow: hidden; }
      [data-component="ActionBar"], [aria-label="Formatting tools"] { overflow: hidden; }
      .toolbar-item { position: relative; }
      .position-absolute { position: absolute; }
      .right-0 { right: 0; }
      .ghg-modal { background: white; }
    </style>
    ${markup}
  `);
  await page.evaluate((settings) => {
    const stored = { giphyApiKey: 'test-key', klipyCustomerId: 'test-id', ...settings };
    const listeners = [];
    globalThis.browser = { storage: {
      sync: {
        get: async defaults => ({ ...defaults, ...stored }),
        set: async (values) => {
          Object.assign(stored, values);
          const changes = Object.fromEntries(Object.entries(values).map(([key, newValue]) => [key, { newValue }]));
          for (const listener of listeners) {
            listener(changes, 'sync');
          }
        },
      },
      onChanged: { addListener: listener => listeners.push(listener) },
    } };
    globalThis.fetch = async (url) => {
      const query = new URL(url).searchParams.get('q') || 'trending';
      return { status: 200, json: async () => ({ data: [{ images: {
        original: { size: '1', url: `https://example.invalid/${query}.gif` },
        fixed_width: {
          width: '145',
          height: '90',
          url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        },
      } }] }) };
    };
  }, settings);
  await page.addScriptTag({ path: bundle });
}

for (const id of ['issue', 'review']) {
  test(`new ${id} editor keeps the picker outside the clipping ActionBar`, async ({ page }) => {
    await setup(page, `
    <div data-testid="comment-composer">${modernEditor('issue', 'CommentBox__I-zw2x')}</div>
    ${modernEditor('review', 'ConversationCommentBox__0Itdcg')}
  `);
    await expect(page.locator('.ghg-trigger')).toHaveCount(2);
    await page.locator('#issue textarea').fill('Issue draft');
    await page.locator('#review textarea').fill('Review draft');

    const editor = page.locator(`#${id}`);
    await expect(editor.locator('[data-component="ActionBar"] .ghg-trigger')).toHaveCount(0);
    await editor.locator('summary').click();
    const gif = editor.locator('.ghg-gif-selection');
    await expect(gif).toBeVisible();
    expect(await gif.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === element;
    })).toBe(true);
    await gif.click();
    await expect(editor.locator('textarea')).toHaveValue(`${id === 'issue' ? 'Issue' : 'Review'} draft<img src="https://example.invalid/trending.gif"/>`);
    await expect(editor.locator('.ghg-trigger')).not.toHaveAttribute('open');
    const otherId = id === 'issue' ? 'review' : 'issue';
    await expect(page.locator(`#${otherId} textarea`)).toHaveValue(otherId === 'issue' ? 'Issue draft' : 'Review draft');
  });
}

test('editing a PR description inserts into the body and preserves the comment draft', async ({ page }) => {
  await setup(page, `<section></section>${modernEditor('comment')}`);
  await expect(page.locator('#comment .ghg-trigger')).toBeVisible();
  await page.locator('#comment textarea').fill('Comment draft');
  await page.locator('section').evaluate((section, markup) => {
    section.innerHTML = markup;
  }, prDescription);

  const body = page.locator('#description');
  await expect(body.getByLabel('Insert a GIF')).toBeVisible();
  await body.locator('textarea').fill('Body draft');
  await body.getByLabel('Insert a GIF').click();
  await body.locator('.ghg-gif-selection').click();
  await expect(body.locator('textarea')).toHaveValue('Body draft<img src="https://example.invalid/trending.gif"/>');
  await expect(page.locator('#comment textarea')).toHaveValue('Comment draft');
});

test('PR description supports slash commands and a single visible button on initial load', async ({ page }) => {
  await setup(page, prDescription, { enableSlashCommand: true });
  await page.locator('#body').fill('/gif cats');
  const gif = page.locator('.ghg-slash-popup .ghg-gif-selection');
  await expect(gif).toBeVisible();
  await gif.click();
  await expect(page.locator('#body')).toHaveValue('<img src="https://example.invalid/cats.gif"/>');
  await expect(page.getByLabel('Insert a GIF')).toBeVisible();
});

test('review editors added after load attach once and survive toolbar replacement', async ({ page }) => {
  await setup(page, '<div id="editors"></div>');
  await page.locator('#editors').evaluate((element, markup) => {
    element.innerHTML = markup;
  }, modernEditor('inline'));
  const editor = page.locator('#inline');
  await expect(editor.locator('.ghg-trigger')).toHaveCount(1);
  await editor.locator('.toolbar__GIIR8l').evaluate((element) => {
    element.innerHTML = `
      <div data-component="ActionBar">
        <div role="toolbar" aria-label="Formatting tools"><button type="button">Bold</button></div>
      </div>`;
  });
  await expect(editor.locator('.ghg-trigger')).toHaveCount(1);
  await editor.locator('summary').click();
  await editor.locator('.ghg-gif-selection').click();
  await expect(editor.locator('textarea')).toHaveValue('<img src="https://example.invalid/trending.gif"/>');
});

test('issue picker stays above the isolated footer controls', async ({ page }) => {
  await setup(page, modernEditor('issue').replace('</fieldset>', `
    <div data-testid="markdown-editor-footer" style="isolation: isolate; position: relative; height: 32px; background: white;">
      <button>Close issue</button>
    </div>
  </fieldset>`));
  await page.locator('summary').click();
  const gif = page.locator('.ghg-gif-selection');
  await expect(gif).toBeVisible();
  await expect.poll(() => gif.evaluate((element) => {
    const image = element.getBoundingClientRect();
    const footer = document.querySelector('[data-testid="markdown-editor-footer"]').getBoundingClientRect();
    const x = image.x + image.width / 2;
    const y = footer.y + footer.height / 2;
    return y >= image.top && y < image.bottom && document.elementFromPoint(x, y) === element;
  })).toBe(true);
  await gif.click();
  await expect(page.locator('textarea')).toHaveValue('<img src="https://example.invalid/trending.gif"/>');
});

for (const id of ['classic-inline', 'classic-review']) {
  test(`${id} supports search and insertion with nested ActionBar and textarea expanders`, async ({ page }) => {
    await setup(page, `
      <div role="toolbar" aria-label="Pull request toolbar" class="toolbar__GIIR8l"><button>All commits</button></div>
      <table><tbody id="diff-comments"></tbody></table>
      <anchored-position id="review-changes-modal" role="dialog" style="display: block; overflow: hidden;">
        <div class="Overlay Overlay--size-auto">
          <div class="Overlay-body" style="height: 140px; overflow-y: auto;">${classicEditor('classic-review')}</div>
        </div>
      </anchored-position>
    `);
    await page.locator('#diff-comments').evaluate((element, markup) => {
      element.innerHTML = `<tr><td>${markup}</td></tr>`;
    }, classicEditor('classic-inline'));
    await expect(page.locator('.ghg-trigger')).toHaveCount(2);
    await expect(page.locator('[aria-label="Pull request toolbar"] .ghg-trigger')).toHaveCount(0);
    const editor = page.locator(`#${id}`);
    const otherId = id === 'classic-inline' ? 'classic-review' : 'classic-inline';
    await page.locator(`#${otherId} textarea`).fill('Other draft');
    await editor.locator('textarea').fill('Before after');
    await editor.locator('textarea').evaluate(element => element.setSelectionRange(7, 7));
    await editor.locator('summary').click();
    await editor.locator('.ghg-search-input').pressSequentially('cats');
    const gif = editor.locator('.ghg-gif-selection');
    await expect(gif).toHaveAttribute('data-full-size-url', 'https://example.invalid/cats.gif');
    expect(await gif.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return document.elementFromPoint(rect.x + rect.width / 2, rect.bottom - 1) === element;
    })).toBe(true);
    await gif.click();
    await expect(editor.locator('textarea')).toHaveValue('Before <img src="https://example.invalid/cats.gif"/>after');
    await expect(page.locator(`#${otherId} textarea`)).toHaveValue('Other draft');
    await expect(editor.locator('.ghg-trigger')).not.toHaveAttribute('open');
  });
}

test('review dialog scrolling only yields to its open GIF picker', async ({ page }) => {
  await setup(page, `
    <div data-component="AnchoredOverlay" role="dialog">
      <div id="review-body" style="height: 100px; overflow: auto;">${modernEditor('review')}</div>
      <footer>Submit review</footer>
    </div>
    <div data-component="AnchoredOverlay" role="dialog">
      <div id="other-body" style="height: 100px; overflow: auto;">Other dialog</div>
    </div>
  `);
  const body = page.locator('#review-body');
  await expect(body).toHaveCSS('overflow', 'auto');
  await page.locator('summary').click();
  await expect(body).toHaveCSS('overflow', 'visible');
  await expect(page.locator('#other-body')).toHaveCSS('overflow', 'auto');
  const gif = page.locator('.ghg-gif-selection');
  await expect(gif).toBeVisible();
  expect(await gif.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return document.elementFromPoint(rect.x + rect.width / 2, rect.bottom - 1) === element;
  })).toBe(true);
  await gif.click();
  await expect(body).toHaveCSS('overflow', 'auto');
});

test('slash commands recognize new review editors', async ({ page }) => {
  await setup(page, modernEditor('review'), { enableSlashCommand: true });
  await expect(page.locator('.ghg-trigger')).toHaveCount(1);
  await page.locator('textarea').fill('/gif cats');
  await page.locator('.ghg-slash-popup .ghg-gif-selection').click();
  await expect(page.locator('textarea')).toHaveValue('<img src="https://example.invalid/cats.gif"/>');
});

test('toolbar insertion applies the configured GIF width', async ({ page }) => {
  await setup(page, modernEditor('issue'), { gifWidth: '300' });
  await page.locator('summary').click();
  await page.locator('.ghg-gif-selection').click();
  await expect(page.locator('textarea')).toHaveValue('<img src="https://example.invalid/trending.gif" width="300"/>');
});

test('collapsible GIFs keep the configured GIF width', async ({ page }) => {
  await setup(page, modernEditor('issue'), { gifWidth: '300', useCollapsibleGifs: true });
  await page.locator('summary').click();
  await page.locator('.ghg-gif-selection').click();
  await expect(page.locator('textarea')).toHaveValue('<details open>\n  <summary><i>GIF</i></summary>\n  <img src="https://example.invalid/trending.gif" width="300"/>\n</details>');
});

test('the picker cog stays in the draft and only the provider button opens extension settings', async ({ page }) => {
  await setup(page, modernEditor('issue'));
  await page.evaluate(() => {
    globalThis.messages = [];
    globalThis.browser.runtime = { sendMessage: message => globalThis.messages.push(message) };
  });
  const editor = page.locator('textarea');
  await editor.fill('Keep this draft');
  await page.locator('.ghg-trigger summary').click();
  const cog = page.getByRole('button', { name: 'GIF settings' });
  await expect(cog).toHaveAttribute('type', 'button');
  await cog.click();
  await expect(page.getByRole('dialog', { name: 'GIF settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to GIFs' })).toBeFocused();
  expect(await page.evaluate(() => globalThis.messages)).toEqual([]);
  await expect(page.locator('#giphy-api-key')).toHaveCount(0);
  expect(await page.locator('.ghg-settings-panel').evaluate(panel => panel.shadowRoot.innerHTML)).not.toContain('test-key');
  await page.getByRole('button', { name: /GIF provider GIPHY/ }).click();
  expect(await page.evaluate(() => globalThis.messages)).toEqual([{ type: 'openGifSettings' }]);
  await expect(editor).toHaveValue('Keep this draft');
});

test('Back restores the search, scroll and results and the next GIF uses the new settings', async ({ page }) => {
  await setup(page, modernEditor('issue'));
  await page.evaluate(() => {
    const fetchGiphy = globalThis.fetch;
    globalThis.queries = [];
    globalThis.fetch = async (url) => {
      globalThis.queries.push(new URL(url).searchParams.get('q') ?? 'trending');
      const response = await fetchGiphy(url);
      const { data } = await response.json();
      return { json: async () => ({ data: Array.from({ length: 24 }, () => data[0]) }) };
    };
  });
  await page.locator('summary').click();
  const input = page.locator('.ghg-search-input');
  const results = page.locator('.ghg-gif-results');
  const images = results.locator('img');
  await expect(images).toHaveCount(24);
  await input.fill('cats');
  await expect(images.first()).toHaveAttribute('data-full-size-url', 'https://example.invalid/cats.gif');
  await results.evaluate((element) => {
    globalThis.first = element.querySelector('img');
    element.scrollTop = 120;
  });
  await page.locator('.ghg-settings').click();
  await expect(input).toBeHidden();
  await page.getByLabel('Width').fill('0240');
  await page.getByLabel('Width').press('Enter');
  await expect(page.getByLabel('Width')).toBeFocused();
  await page.getByRole('switch').check();
  await page.getByRole('radio', { name: '!' }).check();
  await page.getByRole('button', { name: 'Back to GIFs' }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('cats');
  await expect(results).toHaveJSProperty('scrollTop', 120);
  expect(await images.first().evaluate(img => img === globalThis.first)).toBe(true);
  expect(await page.evaluate(() => globalThis.queries)).toEqual(['trending', 'cats']);
  await images.nth(6).click();
  await expect(page.locator('textarea')).toHaveValue('<details open>\n  <summary><i>cats</i></summary>\n  <img src="https://example.invalid/cats.gif" width="240"/>\n</details>');
});

test('Escape returns to results that arrived while settings were open', async ({ page }) => {
  await setup(page, modernEditor('issue'));
  await page.evaluate(() => {
    const fetchGif = globalThis.fetch;
    globalThis.fetch = async (url) => {
      await new Promise(resolve => globalThis.release = resolve);
      return fetchGif(url);
    };
  });
  await page.locator('summary').click();
  await page.waitForFunction(() => globalThis.release !== undefined);
  await page.locator('.ghg-settings').click();
  await page.evaluate(() => globalThis.release());
  await expect(page.locator('.ghg-gif-selection')).toHaveCount(1);
  await page.getByLabel('Width').fill('250');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ghg-search-input')).toBeFocused();
  await expect(page.locator('.ghg-gif-selection')).toBeVisible();
  await page.locator('.ghg-settings').click();
  await expect(page.getByLabel('Width')).toHaveValue('250');
});

test('picker follows editor colours and live settings without clearing unfinished input', async ({ page }) => {
  await setup(page, modernEditor('issue'));
  await page.addStyleTag({ content: ':root { color-scheme: dark; }' });
  const panel = page.locator('.ghg-settings-panel');
  await page.locator('summary').click();
  await page.locator('.ghg-settings').click();
  await expect(panel).toHaveCSS('background-color', 'rgb(13, 17, 23)');
  await page.addStyleTag({ content: ':root { --bgColor-default: #fff; --fgColor-default: #1f2328; }' });
  await expect(panel).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(panel).toHaveCSS('color', 'rgb(31, 35, 40)');
  await page.getByLabel('Width').fill('185');
  await page.evaluate(() => globalThis.browser.storage.sync.set({ useCollapsibleGifs: true, inlineSearch: 'slash' }));
  await expect(page.getByRole('switch')).toBeChecked();
  await expect(page.locator('[value="slash"]')).toBeChecked();
  await expect(page.getByLabel('Width')).toHaveValue('185');
  await page.locator('summary').click();
  await expect(panel).toHaveCount(0);
  await page.locator('summary').click();
  await expect(page.locator('.ghg-search-input')).toBeVisible();
  await page.locator('.ghg-settings').click();
  await expect(page.getByLabel('Width')).toHaveValue('185');
});

test('a rejected save stays in the picker and restores the previous setting', async ({ page }) => {
  await setup(page, modernEditor('issue'), { gifWidth: '300' });
  await page.locator('summary').click();
  await page.locator('.ghg-settings').click();
  await page.evaluate(() => {
    globalThis.browser.storage.sync.set = async () => {
      throw new Error('Storage unavailable');
    };
  });
  await page.getByLabel('Width').fill('240');
  await page.getByLabel('Width').press('Enter');
  await expect(page.getByRole('status')).toContainText('Could not save');
  await expect(page.getByLabel('Width')).toHaveValue('300');
  await expect(page.locator('textarea')).toHaveValue('');
});

for (const action of ['Back', 'Escape']) {
  test(`${action} waits for a pending width save and shows failures before leaving settings`, async ({ page }) => {
    await setup(page, modernEditor('issue'), { gifWidth: '300' });
    await page.locator('summary').click();
    await page.locator('.ghg-settings').click();
    await page.evaluate(() => {
      globalThis.browser.storage.sync.set = () => new Promise((resolve, reject) => {
        globalThis.failSave = () => reject(new Error('Storage unavailable'));
      });
    });
    const width = page.getByLabel('Width');
    await width.fill('240');
    const back = page.getByRole('button', { name: 'Back to GIFs' });
    if (action === 'Back') {
      await back.click();
    } else {
      await page.keyboard.press('Escape');
    }
    await page.waitForFunction(() => Boolean(globalThis.failSave));
    expect(await width.isVisible()).toBe(true);
    await page.keyboard.press('Escape');
    await page.evaluate(() => globalThis.failSave());
    await expect(page.getByRole('status')).toContainText('Could not save');
    await expect(width).toHaveValue('300');
    await expect(back).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.ghg-search-input')).toBeFocused();
  });
}

test('a successful toggle does not hide a failed width save when returning to the GIFs', async ({ page }) => {
  await setup(page, modernEditor('issue'), { gifWidth: '300' });
  await page.locator('summary').click();
  await page.locator('.ghg-settings').click();
  await page.evaluate(() => {
    const { sync } = globalThis.browser.storage;
    const set = sync.set;
    sync.set = (values) => {
      if (!('gifWidth' in values)) {
        return set(values);
      }
      return new Promise((resolve, reject) => {
        globalThis.failWidth = () => reject(new Error('Storage unavailable'));
      });
    };
  });
  await page.getByLabel('Width').fill('240');
  await page.getByRole('switch').check();
  await page.getByRole('button', { name: 'Back to GIFs' }).click();
  await page.evaluate(() => globalThis.failWidth());
  await expect(page.getByRole('status')).toContainText('Could not save');
  await expect(page.getByLabel('Width')).toHaveValue('300');
  await expect(page.getByRole('switch')).toBeChecked();
});

test('typing replaces stale GIFs with a loading indicator during the debounce', async ({ page }) => {
  await page.clock.install();
  await setup(page, modernEditor('issue'));
  await page.locator('summary').click();
  const gif = page.locator('.ghg-gif-selection');
  await expect(gif).toBeVisible();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  const input = page.locator('.ghg-search-input');
  await input.fill('cat');
  await expect(gif).toHaveCount(0);
  const loading = page.getByRole('status', { name: 'Loading GIFs' });
  expect(await loading.isVisible()).toBe(true);
  await page.clock.runFor(200);
  await input.fill('cats');
  await page.clock.runFor(300);
  await expect(loading).toBeVisible();
  await page.clock.runFor(100);
  await expect(gif).toHaveAttribute('data-full-size-url', 'https://example.invalid/cats.gif');
  await expect(loading).toHaveCount(0);
});

test('switching provider drops pending results and never forwards the old query', async ({ page }) => {
  await setup(page, modernEditor('issue'));
  await page.evaluate(() => {
    const fetchGiphy = globalThis.fetch;
    globalThis.klipyQueries = [];
    globalThis.fetch = async (url) => {
      const { hostname, searchParams } = new URL(url);
      if (hostname === 'api.klipy.com') {
        globalThis.klipyQueries.push(searchParams.get('q') ?? 'trending');
        const gif = { size: 1, width: 145, height: 90, url: 'https://example.invalid/klipy.gif' };
        return { json: async () => ({ data: { data: [{ file: { hd: { gif }, sm: { gif } } }] } }) };
      }
      if (searchParams.has('q')) {
        await new Promise(resolve => globalThis.releaseSearch = resolve);
      }
      return fetchGiphy(url);
    };
  });
  await page.locator('summary').click();
  const input = page.locator('.ghg-search-input');
  await input.pressSequentially('cats');
  await page.waitForFunction(() => globalThis.releaseSearch !== undefined);
  await page.evaluate(() => globalThis.browser.storage.sync.set({ gifProvider: 'KLIPY' }));
  await expect(input).toHaveAttribute('placeholder', 'Search KLIPY');
  await expect(input).toHaveValue('');
  const result = page.locator('.ghg-gif-selection');
  await expect(result).toHaveAttribute('data-full-size-url', 'https://example.invalid/klipy.gif');
  await page.evaluate(() => globalThis.releaseSearch());
  await expect(result).toHaveAttribute('data-full-size-url', 'https://example.invalid/klipy.gif');
  expect(await page.evaluate(() => globalThis.klipyQueries)).toEqual(['trending']);
  await page.evaluate(() => globalThis.browser.storage.sync.set({ gifProvider: 'GIPHY' }));
  await expect(result).toHaveAttribute('data-full-size-url', 'https://example.invalid/trending.gif');
});

test('changing inline search leaves an open toolbar search alone', async ({ page }) => {
  await setup(page, modernEditor('issue'));
  await page.locator('summary').click();
  const input = page.locator('.ghg-search-input');
  await input.pressSequentially('cats');
  const result = page.locator('.ghg-gif-selection');
  await expect(result).toHaveAttribute('data-full-size-url', 'https://example.invalid/cats.gif');
  await page.evaluate(() => globalThis.browser.storage.sync.set({ enableSlashCommand: true }));
  await page.locator('textarea').fill('/gif dogs');
  await expect(page.locator('.ghg-slash-popup img')).toBeVisible();
  await expect(input).toHaveValue('cats');
  await expect(result.first()).toHaveAttribute('data-full-size-url', 'https://example.invalid/cats.gif');
});

test('scrolling fetches one extra page and a new query starts again at page one', async ({ page }) => {
  await setup(page, modernEditor('issue'));
  await page.evaluate(() => {
    const fetchGiphy = globalThis.fetch;
    globalThis.offsets = [];
    globalThis.fetch = async (url) => {
      globalThis.offsets.push(new URL(url).searchParams.get('offset'));
      const response = await fetchGiphy(url);
      const { data } = await response.json();
      return { json: async () => ({ data: Array.from({ length: 24 }, () => data[0]) }) };
    };
  });
  await page.locator('summary').click();
  const images = page.locator('.ghg-gif-selection');
  await expect(images).toHaveCount(24);
  await page.locator('.ghg-gif-results').evaluate(element => element.scrollTop = element.scrollHeight);
  await expect(images).toHaveCount(48);
  await page.locator('.ghg-search-input').fill('cats');
  await expect(images).toHaveCount(24);
  await expect(images.first()).toHaveAttribute('data-full-size-url', 'https://example.invalid/cats.gif');
  expect(await page.evaluate(() => globalThis.offsets)).toEqual(['0', '50', '0']);
});

test('a detached picker cannot send its pending search to a new provider', async ({ page }) => {
  await page.clock.install();
  await setup(page, modernEditor('issue'));
  await page.evaluate(() => {
    const fetchGif = globalThis.fetch;
    globalThis.queries = [];
    globalThis.fetch = async (url) => {
      const { hostname, searchParams } = new URL(url);
      if (searchParams.has('q')) {
        globalThis.queries.push([hostname, searchParams.get('q')]);
      }
      return fetchGif(url);
    };
  });
  await page.locator('summary').click();
  await expect(page.locator('.ghg-gif-selection')).toBeVisible();
  await page.locator('.ghg-search-input').fill('cats');
  await page.evaluate(async () => {
    document.querySelector('#issue').remove();
    await globalThis.browser.storage.sync.set({ gifProvider: 'KLIPY' });
  });
  await page.clock.runFor(550);
  expect(await page.evaluate(() => globalThis.queries)).toEqual([]);
});

test('reopening the GIF picker retries a failed trending request', async ({ page }) => {
  await setup(page, modernEditor('issue'));
  await page.evaluate(() => {
    const fetchGif = globalThis.fetch;
    globalThis.fetch = async () => {
      globalThis.fetch = fetchGif;
      throw new Error('Temporarily offline');
    };
  });
  const toggle = page.locator('summary');
  await toggle.click();
  await expect(page.locator('.ghg-no-results-found')).toContainText('try again');
  await toggle.click();
  await toggle.click();
  await expect(page.locator('.ghg-gif-selection')).toBeVisible();
});
