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

test('the picker cog requests extension settings without changing the draft', async ({ page }) => {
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
  expect(await page.evaluate(() => globalThis.messages)).toEqual([{ type: 'openGifSettings' }]);
  await expect(editor).toHaveValue('Keep this draft');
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
