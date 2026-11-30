import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { C } from './plannerStyle.js';
import { MenuDivider, MenuItem } from './HeaderMenu.js';
import { DAYS } from './timeline.js';

// Operations Planner → the day filter, in the corner above the day column
// (it filters that column). Any view: e.g. just Monday and Tuesday. Display only.

/** The button's text: "All days", "Mon, Tue", or "3 days". */
export function dayFilterLabel(days: number[]): string {
  if (!days.length || days.length === DAYS.length) return 'All days';
  if (days.length <= 2) return days.map(d => DAYS[d].slice(0, 3)).join(', ');
  return `${days.length} days`;
}

export default function DayFilter({ days, onDay }: { days: number[]; onDay: (day: number | null) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const filtered = days.length > 0 && days.length < DAYS.length; // every day ticked = no filter
  const [hover, setHover] = useState(false);
  return (
    <div style={{ position: 'relative', minWidth: 0 }}>
      {/* Looks like a column heading (same small grey type as the hours); violet while a filter is on. */}
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open} title="Show days"
        onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%', minHeight: 28, padding: '0 6px', border: 'none', borderRadius: 6,
          background: open || hover ? '#eef1f6' : 'transparent', color: filtered ? C.primary : C.muted, fontSize: 11, fontWeight: filtered ? 700 : 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{dayFilterLabel(days)}</span>
        <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 8, flexShrink: 0 }} />
      </button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 50 }} onClick={() => setOpen(false)} />
          {/* Several days can be on at once, so picking one keeps the menu open. */}
          <div role="menu" aria-label="Show days" style={{ position: 'absolute', left: 0, top: 'calc(100% + 4px)', zIndex: 51, width: 180, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(15,23,42,0.14)', padding: 4 }}>
            <MenuItem label="All days" checked={!filtered} onClick={() => onDay(null)} />
            <MenuDivider />
            {DAYS.map((d, i) => <MenuItem key={d} label={d} checked={days.includes(i)} onClick={() => onDay(i)} />)}
          </div>
        </>
      )}
    </div>
  );
}
