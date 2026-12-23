# <img src="src/images/icon48.png" width="45" align="left"> GIFs for GitHub

A Browser extension that makes it easy to search and add a GIF into any GitHub comment box.

<img src="assets/demo.jpg" alt="Example image">

---

## Install

[link-chrome]: https://chrome.google.com/webstore/detail/gifs-for-github/dkgjnpbipbdaoaadbdhpiokaemhlphep 'Version published on Chrome Web Store'
[link-firefox]: https://addons.mozilla.org/en-US/firefox/addon/gifs-for-github/ 'Version published on Mozilla Add-ons'

[<img src="https://raw.githubusercontent.com/alrra/browser-logos/90fdf03c/src/chrome/chrome.svg" width="48" alt="Chrome" valign="middle">][link-chrome] [<img valign="middle" src="https://img.shields.io/chrome-web-store/v/dkgjnpbipbdaoaadbdhpiokaemhlphep.svg?label=%20">][link-chrome]

[<img src="https://raw.githubusercontent.com/alrra/browser-logos/90fdf03c/src/firefox/firefox.svg" width="48" alt="Firefox" valign="middle">][link-firefox] [<img valign="middle" src="https://img.shields.io/amo/v/gifs-for-github.svg?label=%20">][link-firefox]

---

## Settings

Click the cog in the GIF picker to change the width, turn on collapsible GIFs or choose an inline search shortcut. Use the back arrow or press Escape to return to the same search and scroll position.

<details>
<summary>Watch the 14-second demo</summary>

<img src="assets/settings.gif" width="760" alt="Changing GIF settings from a comment, returning to the same kitten search and inserting a collapsible GIF at 240 pixels wide">

</details>

Click the extension icon in your browser toolbar for all settings, including the GIF provider.

<details>
<summary>Open settings from the browser's extensions menu</summary>

In Chrome, go to `chrome://extensions`, find GIFs for GitHub, then select **Details** and **Extension options**.

<img src="assets/right-click-options.png" alt="Extension options in Chrome">

In Firefox, go to `about:addons`, select GIFs for GitHub and open **Preferences**.

<img src="assets/right-click-preferences.png" alt="Extension preferences in Firefox">

</details>

### Inline search

Inline search is off by default. The GIF button works with any setting.

- **`/gif`** Type `/gif cats` at the start of a line to search as you type.
- **`!`** Type `!cats` at the start of a line. Click the prompt to search, or press the down arrow then Enter at the end of your draft. Press Escape to dismiss the prompt.

Click a GIF to insert it, or use the arrow keys to pick one and press Enter.

### GIF appearance

Set **Width** in pixels and press Enter or click outside the field to save. Clear the field to use the original size.

Turn on **Collapsible GIFs** to let readers hide a GIF in your comment. You can also right-click the extension icon and select **Use collapsible GIFs**.

<img src="assets/right-click-collapse.png" alt="Right-click menu showing Use collapsible GIFs">

<img src="assets/collapse-function.gif" alt="Collapsible GIF in action">

### GIF provider

The extension uses [KLIPY](https://klipy.com) by default. To use your own [GIPHY API key](https://developers.giphy.com), click **GIF provider** in the picker settings. In the extension options, open **Advanced**, select **GIPHY** and paste your key. Press Enter or click outside the field to save.

Switching back to KLIPY keeps your saved key. To remove it, clear the key field while GIPHY is selected. Without a key, searches use KLIPY.

### GitHub Enterprise

Right-click the extension icon on your GitHub Enterprise domain and select **Enable GIFs for GitHub on this domain** to enable the extension there.

<img src="assets/right-click-use-domain.png" alt="Right-click menu showing Enable GIFs for GitHub on this domain option">

---

## Contributing

```sh
git clone https://github.com/N1ck/gifs-for-github
cd gifs-for-github
pnpm install
pnpm run build   # Output goes to distribution/
```

The default KLIPY provider needs an API key at build time. Create a `.env` file at the root of the project (it is gitignored) containing:

```sh
KLIPY_API_KEY=your_klipy_api_key
```

Without it, the extension builds but GIF searches fail unless a GIPHY API key is set in the options.

```sh
pnpm run watch   # Rebuild on file changes
```

### Browser tests

The browser tests cover settings, inline search and toolbar insertion with mocked storage and GIF responses.

```sh
pnpm exec playwright install chromium
pnpm run test:browser
```

### Project layout

| Path | Purpose |
| --- | --- |
| `src/` | Extension source (loaded by webpack) |
| `distribution/` | Build output (gitignored; load this in the browser) |
| `assets/` | Screenshots and GIFs for this README |
| `designs/` | Logo source files (Sketch) |

### Debug Mode

When developing, you can enable debug mode by setting the DEBUG environment variable:

```bash
DEBUG=true pnpm run build
```

This will output helpful logs prefixed with 🎨 when using the extension.

Once built, load it in the browser of your choice with [web-ext](https://github.com/mozilla/web-ext):

```sh
npx web-ext run --target=chromium # Open extension in Chrome
```

```sh
npx web-ext run # Open extension in Firefox
```

Or you can [load it manually in Chrome](https://www.smashingmagazine.com/2017/04/browser-extension-edge-chrome-firefox-opera-brave-vivaldi/#google-chrome-opera-vivaldi) or [Firefox](https://www.smashingmagazine.com/2017/04/browser-extension-edge-chrome-firefox-opera-brave-vivaldi/#mozilla-firefox).

---

If you want to read about why I built this extension, and some of the challenges I faced, check out my [blog post][link-blogpost].

[link-cws]: https://chrome.google.com/webstore/detail/gifs-for-github/dkgjnpbipbdaoaadbdhpiokaemhlphep?hl=en 'Version published on Chrome Web Store'
[link-amo]: https://addons.mozilla.org/en-US/firefox/addon/gifs-for-github/ 'Version published on Mozilla Add-ons'
[link-blogpost]: https://medium.com/we-build-vend/helping-engineers-gif-their-best-life-challenges-faced-when-building-the-gifs-for-github-f0cac9dd8fa5 "Helping Engineers GIF Their Best Life: Challenges Faced When Building the 'GIFs for GitHub' Extension"
