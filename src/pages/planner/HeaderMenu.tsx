import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { C } from './plannerStyle.js';
import { menuTint } from './BlockMenu.js';

// Operations Planner → the menu bar under the timetable's name (File, Edit),
// like a document editor: a plain word that opens a dropdown. Items never
// change; the ones that don't apply now are disabled with the reason on hover.

const DANGER = '#b91c1c';

/** A menu-bar word ("File") and its dropdown. `children` gets `close` so an item can shut the menu. */
export function HeaderMenu({ label, children }: { label: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    // A click in a menu (opening it, an item, or clicking away to close it) never reaches the page, whose click
    // clears the block selection — otherwise Edit → Select all shown was undone at once, and opening a menu
    // dropped the selection its items act on.
    <div style={{ position: 'relative' }} onClick={e => e.stopPropagation()}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        style={{ minHeight: 28, padding: '0 8px', border: 'none', borderRadius: 6, background: open || hover ? '#eef1f6' : 'transparent', color: C.text, fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>
        {label}
      </button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 50 }} onClick={() => setOpen(false)} />
          <div role="menu" aria-label={label} style={{ position: 'absolute', left: 0, top: 'calc(100% + 4px)', zIndex: 51, width: 280, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(15,23,42,0.14)', padding: 4 }}>
            {children(() => setOpen(false))}
          </div>
        </>
      )}
    </div>
  );
}

export function MenuDivider() {
  return <div role="separator" style={{ height: 1, background: C.border, margin: '4px 0' }} />;
}

export function MenuHeading({ children }: { children: React.ReactNode }) {
  return <div style={{ padding: '6px 10px 2px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.4 }}>{children}</div>;
}

export function MenuItem({ icon, label, shortcut, checked, radio, danger, disabled, hint, onClick }: {
  icon?: IconDefinition; label: string; shortcut?: string; checked?: boolean;
  /** A one-of list (e.g. File → Open): announced as a radio item, not a checkbox. */
  radio?: boolean;
  danger?: boolean; disabled?: boolean; hint?: string; onClick: () => void;
}) {
  const [hover, setHover] = useState(false);
  return (
    <button type="button" role={checked === undefined ? 'menuitem' : radio ? 'menuitemradio' : 'menuitemcheckbox'} aria-checked={checked} aria-disabled={disabled} title={hint} onClick={disabled ? undefined : onClick}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}
      style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 32, padding: '0 10px', border: 'none', background: menuTint(hover, disabled, danger), borderRadius: 6, fontSize: 13, color: disabled ? '#94a3b8' : danger ? DANGER : C.text, cursor: 'default', fontFamily: 'inherit', textAlign: 'left' }}>
      <span style={{ width: 12, display: 'inline-flex', justifyContent: 'center', flexShrink: 0 }}>
        {checked ? <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11, color: C.primary }} /> : icon ? <FontAwesomeIcon icon={icon} style={{ fontSize: 11 }} /> : null}
      </span>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: checked ? 700 : 400 }}>{label}</span>
      {shortcut && <span style={{ fontSize: 11, color: C.muted }}>{shortcut}</span>}
    </button>
  );
}
