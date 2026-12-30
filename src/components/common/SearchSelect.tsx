import { useEffect, useId, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';

export interface SearchOption {
  value: string; label: string;
  /** Shown muted after the label, and searched too (e.g. a position). Also in the closed box. */
  hint?: string;
  /** Why it can't (or needn't) be picked: muted after the hint in the list only — never in the closed box, not searched. */
  why?: string;
  /** Listed but not pickable — greyed, after the pickable rows (the caller orders them); the arrow keys skip it, Return and a
   *  tap don't take it, MultiSearchSelect's "Select all shown" never does. The hint says why. */
  disabled?: boolean;
  /** MultiSearchSelect: listed only while a search matches it (e.g. staff who have left). */
  searchOnly?: boolean;
  /** SearchSelect: a heading over each run of options with the same group ("Recent", "Everyone"), shown only while
   *  nothing is typed. Options keep the caller's order; with no groups the list is as always. */
  group?: string;
}

interface Props {
  id?: string;
  /** For screen readers when there's no visible <label htmlFor>. */
  ariaLabel?: string;
  options: SearchOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  /** Shown when nothing matches what's typed. */
  noMatches?: string;
  /** A line under the box that is about it (a hint, a problem). */
  describedBy?: string;
  /** What was chosen is wrong (red border, `aria-invalid`). */
  invalid?: boolean;
}

const MAX_LIST_HEIGHT = 280;
const LIST_GAP = 4;
const COLORS = { text: '#0f172a', sub: '#334155', muted: '#64748b', border: '#cbd5e1', hover: '#eef2ff', accent: '#5a67d8', red: '#b91c1c' };

/** Every word typed appears in the label or hint, in any order, any case. */
export const matchesQuery = (o: SearchOption, query: string) => {
  const text = `${o.label} ${o.hint ?? ''}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(w => text.includes(w));
};

/**
 * A dropdown you can type into to find an option — for lists that can be long
 * (staff, forms, positions). Arrow keys + Enter pick, Esc closes. Shows the
 * chosen option's label when closed.
 */
export default function SearchSelect({ id, ariaLabel, options, value, onChange, placeholder, disabled, noMatches = 'Nothing matches.', describedBy, invalid }: Props) {
  const { isMobile } = useIsMobile();
  const auto = useId();
  const inputId = id ?? `ss-${auto}`;
  const listId = `${inputId}-list`;
  const [open, setOpen] = useState(false);
  /** Whether the list was already open when this tap began (a tap on an open box closes it). */
  const wasOpen = useRef(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // The list is placed against the screen (fixed), so a pop-up's scrolling body can't cut it off;
  // it opens upwards when there isn't room below.
  const [place, setPlace] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  // An open list holds the order it had when it opened, so nothing moves under the finger (or under the arrow keys'
  // row) if data arrives meanwhile: rows keep their places, new ones join at the end, each row's details stay live, and
  // group headings show only if the list had them when it opened.
  const held = useRef<{ values: string[]; grouped: boolean } | null>(null);
  if (!open) held.current = null;
  else if (!held.current && options.length) held.current = { values: options.map(o => o.value), grouped: options.some(o => o.group) };
  const list = held.current ? heldOrder(options, held.current.values) : options;
  const chosen = options.find(o => o.value === value) ?? null;
  const shown = list.filter(o => matchesQuery(o, query));
  const grouped = !query && (held.current ? held.current.grouped : false) && shown.some(o => o.group);
  /** The nearest pickable row from `from` in `step`'s direction, or `from` itself when there's none. */
  const nextPickable = (from: number, step: 1 | -1) => {
    for (let i = from + step; i >= 0 && i < shown.length; i += step) if (!shown[i].disabled) return i;
    return from;
  };
  const firstPickable = Math.max(0, shown.findIndex(o => !o.disabled));

  useEffect(() => {
    if (!open) return;
    // pointerdown, not mousedown: a tap outside closes it on a phone too.
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setQuery(''); } };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => { setActive(firstPickable); }, [query]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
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

  const pick = (o: SearchOption) => { if (o.disabled) return; onChange(o.value); setOpen(false); setQuery(''); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => nextPickable(a, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => nextPickable(a, -1)); }
    else if (e.key === 'Enter' && open && shown[active]) { e.preventDefault(); pick(shown[active]); }
    // An open list takes Escape for itself, so a pop-up it sits in stays open (FormModal skips a handled Escape).
    else if (e.key === 'Escape') { if (open) e.preventDefault(); setOpen(false); setQuery(''); }
  };

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <input ref={inputRef} id={inputId} role="combobox" aria-label={ariaLabel} aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={open && shown[active] && !shown[active].disabled ? `${listId}-${active}` : undefined}
        aria-describedby={describedBy} aria-invalid={invalid || undefined}
        disabled={disabled} autoComplete="off"
        value={open ? query : chosen ? `${chosen.label}${chosen.hint ? ` — ${chosen.hint}` : ''}` : ''}
        placeholder={open && chosen ? chosen.label : placeholder}
        // A tap on the box (or its chevron) toggles the list: it opens it, and a second tap closes it (the user, 2026-12-23:
        // "i cannot close the dropdown"). Focus opens it too, so the tap that focused it doesn't close it again. Only while
        // nothing is typed: a click into the search text moves the caret, it never wipes the search.
        onPointerDown={() => { wasOpen.current = open; }}
        onFocus={() => setOpen(true)} onClick={() => { if (wasOpen.current && !query) setOpen(false); else setOpen(true); wasOpen.current = false; }} onChange={e => { setQuery(e.target.value); setOpen(true); }} onKeyDown={onKey}
        style={{
          width: '100%', boxSizing: 'border-box', padding: '8px 64px 8px 12px', minHeight: isMobile ? 44 : 40, fontSize: isMobile ? 16 : 14,
          color: COLORS.text, background: disabled ? '#f8fafc' : '#fff', border: `1px solid ${invalid ? COLORS.red : COLORS.border}`, borderRadius: 8, fontFamily: 'inherit',
          cursor: disabled ? 'default' : 'text',
        }} />
      <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 4 }}>
        {chosen && !disabled && (
          <button type="button" aria-label="Clear" title="Clear" onClick={() => { onChange(''); setQuery(''); }}
            style={{ width: 28, height: 28, border: 'none', background: 'none', color: COLORS.muted, cursor: 'pointer', borderRadius: 6 }}>
            <FontAwesomeIcon icon={faXmark} />
          </button>
        )}
        <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ color: COLORS.muted, fontSize: 12, pointerEvents: 'none' }} />
      </span>
      {open && !disabled && place && (
        <ul id={listId} role="listbox" style={{
          position: 'fixed', left: place.left, width: place.width, top: place.top, bottom: place.bottom, zIndex: 1000, boxSizing: 'border-box', margin: 0, padding: 4, listStyle: 'none',
          maxHeight: MAX_LIST_HEIGHT, overflowY: 'auto', background: '#fff', border: `1px solid ${COLORS.border}`, borderRadius: 8,
          boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
        }}>
          {shown.length === 0 && <li style={{ padding: '8px 12px', fontSize: 14, color: COLORS.muted }}>{noMatches}</li>}
          {grouped ? groupRuns(shown).map(run => (
            <li key={`group-${run.start}`} role="presentation">
              <ul role="group" aria-label={run.group} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                <li role="presentation" aria-hidden style={{ padding: '8px 16px 4px', fontSize: 12, fontWeight: 600, color: COLORS.muted }}>{run.group}</li>
                {run.options.map((o, k) => row(o, run.start + k))}
              </ul>
            </li>
          )) : shown.map((o, i) => row(o, i))}
        </ul>
      )}
    </div>
  );

  function row(o: SearchOption, i: number) {
    return (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={o.value === value} aria-disabled={o.disabled || undefined}
              onMouseDown={e => { e.preventDefault(); pick(o); }} onMouseEnter={() => { if (!o.disabled) setActive(i); }}
              style={{
                display: 'flex', alignItems: 'baseline', gap: 8, padding: '8px 12px', minHeight: isMobile ? 44 : 32, boxSizing: 'border-box', borderRadius: 6,
                cursor: o.disabled ? 'default' : 'pointer', fontSize: 14, color: o.disabled ? COLORS.muted : COLORS.text,
                background: i === active && !o.disabled ? COLORS.hover : 'transparent',
                fontWeight: o.value === value ? 600 : 400,
              }}>
              <span>{o.label}</span>
              {(o.hint || o.why) && <span style={{ fontSize: 13, color: COLORS.muted }}>{[o.hint, o.why].filter(Boolean).join(' · ')}</span>}
            </li>
    );
  }
}

/** `options` in the held order: rows still there keep their places, new ones follow in their own order. */
function heldOrder(options: SearchOption[], values: string[]): SearchOption[] {
  const byValue = new Map(options.map(o => [o.value, o]));
  const kept = new Set(values);
  return [...values.flatMap(v => byValue.get(v) ?? []), ...options.filter(o => !kept.has(o.value))];
}

/** Consecutive options with the same group, each with the flat index of its first option (rows keep their ids). */
function groupRuns(shown: SearchOption[]): { group: string; start: number; options: SearchOption[] }[] {
  const runs: { group: string; start: number; options: SearchOption[] }[] = [];
  shown.forEach((o, i) => {
    const last = runs[runs.length - 1];
    if (last && last.group === (o.group ?? '')) last.options.push(o);
    else runs.push({ group: o.group ?? '', start: i, options: [o] });
  });
  return runs;
}
