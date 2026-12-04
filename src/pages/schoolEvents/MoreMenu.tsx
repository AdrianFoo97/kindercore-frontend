import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEllipsisVertical } from '@fortawesome/free-solid-svg-icons';
import { ADMIN_THEME as T } from '../staffNotices/NoticeParts.js';

// The ⋯ menu of an event's actions (design spec D) — on the event page and at the end of each row of the managers' list.
// Closes on a pick, a click outside, Escape, a scroll or a resize; danger items are red, `gap` puts a line above one. Its
// clicks never reach a row it sits in. It's drawn on top of the page (a portal), so a table card that clips its overflow
// can't cut it off (user, 2026-12-03); it opens below the button, or above when there's no room below.

export interface MenuItem { icon: IconDefinition; label: string; onClick: () => void; danger?: boolean; gap?: boolean }

const MENU_WIDTH = 200;
const GAP = 6;

export default function MoreMenu({ items, label = 'More actions', size = 36 }: { items: MenuItem[]; label?: string; size?: number }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);

  // Place it against the button once it has its size: below, or above when it wouldn't fit; never off the left edge.
  useLayoutEffect(() => {
    if (!open || !button.current || !menu.current) { setAt(null); return; }
    const b = button.current.getBoundingClientRect();
    const h = menu.current.offsetHeight;
    const below = b.bottom + GAP + h <= window.innerHeight;
    setAt({ top: below ? b.bottom + GAP : Math.max(GAP, b.top - GAP - h), left: Math.max(GAP, b.right - MENU_WIDTH) });
  }, [open]);
  // Drawn at the end of the page, so focus moves into it once it's placed and visible (a hidden element refuses focus).
  useEffect(() => { if (at) menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus(); }, [at]);

  useEffect(() => {
    if (!open) return;
    const outside = (ev: PointerEvent) => {
      const t = ev.target as Node;
      if (!button.current?.contains(t) && !menu.current?.contains(t)) setOpen(false);
    };
    const escape = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    const away = () => setOpen(false);
    // Up / Down move between the items; Tab leaves the menu (it closes, focus back on its button).
    const arrows = (ev: KeyboardEvent) => {
      const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        items[(at + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      } else if (ev.key === 'Tab' && at >= 0) { ev.preventDefault(); setOpen(false); button.current?.focus(); }
    };
    document.addEventListener('keydown', arrows);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', away, true);
    window.addEventListener('resize', away);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      document.removeEventListener('keydown', arrows);
      window.removeEventListener('scroll', away, true);
      window.removeEventListener('resize', away);
    };
  }, [open]);

  return (
    <div style={{ display: 'inline-flex' }} onClick={ev => ev.stopPropagation()}>
      <button ref={button} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} style={{
        width: size, height: size, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: 8, border: `1px solid ${T.border}`, background: '#fff', color: '#334155', fontSize: 15, cursor: 'pointer',
      }}><FontAwesomeIcon icon={faEllipsisVertical} /></button>
      {open && createPortal(
        <div ref={menu} role="menu" onClick={ev => ev.stopPropagation()} style={{
          position: 'fixed', top: at?.top ?? 0, left: at?.left ?? 0, visibility: at ? 'visible' : 'hidden', width: MENU_WIDTH,
          background: '#fff', border: `1px solid ${T.border}`, borderRadius: 12, boxShadow: '0 8px 24px rgba(15,23,42,0.14)', zIndex: 1000, padding: 4,
        }}>
          {items.map(it => (
            <div key={it.label}>
              {it.gap && <div style={{ height: 1, background: T.border, margin: '4px 0' }} />}
              <button type="button" role="menuitem" onClick={() => { setOpen(false); it.onClick(); }} style={{
                display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 44, padding: '0 12px', border: 'none', borderRadius: 8,
                background: 'transparent', color: it.danger ? '#b91c1c' : '#334155', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left',
              }}><FontAwesomeIcon icon={it.icon} style={{ width: 14, color: it.danger ? '#b91c1c' : T.accent }} />{it.label}</button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
