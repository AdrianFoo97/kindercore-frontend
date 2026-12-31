import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBriefcase, faCheck, faIdBadge } from '@fortawesome/free-solid-svg-icons';
import { moveMenuFocus } from '../../utils/menuKeys.js';

// The computer's view dropdown, beside the avatar on the top bar (ADR 0094; BR-VIEW-5): "Staff view ▾" or "Manager
// view ▾", the view the page is in, and a menu of the two. A bordered pill, so it reads as a mode, not another menu. Its
// width never changes between the views, so the bell beside it never moves. Keyboard as RowMenu.

/** Which view the bar is in: a staff app page is the staff view, any other page the manager view (the address decides). */
export type BarView = 'staff' | 'manager';

const VIEWS: { key: BarView; label: string; icon: IconDefinition }[] = [
  { key: 'staff', label: 'Staff view', icon: faIdBadge },
  { key: 'manager', label: 'Manager view', icon: faBriefcase },
];

const ROW = '[role="menuitemradio"]';
const CSS = `
  .kc-view-label { display: inline-grid; align-items: center; text-align: left; }
  .kc-view-label > span, .kc-view-label::after { grid-area: 1 / 1; white-space: nowrap; }
  .kc-view-label::after { content: attr(data-other); visibility: hidden; pointer-events: none; }
  .kc-view-trigger:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  @media (hover: hover) { .kc-view-trigger:hover { background: rgba(255,255,255,0.12) !important; } }
  .kc-view-row { min-height: 34px; }
  @media (pointer: coarse) { .kc-view-row { min-height: 44px; } .kc-view-menu { width: 224px !important; } }
  @media (prefers-reduced-motion: no-preference) { .kc-view-switch { animation: kc-view-in 120ms ease; } }
  @keyframes kc-view-in { from { opacity: 0 } to { opacity: 1 } }
`;

export default function ViewSwitch({ view, staffPath, managerPath, open, onOpenChange, panelStyle }: {
  view: BarView;
  /** "Staff view": the person's staff app Home (BR-VIEW-9). */
  staffPath: string;
  /** "Manager view": their admin start page (BR-VIEW-7), never the tiles page. */
  managerPath: string;
  /** Held by the bar, so only one of its menus is ever open. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The bar's own panel (white card, its shadow), anchored to the right. */
  panelStyle: CSSProperties;
}) {
  const navigate = useNavigate();
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const current = VIEWS.find(v => v.key === view)!;
  const other = VIEWS.find(v => v.key !== view)!;

  // The latest, without re-running the effect below (a new function each time the bar draws).
  const setOpen = useRef(onOpenChange);
  setOpen.current = onOpenChange;
  const close = (refocus: boolean) => { onOpenChange(false); if (refocus) trigger.current?.focus(); };

  // Opens on the checked row; a click outside closes it.
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>(`${ROW}[aria-checked="true"]`)?.focus();
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen.current(false); };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  // The checked one only closes: no navigation, no reload.
  const choose = (key: BarView) => {
    close(true);
    if (key !== view) navigate(key === 'staff' ? staffPath : managerPath);
  };

  const menuKeys = (e: React.KeyboardEvent) => {
    if (moveMenuFocus(e, menu.current, ROW)) return;
    if (e.key === 'Escape') { e.preventDefault(); close(true); }
    else if (e.key === 'Tab') close(false);
  };

  return (
    <div ref={root} className="kc-view-switch" style={{ position: 'relative', flexShrink: 0 }}>
      <style>{CSS}</style>
      <button ref={trigger} type="button" className="kc-view-trigger nav-bar-control"
        aria-label={`View: ${current.label}`} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        onClick={() => onOpenChange(!open)}
        onKeyDown={e => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); onOpenChange(true); } }}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px 0 12px', boxSizing: 'border-box',
          border: '1px solid rgba(255,255,255,0.32)', borderRadius: 999, background: open ? 'rgba(255,255,255,0.18)' : 'transparent',
          color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: 'pointer',
        }}>
        {/* Kept in every tier: the right-hand cluster never changes width (only the links react to the space). */}
        <span aria-hidden style={{ display: 'inline-flex', justifyContent: 'center', width: 14 }}>
          <FontAwesomeIcon icon={current.icon} style={{ fontSize: 12 }} />
        </span>
        {/* Holds the other label's width too (an invisible copy), so switching never moves the bell. */}
        <span className="kc-view-label" data-other={other.label}><span>{current.label}</span></span>
        <span aria-hidden style={{ opacity: 0.85 }}>▾</span>
      </button>
      {open && (
        <div ref={menu} id={menuId} role="menu" aria-label="View" className="kc-view-menu" onKeyDown={menuKeys}
          style={{ ...panelStyle, width: 208, minWidth: 0, boxSizing: 'border-box' }}>
          {VIEWS.map(v => {
            const checked = v.key === view;
            return (
              <button key={v.key} type="button" role="menuitemradio" aria-checked={checked} className="kc-view-row nav-drop-item"
                onClick={() => choose(v.key)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '0 12px', border: 'none', borderRadius: 6,
                  background: 'none', textAlign: 'left', fontFamily: 'inherit', fontSize: 13, cursor: 'pointer',
                  fontWeight: checked ? 600 : 500, color: checked ? '#0f172a' : '#374151',
                }}>
                <FontAwesomeIcon icon={v.icon} aria-hidden style={{ fontSize: 12, width: 14, color: '#64748b' }} />
                <span style={{ flex: 1 }}>{v.label}</span>
                {checked && <FontAwesomeIcon icon={faCheck} aria-hidden style={{ fontSize: 12, color: '#5a67d8' }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
