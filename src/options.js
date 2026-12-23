import browser from 'webextension-polyfill';
import { usesGiphy, watchSettings } from './lib/settings.js';

const width = document.querySelector('#gif-width');
const collapse = document.querySelector('#collapsible');
const shortcuts = document.querySelectorAll('[name="shortcut"]');
const provider = document.querySelector('#provider');
const key = document.querySelector('#giphy-api-key');
const status = document.querySelector('#status');
const examples = {
  off: 'Use the GIF button in the comment toolbar.',
  slash: 'Type /gif cats at the start of a line to search for cats.',
  bang: 'Type !cats at the start of a line, then press ↓ to send your search.',
};

let statusTimer;
let savedSettings;

async function save(values) {
  try {
    await browser.storage.sync.set(values);
    clearTimeout(statusTimer);
    status.classList.remove('error');
    status.textContent = 'Saved';
    statusTimer = setTimeout(() => {
      status.textContent = '';
    }, 1500);
  } catch {
    clearTimeout(statusTimer);
    status.classList.add('error');
    status.textContent = 'Could not save settings. Please try again.';
    if (savedSettings) {
      renderSettings(savedSettings);
    }
  }
}

function renderSettings(settings, changes) {
  savedSettings = settings;
  if (!changes || changes.gifWidth) {
    width.value = settings.gifWidth;
  }
  if (!changes || changes.useCollapsibleGifs) {
    collapse.checked = settings.useCollapsibleGifs;
  }
  if (!changes || changes.enableSlashCommand || changes.inlineSearch) {
    const shortcut = settings.inlineSearch;
    for (const input of shortcuts) {
      input.checked = input.value === shortcut;
    }
    document.querySelector('#example').textContent = examples[shortcut];
  }
  if (!changes || changes.giphyApiKey) {
    key.value = settings.giphyApiKey;
  }
  if (!changes || changes.giphyApiKey || changes.gifProvider) {
    provider.value = settings.gifProvider;
    document.querySelector('#current-provider').textContent = usesGiphy(settings) ? 'GIPHY' : 'KLIPY';
    document.querySelector('#credentials').hidden = provider.value !== 'GIPHY';
  }
}

width.addEventListener('input', () => {
  width.value = width.value.replaceAll(/\D/g, '').replace(/^0+/, '');
});
width.addEventListener('change', () => save({ gifWidth: width.value }));
collapse.addEventListener('change', () => save({ useCollapsibleGifs: collapse.checked }));
for (const input of shortcuts) {
  input.addEventListener('change', () => save({ inlineSearch: input.value }));
}

provider.addEventListener('change', () => save({ gifProvider: provider.value }));
key.addEventListener('change', () => save({ giphyApiKey: key.value.trim() }));
for (const input of [key, width]) {
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      input.blur();
    }
  });
}

watchSettings(renderSettings);
