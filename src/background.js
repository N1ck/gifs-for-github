import addPermissionToggle from 'webext-permission-toggle';
import browser from 'webextension-polyfill';
import { getSettings } from './lib/settings.js';
// Required: automatically injects content scripts into domains granted via webext-permission-toggle
import 'webext-dynamic-content-scripts';

const isManifestV2 = browser.runtime.getManifest().manifest_version === 2;

// Initialize context menu
async function initContextMenu() {
  const settings = await getSettings();

  browser.contextMenus.create({
    id: 'toggle-collapsible-gifs',
    title: 'Use collapsible GIFs',
    type: 'checkbox',
    checked: settings.useCollapsibleGifs,
    contexts: isManifestV2 ? ['browser_action'] : ['action'],
  });
}

// Handle context menu clicks
browser.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId === 'toggle-collapsible-gifs') {
    await browser.storage.sync.set({ useCollapsibleGifs: info.checked });
  }
});

addPermissionToggle();

if (isManifestV2) {
  initContextMenu();
} else {
  // Chrome keeps menu items across service worker restarts.
  browser.runtime.onInstalled.addListener(initContextMenu);
}

const action = isManifestV2 ? browser.browserAction : browser.action;
action.onClicked.addListener(() => browser.runtime.openOptionsPage());
browser.runtime.onMessage.addListener((message) => {
  if (message?.type === 'openGifSettings') {
    return browser.runtime.openOptionsPage();
  }
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.useCollapsibleGifs) {
    browser.contextMenus.update('toggle-collapsible-gifs', {
      checked: Boolean(changes.useCollapsibleGifs.newValue),
    });
  }
});
