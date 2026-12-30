import debounce from 'debounce-fn';
import Masonry from 'masonry-layout';
import { insert } from 'text-field-edit';
import LoadingIndicator from '../components/loading-indicator.js';
import { isCommentField, isMarkdownField } from './comment-field.js';
import { formatGif } from './format-gif.js';
import { getSettings } from './settings.js';

const SLASH_GIF_RE = /(?:^|\n)(\/gif(?:[ \t]([^\n]*))?)$/;
const BANG_GIF_RE = /(?:^|\n)(!(?![![=\s])([^\n]*))$/;
const DIALOG_SELECTOR = 'dialog, [role="dialog"], [aria-modal="true"]';

let shortcut;
let awaitingSearch = false;
let searchHint;
let popup;
let activeElement;
let activeMatch;
let provider;
let masonryInstance;
let loadGeneration = 0;

function createPopup() {
  const element = (
    <div class="ghg-slash-popup" tabindex="-1">
      <button type="button" class="ghg-bang-confirm">
        <span />
        <kbd />
      </button>
      <div class="ghg-slash-popup-header">
        <span class="ghg-slash-popup-title">Trending GIFs</span>
      </div>
      <div class="ghg-slash-popup-results" />
    </div>
  );
  element.querySelector('.ghg-bang-confirm').addEventListener('click', confirmSearch);
  return element;
}

function getPopup() {
  popup ??= createPopup();
  // Dialogs pull focus back from anything outside them, so the popup has to live inside.
  const container = activeElement?.closest(DIALOG_SELECTOR) ?? document.body;
  for (const element of [popup, searchHint]) {
    if (element && element.parentElement !== container) {
      container.append(element);
    }
  }

  return popup;
}

function positionPopup(element) {
  const popupElement = getPopup();
  const rect = element.getBoundingClientRect();
  const gap = 8;
  const viewportHeight = globalThis.innerHeight;
  const viewportWidth = globalThis.innerWidth;
  const spaceAbove = Math.max(0, rect.top - gap * 2);
  const spaceBelow = Math.max(0, viewportHeight - rect.bottom - gap * 2);
  const availableHeight = Math.max(spaceAbove, spaceBelow);
  const height = awaitingSearch ?
    44 :
      Math.min(
        360,
        Math.max(0, viewportHeight - gap * 2),
        availableHeight >= 160 ? availableHeight : 360,
      );
  const width = Math.max(0, Math.min(rect.width, 480, viewportWidth - gap * 2));
  const top = spaceAbove >= height ? rect.top - height - gap : rect.bottom + gap;

  const popupLeft = Math.max(gap, Math.min(rect.left, viewportWidth - width - gap));
  const popupTop = Math.max(gap, Math.min(top, viewportHeight - height - gap));

  popupElement.style.left = `${popupLeft}px`;
  popupElement.style.width = `${width}px`;
  popupElement.style.height = `${height}px`;
  popupElement.style.top = `${popupTop}px`;

  // A transformed dialog offsets fixed children from the viewport.
  if (popupElement.parentElement !== document.body && popupElement.style.display !== 'none') {
    const actual = popupElement.getBoundingClientRect();
    popupElement.style.left = `${popupLeft * 2 - actual.left}px`;
    popupElement.style.top = `${popupTop * 2 - actual.top}px`;
  }
}

function destroyMasonry() {
  if (masonryInstance) {
    try {
      masonryInstance.destroy();
    } catch {
      // non-critical
    }

    masonryInstance = undefined;
  }
}

async function loadGifs(query, generation) {
  const container = getPopup().querySelector('.ghg-slash-popup-results');
  destroyMasonry();
  container.innerHTML = '';
  container.append(LoadingIndicator.cloneNode(true));

  try {
    const gifs = await (query ?
        provider.search(query) :
        provider.getTrending());

    if (generation !== loadGeneration) {
      return;
    }

    container.innerHTML = '';

    if (gifs && gifs.length > 0) {
      renderGifs(container, gifs);
    } else {
      container.append(
        <div class="ghg-no-results-found">No GIFs found.</div>,
      );
    }
  } catch {
    if (generation !== loadGeneration) {
      return;
    }

    container.innerHTML =
      '<div class="ghg-no-results-found">Error loading GIFs.</div>';
  }
}

function renderGifs(container, gifs) {
  const MAX_WIDTH = 145;

  for (const gif of gifs) {
    const { previewUrl, previewWidth, previewHeight, fullSizeUrl } =
      provider.getGifUrls(gif);
    const height = Math.floor((previewHeight * MAX_WIDTH) / previewWidth);
    const hsl = `hsl(${360 * Math.random()}, ${
      25 + 70 * Math.random()
    }%, ${85 + 10 * Math.random()}%)`;

    const element = (
      <div style={{ width: `${MAX_WIDTH}px` }}>
        <img
          src={previewUrl}
          height={height}
          style={{ 'background-color': hsl }}
          class="ghg-gif-selection"
          data-full-size-url={fullSizeUrl}
          tabindex="0"
          role="button"
          aria-label="Select GIF"
        />
      </div>
    );

    const img = element.querySelector('img');
    img.addEventListener('click', () => {
      handleGifSelect(fullSizeUrl);
    });

    img.addEventListener('keydown', (event) => {
      if (!event.isComposing && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
        handleGifSelect(fullSizeUrl);
      }
    });

    container.append(element);
  }

  setTimeout(() => {
    try {
      destroyMasonry();
      masonryInstance = new Masonry(container, {
        itemSelector: '.ghg-slash-popup-results div',
        columnWidth: MAX_WIDTH,
        gutter: 10,
        transitionDuration: '0.2s',
      });
    } catch {
      // non-critical
    }
  }, 10);
}

async function handleGifSelect(gifUrl) {
  const capturedElement = activeElement;
  const capturedMatch = activeMatch;

  if (!capturedElement || !capturedMatch) {
    return;
  }

  const { start, end, query } = capturedMatch;
  const { useCollapsibleGifs: useCollapsible, gifWidth } = await getSettings();

  if (activeElement !== capturedElement || activeMatch !== capturedMatch) {
    return;
  }

  const replacement = formatGif({
    url: gifUrl,
    width: gifWidth,
    collapsible: useCollapsible,
    summary: query,
  });

  capturedElement.focus();

  if (capturedElement.tagName === 'TEXTAREA') {
    capturedElement.setSelectionRange(start, end);
    insert(capturedElement, replacement);
  } else if (capturedMatch.node) {
    const sel = globalThis.getSelection();
    const range = document.createRange();
    range.setStart(capturedMatch.node, start);
    range.setEnd(capturedMatch.node, end);
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('insertText', false, replacement);
  }

  hide();
}

const debouncedLoadGifs = debounce(
  (query) => {
    const title = getPopup().querySelector('.ghg-slash-popup-title');
    title.textContent = query ? `Search: ${query}` : 'Trending GIFs';
    loadGeneration++;
    loadGifs(query, loadGeneration);
  },
  { wait: 400 },
);

function confirmSearch(event) {
  if (!event.isTrusted || !awaitingSearch) {
    return;
  }

  if (!activeElement.isConnected) {
    hide();
    return;
  }

  activeElement.focus({ preventScroll: true });
  show(activeElement, activeMatch.query);
}

function offerSearch(element, query) {
  // A leading ! can also be code. Keep the line local until the user asks to search.
  const panel = getPopup();
  awaitingSearch = true;
  loadGeneration++;
  destroyMasonry();
  panel.style.display = 'flex';
  positionPopup(element);
  panel.querySelector('.ghg-slash-popup-header').hidden = true;
  const results = panel.querySelector('.ghg-slash-popup-results');
  results.replaceChildren();
  results.hidden = true;
  const button = panel.querySelector('.ghg-bang-confirm');
  button.hidden = false;
  button.querySelector('span').textContent = query ? `Search GIFs for “${query}”` : 'Show trending GIFs';
  button.querySelector('kbd').textContent = activeMatch.atEnd ? '↓ Enter' : 'Tab Enter';
  const hint = `Press ${activeMatch.atEnd ? 'Down' : 'Tab'} then Enter to search for GIFs.`;
  if (searchHint.textContent !== hint) {
    searchHint.textContent = hint;
  }
  addScrollListeners();
}

function show(element, query) {
  awaitingSearch = false;
  if (searchHint) {
    searchHint.textContent = '';
  }
  const popupElement = getPopup();
  popupElement.style.display = 'flex';
  positionPopup(element);
  popupElement.querySelector('.ghg-bang-confirm').hidden = true;
  popupElement.querySelector('.ghg-slash-popup-header').hidden = false;
  popupElement.querySelector('.ghg-slash-popup-results').hidden = false;

  const title = popupElement.querySelector('.ghg-slash-popup-title');
  title.textContent = query ? `Search: ${query}` : 'Trending GIFs';

  loadGeneration++;
  loadGifs(query, loadGeneration);
  addScrollListeners();
}

function hide() {
  awaitingSearch = false;
  if (searchHint) {
    searchHint.textContent = '';
  }
  debouncedLoadGifs.cancel();
  loadGeneration++;

  if (popup) {
    popup.style.display = 'none';
  }

  destroyMasonry();
  removeScrollListeners();
  activeElement = undefined;
  activeMatch = undefined;
}

function isVisible() {
  return popup && popup.style.display !== 'none';
}

function handleScrollReposition() {
  if (!isVisible() || !activeElement) {
    return;
  }

  const rect = activeElement.getBoundingClientRect();

  if (rect.bottom < 0 || rect.top > globalThis.innerHeight) {
    hide();
    return;
  }

  positionPopup(activeElement);
}

function addScrollListeners() {
  globalThis.addEventListener('scroll', handleScrollReposition, true);
  globalThis.addEventListener('resize', handleScrollReposition);
}

function removeScrollListeners() {
  globalThis.removeEventListener('scroll', handleScrollReposition, true);
  globalThis.removeEventListener('resize', handleScrollReposition);
}

function inCodeFence(text) {
  let opening;
  for (const line of text.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (!marker) {
      continue;
    }
    const rest = line.trimStart().slice(marker.length);
    if (opening) {
      if (marker.startsWith(opening) && !rest.trim()) {
        opening = undefined;
      }
    } else if (marker[0] === '~' || !rest.includes('`')) {
      opening = marker;
    }
  }
  return Boolean(opening);
}

function matchShortcut(text) {
  if (shortcut === 'slash') {
    return text.match(SLASH_GIF_RE);
  }
  if (shortcut !== 'bang') {
    return;
  }
  const match = text.match(BANG_GIF_RE);
  if (match && !inCodeFence(text)) {
    return match;
  }
}

function atEndOfEditor(element, node, offset) {
  // Empty blocks and line breaks after the caret still need the Down arrow.
  for (let current = node; current !== element; current = current.parentNode) {
    if (current.nextSibling) {
      return false;
    }
  }
  return offset === node.length;
}

function detectShortcut(element) {
  if (element.tagName === 'TEXTAREA') {
    const value = element.value;
    const cursor = element.selectionStart;
    const textUpToCursor = value.slice(0, cursor);
    const match = matchShortcut(textUpToCursor);
    if (!match) {
      return;
    }

    const fullMatch = match[1];
    const query = (match[2] || '').trim();
    return { start: cursor - fullMatch.length, end: cursor, query, atEnd: cursor === value.length };
  }

  // contenteditable
  const sel = globalThis.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) {
    return;
  }

  const range = sel.getRangeAt(0);
  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE || !element.contains(node)) {
    return;
  }

  const text = node.textContent;
  const offset = range.startOffset;
  let prefix = text.slice(0, offset);
  let atEnd = false;
  if (shortcut === 'bang') {
    if (!BANG_GIF_RE.test(prefix) || node.parentElement.closest('code, pre')) {
      return;
    }
    // Inline formatting can split a single line across multiple text nodes.
    const before = range.cloneRange();
    before.setStart(element, 0);
    const content = before.cloneContents();
    for (const block of content.querySelectorAll('br, div, p, li')) {
      block.before('\n');
    }
    prefix = content.textContent;
    atEnd = atEndOfEditor(element, node, offset);
  }
  const match = matchShortcut(prefix);
  if (!match) {
    return;
  }

  const fullMatch = match[1];
  // Insertion replaces text in one node. A match starting in an earlier node has no valid offset here.
  if (fullMatch.length > offset) {
    return;
  }
  const query = (match[2] || '').trim();
  return { start: offset - fullMatch.length, end: offset, query, node, atEnd };
}

function handleInput(event) {
  const element = event.target;

  const isTextarea = element.tagName === 'TEXTAREA';
  const isEditable =
    element.getAttribute('role') === 'textbox' || element.isContentEditable;

  if (!isTextarea && !isEditable) {
    return;
  }

  if (shortcut === 'bang' ? !isMarkdownField(element) : !isCommentField(element)) {
    return;
  }

  const match = detectShortcut(element);
  if (match && shortcut === 'bang') {
    activeElement = element;
    activeMatch = match;
    offerSearch(element, match.query);
    return;
  }

  if (match) {
    if (activeElement !== element) {
      debouncedLoadGifs.cancel();
      activeElement = element;
      activeMatch = match;
      show(element, match.query);
    } else if (!activeMatch || activeMatch.query !== match.query) {
      activeMatch = match;
      debouncedLoadGifs(match.query);
    } else {
      activeMatch = match;
    }
  } else if (activeElement === element) {
    hide();
  }
}

function isWithinSession(target) {
  return activeElement?.contains(target) || popup?.contains(target);
}

function handleFocus(event) {
  if (isVisible() && !isWithinSession(event.target)) {
    hide();
  }
}

function dismissMovedPrompt() {
  if (!awaitingSearch || document.activeElement !== activeElement) {
    return;
  }
  const { node, end } = activeMatch;
  const selection = globalThis.getSelection();
  const atPrompt = node ?
    selection.isCollapsed && selection.anchorNode === node && selection.anchorOffset === end :
    activeElement.selectionStart === end && activeElement.selectionEnd === end;
  if (!atPrompt) {
    hide();
  }
}

function handleKeydown(event) {
  // A key can arrive before the browser delivers selectionchange.
  dismissMovedPrompt();
  if (!isVisible() || event.isComposing) {
    return;
  }

  if (!isWithinSession(event.target)) {
    hide();
    return;
  }

  if (event.key === 'Escape') {
    const editor = activeElement;
    const restoreFocus = popup.contains(event.target);
    hide();
    if (restoreFocus) {
      editor.focus({ preventScroll: true });
    }

    event.preventDefault();
    event.stopPropagation();
    return;
  }

  if (awaitingSearch) {
    if (popup.contains(event.target)) {
      if (event.key === 'ArrowUp' || (event.key === 'Tab' && event.shiftKey)) {
        event.preventDefault();
        event.stopPropagation();
        activeElement.focus({ preventScroll: true });
      } else if (event.key === 'Tab') {
        // The popup lives at the end of the page or dialog. Resume the editor's normal tab order.
        activeElement.focus({ preventScroll: true });
        hide();
      }
      return;
    }
    const focusKey = activeMatch.atEnd ? 'ArrowDown' : 'Tab';
    if (event.key === focusKey && !event.repeat && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      event.stopPropagation();
      popup.querySelector('.ghg-bang-confirm').focus({ preventScroll: true });
    } else if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') {
      hide();
    }
    return;
  }

  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
    return;
  }

  const items = [...popup.querySelectorAll('.ghg-gif-selection')];
  if (items.length === 0) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  const currentIndex = items.indexOf(document.activeElement);
  const direction = event.key === 'ArrowDown' ? 1 : -1;
  const nextIndex = Math.max(0, Math.min(currentIndex + direction, items.length - 1));
  items[nextIndex].focus({ preventScroll: true });
  items[nextIndex].scrollIntoView({ block: 'nearest' });
}

function handleClickOutside(event) {
  if (isVisible() && popup && !popup.contains(event.target)) {
    hide();
  }
}

export function configureShortcut(gifProvider, mode) {
  if (shortcut === mode && provider === gifProvider) {
    return;
  }

  hide();
  provider = gifProvider;
  shortcut = mode;
  if (mode === 'bang') {
    searchHint ??= <span class="ghg-search-hint" role="status" />;
    document.body.append(searchHint);
    document.addEventListener('selectionchange', dismissMovedPrompt, true);
  } else {
    document.removeEventListener('selectionchange', dismissMovedPrompt, true);
    searchHint?.remove();
    searchHint = undefined;
  }
  const listen = mode === 'off' ? 'removeEventListener' : 'addEventListener';
  document[listen]('input', handleInput, true);
  document[listen]('keydown', handleKeydown, true);
  document[listen]('focusin', handleFocus, true);
  document[listen]('mousedown', handleClickOutside, true);
  document[listen]('turbo:render', hide);
}
