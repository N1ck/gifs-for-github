import browser from 'webextension-polyfill';
import { usesGiphy } from '../lib/settings.js';
import styles from '../options.css?inline';
import { bindPreferences } from './preferences.js';

let preferences;
const renderers = new WeakMap();

export function updatePickerSettings(settings, changes) {
  const { gifWidth, useCollapsibleGifs, inlineSearch } = settings;
  preferences = {
    gifWidth,
    useCollapsibleGifs,
    inlineSearch,
    currentProvider: usesGiphy(settings) ? 'GIPHY' : 'KLIPY',
  };
  for (const panel of document.querySelectorAll('.ghg-settings-panel')) {
    renderers.get(panel)?.(preferences, changes);
  }
}

export function bindPickerSettings(button) {
  const modal = button.querySelector('.ghg-modal');
  const cog = button.querySelector('.ghg-settings');
  const header = button.querySelector('.ghg-picker-header');
  const search = button.querySelector('tab-list');
  const input = button.querySelector('.ghg-search-input');
  let panel;

  function close() {
    if (!panel) {
      return;
    }
    panel.shadowRoot.activeElement?.blur();
    panel.remove();
    panel = undefined;
    header.inert = false;
    search.inert = false;
    modal.setAttribute('role', 'menu');
    modal.removeAttribute('aria-label');
    if (button.open) {
      input.focus({ preventScroll: true });
    }
  }

  function open(event) {
    event.stopPropagation();
    if (!event.isTrusted || panel) {
      return;
    }

    panel = <div class="ghg-settings-panel" />;
    const root = panel.attachShadow({ mode: 'open' });
    const back = (
      <button id="back" type="button" aria-label="Back to GIFs" title="Back to GIFs">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M7 2.75 1.75 8 7 13.25M2 8h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    );
    const provider = (
      <button id="provider-settings" type="button" title="Open extension settings">
        GIF provider
        <span id="current-provider" />
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M9.5 2h4.5v4.5M14 2 7 9M6 3H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    );
    root.append(
      <style>{styles}</style>,
      <header>
        {back}
        <h1>GIF settings</h1>
        <div id="status" role="status" />
      </header>,
      <div id="preferences" />,
      provider,
    );
    const { render, finishSaving } = bindPreferences(root);
    renderers.set(panel, render);
    render(preferences);

    let returning = false;
    async function returnToSearch() {
      if (returning) {
        return;
      }
      returning = true;
      // Moving focus commits any width edit before we wait for storage.
      back.focus({ preventScroll: true });
      const success = await finishSaving();
      returning = false;
      if (success && panel === root.host && root.activeElement === back) {
        close();
      }
    }

    back.addEventListener('click', returnToSearch);
    provider.addEventListener('click', (event) => {
      if (event.isTrusted) {
        browser.runtime.sendMessage({ type: 'openGifSettings' });
      }
    });
    root.addEventListener('click', event => event.stopPropagation());
    root.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        returnToSearch();
      }
    });
    header.inert = true;
    search.inert = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-label', 'GIF settings');
    modal.append(panel);
    back.focus({ preventScroll: true });
  }

  cog.addEventListener('click', open);
  button.addEventListener('toggle', () => {
    if (!button.open) {
      close();
    }
  });
}
