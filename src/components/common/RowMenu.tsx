import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import ReactDOM from 'react-dom';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEllipsis, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { PHONE_POPUP_BACKDROP_CLASS, PHONE_POPUP_CLASS, PHONE_POPUP_CSS, PHONE_POPUP_MAX_HEIGHT, phonePopupBackdrop } from './phonePopup.js';

// A row's ⋯ menu (UI-CONVENTIONS §4): icon + label items, separators, a red last item for the destructive one. A disabled
// item stays in the list, greyed, and its reason is one line at the menu's foot (a phone has no tooltip) and its title.
// Escape and a click outside close it, and focus goes back to the ⋯. On a phone it's a centred pop-up list with a
// separate Cancel, 320 wide like ConfirmDialog's phone card — never an action sheet from the bottom (§5 "Phone pop-ups").

export interface RowMenuItem {
  icon: IconDefinition;
  label: string;
  onClick: () => void;
  /** Why it can't be used now — greyed, with this reason (its tooltip, and the foot line). */
  disabledReason?: string | null;
  /** The foot line's version of the reason when it holds a link (e.g. to the page where it can be done). */
  disabledNote?: ReactNode;
  /** Red (the destructive item, last). */
  danger?: boolean;
}
/** `'separator'` draws a line between groups. */
export type RowMenuEntry = RowMenuItem | 'separator';

const MENU_WIDTH = 220;
const GAP = 4;
const EDGE = 8;
const C = { text: '#334155', muted: '#64748b', faint: '#94a3b8', border: '#e2e8f0', red: '#b91c1c', hover: '#f8fafc' };
const STYLE_ID = 'row-menu-css';

/** One stylesheet for every menu on the page (a list draws hundreds); hover tints only where there's a pointer that hovers. */
function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = `@media (hover: hover) { .row-menu-item:hover { background: ${C.hover}; } .row-menu-btn:hover { background: #f1f5f9; } }`;
  document.head.appendChild(el);
}

export default function RowMenu({ label, items, title, busy = false }: {
  /** e.g. "Actions for Aisyah binti Rahman". */
  label: string;
  items: RowMenuEntry[];
  /** Phone: the line at the pop-up's top naming the row it acts on (the pop-up sits away from the row). */
  title?: string;
  /** Something picked here is still being worked out: the ⋯ takes no presses and, after a moment, spins. Say what in `label`. */
  busy?: boolean;
}) {
  const { isMobile } = useIsMobile();
  const spinning = useDelayedFlag(busy);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // Phone: only a press that starts AND ends on the backdrop closes — not a drag out of the card.
  const pressedBackdrop = useRef(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const close = (refocus = true) => { setOpen(false); setPos(null); if (refocus) btn.current?.focus(); };
  useLayoutEffect(ensureStyles, []);

  // Below the ⋯, or above it near the bottom of the screen — measured after render, so the flip uses the real height.
  useLayoutEffect(() => {
    if (!open || isMobile || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const h = menu.current?.offsetHeight ?? 0;
    const top = r.bottom + GAP + h <= window.innerHeight - EDGE ? r.bottom + GAP : Math.max(EDGE, r.top - GAP - h);
    const left = Math.max(EDGE, Math.min(r.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - EDGE));
    setPos({ top, left });
  }, [open, isMobile]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (menu.current?.contains(e.target as Node) || btn.current?.contains(e.target as Node)) return;
      close(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    // A fixed menu would float away from its row: close it when the page scrolls.
    const scrolled = (e: Event) => { if (!menu.current?.contains(e.target as Node)) close(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', key);
    if (!isMobile) { window.addEventListener('scroll', scrolled, true); window.addEventListener('resize', scrolled); }
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', scrolled);
    };
  }, [open, isMobile]);

  // The first item, even when it's off — so Tab and the reason line are reached inside the menu, not past it.
  useEffect(() => { if (open) menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus(); }, [open, pos]);

  // One foot line per distinct reason, with its linked version when there is one.
  const reasons = new Map<string, ReactNode>();
  for (const i of items) if (i !== 'separator' && i.disabledReason && !reasons.has(i.disabledReason)) reasons.set(i.disabledReason, i.disabledNote ?? i.disabledReason);
  // ↑ / ↓ move between items (Tab works too).
  const arrows = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus();
  };
  const list = (
    <div role="menu" aria-label={label} onKeyDown={arrows}>
      {isMobile && title && <p style={{ margin: 0, padding: '4px 24px 8px', fontSize: 13, color: C.muted, overflowWrap: 'anywhere' }}>{title}</p>}
      {items.map((it, n) => it === 'separator'
        ? <div key={`s${n}`} role="separator" style={{ height: 1, background: C.border, margin: '4px 0' }} />
        : (
          <Fragment key={it.label}>
            <button type="button" role="menuitem" aria-disabled={it.disabledReason ? true : undefined} title={it.disabledReason ?? undefined}
              className={it.disabledReason ? undefined : 'row-menu-item'}
              onClick={e => { e.stopPropagation(); if (it.disabledReason) return; close(); it.onClick(); }}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: isMobile ? 48 : 34, padding: isMobile ? '0 24px' : '0 16px',
                border: 'none', background: 'none', textAlign: 'left', fontFamily: 'inherit', fontSize: isMobile ? 16 : 13, fontWeight: 500,
                color: it.disabledReason ? C.faint : it.danger ? C.red : C.text, cursor: it.disabledReason ? 'default' : 'pointer',
              }}>
              <FontAwesomeIcon icon={it.icon} style={{ fontSize: 12, width: 14 }} />{it.label}
            </button>
          </Fragment>
        ))}
      {reasons.size > 0 && (
        <p style={{ margin: '4px 0 0', padding: isMobile ? '8px 24px 4px' : '8px 16px 8px', borderTop: `1px solid ${C.border}`, fontSize: 12, color: C.muted, lineHeight: 1.4 }}>
          {[...reasons.values()].map((r, i) => <Fragment key={i}>{i ? ' ' : ''}{r}</Fragment>)}
        </p>
      )}
    </div>
  );

  return (
    <>
      <button ref={btn} type="button" aria-label={label} title="Actions" aria-haspopup="menu" aria-expanded={open} aria-disabled={busy || undefined}
        onClick={e => { e.stopPropagation(); if (busy) return; if (open) close(false); else setOpen(true); }}
        className="row-menu-btn"
        style={{
          width: isMobile ? 44 : 28, height: isMobile ? 44 : 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          border: 'none', borderRadius: 6, background: open ? '#f1f5f9' : 'none', color: C.muted, cursor: busy ? 'default' : 'pointer',
        }}>
        <FontAwesomeIcon icon={spinning ? faSpinner : faEllipsis} spin={spinning} style={{ fontSize: 14 }} />
      </button>
      {open && ReactDOM.createPortal(isMobile ? (
        <div className={PHONE_POPUP_BACKDROP_CLASS} onPointerDown={e => { pressedBackdrop.current = e.target === e.currentTarget; }}
          onClick={e => { e.stopPropagation(); if (pressedBackdrop.current && e.target === e.currentTarget) close(false); pressedBackdrop.current = false; }} style={phonePopupBackdrop(9999)}>
          <style>{PHONE_POPUP_CSS}</style>
          <div ref={menu} className={PHONE_POPUP_CLASS} onClick={e => e.stopPropagation()} style={{
            width: 'min(320px, 100%)', maxHeight: PHONE_POPUP_MAX_HEIGHT, overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box',
            background: '#fff', borderRadius: 14, padding: '12px 0 16px', boxShadow: '0 16px 48px rgba(15,23,42,0.25)',
          }}>
            {list}
            <button type="button" onClick={() => close()} style={{
              display: 'block', width: 'calc(100% - 32px)', margin: '8px 16px 0', minHeight: 48, border: `1px solid ${C.border}`, borderRadius: 10,
              background: '#fff', color: C.text, fontSize: 16, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
            }}>Cancel</button>
          </div>
        </div>
      ) : (
        <div ref={menu} onClick={e => e.stopPropagation()} style={{
          position: 'fixed', zIndex: 9999, top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? 'visible' : 'hidden', width: MENU_WIDTH,
          background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, padding: '4px 0', boxShadow: '0 12px 32px rgba(15,23,42,0.14), 0 2px 6px rgba(15,23,42,0.06)',
        }}>
          {list}
        </div>
      ), document.body)}
    </>
  );
}
