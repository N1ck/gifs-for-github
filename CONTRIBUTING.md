# Contributing to GIFs for GitHub

Use [Node.js 20](.nvmrc) and pnpm 10.6.5 to match [CI](.github/workflows/test.yml).

```sh
git clone https://github.com/N1ck/gifs-for-github.git
cd gifs-for-github
pnpm install --frozen-lockfile
```

## Set up GIF search

You can build the extension and run the tests without an API key. For live KLIPY searches, create a `.env` file in the project root **before building**.

```dotenv
KLIPY_API_KEY=your_key_here
```

Git ignores `.env`, but webpack includes the key in the build. Rebuild after changing it. If you prefer GIPHY, skip this step and [set your GIPHY key](README.md#gif-provider) after loading the extension.

## Load the extension

Both builds write to `distribution/`. Rebuild when you switch browsers.

### Chrome

```sh
pnpm run build
```

Open `chrome://extensions`, turn on **Developer mode**, click [**Load unpacked**](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) and select `distribution/`.

Use `pnpm run watch` to rebuild on changes. Reload the extension on `chrome://extensions`, then refresh your GitHub tab.

### Firefox

```sh
pnpm run build:firefox
```

Open `about:debugging#/runtime/this-firefox`, click [**Load Temporary Add-on**](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) and select `distribution/manifest.json`.

After a change, rerun the Firefox build, click **Reload** in `about:debugging` and refresh your GitHub tab. Only the Firefox build converts the manifest to version 2.

### Run with web-ext

To try the build in a fresh profile, run the matching [web-ext](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/) command from the project root.

- **Chrome** `npx web-ext run --target=chromium --source-dir=distribution`
- **Firefox** `npx web-ext run --source-dir=distribution`

## Run the checks

```sh
pnpm test
pnpm exec playwright install chromium
pnpm run test:browser
```

`pnpm test` runs the linters and builds the extension. `pnpm run test:browser` tests the toolbar, settings and inline search in Chromium with mocked storage and GIF responses. Both rebuild the Chrome version, so rerun `pnpm run build:firefox` before loading it in Firefox.

For a quick manual check, open an issue or pull request, [add a GIF](README.md#add-a-gif) and use **Preview**. You can discard the draft without posting.

## Debugging

Run `DEBUG=true pnpm run build` or `DEBUG=true pnpm run build:firefox`, then reload the extension and the page. Look for `🎨 [GIFs for GitHub]` in the page console.

## Where to look

| Path | Contents |
| --- | --- |
| [`src/main.js`](src/main.js) | Toolbar button, GIF search and insertion |
| [`src/background.js`](src/background.js) | Browser menus, site access and opening settings |
| [`src/components/`](src/components/) | Picker and settings controls |
| [`src/lib/`](src/lib/) | Providers, inline search, settings and GIF markup |
| [`tests/`](tests/) | Browser tests and fixtures |
| [`assets/`](assets/) | README images and demos |
| [`designs/`](designs/) | Original Sketch files for the logo |
