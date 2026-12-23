import { useEffect, useId, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faChevronDown, faCircleXmark, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { PILL_HEIGHT } from './FilterPill.js';
import { matchesQuery, type SearchOption } from './SearchSelect.js';

// A filter-bar pill you tick several in (UI-CONVENTIONS §4 "A filter bar"): closed it reads like PillSelect —
// "Staff  All", "Staff  Aisyah", "Staff  3 selected" — and keeps saying so while its list is open below it. The list
// starts with the "all" row (`allLabel`: nothing picked = everyone), has a search box once it's long, and offers
// "Select all shown" while searching. A pick is "applied": accent value and a leading ✕ that clears it. Disabled
// (nothing to pick): greyed, with `title` and `describedBy` pointing at the visible reason.

const SEARCH_FROM = 8;
const LIST_MIN = 280;
const LIST_MAX = 360;
const EDGE = 16;
const GAP = 4;
const C = { text: '#1e293b', muted: '#64748b', faint: '#94a3b8', border: '#e2e8f0', accent: '#5a67d8', applied: '#4338ca', hover: '#eef2ff' };

interface Props {
  /** What the pill is — "Staff", "Forms". Also its accessible name. */
  prefix: string;
  options: SearchOption[];
  values: string[];
  onChange: (values: string[]) => void;
  /** The top row meaning "no filter" ("All staff"); without it there's no such row. */
  allLabel?: string;
  /** A top "Select all" row that ticks every option (and unticks them when all are) — for a choice like Forms. */
  selectAll?: boolean;
  /** Closed text with nothing picked ("All", "None"); with picks it's the one name, or "3 selected". */
  emptyText: string;
  /** A pick shows the applied look and the ✕ (filters do; a "what's plotted" choice like Forms doesn't). */
  clearable?: boolean;
  searchPlaceholder: string;
  noMatches: string;
  disabled?: boolean;
  title?: string;
  describedBy?: string;
}

const selectedLabel = (names: string[]) => (names.length > 1 ? `${names.length} selected` : names[0] ?? '');

export default function FilterMultiPill({ prefix, options, values, onChange, allLabel, selectAll = false, emptyText, clearable = false, searchPlaceholder, noMatches, disabled = false, title, describedBy }: Props) {
  const { isMobile } = useIsMobile();
  const listId = `fmp-${useId()}`;
  const [openState, setOpen] = useState(false);
  const open = openState && !disabled;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  const picked = new Set(values);
  const names = options.filter(o => picked.has(o.value)).map(o => o.label);
  const withSearch = options.length >= SEARCH_FROM;
  const shown = options.filter(o => matchesQuery(o, query));
  const allShownPicked = shown.length > 0 && shown.every(o => picked.has(o.value));
  // Every row the keyboard moves over, in order: the "all" row (when not searching), "Select all shown" (while
  // searching, with more than one shown), then the options.
  const everyPicked = options.length > 0 && options.every(o => picked.has(o.value));
  type Row = { kind: 'all' } | { kind: 'every' } | { kind: 'shown' } | { kind: 'option'; value: string; label: string; hint?: string };
  const rowList: Row[] = [
    ...(allLabel && !query ? [{ kind: 'all' } as const] : []),
    ...(selectAll && !query && options.length > 1 ? [{ kind: 'every' } as const] : []),
    ...(query && shown.length > 1 ? [{ kind: 'shown' } as const] : []),
    ...shown.map(o => ({ kind: 'option' as const, value: o.value, label: o.label, hint: o.hint })),
  ];
  const rows = rowList.length;
  const applied = clearable && values.length > 0 && !disabled;

  const close = (refocus: boolean) => { setOpen(false); setQuery(''); if (refocus) trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(false); };
    // pointerdown, not mousedown: iOS sends no mouse events for a tap on a plain area, so the list would never close.
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => { setActive(0); }, [query]);
  // Turning disabled closes an open list for good — it doesn't spring open again when enabled.
  useEffect(() => { if (disabled) { setOpen(false); setQuery(''); } }, [disabled]);
  // Focus once the list is on screen (the first open has no position yet): typing goes to the search box on a
  // desktop; a phone keyboard would cover the list, so the list itself there.
  const placed = place != null;
  useEffect(() => {
    if (open && placed) (withSearch && !isMobile ? search.current : list.current)?.focus();
  }, [open, placed, withSearch, isMobile]);
  useEffect(() => { if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' }); }, [open, active, listId]);
  useEffect(() => {
    if (!open) return;
    // Placed against the screen (fixed), opening upwards without room below; kept inside the screen.
    const measure = (e?: Event) => {
      // The list scrolling inside itself doesn't move it.
      if (e && pop.current?.contains(e.target as Node)) return;
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const vw = window.innerWidth;
      const width = isMobile ? vw - EDGE * 2 : Math.min(Math.max(r.width, LIST_MIN), LIST_MAX);
      const left = isMobile ? EDGE : Math.max(EDGE, Math.min(r.left, vw - EDGE - width));
      const below = window.innerHeight - r.bottom;
      const next = below < 320 && r.top > below ? { left, width, bottom: window.innerHeight - r.top + GAP } : { left, width, top: r.bottom + GAP };
      setPlace(prev => (prev && prev.left === next.left && prev.width === next.width && prev.top === next.top && prev.bottom === next.bottom ? prev : next));
    };
    measure();
    window.addEventListener('resize', measure);
    document.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); document.removeEventListener('scroll', measure, true); };
  }, [open, isMobile]);

  const toggle = (v: string) => onChange(picked.has(v) ? values.filter(x => x !== v) : [...values, v]);
  const toggleAllShown = () => onChange(allShownPicked
    ? values.filter(v => !shown.some(o => o.value === v))
    : [...values, ...shown.map(o => o.value).filter(v => !picked.has(v))]);
  const choose = (i: number) => {
    const r = rowList[i];
    if (!r) return;
    if (r.kind === 'all') onChange([]);
    else if (r.kind === 'every') onChange(everyPicked ? [] : options.map(o => o.value));
    else if (r.kind === 'shown') toggleAllShown(); else toggle(r.value);
  };
  // The ✕ removes itself — focus goes back to the pill it cleared, not to the top of the page.
  const clearAll = () => { onChange([]); trigger.current?.focus(); };

  const onTriggerKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true); }
  };
  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, rows - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' || (e.key === ' ' && e.target !== search.current)) { e.preventDefault(); choose(active); }
    // An open list takes Escape for itself, so a pop-up it sits in stays open.
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close(false);
  };

  const fontSize = isMobile ? 15 : 13;
  const clearSize = isMobile ? 44 : 28;
  const value = values.length ? selectedLabel(names) : emptyText;
  const rowStyle = (on: boolean, hi: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', minHeight: isMobile ? 44 : 32, boxSizing: 'border-box', borderRadius: 6,
    cursor: 'pointer', fontSize, color: C.text, background: hi ? C.hover : 'transparent', fontWeight: on ? 600 : 400,
  });
  const tick = (on: boolean) => (
    <span aria-hidden style={{
      width: 14, height: 14, borderRadius: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      border: `1.5px solid ${on ? C.accent : '#cbd5e1'}`, background: on ? C.accent : '#fff', color: '#fff', fontSize: 8,
    }}>{on && <FontAwesomeIcon icon={faCheck} />}</span>
  );

  return (
    <div ref={box} className={disabled ? 'pill-select pill-select--disabled' : 'pill-select'}
      title={disabled ? title : undefined}
      style={{
        position: 'relative', display: 'inline-flex', alignItems: 'center', maxWidth: '100%', boxSizing: 'border-box',
        height: isMobile ? 44 : PILL_HEIGHT, padding: applied ? '0 0 0 4px' : 0, borderRadius: 9, border: `1px solid ${C.border}`,
        background: disabled ? '#f8fafc' : open ? '#f8fafc' : '#fff', boxShadow: disabled ? 'none' : '0 1px 2px rgba(15, 23, 42, 0.04)',
      }}>
      {applied && (
        <button type="button" aria-label={`Clear ${prefix.toLowerCase()} filter`} title="Clear" onClick={clearAll}
          style={{ width: clearSize, height: clearSize, margin: isMobile ? '0 -8px' : 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'none', color: C.muted, cursor: 'pointer', borderRadius: 6, flexShrink: 0 }}>
          <FontAwesomeIcon icon={faCircleXmark} style={{ fontSize: 12 }} />
        </button>
      )}
      <button ref={trigger} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={`${prefix}: ${value}`} aria-describedby={disabled ? describedBy : undefined}
        title={!disabled && names.length ? names.join(', ') : undefined}
        onClick={() => (open ? close(false) : setOpen(true))} onKeyDown={onTriggerKey}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, height: '100%', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box',
          padding: applied ? '0 10px 0 0' : `0 10px 0 ${isMobile ? 14 : 12}px`, border: 'none', background: 'none', fontFamily: 'inherit',
          cursor: disabled ? 'default' : 'pointer', borderRadius: 9, outline: 'none',
        }}>
        <span style={{ fontSize, fontWeight: 500, color: C.muted, whiteSpace: 'nowrap' }}>{prefix}</span>
        <span style={{ fontSize, fontWeight: applied ? 600 : 500, color: disabled ? C.muted : applied ? C.applied : C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>{value}</span>
        <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 10, color: disabled ? C.faint : C.muted, flexShrink: 0 }} />
      </button>

      {open && place && (
        <div ref={pop} onKeyDown={onListKey} style={{
          position: 'fixed', left: place.left, width: place.width, top: place.top, bottom: place.bottom, zIndex: 1000, boxSizing: 'border-box',
          background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(15,23,42,0.12)', overflow: 'hidden',
        }}>
          {withSearch && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', borderBottom: `1px solid ${C.border}` }}>
              <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden style={{ fontSize: 12, color: C.muted }} />
              <input ref={search} value={query} onChange={e => setQuery(e.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder}
                role="combobox" aria-expanded aria-autocomplete="list" aria-controls={listId} aria-activedescendant={rows ? `${listId}-${active}` : undefined} autoComplete="off"
                style={{ flex: 1, minWidth: 0, height: isMobile ? 44 : 36, border: 'none', outline: 'none', fontSize: isMobile ? 16 : 13, fontFamily: 'inherit', color: C.text, background: 'none' }} />
            </div>
          )}
          <ul ref={list} id={listId} role="listbox" aria-multiselectable="true" aria-label={prefix} tabIndex={-1}
            aria-activedescendant={!withSearch && rows ? `${listId}-${active}` : undefined}
            style={{ listStyle: 'none', margin: 0, padding: 4, maxHeight: 320, overflowY: 'auto', outline: 'none' }}>
            {rowList.map((r, i) => {
              const id = `${listId}-${i}`;
              const pick = (e: React.MouseEvent) => { e.preventDefault(); choose(i); };
              const divider: React.CSSProperties = { borderBottom: `1px solid ${C.border}`, borderRadius: 0, marginBottom: 4 };
              if (r.kind === 'all') {
                return <li key="all" id={id} role="option" aria-selected={values.length === 0} onMouseDown={pick} onMouseEnter={() => setActive(i)}
                  style={{ ...rowStyle(values.length === 0, active === i), ...divider }}>{tick(values.length === 0)}{allLabel}</li>;
              }
              if (r.kind === 'every') {
                return <li key="every" id={id} role="option" aria-selected={everyPicked} onMouseDown={pick} onMouseEnter={() => setActive(i)}
                  style={{ ...rowStyle(everyPicked, active === i), ...divider }}>{tick(everyPicked)}Select all</li>;
              }
              if (r.kind === 'shown') {
                return <li key="shown" id={id} role="option" aria-selected={allShownPicked} onMouseDown={pick} onMouseEnter={() => setActive(i)}
                  style={{ ...rowStyle(false, active === i), color: C.accent, fontWeight: 600, ...divider }}>{tick(allShownPicked)}Select all shown ({shown.length})</li>;
              }
              return (
                <li key={r.value} id={id} role="option" aria-selected={picked.has(r.value)} onMouseDown={pick} onMouseEnter={() => setActive(i)}
                  style={rowStyle(picked.has(r.value), active === i)}>
                  {tick(picked.has(r.value))}
                  {/* When it doesn't fit, the hint drops whole under the name — never broken in half. */}
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
                    <span>{r.label}</span>
                    {r.hint && <span style={{ fontSize: fontSize - 1, color: C.muted, fontWeight: 400, whiteSpace: 'nowrap' }}>{r.hint}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && <p role="status" style={{ margin: 0, padding: '8px 14px 12px', fontSize, color: C.muted }}>{noMatches}</p>}
        </div>
      )}
    </div>
  );
}
