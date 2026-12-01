// A row of an ordered settings list that opens its editor (UI-CONVENTIONS §5). A click anywhere on it opens it, at
// every width. On a phone the row is the only way in (no pencil; the chevron is decoration), so there it is itself the
// button — focusable, named "Edit …", Enter / Space. On a desktop the pencil is the keyboard's way in, so the row isn't a
// second tab stop (and never a button wrapped round the handle and pencil buttons).

export function openRowProps(name: string, open: (() => void) | undefined, mobile: boolean) {
  if (!open) return {};
  if (!mobile) return { onClick: open };
  return {
    onClick: open,
    role: 'button',
    tabIndex: 0,
    'aria-label': `Edit ${name}`,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    },
  };
}
