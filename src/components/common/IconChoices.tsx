import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

// The grid of icons to choose one from (UI-CONVENTIONS §5 "Core value icons" → Picker): a popover under its button on a
// desktop (flips up when there's no room), a bottom sheet on a phone with Cancel only. A listbox: it opens on the chosen
// tile; arrows move (left / right 1, up / down one row), Home / End; Return / Space / a click chooses and closes; Escape,
// Tab or a click outside closes with no change. Used by the core value icons and the earning rule / reward form.

/** `key` is what's stored; `label` says what the picture is: the hover and screen-reader text, and the caption. */
export interface IconChoice { key: string; icon: IconDefinition; label: string }

const ACCENT = '#5a67d8';
const BORDER = '#e2e8f0';
const POPOVER_GAP = 4;
const EDGE = 8;
const STYLE_ID = 'icon-choices-css';
/** Tile size, the gap between tiles and between rows: desktop and phone. */
const GRID = { desktop: { tile: 36, gap: 4, rowGap: 8 }, phone: { tile: 44, gap: 8, rowGap: 12 } } as const;

/** One stylesheet for every tile: hover tints only where there's a pointer that hovers. */
function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = `
    @media (hover: hover) { .icon-choice:not([aria-selected="true"]):hover { background: #f1f5f9; } }
    .icon-choice:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
  `;
  document.head.appendChild(el);
}

export default function IconChoices({ anchor, options, perRow, chosen, title, noteFor, phone, onChoose, onClose }: {
  /** The button it opens from: the popover sits under it. */
  anchor: React.RefObject<HTMLButtonElement | null>;
  options: readonly IconChoice[];
  perRow: number;
  chosen: string;
  /** The sheet's title on a phone, and the listbox's name: "Icon for Kindness". */
  title: string;
  /** A second caption line about the focused icon (core values: "Integrity has this icon too."), read out when it changes. */
  noteFor?: (key: string) => string | null;
  phone: boolean;
  onChoose: (key: string) => void;
  /** `refocus`: put focus back on the button (not after a click elsewhere, which moves it there). */
  onClose: (refocus: boolean) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const cancel = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [focused, setFocused] = useState(chosen);
  const grid = phone ? GRID.phone : GRID.desktop;
  const width = perRow * grid.tile + (perRow - 1) * grid.gap;
  useLayoutEffect(ensureStyles, []);

  // Under the button, or above it when there's no room below — measured after render, so the flip uses the real height.
  useLayoutEffect(() => {
    if (phone || !anchor.current || !panel.current) return;
    const r = anchor.current.getBoundingClientRect();
    const { offsetHeight: h, offsetWidth: w } = panel.current;
    const top = r.bottom + POPOVER_GAP + h <= window.innerHeight - EDGE ? r.bottom + POPOVER_GAP : Math.max(EDGE, r.top - POPOVER_GAP - h);
    setPos({ top, left: Math.max(EDGE, Math.min(r.left, window.innerWidth - w - EDGE)) });
  }, [phone, anchor]);

  // Opens on the chosen tile (once the popover is placed: a hidden one can't take focus). Only on opening and placing: a
  // caller's re-render (new options array) must not pull focus back from the tile the arrows moved to.
  useEffect(() => {
    tiles.current[Math.max(0, options.findIndex(o => o.key === chosen))]?.focus({ preventScroll: true });
  }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps

  // A phone's sheet closes from its backdrop and Cancel. Pointer, not mouse, events: iOS sends no mouse events for taps.
  useEffect(() => {
    if (phone) return;
    const outside = (e: PointerEvent) => {
      if (panel.current?.contains(e.target as Node) || anchor.current?.contains(e.target as Node)) return;
      onClose(false);
    };
    // A fixed popover would float away from its button: it closes when the page scrolls.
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

  const moveTo = (index: number) => tiles.current[Math.max(0, Math.min(options.length - 1, index))]?.focus({ preventScroll: true });
  /** Inside the grid: the arrow keys, Home and End. */
  const onGridKeyDown = (e: React.KeyboardEvent) => {
    const at = options.findIndex(o => o.key === focused);
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -perRow, ArrowDown: perRow };
    if (e.key in steps) { e.preventDefault(); moveTo(at + steps[e.key]); return; }
    if (e.key === 'Home') { e.preventDefault(); moveTo(0); return; }
    if (e.key === 'End') { e.preventDefault(); moveTo(options.length - 1); }
  };
  /**
   * Anywhere in the popover or sheet: Escape closes with no change. Tab closes the popover; in the sheet it stays inside,
   * going between the grid and Cancel.
   */
  const onPanelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' || (e.key === 'Tab' && !phone)) { e.preventDefault(); e.stopPropagation(); onClose(true); return; }
    if (e.key !== 'Tab') return;
    e.preventDefault();
    if (document.activeElement === cancel.current) moveTo(options.findIndex(o => o.key === focused));
    else cancel.current?.focus();
  };

  const label = options.find(o => o.key === focused)?.label ?? '';
  const note = noteFor?.(focused) ?? null;
  const choices = (
    <>
      <div role="listbox" aria-label={title} onKeyDown={onGridKeyDown}
        style={{ display: 'grid', gridTemplateColumns: `repeat(${perRow}, ${grid.tile}px)`, columnGap: grid.gap, rowGap: grid.rowGap, width }}>
        {options.map((o, i) => {
          const selected = o.key === chosen;
          return (
            <button key={o.key} ref={el => { tiles.current[i] = el; }} type="button" role="option" className="icon-choice"
              aria-selected={selected} aria-label={o.label} title={o.label} tabIndex={o.key === focused ? 0 : -1}
              onFocus={() => setFocused(o.key)} onClick={() => onChoose(o.key)}
              style={{
                width: grid.tile, height: grid.tile, padding: 0, border: 'none', borderRadius: 6, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 16,
                // The chosen one is marked by its ring too, never by colour alone.
                background: selected ? '#eef2ff' : 'none', boxShadow: selected ? `inset 0 0 0 2px ${ACCENT}` : 'none',
                color: selected ? ACCENT : '#475569',
              }}>
              <FontAwesomeIcon icon={o.icon} aria-hidden />
            </button>
          );
        })}
      </div>
      {/* The label is each tile's own name to a screen reader already; only the note is read out. */}
      <div style={{ marginTop: 8, width, fontSize: 12, color: '#64748b', lineHeight: 1.4, overflowWrap: 'anywhere' }}>
        <div aria-hidden>{label}</div>
        {noteFor && <div aria-live="polite">{note}</div>}
      </div>
    </>
  );

  return ReactDOM.createPortal(phone ? (
    <div onClick={() => onClose(true)} style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.35)', display: 'flex', alignItems: 'flex-end' }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} onKeyDown={onPanelKeyDown} style={{
        width: '100%', background: '#fff', borderRadius: '14px 14px 0 0', padding: '8px 0', paddingBottom: 'calc(8px + env(safe-area-inset-bottom))',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
      }}>
        {/* The grab handle, 8 above the title (4 here + the title's 4). */}
        <span aria-hidden style={{ width: 36, height: 5, borderRadius: 3, background: '#cbd5e1', marginBottom: 4, flexShrink: 0 }} />
        <p style={{ margin: 0, padding: '4px 24px 12px', fontSize: 13, color: '#64748b', overflowWrap: 'anywhere', alignSelf: 'stretch', textAlign: 'center' }}>{title}</p>
        {choices}
        <button ref={cancel} type="button" onClick={() => onClose(true)} style={{
          display: 'block', width: 'calc(100% - 32px)', margin: '16px 16px 0', minHeight: 48, border: `1px solid ${BORDER}`, borderRadius: 10,
          background: '#fff', color: '#334155', fontSize: 16, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
        }}>Cancel</button>
      </div>
    </div>
  ) : (
    <div ref={panel} onKeyDown={onPanelKeyDown} style={{
      position: 'fixed', zIndex: 9999, top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? 'visible' : 'hidden',
      background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 8, padding: 12, boxShadow: '0 4px 16px rgba(15,23,42,.12)',
    }}>
      {choices}
    </div>
  ), document.body);
}
