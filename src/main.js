import debounce from 'debounce-fn';
import Masonry from 'masonry-layout';
import select from 'select-dom';
import { insert } from 'text-field-edit';
import GifToolbarItem from './components/gif-toolbar-item.js';
import LoadingIndicator from './components/loading-indicator.js';
import { bindPickerSettings, updatePickerSettings } from './components/picker-settings.js';
import { isCommentField } from './lib/comment-field.js';
import { formatGif } from './lib/format-gif.js';
import { InvalidApiKeyError } from './lib/gif-provider.js';
import Giphy from './lib/giphy.js';
import Klipy from './lib/klipy.js';
import observe from './lib/selector-observer.js';
import { getSettings, usesGiphy, watchSettings } from './lib/settings.js';
import { configureShortcut } from './lib/slash-command.js';
import './style.css';

// Global declaration for the webpack-injected DEBUG constant
/* global DEBUG */

let gifProvider = new Klipy();
const resetPicker = new WeakMap();

/** Textareas and React comment fields across old and new GitHub UIs. */
const TEXTAREA_SELECTORS = [
  '.js-comment-field',
  'textarea[aria-labelledby="comment-composer-heading"]',
  '[name="issue[body]"]',
  '[name="pull_request[body]"]',
  '[name="comment[body]"]',
  '[name="discussion[body]"]',
  'textarea',
  '[role="textbox"]',
].join(', ');

/** Outer markdown editor wrapper when the matched node is the inner Formatting tools bar. */
const MARKDOWN_TOOLBAR_SELECTOR = [
  '[class^="Toolbar-module__toolbar"]',
  '[class*=" Toolbar-module__toolbar"]',
].join(', ');

const TOOLBAR_SELECTOR = `:is(
  [data-target="action-bar.itemContainer"],
  [aria-label="Formatting tools"],
  markdown-toolbar
):not(.ghg-has-gif-button)`;

function isCommentTextarea(element) {
  return isCommentField(element) || Boolean(element.closest('#review-changes-modal'));
}

function findCommentContainer(toolbar) {
  let current = toolbar.parentElement;
  while (current && current !== document.body) {
    const field = current.querySelector(TEXTAREA_SELECTORS);
    if (field && isCommentTextarea(field)) {
      return current;
    }
    current = current.parentElement;
  }
}

function getToolbarAppendTarget(toolbar) {
  if (toolbar.getAttribute('aria-label') === 'Formatting tools') {
    return toolbar.closest('[data-component="ActionBar"]')?.parentElement ??
      toolbar.closest(MARKDOWN_TOOLBAR_SELECTOR) ?? toolbar;
  }

  return toolbar;
}

function updateProviderLabel(input) {
  const isKlipy = gifProvider instanceof Klipy;
  input.placeholder = isKlipy ? 'Search KLIPY' : 'Search for a GIF…';
  input.setAttribute('aria-label', isKlipy ? 'Search KLIPY' : 'Search for a GIF');
}

function applySettings(settings, changes) {
  updatePickerSettings(settings, changes);
  const apiKey = usesGiphy(settings) ? settings.giphyApiKey : undefined;
  if (gifProvider.apiKey !== apiKey) {
    gifProvider = apiKey ? new Giphy(apiKey) : new Klipy();
    resetGifModals();
  }

  configureShortcut(gifProvider, settings.inlineSearch);
}

// Debug mode is controlled by the DEBUG environment variable
// Set with DEBUG=true npm run build

function debugLog(...messages) {
  if (typeof DEBUG !== 'undefined' && DEBUG) {
    console.log('🎨 [GIFs for GitHub]:', ...messages);
  }
}

function resetGifModals() {
  for (const button of select.all('.ghg-trigger')) {
    resetPicker.get(button)?.();
  }
}

function bindPicker(button) {
  const input = button.querySelector('.ghg-search-input');
  const results = button.querySelector('.ghg-gif-results');
  let generation = 0;
  let page = 0;
  let hasMore = false;
  let layout;
  let loading = false;
  let provider = gifProvider;

  function clearResults() {
    generation++;
    loading = false;
    page = 0;
    hasMore = false;
    layout?.destroy();
    layout = undefined;
    results.replaceChildren();
  }

  async function load(nextPage) {
    if (!button.isConnected || provider !== gifProvider) {
      return;
    }
    const request = ++generation;
    const query = input.value;
    loading = true;
    hasMore = false;
    if (nextPage === 1) {
      results.replaceChildren(LoadingIndicator.cloneNode(true));
    }

    try {
      const gifs = await (query ?
          provider.search(query, nextPage) :
          provider.getTrending(nextPage));

      if (request !== generation || provider !== gifProvider || !button.isConnected) {
        return;
      }

      if (nextPage === 1) {
        results.replaceChildren();
      }
      if (!gifs?.length) {
        if (nextPage === 1) {
          showError(results, 'No GIFs found.');
        }
        return;
      }

      const items = gifs.map(gif => getFormattedGif(gif));
      results.append(...items);
      if (layout) {
        layout.appended(items);
      } else {
        layout = new Masonry(results, {
          itemSelector: '.ghg-gif-results div',
          columnWidth: 145,
          gutter: 10,
          transitionDuration: '0.2s',
        });
      }
      page = nextPage;
      hasMore = true;
    } catch (error) {
      if (request !== generation || provider !== gifProvider || !button.isConnected) {
        return;
      }
      if (nextPage > 1) {
        hasMore = true;
        return;
      }

      results.replaceChildren();
      showError(results, error instanceof InvalidApiKeyError ?
        'Your GIPHY API key appears to be invalid. Check the extension settings.' :
        'Something went wrong. Please try again.');
    } finally {
      if (request === generation) {
        loading = false;
      }
    }
  }

  const search = debounce(() => load(1), { wait: 400 });
  const loadMore = debounce(() => {
    if (button.open && hasMore && results.scrollTop + results.clientHeight + 100 >= results.scrollHeight) {
      load(page + 1);
    }
  }, { wait: 250 });

  input.addEventListener('input', () => {
    clearResults();
    search();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!loading && results.querySelector('.ghg-no-results-found')) {
        load(1);
      }
    }
  });
  results.addEventListener('scroll', loadMore);
  results.addEventListener('click', (event) => {
    if (event.target.matches('.ghg-gif-selection')) {
      selectGif(event);
    }
  });
  button.addEventListener('toggle', () => {
    if (!button.open) {
      return;
    }
    if (provider !== gifProvider) {
      resetPicker.get(button)();
    } else if (layout) {
      layout.layout();
    } else if (!loading) {
      search.cancel();
      load(1);
    }
  });

  updateProviderLabel(input);
  resetPicker.set(button, () => {
    search.cancel();
    loadMore.cancel();
    provider = gifProvider;
    clearResults();
    input.value = '';
    updateProviderLabel(input);
    if (button.open) {
      load(1);
    }
  });
}

/**
 * Adds the GIF button to markdown toolbars.
 */
function addToolbarButton(toolbar) {
  // React editors pair the visible formatting tools with a hidden markdown-toolbar.
  if (!toolbar || toolbar.style.display === 'none') {
    return;
  }

  const appendTarget = getToolbarAppendTarget(toolbar);

  if (appendTarget.querySelector('.ghg-trigger')) {
    toolbar.classList.add('ghg-has-gif-button');
    return;
  }

  // Legacy item containers nested inside the modern ActionBar are not separate toolbars
  if (toolbar.matches('[data-target="action-bar.itemContainer"]') &&
    toolbar.closest('[aria-label="Formatting tools"]')) {
    return;
  }

  // Check if the toolbar is inside a table row (e.g., in diff views)
  const tableRow = toolbar.closest('tr');
  if (tableRow) {
    debugLog('Found toolbar inside table row, adding class');
    tableRow.classList.add('ghg-has-toolbar');
  }

  const form = findCommentContainer(toolbar);
  const textArea = form?.querySelector(TEXTAREA_SELECTORS);

  if (!form || !textArea || !isCommentTextarea(textArea)) {
    return;
  }

  if (form.querySelector('.ghg-trigger')) {
    return;
  }

  // Create the GIF button
  const button = GifToolbarItem.cloneNode(true);

  bindPicker(button);
  bindPickerSettings(button);

  // Fix space key handling in the input field
  button.addEventListener(
    'keydown',
    (event) => {
      if (event.code === 'Space') {
        event.stopPropagation();
      }
    },
    { capture: true },
  );

  button.setAttribute('data-targets', 'action-bar.items');
  button.classList.add('my-auto', 'flex-shrink-0');
  appendTarget.append(button);

  // Mark the toolbar and form as processed
  appendTarget.classList.add('ghg-has-gif-button');
  if (toolbar !== appendTarget) {
    toolbar.classList.add('ghg-has-gif-button');
  }
  form.classList.add('ghg-has-gif-field');

  // Handle review changes modal positioning
  const reviewChangesModal = toolbar.closest('#review-changes-modal');
  const reviewChangesList = toolbar.closest('#review-changes-modal .SelectMenu-list');

  if (reviewChangesModal) {
    reviewChangesModal.classList.add('ghg-in-review-changes-modal');

    // Adjust modal width to accommodate our button
    const trigger = select('.ghg-trigger', form);
    const triggerWidth = (trigger?.offsetWidth || 32) + 8;
    const currentWidth = reviewChangesModal.style.width;

    if (currentWidth?.includes('px')) {
      const widthValue = Number.parseInt(currentWidth.match(/\d+/)[0], 10);
      reviewChangesModal.style.width = currentWidth.replace(
        `${widthValue}px`,
        `${widthValue + triggerWidth}px`,
      );
    }
  }

  if (reviewChangesList) {
    reviewChangesList.classList.add('ghg-in-review-changes-list');
  }
}

/**
 * Initialize the extension by adding buttons to existing toolbars
 * and watching for new ones.
 */
async function init() {
  await watchSettings(applySettings);

  const existingToolbars = select.all(TOOLBAR_SELECTOR);
  debugLog('Found existing toolbars:', existingToolbars.length);

  if (existingToolbars.length === 0) {
    debugLog('No toolbars found matching selector:', TOOLBAR_SELECTOR);
  }

  for (const toolbar of existingToolbars) {
    addToolbarButton(toolbar);
  }

  observe(TOOLBAR_SELECTOR, (toolbar) => {
    debugLog('New toolbar found:', toolbar);
    addToolbarButton(toolbar);
  });
}

// Initialize when the DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

/**
 * Returns a GIF in the format required to display in the modal search results.
 */
function getFormattedGif(gif) {
  const MAX_GIF_WIDTH = 145;
  const { previewUrl, previewWidth, previewHeight, fullSizeUrl } = gifProvider.getGifUrls(gif);
  const height = Math.floor((previewHeight * MAX_GIF_WIDTH) / previewWidth);

  // Generate a random pastel colour to use as an image placeholder
  const hsl = `hsl(${360 * Math.random()}, ${25 + 70 * Math.random()}%,${
    85 + 10 * Math.random()
  }%)`;

  return (
    <div style={{ width: `${MAX_GIF_WIDTH}px` }}>
      <img
        src={previewUrl}
        height={height}
        style={{ 'background-color': hsl }}
        data-full-size-url={fullSizeUrl}
        class="ghg-gif-selection"
      />
    </div>
  );
}

function showError(resultsContainer, message) {
  resultsContainer.append(
    <div class="ghg-no-results-found">{message}</div>,
  );
}

/**
 * Insert text in the targeted textarea and focus the content
 */
function insertText(textarea, content) {
  if (!textarea) {
    console.error('No textarea provided to insertText');
    return;
  }

  textarea.focus();
  insert(textarea, content);
}

/**
 * Invoked when a GIF from the result set has been clicked.
 *
 * Closes the GIF modal and inserts the selected GIF in the textarea.
 */
async function selectGif(event) {
  const form = event.target.closest('.ghg-has-gif-field');
  const trigger = select('.ghg-trigger', form);
  const gifUrl = event.target.dataset.fullSizeUrl;
  debugLog(`Inserting GIF: ${gifUrl}`);

  const textArea = form.querySelector(TEXTAREA_SELECTORS);

  if (!textArea) {
    console.error('Could not find textarea in form:', form);
    return;
  }

  // Close the modal
  trigger.removeAttribute('open');

  // Get the search query if available
  const searchInput = select('.ghg-search-input', form);
  const searchQuery = searchInput ? searchInput.value : '';

  const { useCollapsibleGifs, gifWidth } = await getSettings();
  const gifSnippet = formatGif({
    url: gifUrl,
    width: gifWidth,
    collapsible: useCollapsibleGifs,
    summary: searchQuery,
  });

  insertText(textArea, gifSnippet);
}

document.addEventListener('turbo:render', resetGifModals);
