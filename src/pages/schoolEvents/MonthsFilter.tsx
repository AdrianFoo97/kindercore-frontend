import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faChevronDown } from '@fortawesome/free-solid-svg-icons';

// Event planning's months filter (user, 2026-12-03: "need a checkbox to select multiple months"; design: UI-CONVENTIONS
// §5). A toolbar pill that opens a popover: two presets (Active months, All months), then a tick box for each month with
// its event count. The boxes always show the months being listed — ticking edits that set (user's choice). Unticking
// the last month goes back to Active months — never an empty list. Changes apply as you tick; the popover stays open.

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MM = MONTH_NAMES.map((_, i) => String(i + 1).padStart(2, '0'));
export type MonthsPreset = 'active' | 'all';

/** What the pill reads: a preset's name; "April"; "April, May"; "March – May" for a run; else "5 months". */
export function monthsLabel(chosen: string[], preset: MonthsPreset | null): string {
  if (preset === 'active') return 'Active months';
  if (preset === 'all') return 'All months';
  const sorted = [...chosen].sort();
  const name = (m: string) => MONTH_NAMES[Number(m) - 1];
  if (sorted.length === 1) return name(sorted[0]);
  if (sorted.length === 2) return `${name(sorted[0])}, ${name(sorted[1])}`;
  const run = sorted.every((m, i) => i === 0 || Number(m) === Number(sorted[i - 1]) + 1);
  return run ? `${name(sorted[0])} – ${name(sorted[sorted.length - 1])}` : `${sorted.length} months`;
}

export default function MonthsFilter({ chosen, preset, hasActive, counts, onChoose, onPreset, height, grow }: {
  /** The months listed now ('MM'), whatever produced them. */
  chosen: string[];
  /** Which preset the list equals, if any. */
  preset: MonthsPreset | null;
  /** A past year has no active months. */
  hasActive: boolean;
  /** Events in each month ('MM' → n). */
  counts: Record<string, number>;
  onChoose: (months: string[]) => void;
  onPreset: (p: MonthsPreset) => void;
  height: number;
  grow: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const label = monthsLabel(chosen, preset);
  const picked = new Set(chosen);
  const rowH = grow ? 44 : 32;

  // Fixed under the pill (escapes the card's clipping; drawn inline so Tab goes pill → presets → months); on a phone the
  // toolbar's full width.
  useLayoutEffect(() => {
    if (!open || !button.current) { setAt(null); return; }
    const b = button.current.getBoundingClientRect();
    const width = grow ? window.innerWidth - 32 : 288;
    const left = grow ? 16 : Math.min(b.left, window.innerWidth - width - 8);
    const top = b.bottom + 4;
    setAt({ top, left, width, maxHeight: Math.min(400, window.innerHeight - top - 16) });
  }, [open, grow]);

  // Focus moves into it on open — once placed and visible (a hidden panel refuses focus).
  useEffect(() => { if (at) panel.current?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true }); }, [at]);

  useEffect(() => {
    if (!open) return;
    // The page scrolling moves the pill away from it; its own list scrolling (a phone) doesn't.
    // A resize comes from the window (not a node) and always closes; a scroll closes unless it's the panel's own list.
    const away = (ev: Event) => { if (!(ev.target instanceof Node) || !panel.current?.contains(ev.target)) setOpen(false); };
    window.addEventListener('scroll', away, true);
    window.addEventListener('resize', away);
    const outside = (ev: PointerEvent) => {
      const t = ev.target as Node;
      if (!button.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    // Escape closes the popover only (a pop-up behind it stays open), focus back on the pill.
    const escape = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', away, true); window.removeEventListener('resize', away);
    };
  }, [open]);

  const toggle = (m: string) => {
    const next = picked.has(m) ? chosen.filter(x => x !== m) : [...chosen, m];
    // Never an empty list: unticking the last month goes back to Active months (shown by its ✓).
    if (!next.length) onPreset(hasActive ? 'active' : 'all');
    else onChoose(next.sort());
  };

  const presetRow = (p: MonthsPreset, text: string) => (
    <button type="button" aria-pressed={preset === p} onClick={() => onPreset(p)} style={{
      display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: rowH, padding: '0 10px', border: 'none', borderRadius: 6,
      background: 'transparent', fontSize: 13, fontWeight: preset === p ? 600 : 400, color: '#334155', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
    }} className="months-row">
      <span style={{ width: 16, display: 'inline-flex', justifyContent: 'center' }}>{preset === p && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11, color: '#5a67d8' }} />}</span>
      {text}
    </button>
  );
  const monthRow = (m: string) => {
    const on = picked.has(m);
    return (
      <label key={m} className="months-row" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8, minHeight: rowH, padding: '0 10px', borderRadius: 6, cursor: 'pointer', fontSize: 13, color: '#334155', fontWeight: on ? 600 : 400 }}>
        <input type="checkbox" checked={on} onChange={() => toggle(m)} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
        <span aria-hidden style={{
          width: 16, height: 16, borderRadius: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: `1.5px solid ${on ? '#5a67d8' : '#cbd5e1'}`, background: on ? '#5a67d8' : '#fff', boxSizing: 'border-box',
        }}>{on && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 9, color: '#fff' }} />}</span>
        <span style={{ flex: 1 }}>{MONTH_NAMES[Number(m) - 1]}</span>
        {!!counts[m] && <span style={{ fontSize: 12, fontWeight: 400, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>{counts[m]}</span>}
      </label>
    );
  };

  return (
    <>
      <button ref={button} type="button" aria-haspopup="true" aria-expanded={open} aria-label={`Months: ${label}`} title={label} onClick={() => setOpen(o => !o)}
        className="pill-select" style={{
          display: 'inline-flex', alignItems: 'center', gap: 8, height, padding: '0 12px', boxSizing: 'border-box', borderRadius: 9,
          border: '1px solid #e2e8f0', background: '#fff', boxShadow: '0 1px 2px rgba(15,23,42,0.04)', cursor: 'pointer', fontFamily: 'inherit',
          ...(grow ? { flex: 1, minWidth: 0 } : { minWidth: 128 }),
        }}>
        <span style={{ flex: 1, minWidth: 0, textAlign: 'left', fontSize: 13, fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 10, color: '#64748b' }} />
      </button>
      {open && (
        <div ref={panel} role="group" aria-label="Months" style={{
          position: 'fixed', top: at?.top ?? 0, left: at?.left ?? 0, width: at?.width ?? 288, maxHeight: at?.maxHeight, overflowY: 'auto',
          visibility: at ? 'visible' : 'hidden', zIndex: 1000, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8,
          boxShadow: '0 8px 24px rgba(15,23,42,0.12)', padding: 4, boxSizing: 'border-box',
        }}>
          {hasActive && presetRow('active', 'Active months')}
          {presetRow('all', 'All months')}
          <div style={{ height: 1, background: '#eef0f4', margin: '4px 0' }} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gridAutoFlow: 'column', gridTemplateRows: 'repeat(6, auto)', columnGap: 4 }}>
            {MM.map(monthRow)}
          </div>
          <style>{'.months-row:hover { background: #f8fafc; } .months-row:focus-visible { box-shadow: 0 0 0 2px rgba(90,103,216,0.35); outline: none; } .months-row:has(input:focus-visible) { box-shadow: 0 0 0 2px rgba(90,103,216,0.35); }'}</style>
        </div>
      )}
    </>
  );
}
