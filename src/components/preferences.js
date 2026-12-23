import browser from 'webextension-polyfill';

const examples = {
  off: 'Use the GIF button in the comment toolbar.',
  slash: 'Type /gif cats at the start of a line to search for cats.',
  bang: 'Type !cats at the start of a line. Press ↓ then Enter at the end of your draft, or Tab then Enter elsewhere.',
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
      <p id="example" aria-live="polite">{examples.off}</p>
    </section>,
  );

  const width = root.querySelector('#gif-width');
  const collapse = root.querySelector('#collapsible');
  const shortcuts = root.querySelectorAll('[name="shortcut"]');
  const status = root.querySelector('#status');
  const pendingSaves = new Set();
  let statusTimer;
  let saved;
  let saveFailed = false;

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
    if (pendingSaves.size === 0) {
      saveFailed = false;
    }
    let write;
    try {
      write = browser.storage.sync.set(values);
      pendingSaves.add(write);
      await write;
    } catch {
      saveFailed = true;
      if (saved) {
        render(saved);
      }
    } finally {
      pendingSaves.delete(write);
    }
    clearTimeout(statusTimer);
    status.classList.toggle('error', saveFailed);
    if (saveFailed) {
      status.textContent = 'Could not save settings. Please try again.';
    } else if (pendingSaves.size === 0) {
      status.textContent = 'Saved';
      statusTimer = setTimeout(() => {
        status.textContent = '';
      }, 1500);
    }
  }

  async function finishSaving() {
    await Promise.allSettled(pendingSaves);
    if (pendingSaves.size > 0) {
      return false;
    }
    const success = !saveFailed;
    saveFailed = false;
    return success;
  }

  width.addEventListener('input', () => {
    width.value = width.value.replaceAll(/\D/g, '');
  });
  saveOnCommit(width, (value) => {
    width.value = value.replace(/^0+/, '');
    save({ gifWidth: width.value });
  });
  collapse.addEventListener('change', () => save({ useCollapsibleGifs: collapse.checked }));
  for (const input of shortcuts) {
    input.addEventListener('change', () => save({ inlineSearch: input.value }));
  }
  return { render, save, finishSaving };
}
