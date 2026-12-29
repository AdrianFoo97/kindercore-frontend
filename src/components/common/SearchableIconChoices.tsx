import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { IconChoice } from './IconChoices.js';
import { ICON_ACCENT as ACCENT, ICON_BORDER as BORDER, ensureIconChoiceStyles } from './iconChoiceStyles.js';
import { iconCountText, iconRows, iconSections, rowStep } from './iconSearch.js';

// A large set of icons to choose one from — the core values' 62 — inline in a pop-up (UI-CONVENTIONS §5 "Core value
// icons" → Picker, *Inline in a pop-up*): a search box over the icons under their group headings; while searching, one grid
// of what matches. No popover or sheet of its own: Escape and Tab are the pop-up's, and a tile marks the choice without
// closing anything. Desktop: the icons scroll in a 216-tall area, so the pop-up's size never changes while searching.
// Phone: every icon shows and the sheet scrolls whole.

/** The scroll area's height on a desktop. */
const REGION_HEIGHT = 216;
const GRID = {
  desktop: { tile: 36, gap: 4, rowGap: 8, groupGap: 16, heading: 12, dotInset: 3, caption: 12 },
  phone: { tile: 44, gap: 8, rowGap: 8, groupGap: 24, heading: 13, dotInset: 5, caption: 13 },
} as const;
const MUTED = '#64748b';
const HIDDEN: React.CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };
const SUGGESTED = 'Suggested';

export interface SearchableIconChoicesProps {
  options: readonly IconChoice[];
  /** Tiles a row on a desktop; a phone fits as many as its width takes. */
  perRow: number;
  /** The key chosen now; null while nothing is (a new core value). */
  chosen: string | null;
  /** The listbox's name: "Icon for Kindness". */
  title: string;
  /** A second caption line about the focused icon ("Integrity has this icon too."), read out when it changes. */
  noteFor?: (key: string) => string | null;
  phone: boolean;
  onChoose: (key: string) => void;
  /** Icons another item already has — a small dot on the tile (allowed, never blocked). */
  marked?: ReadonlySet<string>;
  /** Keys listed first under "Suggested" while nothing is searched (they stay in their own groups too); never chosen by it. */
  suggested?: readonly string[];
}

/** A tile as drawn: `key` is its place (an icon can show twice — under Suggested and its own group), `pick` the icon's key. */
type Slot = IconChoice & { pick: string };

/** The 6 px "used by another value" dot. */
function Dot({ color, style }: { color: string; style?: React.CSSProperties }) {
  return <span aria-hidden style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0, ...style }} />;
}

export default function SearchableIconChoices({ options, perRow: desktopPerRow, chosen, title, noteFor, phone, onChoose, marked, suggested = [] }: SearchableIconChoicesProps) {
  const outer = useRef<HTMLDivElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const tiles = useRef(new Map<string, HTMLButtonElement>());
  const [query, setQuery] = useState('');
  /** A phone's icons as tall as before the search started, so the sheet doesn't shrink and jump while searching. */
  const [held, setHeld] = useState<number | undefined>(undefined);
  /** The slot with focus (the grid's one Tab stop); null while focus is elsewhere. */
  const [focused, setFocused] = useState<string | null>(null);
  /** The slot the grid's Tab stop sits on when focus isn't in it. */
  const [stop, setStop] = useState<string | null>(null);
  const grid = phone ? GRID.phone : GRID.desktop;
  /** A phone's tiles a row: as many as the width takes (7 at 390 wide, 6 at 360); the arrow keys move by the same rows. */
  const [phonePerRow, setPhonePerRow] = useState(6);
  const perRow = phone ? phonePerRow : desktopPerRow;
  const width = perRow * grid.tile + (perRow - 1) * grid.gap;
  useLayoutEffect(ensureIconChoiceStyles, []);
  useLayoutEffect(() => {
    const box = outer.current;
    if (!phone || !box) return;
    const fit = () => setPhonePerRow(Math.max(1, Math.floor((box.clientWidth + grid.gap) / (grid.tile + grid.gap))));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    return () => watch.disconnect();
  }, [phone, grid]);

  const sections = useMemo(() => {
    const found = iconSections(options, query);
    const searching = query.trim() !== '';
    const picks = searching ? [] : suggested.map(key => options.find(o => o.key === key)).filter((o): o is IconChoice => !!o);
    const all = picks.length ? [{ group: SUGGESTED, items: picks }, ...found] : found;
    return all.map((s, i) => ({ group: s.group, items: s.items.map((o): Slot => ({ ...o, key: `${i}:${o.key}`, pick: o.key })) }));
  }, [options, query, suggested]);
  const searching = query.trim() !== '';
  const shown = useMemo(() => sections.flatMap(s => s.items), [sections]);
  const rows = useMemo(() => iconRows(sections, perRow), [sections, perRow]);
  /** The first place the chosen icon shows: its own group (Suggested comes first, so it's searched from the end). */
  const chosenSlot = useMemo(() => [...shown].reverse().find(o => o.pick === chosen)?.key ?? null, [shown, chosen]);
  const tabStop = shown.some(o => o.key === stop) ? stop : chosenSlot ?? shown[0]?.key ?? null;
  const anyMarked = !!marked && options.some(o => marked.has(o.key));

  /** Scroll the area just enough to show a tile (with its group heading when it's in a group's first row). */
  const reveal = (slot: string, centre = false) => {
    const tile = tiles.current.get(slot);
    const area = region.current;
    if (!tile || !area || phone) return;
    const top = tile.offsetTop;
    const bottom = top + tile.offsetHeight;
    if (centre) { area.scrollTop = Math.max(0, top - (area.clientHeight - tile.offsetHeight) / 2); return; }
    const headroom = grid.heading + 8 + 4;
    if (top - headroom < area.scrollTop) area.scrollTop = Math.max(0, top - headroom);
    else if (bottom > area.scrollTop + area.clientHeight) area.scrollTop = bottom - area.clientHeight + 4;
  };

  // On opening, the chosen icon in view (editing a value).
  useEffect(() => { if (chosenSlot) reveal(chosenSlot, true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Each change of the search starts the results from the top.
  useEffect(() => { if (region.current) region.current.scrollTop = 0; }, [query]);
  const search = (next: string) => {
    if (phone && !query && next && region.current) setHeld(region.current.offsetHeight);
    if (!next) setHeld(undefined);
    setQuery(next);
  };

  const focusTile = (slot: string | null | undefined) => {
    if (!slot) return;
    reveal(slot);
    tiles.current.get(slot)?.focus({ preventScroll: true });
  };
  const focusBox = () => box.current?.focus({ preventScroll: true });
  const clear = () => { search(''); focusBox(); };

  const onBoxKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // With text, Escape clears it and keeps the pop-up open; empty, it's the pop-up's (closes it).
    if (e.key === 'Escape' && query) { e.preventDefault(); search(''); return; }
    if (e.key === 'Enter') {
      // Never the pop-up's main action from the search box.
      e.preventDefault();
      if (phone) { box.current?.blur(); return; } // the keyboard's Search just hides the keyboard
      if (searching && shown[0]) onChoose(shown[0].pick);
      return;
    }
    if (e.key === 'ArrowDown' && shown.length) { e.preventDefault(); focusTile(tabStop); }
  };

  const onGridKeyDown = (e: React.KeyboardEvent) => {
    if (!focused) return;
    const at = shown.findIndex(o => o.key === focused);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      focusTile(shown[Math.max(0, Math.min(shown.length - 1, at + (e.key === 'ArrowLeft' ? -1 : 1)))]?.key);
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = rowStep(rows, focused, e.key === 'ArrowUp' ? -1 : 1);
      if (next) focusTile(next);
      else if (e.key === 'ArrowUp') focusBox();
      return;
    }
    if (e.key === 'Home') { e.preventDefault(); focusTile(shown[0]?.key); return; }
    if (e.key === 'End') { e.preventDefault(); focusTile(shown[shown.length - 1]?.key); return; }
    // Typing a letter goes to the search box with that letter.
    if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      search(query + e.key);
      focusBox();
    }
  };

  // Caption: the focused tile's label, else the chosen one's (empty while nothing is); line 2 who else has it, else the dot's key.
  const captionKey = shown.find(o => o.key === focused)?.pick ?? chosen;
  const label = options.find(o => o.key === captionKey)?.label ?? '';
  const note = captionKey ? noteFor?.(captionKey) ?? null : null;
  const line: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minHeight: '1.4em' };

  const tile = (o: Slot) => {
    const selected = o.pick === chosen;
    return (
      <button key={o.key} ref={el => { if (el) tiles.current.set(o.key, el); else tiles.current.delete(o.key); }}
        type="button" role="option" className="icon-choice" aria-selected={selected} aria-label={o.label} title={o.label}
        tabIndex={o.key === tabStop ? 0 : -1}
        onFocus={() => { setFocused(o.key); setStop(o.key); }} onBlur={() => setFocused(null)} onClick={() => onChoose(o.pick)}
        style={{
          position: 'relative', width: grid.tile, height: grid.tile, padding: 0, border: 'none', borderRadius: 6, cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 16,
          // The chosen one is marked by its ring too, never by colour alone.
          background: selected ? '#eef2ff' : 'none', boxShadow: selected ? `inset 0 0 0 2px ${ACCENT}` : 'none',
          color: selected ? ACCENT : '#475569',
        }}>
        <FontAwesomeIcon icon={o.icon} aria-hidden />
        {marked?.has(o.pick) && <Dot color={selected ? ACCENT : MUTED} style={{ position: 'absolute', top: grid.dotInset, right: grid.dotInset }} />}
      </button>
    );
  };
  const tileGrid = (items: Slot[]) => (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${perRow}, ${grid.tile}px)`, columnGap: grid.gap, rowGap: grid.rowGap, width }}>
      {items.map(tile)}
    </div>
  );

  const searchBox = (
    <div style={{ position: 'relative' }}>
      <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden style={{
        position: 'absolute', left: phone ? 14 : 10, top: '50%', transform: 'translateY(-50%)', fontSize: phone ? 14 : 12, color: MUTED,
      }} />
      <input ref={box} className="icon-search" type="search" value={query} placeholder="Search icons" aria-label="Search icons"
        enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
        onChange={e => search(e.target.value)} onKeyDown={onBoxKeyDown}
        style={{
          width: '100%', boxSizing: 'border-box', height: phone ? 44 : 32, borderRadius: phone ? 10 : 6, border: `1px solid ${BORDER}`,
          padding: phone ? '0 44px 0 36px' : '0 30px 0 30px', fontSize: phone ? 16 : 13, color: '#0f172a', fontFamily: 'inherit', background: '#fff',
        }} />
      {query && (
        <button type="button" tabIndex={-1} aria-label="Clear search" onClick={clear} style={{
          position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', width: phone ? 44 : 28, height: phone ? 44 : 28,
          padding: 0, border: 'none', background: 'none', color: MUTED, fontSize: 12, cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <FontAwesomeIcon icon={faXmark} aria-hidden />
        </button>
      )}
    </div>
  );

  const noMatch = (
    <div style={{ paddingTop: 16, width, maxWidth: '100%' }}>
      <p style={{ margin: 0, fontSize: 13, color: '#475569', overflowWrap: 'anywhere' }}>No icons match “{query.trim()}”.</p>
      <button type="button" className="icon-text-btn" onClick={clear} style={{
        marginTop: 8, height: phone ? 44 : 28, padding: 0, border: 'none', background: 'none', color: ACCENT,
        fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
      }}>Clear search</button>
    </div>
  );

  return (
    <div ref={outer}>
      {searchBox}
      <div ref={region} style={{
        position: 'relative', marginTop: 8,
        ...(phone ? { minHeight: held } : { height: REGION_HEIGHT, overflowY: 'auto', overscrollBehavior: 'contain', width: width + 12 }),
      }}>
        {shown.length === 0 ? noMatch : (
          <div role="listbox" aria-label={title} onKeyDown={onGridKeyDown} style={{ width }}>
            {searching ? tileGrid(shown) : sections.map((sec, i) => {
              const headingId = `icon-group-${i}`;
              return (
                <div key={sec.group ?? i} role="group" aria-labelledby={headingId} style={{ marginTop: i ? grid.groupGap : 0 }}>
                  <div id={headingId} style={{ fontSize: grid.heading, fontWeight: 600, color: MUTED, marginBottom: 8 }}>{sec.group}</div>
                  {tileGrid(sec.items)}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div style={{ borderTop: '1px solid #eceef2', marginTop: 8, paddingTop: 8, fontSize: grid.caption, color: MUTED, lineHeight: 1.4 }}>
        {/* The label is each tile's own name to a screen reader already; only line 2 is read out. */}
        <div aria-hidden style={line}>{label}</div>
        <div aria-live="polite" style={{ ...line, display: 'flex', alignItems: 'center', gap: 6 }}>
          {note ?? (anyMarked && <><Dot color={MUTED} /><span>Used by another value</span></>)}
        </div>
        <span aria-live="polite" style={HIDDEN}>{searching ? iconCountText(shown.length) : ''}</span>
      </div>
    </div>
  );
}
