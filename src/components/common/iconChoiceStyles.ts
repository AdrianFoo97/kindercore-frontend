// What both icon pickers (IconChoices, SearchableIconChoices) share: the accent, the border, and the one stylesheet for
// their tiles and search box.

export const ICON_ACCENT = '#5a67d8';
/** The staff app's accent (`accent="violet"`, e.g. the Favourite icon on My Profile): the tile, its ring and its focus ring. */
export const ICON_ACCENT_VIOLET = '#7c3aed';
export const ICON_BORDER = '#e2e8f0';
const STYLE_ID = 'icon-choices-css';

/** One stylesheet for every tile: hover tints only where there's a pointer that hovers. */
export function ensureIconChoiceStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = `
    @media (hover: hover) { .icon-choice:not([aria-selected="true"]):hover { background: #f1f5f9; } }
    .icon-choice:focus-visible { outline: 2px solid ${ICON_ACCENT}; outline-offset: 2px; }
    .icon-choice.icon-choice--violet:focus-visible { outline-color: ${ICON_ACCENT_VIOLET}; }
    /* Doubled to outrank the app-wide input focus rules (main.tsx), which also hide a focused box's placeholder. */
    input.icon-search.icon-search:focus { outline: none !important; border-color: ${ICON_ACCENT} !important; box-shadow: 0 0 0 3px #eef2ff !important; }
    input.icon-search.icon-search::placeholder, input.icon-search.icon-search:focus::placeholder { color: #64748b !important; }
    .icon-search::-webkit-search-cancel-button { display: none; }
    .icon-text-btn:focus-visible { outline: 2px solid ${ICON_ACCENT}; outline-offset: 2px; }
  `;
  document.head.appendChild(el);
}
