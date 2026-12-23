// We need loadingIndicator for the search results
export default (
  <details class="ActionBar-item details-reset details-overlay toolbar-item select-menu select-menu-modal-right ghg-trigger">
    <summary
      class="menu-target Button Button--iconOnly Button--invisible Button--medium"
      aria-label="Insert a GIF"
      aria-haspopup="menu"
    >
      GIF
    </summary>
    <details-menu
      class="select-menu-modal position-absolute right-0 ghg-modal"
      style={{
        zIndex: 99,
        width: '480px',
        maxHeight: '410px',
      }}
      role="menu"
    >
      <div class="select-menu-header d-flex ghg-picker-header">
        <span class="select-menu-title flex-auto">Select a GIF</span>
        <button type="button" class="ghg-settings" aria-label="GIF settings" title="GIF settings">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
            <path d="M10 2h4l.6 2.5 1.7.7 2.2-1.3 2.6 2.7-1.3 2.2.7 1.6L23 11v3l-2.5.6-.7 1.6 1.3 2.2-2.6 2.7-2.2-1.3-1.7.7L14 23h-4l-.6-2.5-1.7-.7-2.2 1.3-2.6-2.7 1.3-2.2-.7-1.6L1 14v-3l2.5-.6.7-1.6-1.3-2.2 2.6-2.7 2.2 1.3 1.7-.7Z" />
            <circle cx="12" cy="12.5" r="3.5" />
          </svg>
        </button>
      </div>
      <tab-list>
        <div class="select-menu-filters">
          <div class="select-menu-text-filter">
            <input
              type="search"
              class="form-control ghg-search-input"
              placeholder="Search for a GIF…"
              aria-label="Search for a GIF"
              autofocus=""
            />
          </div>
          <div
            class="ghg-gif-results"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          />
        </div>
      </tab-list>
    </details-menu>
  </details>
);
