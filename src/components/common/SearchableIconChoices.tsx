import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { IconChoice, IconChoicesProps } from './IconChoices.js';
import { ICON_ACCENT as ACCENT, ICON_BORDER as BORDER, ensureIconChoiceStyles } from './iconChoiceStyles.js';
import { iconCountText, iconRows, iconSections, rowStep } from './iconSearch.js';

// A large set of icons to choose one from — the core values' 62 (UI-CONVENTIONS §5 "Core value icons" → Picker): a search
// box over the icons under their group headings; while searching, one grid of what matches. Its size is fixed while open,
// so filtering never makes it shrink, jump or flip. Desktop: a 380-wide popover under the button (above it when there's no
// room), focus in the search box. Phone: a sheet 85% of the screen tall with Cancel, focus on the chosen tile (the
// keyboard would cover the icons).

const POPOVER_GAP = 4;
const EDGE = 8;
/** The scroll area's height on a desktop: this, or less when the window has less room — never under the minimum. */
const REGION = { max: 320, min: 160 } as const;
const GRID = {
  desktop: { tile: 36, gap: 4, rowGap: 8, groupGap: 16, heading: 12, dotInset: 3, caption: 12 },
  phone: { tile: 44, gap: 8, rowGap: 8, groupGap: 24, heading: 13, dotInset: 5, caption: 13 },
} as const;
const MUTED = '#64748b';
const HIDDEN: React.CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };

/** The 6 px "used by another value" dot. */
function Dot({ color, style }: { color: string; style?: React.CSSProperties }) {
  return <span aria-hidden style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0, ...style }} />;
}

export default function SearchableIconChoices({ anchor, options, perRow, chosen, title, noteFor, phone, onChoose, onClose, marked }: IconChoicesProps) {
  const panel = useRef<HTMLDivElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const tiles = useRef(new Map<string, HTMLButtonElement>());
  const [place, setPlace] = useState<{ top: number; left: number; height: number } | null>(null);
  const [query, setQuery] = useState('');
  /** The tile with focus (the grid's one Tab stop); null while focus is in the search box. */
  const [focused, setFocused] = useState<string | null>(null);
  /** The tile the grid's Tab stop sits on when focus isn't in it. */
  const [stop, setStop] = useState(chosen);
  const grid = phone ? GRID.phone : GRID.desktop;
  const width = perRow * grid.tile + (perRow - 1) * grid.gap;
  useLayoutEffect(ensureIconChoiceStyles, []);

  const sections = useMemo(() => iconSections(options, query), [options, query]);
  const searching = sections.length === 1 && sections[0].group === null && query.trim() !== '';
  const shown = useMemo(() => sections.flatMap(s => s.items), [sections]);
  const rows = useMemo(() => iconRows(sections, perRow), [sections, perRow]);
  const tabStop = shown.some(o => o.key === stop) ? stop : shown[0]?.key ?? null;
  const anyMarked = !!marked && options.some(o => marked.has(o.key));

  // Desktop: the scroll area as tall as the room allows (320 at most, never under 160), then under the button, or above
  // it when there's no room below. Measured once on opening, so searching never moves or resizes it.
  useLayoutEffect(() => {
    if (phone || !anchor.current || !panel.current || !region.current) return;
    const r = anchor.current.getBoundingClientRect();
    const chrome = panel.current.offsetHeight - region.current.offsetHeight;
    const below = window.innerHeight - EDGE - r.bottom - POPOVER_GAP;
    const above = r.top - POPOVER_GAP - EDGE;
    const height = Math.max(REGION.min, Math.min(REGION.max, Math.max(below, above) - chrome));
    const h = chrome + height;
    const top = h <= below ? r.bottom + POPOVER_GAP : Math.max(EDGE, r.top - POPOVER_GAP - h);
    setPlace({ top, left: Math.max(EDGE, Math.min(r.left, window.innerWidth - panel.current.offsetWidth - EDGE)), height });
  }, [phone, anchor]);

  /** Scroll the area just enough to show a tile (with its group heading when it's in a group's first row). */
  const reveal = (key: string, centre = false) => {
    const tile = tiles.current.get(key);
    const area = region.current;
    if (!tile || !area) return;
    const top = tile.offsetTop;
    const bottom = top + tile.offsetHeight;
    if (centre) { area.scrollTop = Math.max(0, top - (area.clientHeight - tile.offsetHeight) / 2); return; }
    const headroom = grid.heading + 8 + 4;
    if (top - headroom < area.scrollTop) area.scrollTop = Math.max(0, top - headroom);
    else if (bottom > area.scrollTop + area.clientHeight) area.scrollTop = bottom - area.clientHeight + 4;
  };

  // On opening (once the popover is placed: a hidden one can't take focus): the chosen tile in view; focus in the search
  // box on a desktop, on the chosen tile on a phone.
  const opened = phone || place !== null;
  useEffect(() => {
    if (!opened) return;
    reveal(chosen, true);
    if (phone) tiles.current.get(chosen)?.focus({ preventScroll: true });
    else box.current?.focus({ preventScroll: true });
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each change of the search starts the results from the top.
  useEffect(() => { if (region.current) region.current.scrollTop = 0; }, [query]);

  // The popover closes on a click outside it or its button, and when the page scrolls or resizes (a fixed popover would
  // float away from its button). The phone's sheet closes from its backdrop and Cancel.
  useEffect(() => {
    if (phone) return;
    const outside = (e: PointerEvent) => {
      if (panel.current?.contains(e.target as Node) || anchor.current?.contains(e.target as Node)) return;
      onClose(false);
    };
    const scrolled = (e: Event) => { if (!panel.current?.contains(e.target as Node)) onClose(false); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', scrolled);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', scrolled);
    };
  }, [phone, anchor, onClose]);

  const focusTile = (key: string | null | undefined) => {
    if (!key) return;
    reveal(key);
    tiles.current.get(key)?.focus({ preventScroll: true });
  };
  const focusBox = () => box.current?.focus({ preventScroll: true });
  const clear = () => { setQuery(''); focusBox(); };

  const onBoxKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const text = query.trim() !== '';
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (query) setQuery(''); else onClose(true);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (phone) { box.current?.blur(); return; } // the keyboard's Search just hides the keyboard
      if (text && shown[0]) onChoose(shown[0].key);
      return;
    }
    if (phone) return;
    if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); e.stopPropagation(); onClose(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'Tab') {
      e.preventDefault(); e.stopPropagation();
      if (shown.length === 0) { if (e.key === 'Tab') onClose(true); return; }
      focusTile(shown.some(o => o.key === chosen) ? chosen : shown[0].key);
    }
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
      setQuery(q => q + e.key);
      focusBox();
    }
  };

  /** Anywhere in the panel: Escape closes with no change; on a desktop Tab from the grid closes, Shift+Tab goes to the box. */
  const onPanelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); return; }
    if (phone || e.key !== 'Tab' || !focused) return;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey) focusBox(); else onClose(true);
  };

  // Caption: the focused tile's label, else the chosen one's; line 2 who else has it, else the dot's key.
  const captionKey = focused ?? chosen;
  const label = options.find(o => o.key === captionKey)?.label ?? '';
  const note = noteFor?.(captionKey) ?? null;
  const line: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minHeight: '1.4em' };

  const tile = (o: IconChoice) => {
    const selected = o.key === chosen;
    return (
      <button key={o.key} ref={el => { if (el) tiles.current.set(o.key, el); else tiles.current.delete(o.key); }}
        type="button" role="option" className="icon-choice" aria-selected={selected} aria-label={o.label} title={o.label}
        tabIndex={o.key === tabStop ? 0 : -1}
        onFocus={() => { setFocused(o.key); setStop(o.key); }} onBlur={() => setFocused(null)} onClick={() => onChoose(o.key)}
        style={{
          position: 'relative', width: grid.tile, height: grid.tile, padding: 0, border: 'none', borderRadius: 6, cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 16,
          // The chosen one is marked by its ring too, never by colour alone.
          background: selected ? '#eef2ff' : 'none', boxShadow: selected ? `inset 0 0 0 2px ${ACCENT}` : 'none',
          color: selected ? ACCENT : '#475569',
        }}>
        <FontAwesomeIcon icon={o.icon} aria-hidden />
        {marked?.has(o.key) && <Dot color={selected ? ACCENT : MUTED} style={{ position: 'absolute', top: grid.dotInset, right: grid.dotInset }} />}
      </button>
    );
  };
  const tileGrid = (items: IconChoice[]) => (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${perRow}, ${grid.tile}px)`, columnGap: grid.gap, rowGap: grid.rowGap, width }}>
      {items.map(tile)}
    </div>
  );

  const search = (
    <div style={{ position: 'relative', width: phone ? 'auto' : width, margin: phone ? '8px 16px 0' : 0, flexShrink: 0 }}>
      <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden style={{
        position: 'absolute', left: phone ? 14 : 10, top: '50%', transform: 'translateY(-50%)', fontSize: phone ? 14 : 12, color: MUTED,
      }} />
      <input ref={box} className="icon-search" type="search" value={query} placeholder="Search icons" aria-label="Search icons"
        enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
        onChange={e => setQuery(e.target.value)} onKeyDown={onBoxKeyDown}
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
    <div style={{ paddingTop: 16, width }}>
      <p style={{ margin: 0, fontSize: 13, color: '#475569', overflowWrap: 'anywhere' }}>No icons match “{query.trim()}”.</p>
      <button type="button" className="icon-text-btn" onClick={clear} style={{
        marginTop: 8, height: phone ? 44 : 28, padding: 0, border: 'none', background: 'none', color: ACCENT,
        fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
      }}>Clear search</button>
    </div>
  );

  const scrollArea = (
    <div ref={region} style={{
      position: 'relative', overflowY: 'auto', overscrollBehavior: 'contain', marginTop: 8,
      ...(phone ? { flex: 1, minHeight: 0, display: 'flex', justifyContent: 'center', paddingBottom: 8 } : { height: place?.height ?? REGION.max }),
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
  );

  const caption = (
    <div style={{
      borderTop: '1px solid #eceef2', marginTop: phone ? 0 : 8, paddingTop: 8, fontSize: grid.caption, color: MUTED, lineHeight: 1.4,
      ...(phone ? { padding: '8px 16px', paddingBottom: 'calc(8px + env(safe-area-inset-bottom))', flexShrink: 0 } : { width }),
    }}>
      {/* The label is each tile's own name to a screen reader already; only line 2 is read out. */}
      <div aria-hidden style={line}>{label}</div>
      <div aria-live="polite" style={{ ...line, display: 'flex', alignItems: 'center', gap: 6 }}>
        {note ?? (anyMarked && <><Dot color={MUTED} /><span>Used by another value</span></>)}
      </div>
      <span aria-live="polite" style={HIDDEN}>{searching ? iconCountText(shown.length) : ''}</span>
    </div>
  );

  // Ids for headings must be unique on the page: there's only ever one picker open.
  return ReactDOM.createPortal(phone ? (
    <div onClick={() => onClose(true)} style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.35)', display: 'flex', alignItems: 'flex-end' }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} onKeyDown={onPanelKeyDown} style={{
        width: '100%', height: '85dvh', maxHeight: 720, background: '#fff', borderRadius: '14px 14px 0 0', paddingTop: 8,
        display: 'flex', flexDirection: 'column', boxSizing: 'border-box',
      }}>
        <span aria-hidden style={{ width: 36, height: 5, borderRadius: 3, background: '#cbd5e1', alignSelf: 'center', flexShrink: 0 }} />
        <div style={{ position: 'relative', height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, padding: '0 88px' }}>
          <button type="button" onClick={() => onClose(true)} style={{
            position: 'absolute', left: 8, top: 0, height: 44, padding: '0 8px', border: 'none', background: 'none',
            color: ACCENT, fontSize: 16, fontFamily: 'inherit', cursor: 'pointer',
          }}>Cancel</button>
          <span style={{ fontSize: 16, fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
        </div>
        {search}
        {scrollArea}
        {caption}
      </div>
    </div>
  ) : (
    <div ref={panel} role="dialog" aria-label={title} onKeyDown={onPanelKeyDown} style={{
      position: 'fixed', zIndex: 9999, top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? 'visible' : 'hidden',
      // 380 wide with its padding: the 9-tile grid (356) sets the width.
      background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 8, padding: 12,
      boxShadow: '0 4px 16px rgba(15,23,42,.12)',
    }}>
      {search}
      {scrollArea}
      {caption}
    </div>
  ), document.body);
}
