import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { ICON_ACCENT, ICON_ACCENT_VIOLET, ICON_BORDER as BORDER, ensureIconChoiceStyles } from './iconChoiceStyles.js';
import { PHONE_POPUP_BACKDROP_CLASS, PHONE_POPUP_CLASS, PHONE_POPUP_CSS, PHONE_POPUP_MAX_HEIGHT, phonePopupBackdrop } from './phonePopup.js';
import { useScrollLock } from '../../hooks/useScrollLock.js';

// The grid of icons to choose one from (UI-CONVENTIONS §5 "Core value icons" → Picker): a popover under its button on a
// desktop (flips up when there's no room), a centred pop-up on a phone — title, grid, Cancel (never a bottom sheet). A
// listbox: it opens on the chosen tile; arrows move (left / right 1, up / down one row), Home / End; Return / Space / a
// click chooses and closes; Escape, Tab or a click outside closes with no change. Used by the earning rule / reward
// form and the staff guide's icon. The core values' large set is chosen inline in its pop-up instead
// (SearchableIconChoices).

/**
 * `key` is what's stored; `label` says what the picture is: the hover and screen-reader text, and the caption. A searchable
 * set also has its `group` (the heading it's drawn under) and `words` (lower case, what people would search it by).
 */
export interface IconChoice { key: string; icon: IconDefinition; label: string; group?: string; words?: string }

const POPOVER_GAP = 4;
const EDGE = 8;
/** Tile size, the gap between tiles and between rows: desktop and phone. */
const GRID = { desktop: { tile: 36, gap: 4, rowGap: 8 }, phone: { tile: 44, gap: 8, rowGap: 12 } } as const;
/** The chosen tile's icon + ring, and its tint: indigo in the admin app, violet in the staff app. */
const ACCENTS = {
  indigo: { ring: ICON_ACCENT, tint: '#eef2ff', className: 'icon-choice' },
  violet: { ring: ICON_ACCENT_VIOLET, tint: '#f5f3ff', className: 'icon-choice icon-choice--violet' },
} as const;

export interface IconChoicesProps {
  /** The button it opens from: the popover sits under it. */
  anchor: React.RefObject<HTMLButtonElement | null>;
  options: readonly IconChoice[];
  perRow: number;
  chosen: string;
  /** The pop-up's title on a phone, and the listbox's name: "Icon for Kindness". */
  title: string;
  /** A second caption line about the focused icon (core values: "Integrity has this icon too."), read out when it changes. */
  noteFor?: (key: string) => string | null;
  phone: boolean;
  /** `violet` in the staff app (the staff guide's icon); indigo otherwise. */
  accent?: keyof typeof ACCENTS;
  onChoose: (key: string) => void;
  /** `refocus`: put focus back on the button (not after a click elsewhere, which moves it there). */
  onClose: (refocus: boolean) => void;
}

/** The small set's plain grid (the earning rule / reward form's 9). */
export default function IconChoices({ anchor, options, perRow, chosen, title, noteFor, phone, accent = 'indigo', onChoose, onClose }: IconChoicesProps) {
  // On a phone the page behind scrolls, so a pop-up holds it still (UI-CONVENTIONS §5).
  useScrollLock(!!phone);
  const look = ACCENTS[accent];
  const panel = useRef<HTMLDivElement>(null);
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const cancel = useRef<HTMLButtonElement>(null);
  // Phone: only a press that starts AND ends on the backdrop closes — not a drag out of the card.
  const pressedBackdrop = useRef(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [focused, setFocused] = useState(chosen);
  const grid = phone ? GRID.phone : GRID.desktop;
  const width = perRow * grid.tile + (perRow - 1) * grid.gap;
  useLayoutEffect(ensureIconChoiceStyles, []);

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

  // A phone's pop-up closes from its backdrop and Cancel. Pointer, not mouse, events: iOS sends no mouse events for taps.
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
   * Anywhere in the popover or pop-up: Escape closes with no change. Tab closes the popover; in the pop-up it stays inside,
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
            <button key={o.key} ref={el => { tiles.current[i] = el; }} type="button" role="option" className={look.className}
              aria-selected={selected} aria-label={o.label} title={o.label} tabIndex={o.key === focused ? 0 : -1}
              onFocus={() => setFocused(o.key)} onClick={() => onChoose(o.key)}
              style={{
                width: grid.tile, height: grid.tile, padding: 0, border: 'none', borderRadius: 6, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 16,
                // The chosen one is marked by its ring too, never by colour alone.
                background: selected ? look.tint : 'none', boxShadow: selected ? `inset 0 0 0 2px ${look.ring}` : 'none',
                color: selected ? look.ring : '#475569',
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
    <div className={PHONE_POPUP_BACKDROP_CLASS} onPointerDown={e => { pressedBackdrop.current = e.target === e.currentTarget; }}
      onClick={e => { if (pressedBackdrop.current && e.target === e.currentTarget) onClose(true); pressedBackdrop.current = false; }} style={phonePopupBackdrop(9999)}>
      <style>{PHONE_POPUP_CSS}</style>
      {/* A centred card that hugs the grid; a long set scrolls inside it (3 px of room for the focus ring), the title and Cancel staying in view. */}
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} className={PHONE_POPUP_CLASS} onClick={e => e.stopPropagation()} onKeyDown={onPanelKeyDown} style={{
        maxWidth: '100%', maxHeight: PHONE_POPUP_MAX_HEIGHT, boxSizing: 'border-box', background: '#fff', borderRadius: 20, padding: '16px 12px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', boxShadow: '0 24px 60px rgba(15,23,42,0.25)',
      }}>
        <h2 style={{ margin: 0, padding: '0 12px 16px', fontSize: 16, fontWeight: 700, color: '#0f172a', overflowWrap: 'anywhere', alignSelf: 'stretch', textAlign: 'center', flexShrink: 0 }}>{title}</h2>
        <div style={{ minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', maxWidth: 'calc(100% + 6px)', padding: 3, margin: '0 -3px' }}>{choices}</div>
        <button ref={cancel} type="button" onClick={() => onClose(true)} style={{
          display: 'block', width: '100%', marginTop: 16, minHeight: 48, flexShrink: 0, border: `1px solid ${BORDER}`, borderRadius: 10,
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
