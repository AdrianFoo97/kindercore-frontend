import { useEffect, useId, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faChevronDown, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { matchesQuery, type SearchOption } from './SearchSelect.js';

// Pick one or several from a list that can grow (staff, branches, departments) — a dropdown you type into (never
// chips); each row toggles with a ✓, the list stays open while picking, and "Select all shown" takes everyone listed.
// Same look as SearchSelect. Used by New appraisal → Staff and a staff notice's audience. `accent`: the surface's
// colour (the admin indigo by default; the staff app's violet). `allLabel`: a first row that is an explicit "all" value
// ("All positions") — ticking it clears the picks, picking one unticks it; it replaces "Select all shown" and ✕ clear.

const MAX_LIST_HEIGHT = 280;
const LIST_GAP = 4;
const BASE = { text: '#0f172a', muted: '#64748b', border: '#cbd5e1', hover: '#eef2ff', accent: '#5a67d8' };

interface Props {
  id?: string;
  options: SearchOption[];
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  noMatches?: string;
  /** The surface's accent (ticks, focus); hover is a light wash of it. */
  accent?: string;
  /** Can't be used now; the form says why beside it. What's picked still shows. */
  disabled?: boolean;
  /** Ids of the hint and problem about it (aria-describedby). */
  describedBy?: string;
  /** Sized like the settings forms' boxes on a desktop (36 high, 13 px). */
  compact?: boolean;
  /** At most this many may be picked: once reached, the rest turn disabled and the list ends with `maxNote`. No "Select all shown". */
  max?: number;
  /** The list's last line at the cap ("Up to 3 people"). */
  maxNote?: string;
  /** A first row meaning "all of them, now and later" (e.g. "All positions"), with `allPicked` / `onAllChange`. */
  allLabel?: string;
  allPicked?: boolean;
  onAllChange?: (on: boolean) => void;
  /** Nothing usable is picked (a form field): marked for screen readers and with a red edge. */
  invalid?: boolean;
}

/** Closed: who's picked, in words — "Amelia", "Amelia and James", "Amelia and 4 others". */
export function pickedLabel(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  return `${names[0]} and ${names.length - 1} others`;
}

export default function MultiSearchSelect({
  id, options, values, onChange, placeholder, noMatches = 'Nothing matches.', accent, disabled, describedBy, compact, max, maxNote,
  allLabel, allPicked = false, onAllChange, invalid,
}: Props) {
  const COLORS = accent ? { ...BASE, accent, hover: `color-mix(in srgb, ${accent} 10%, white)` } : BASE;
  const { isMobile } = useIsMobile();
  const auto = useId();
  const inputId = id ?? `ms-${auto}`;
  const listId = `${inputId}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [place, setPlace] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const picked = new Set(values);
  const full = max !== undefined && values.length >= max;
  // At the cap the unpicked rows can't be picked (the picked ones can still be unticked).
  const offered = full ? options.map(o => (picked.has(o.value) || o.disabled ? o : { ...o, disabled: true })) : options;
  // Pickable rows first, then the ones that can't be picked (with their reason), each in the given order.
  const matching = offered.filter(o => matchesQuery(o, query) && (!o.searchOnly || query.trim() !== ''));
  const shown = [...matching.filter(o => !o.disabled), ...matching.filter(o => o.disabled)];
  const pickable = shown.filter(o => !o.disabled);
  const allShownPicked = pickable.length > 0 && pickable.every(o => picked.has(o.value));
  // The "all" row leads the list while it matches what's typed; rows below it are numbered after it.
  const allRow = allLabel !== undefined && (query.trim() === '' || allLabel.toLowerCase().includes(query.trim().toLowerCase()));
  const first = allRow ? 1 : 0;
  const rowCount = shown.length + first;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setQuery(''); } };
    // pointerdown, not mousedown: iOS sends no mouse events for a tap on a plain area, so the list would never close.
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => {
    if (!open) return;
    // Placed against the screen (fixed) so a pop-up's scrolling body can't cut it off; opens upwards without room below.
    const measure = () => {
      const r = inputRef.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom;
      setPlace(below < MAX_LIST_HEIGHT + LIST_GAP && r.top > below
        ? { left: r.left, width: r.width, bottom: window.innerHeight - r.top + LIST_GAP }
        : { left: r.left, width: r.width, top: r.bottom + LIST_GAP });
    };
    measure();
    window.addEventListener('resize', measure);
    document.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); document.removeEventListener('scroll', measure, true); };
  }, [open]);

  const toggle = (v: string) => {
    if (offered.find(o => o.value === v)?.disabled && !picked.has(v)) return;
    onChange(picked.has(v) ? values.filter(x => x !== v) : [...values, v]);
  };
  const toggleAllShown = () => onChange(allShownPicked
    ? values.filter(v => !pickable.some(o => o.value === v))
    : [...values, ...pickable.map(o => o.value).filter(v => !picked.has(v))]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(a + 1, rowCount - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && open && allRow && active === 0) { e.preventDefault(); onAllChange?.(!allPicked); }
    else if (e.key === 'Enter' && open && shown[active - first]) { e.preventDefault(); toggle(shown[active - first].value); }
    // An open list takes Escape for itself, so a pop-up it sits in stays open (FormModal skips a handled Escape).
    else if (e.key === 'Escape') { if (open) e.preventDefault(); setOpen(false); setQuery(''); }
  };
  const names = options.filter(o => picked.has(o.value)).map(o => o.label);
  const closedText = allLabel !== undefined && allPicked ? allLabel : pickedLabel(names);
  const row = (selected: boolean, highlighted: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', minHeight: isMobile ? 44 : 32, boxSizing: 'border-box', borderRadius: 6,
    cursor: 'pointer', fontSize: 14, color: COLORS.text, background: highlighted ? COLORS.hover : 'transparent', fontWeight: selected ? 600 : 400,
  });
  const tick = (on: boolean) => (
    <span aria-hidden style={{
      width: 16, height: 16, borderRadius: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      border: `1.5px solid ${on ? COLORS.accent : COLORS.border}`, background: on ? COLORS.accent : '#fff', color: '#fff', fontSize: 9,
    }}>{on && <FontAwesomeIcon icon={faCheck} />}</span>
  );

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <input ref={inputRef} id={inputId} role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" disabled={disabled} aria-describedby={describedBy}
        aria-activedescendant={open && active < rowCount ? `${listId}-${active}` : undefined} autoComplete="off" aria-invalid={invalid || undefined}
        value={open ? query : closedText} placeholder={open && names.length ? `${names.length} picked — type to find more` : placeholder}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={e => { setQuery(e.target.value); setOpen(true); }} onKeyDown={onKey}
        style={{
          width: '100%', boxSizing: 'border-box', padding: `8px ${isMobile && values.length ? 72 : 64}px 8px 12px`, minHeight: isMobile ? 44 : compact ? 36 : 40, fontSize: isMobile ? 16 : compact ? 13 : 14,
          color: disabled ? COLORS.muted : COLORS.text, background: disabled ? '#f8fafc' : '#fff', border: `1px solid ${invalid ? '#dc2626' : COLORS.border}`, borderRadius: 8, fontFamily: 'inherit', cursor: disabled ? 'default' : 'text',
        }} />
      <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 4 }}>
        {values.length > 0 && !disabled && allLabel === undefined && (
          <button type="button" aria-label="Clear" title="Clear" onClick={() => { onChange([]); setQuery(''); }}
            style={{ width: isMobile ? 44 : 28, height: isMobile ? 44 : 28, border: 'none', background: 'none', color: COLORS.muted, cursor: 'pointer', borderRadius: 6 }}>
            <FontAwesomeIcon icon={faXmark} />
          </button>
        )}
        <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ color: COLORS.muted, fontSize: 12, pointerEvents: 'none' }} />
      </span>
      {open && place && (
        <ul id={listId} role="listbox" aria-multiselectable="true" style={{
          position: 'fixed', left: place.left, width: place.width, top: place.top, bottom: place.bottom, zIndex: 1000, boxSizing: 'border-box', margin: 0, padding: 4,
          listStyle: 'none', maxHeight: MAX_LIST_HEIGHT, overflowY: 'auto', background: '#fff', border: `1px solid ${COLORS.border}`, borderRadius: 8,
          boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
        }}>
          {rowCount === 0 && <li style={{ padding: '8px 12px', fontSize: 14, color: COLORS.muted }}>{noMatches}</li>}
          {allRow && (
            <li id={`${listId}-0`} role="option" aria-selected={allPicked} onMouseDown={e => { e.preventDefault(); onAllChange?.(!allPicked); }}
              onMouseEnter={() => setActive(0)}
              style={{ ...row(allPicked, active === 0), borderBottom: '1px solid #eef0f4', borderRadius: 0, marginBottom: 4 }}>
              {tick(allPicked)}{allLabel}
            </li>
          )}
          {pickable.length > 1 && max === undefined && allLabel === undefined && (
            <li role="option" aria-selected={allShownPicked} onMouseDown={e => { e.preventDefault(); toggleAllShown(); }}
              style={{ ...row(false, false), color: COLORS.accent, fontWeight: 600, borderBottom: '1px solid #eef0f4', borderRadius: 0 }}>
              {tick(allShownPicked)}{allShownPicked ? 'Clear all shown' : `Select all shown (${pickable.length})`}
            </li>
          )}
          {shown.map((o, i) => (
            <li key={o.value} id={`${listId}-${i + first}`} role="option" aria-selected={picked.has(o.value)} aria-disabled={o.disabled || undefined}
              onMouseDown={e => { e.preventDefault(); toggle(o.value); }} onMouseEnter={() => setActive(i + first)}
              style={{ ...row(picked.has(o.value), i + first === active && !o.disabled), ...(o.disabled ? { color: COLORS.muted, cursor: 'default' } : {}) }}>
              {o.disabled ? <span aria-hidden style={{ width: 16, flexShrink: 0 }} /> : tick(picked.has(o.value))}
              {/* When it doesn't fit, the hint drops whole under the name — never broken in half. */}
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
                <span>{o.label}</span>
                {o.hint && <span style={{ fontSize: 13, color: COLORS.muted, fontWeight: 400, whiteSpace: 'nowrap' }}>{o.hint}</span>}
              </span>
            </li>
          ))}
          {full && <li role="presentation" style={{ padding: '8px 12px', fontSize: 13, color: COLORS.muted }}>{maxNote ?? `Up to ${max}`}</li>}
        </ul>
      )}
    </div>
  );
}
