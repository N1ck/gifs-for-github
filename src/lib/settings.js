import browser from 'webextension-polyfill';

const defaults = {
  useCollapsibleGifs: false,
  giphyApiKey: '',
  enableSlashCommand: false,
  inlineSearch: '',
  gifProvider: '',
  gifWidth: '',
};

function resolveSettings(stored) {
  // Older installs used a checkbox for /gif and selected GIPHY whenever a key was set.
  const inlineSearch = stored.inlineSearch || (stored.enableSlashCommand ? 'slash' : 'off');
  const gifProvider = stored.gifProvider || (stored.giphyApiKey ? 'GIPHY' : 'KLIPY');
  return { ...stored, inlineSearch, gifProvider };
}

export async function getSettings() {
  return resolveSettings(await browser.storage.sync.get(defaults));
}

export async function watchSettings(apply) {
  const stored = await browser.storage.sync.get(defaults);
  apply(resolveSettings(stored));

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') {
      return;
    }

    const keys = Object.keys(changes).filter(key => Object.hasOwn(defaults, key));
    if (keys.length > 0) {
      for (const key of keys) {
        stored[key] = changes[key].newValue ?? defaults[key];
      }
      apply(resolveSettings(stored), changes);
    }
  });
}

export function usesGiphy(settings) {
  return settings.gifProvider === 'GIPHY' && Boolean(settings.giphyApiKey);
}
