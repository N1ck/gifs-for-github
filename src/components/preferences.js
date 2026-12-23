import browser from 'webextension-polyfill';

const examples = {
  off: 'Use the GIF button in the comment toolbar.',
  slash: 'Type /gif cats at the start of a line to search for cats.',
  bang: 'Type !cats on the last line, then press ↓ and Enter to search.',
};

export function saveOnCommit(input, commit) {
  let edited = false;
  function submit() {
    if (edited) {
      edited = false;
      commit(input.value);
    }
  }

  input.addEventListener('input', () => {
    edited = true;
  });
  // After Enter, clearing the field can restore its original value without firing change.
  input.addEventListener('blur', submit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      submit();
    }
  });
}

export function bindPreferences(root, renderAdvanced) {
  root.querySelector('#preferences').append(
    <section aria-labelledby="appearance">
      <h2 id="appearance">GIF appearance</h2>
      <div class="row">
        <div>
          <label for="gif-width">Width</label>
          <p id="width-hint">Leave blank for the original size.</p>
        </div>
        <div class="width">
          <input id="gif-width" type="text" inputmode="numeric" maxlength="4" placeholder="Original" aria-describedby="width-hint unit" autocomplete="off" />
          <span id="unit">px</span>
        </div>
      </div>
      <div class="row">
        <div>
          <label for="collapsible">Collapsible GIFs</label>
          <p id="collapse-hint">Let readers hide the GIF in your comment.</p>
        </div>
        <input type="checkbox" role="switch" id="collapsible" aria-describedby="collapse-hint" />
      </div>
    </section>,
    <section aria-labelledby="inline">
      <h2 id="inline">Inline search</h2>
      <div class="modes" role="radiogroup" aria-labelledby="inline" aria-describedby="example">
        <label>
          <input type="radio" name="shortcut" value="off" checked />
          <span>Off</span>
        </label>
        <label>
          <input type="radio" name="shortcut" value="slash" />
          <span><code>/gif</code></span>
        </label>
        <label>
          <input type="radio" name="shortcut" value="bang" />
          <span><code>!</code></span>
        </label>
      </div>
      <p id="example" aria-live="polite">Use the GIF button in the comment toolbar.</p>
    </section>,
  );

  const width = root.querySelector('#gif-width');
  const collapse = root.querySelector('#collapsible');
  const shortcuts = root.querySelectorAll('[name="shortcut"]');
  const status = root.querySelector('#status');
  let statusTimer;
  let saved;

  function render(settings, changes) {
    saved = settings;
    if (!changes || changes.gifWidth) {
      width.value = settings.gifWidth;
    }
    if (!changes || changes.useCollapsibleGifs) {
      collapse.checked = settings.useCollapsibleGifs;
    }
    if (!changes || changes.enableSlashCommand || changes.inlineSearch) {
      for (const input of shortcuts) {
        input.checked = input.value === settings.inlineSearch;
      }
      root.querySelector('#example').textContent = examples[settings.inlineSearch];
    }
    if (!changes || changes.giphyApiKey || changes.gifProvider) {
      root.querySelector('#current-provider').textContent = settings.currentProvider;
      renderAdvanced?.(settings, changes);
    }
  }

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
      if (saved) {
        render(saved);
      }
    }
  }

  width.addEventListener('input', () => {
    width.value = width.value.replaceAll(/\D/g, '').replace(/^0+/, '');
  });
  saveOnCommit(width, gifWidth => save({ gifWidth }));
  collapse.addEventListener('change', () => save({ useCollapsibleGifs: collapse.checked }));
  for (const input of shortcuts) {
    input.addEventListener('change', () => save({ inlineSearch: input.value }));
  }
  return { render, save };
}
