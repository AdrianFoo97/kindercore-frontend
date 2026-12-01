// The look of an ordered settings list saved item by item (UI-CONVENTIONS §5) — Task categories, Notice categories.

export const LIST_C = { text: '#0f172a', muted: '#64748b', border: '#e2e8f0', line: '#eceef2', accent: '#5a67d8', hover: '#f8fafc' };

/** The one card the rows sit in (also the loading / error / empty card). */
export const listCard: React.CSSProperties = { background: '#fff', border: `1px solid ${LIST_C.border}`, borderRadius: 12, overflow: 'hidden' };

/** A quiet text button (Retry, Reorder / Done) — 44 px on a phone. */
export const listLinkBtn = (mobile: boolean): React.CSSProperties => ({
  minHeight: mobile ? 44 : 28, padding: '0 8px', border: 'none', borderRadius: 6, background: 'none', color: LIST_C.accent,
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
});

/** A row: hover tint (class below), hairline between rows; the whole row opens the editor on a phone. */
export const listRow = (first: boolean, clickable: boolean): React.CSSProperties => ({
  display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '12px 16px', boxSizing: 'border-box',
  borderTop: first ? 'none' : `1px solid ${LIST_C.line}`, cursor: clickable ? 'pointer' : 'default',
});
export const LIST_ROW_CLASS = 'ordered-row';
export const LIST_ROW_CSS = `.${LIST_ROW_CLASS}:hover { background: ${LIST_C.hover}; }`;
