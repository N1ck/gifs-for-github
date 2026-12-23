# <img src="src/images/icon48.png" width="32" alt=""> GIFs for GitHub

Search for GIFs right in the comment box on GitHub issues and pull requests.

**[Install for Chrome][chrome]** · **[Install for Firefox][firefox]**

## Add a GIF

Click **GIF** in the comment toolbar, search for `kittens` and pick a GIF. You’ll see an `<img>` tag in your draft. Click **Preview** to see the GIF before you post.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/picker-dark.webp">
  <img src="assets/picker-light.webp" width="826" alt="The GIF button at the right of the GitHub comment toolbar opens a picker showing results for kittens.">
</picture>

**Missing the GIF button?** Refresh the tab or [enable the extension on GitHub Enterprise](#github-enterprise).

## Settings

Click the cog next to **Select a GIF**. Use the back arrow or <kbd>Esc</kbd> to return to your search without losing your place.

- Set **Width** in pixels. Press <kbd>Enter</kbd> or click outside the field to save. Clear it for the original size.
- Turn on **Collapsible GIFs** to let readers hide a GIF. It starts expanded, with your search as the caption. You can edit the caption before posting.

[Watch the 14-second settings demo](assets/settings.gif)

<details>
<summary>Open settings from your browser</summary>

Click the extension icon for all settings, or right-click it to toggle **Use collapsible GIFs**.

If the icon is hidden, open your browser’s extensions page.

- In **Chrome**, find GIFs for GitHub at `chrome://extensions` and select **Details** → **Extension options**.
- In **Firefox**, find GIFs for GitHub at `about:addons` and open **Preferences**.

</details>

### Inline search

Inline search is off by default. Choose `/gif` or `!` in settings, then start a line with your shortcut.

- `/gif kittens` searches as you type.
- `!kittens` shows a prompt. Click it to search, or press <kbd>↓</kbd> then <kbd>Enter</kbd> at the end of your draft. If more text follows, use <kbd>Tab</kbd> then <kbd>Enter</kbd>.

Use <kbd>↑</kbd> or <kbd>↓</kbd> to choose a GIF, <kbd>Enter</kbd> to insert it and <kbd>Esc</kbd> to dismiss the search.

### GIF provider

[KLIPY](https://klipy.com/) handles searches by default. If you installed from either store, you don’t need an API key.

<details>
<summary>Use GIPHY with your own API key</summary>

1. Click **GIF provider** in the picker settings.
2. Open **Advanced** and select **GIPHY**.
3. Paste your [GIPHY API key](https://developers.giphy.com/) and press <kbd>Enter</kbd>.

Switching back to KLIPY keeps your key. To remove it, clear the field while GIPHY is selected and press <kbd>Enter</kbd>. Without a key, searches use KLIPY.

</details>

## GitHub Enterprise

On your GitHub Enterprise site, right-click the extension icon and select **Enable GIFs for GitHub on this domain**. Allow access when prompted, then refresh the page.

## Contributing

[Build locally](CONTRIBUTING.md) · [Report a bug](https://github.com/N1ck/gifs-for-github/issues/new) · [Why I built this][blog]

[chrome]: https://chromewebstore.google.com/detail/gifs-for-github/dkgjnpbipbdaoaadbdhpiokaemhlphep
[firefox]: https://addons.mozilla.org/en-US/firefox/addon/gifs-for-github/
[blog]: https://medium.com/we-build-lightspeed/helping-engineers-gif-their-best-life-challenges-faced-when-building-the-gifs-for-github-f0cac9dd8fa5
