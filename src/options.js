import { bindPreferences, saveOnCommit } from './components/preferences.js';
import { usesGiphy, watchSettings } from './lib/settings.js';

const provider = document.querySelector('#provider');
const key = document.querySelector('#giphy-api-key');
const { render, save } = bindPreferences(document, (settings, changes) => {
  if (!changes || changes.giphyApiKey) {
    key.value = settings.giphyApiKey;
  }
  provider.value = settings.gifProvider;
  document.querySelector('#credentials').hidden = provider.value !== 'GIPHY';
});

provider.addEventListener('change', () => save({ gifProvider: provider.value }));
saveOnCommit(key, value => save({ giphyApiKey: value.trim() }));
watchSettings((settings, changes) => {
  render({ ...settings, currentProvider: usesGiphy(settings) ? 'GIPHY' : 'KLIPY' }, changes);
});
