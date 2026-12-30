import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEllipsisVertical, type IconDefinition } from '@fortawesome/free-solid-svg-icons';

// A guide page's "⋯": a popover under the button (never a bottom sheet), holding its less-used actions (UI-CONVENTIONS
// §5 "How-To Guide page — reading one guide"). Closes on an outside tap, Escape, Tab, or a pick.

export type MenuItem =
  | {
    label: string; icon: IconDefinition; onClick: () => void; danger?: boolean;
    /** Set: the item can't be used now, and this line says why (shown under the label). */
    disabledReason?: string;
  }
  | 'separator';

const TEXT = '#475569';
const DANGER = '#b91c1c';
/** An item that can't be used now: label and reason both (4.76:1 on white). */
const OFF = '#64748b';

interface Props {
  items: MenuItem[];
  /** The button itself — on the phone, the 44 × 44 touch box. */
  buttonStyle: CSSProperties;
  /** The phone's glass circle, drawn inside the 44 box; none on desktop (the button is the visible box). */
  circleStyle?: CSSProperties;
  phone: boolean;
}

export default function GuideMoreMenu({ items, buttonStyle, circleStyle, phone }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuItems = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
  // Opening focuses the first item; ↑ / ↓ move between them (wrapping), Home / End jump to the ends, Tab leaves and closes.
  useEffect(() => { if (open) menuItems()[0]?.focus(); }, [open]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Tab') { setOpen(false); return; }
    const all = menuItems();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === 'ArrowDown' ? (at + 1) % all.length
      : e.key === 'ArrowUp' ? (at + all.length - 1) % all.length
        : e.key === 'Home' ? 0
          : e.key === 'End' ? all.length - 1
            : null;
    if (to === null) return;
    e.preventDefault();
    all[to]?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    const escape = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  // Separators only between groups: none first, last or doubled.
  const shown = items.filter((it, i) => it !== 'separator' || (i > 0 && i < items.length - 1 && items[i - 1] !== 'separator'));
  const icon = <FontAwesomeIcon icon={faEllipsisVertical} />;

  return (
    <div ref={root} style={{ position: 'relative' }}>
      <button ref={button} type="button" onClick={() => setOpen(o => !o)} aria-label="More actions" title="More actions"
        aria-haspopup="menu" aria-expanded={open} style={buttonStyle}>
        {circleStyle ? <span aria-hidden style={circleStyle}>{icon}</span> : icon}
      </button>
      {open && (
        <div ref={menu} role="menu" onKeyDown={onKeyDown} style={{
          position: 'absolute', top: '100%', right: 0, marginTop: 6, minWidth: phone ? 232 : 200, maxWidth: 'min(300px, calc(100vw - 32px))', padding: 4, zIndex: 30,
          background: '#fff', border: '1px solid #eef0f4', borderRadius: 12, boxShadow: '0 8px 24px rgba(15,23,42,0.14)',
        }}>
          {shown.map((it, i) => it === 'separator'
            ? <div key={`sep-${i}`} role="separator" style={{ height: 1, margin: '4px 8px', background: '#f1f5f9' }} />
            : <Item key={it.label} item={it} phone={phone} onPick={() => { setOpen(false); it.onClick(); }} />)}
        </div>
      )}
    </div>
  );
}

function Item({ item, phone, onPick }: { item: Exclude<MenuItem, 'separator'>; phone: boolean; onPick: () => void }) {
  const off = !!item.disabledReason;
  return (
    // aria-disabled, not disabled: it stays reachable by ↑ / ↓, so its reason is read out.
    <button type="button" role="menuitem" aria-disabled={off || undefined}
      className={off ? undefined : item.danger ? 'sop-more-menu-item-danger' : 'sop-more-menu-item'}
      onClick={off ? undefined : onPick} style={{
        display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: phone ? 48 : 36, padding: off ? '6px 12px' : '0 12px',
        border: 'none', borderRadius: 8, background: 'transparent', cursor: off ? 'default' : 'pointer', textAlign: 'left',
        fontFamily: 'inherit', fontSize: phone ? 15 : 13, fontWeight: 600, color: off ? OFF : item.danger ? DANGER : TEXT,
        whiteSpace: 'nowrap',
      }}>
      <FontAwesomeIcon icon={item.icon} aria-hidden style={{ width: 14, flexShrink: 0, alignSelf: off ? 'flex-start' : undefined, marginTop: off ? 3 : 0 }} />
      <span>
        {item.label}
        {off && <span style={{ display: 'block', fontSize: phone ? 13 : 12, fontWeight: 400, whiteSpace: 'normal' }}>{item.disabledReason}</span>}
      </span>
    </button>
  );
}
