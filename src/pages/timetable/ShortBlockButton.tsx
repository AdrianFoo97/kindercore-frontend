import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { STAFF } from '../../components/common/staffTheme.js';

// A school block shorter than SHORT_BLOCK_MINUTES on the staff day grid (BR-PLAN-116; UI-CONVENTIONS "15-minute steps"):
// it draws one line, its name maybe cut, and a phone has no hover — so the whole block is a button, and a tap opens a
// small card at page level with the full name, the time and the class (or "Task"). Any tap elsewhere, a scroll or
// Escape closes it. Pressed it dims (the shared kc-press-row); its focus ring is in the page's stylesheet (`.kc-shortblock`).
// The card grows from the block (UI-CONVENTIONS §5 Timetable 6): faded and a touch small, to whole in 150 ms, from the
// corner nearest the block; Reduce Motion shows it at once. Closing is instant — a lingering card would be in the way.

/** Blocks shorter than this draw one line — the name only. */
export const SHORT_BLOCK_MINUTES = 30;
const CARD_WIDTH = 240;
/** Room the card needs below the block before it opens above it instead. */
const CARD_ROOM = 84;
const GROW = { duration: 150, easing: 'ease-out' };

export default function ShortBlockButton({ spoken, name, time, where, padding, children }: {
  /** What a screen reader hears: "Snack duty, 9:15 AM to 9:30 AM". */
  spoken: string;
  name: React.ReactNode; time: string;
  /** The class (or the teachers), or "Task". */
  where: string | null;
  padding: string;
  children: React.ReactNode;
}) {
  const [at, setAt] = useState<{ x: number; y: number; above: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const opened = !!at;
  useLayoutEffect(() => {
    if (!opened || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    card.current?.animate?.([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], GROW);
  }, [opened]);
  const cardId = useId();
  useEffect(() => {
    if (!at) return;
    const close = () => setAt(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAt(null); button.current?.focus(); } };
    // Next tick, so the tap that opened it doesn't close it.
    const id = setTimeout(() => { document.addEventListener('pointerdown', close); window.addEventListener('scroll', close, true); }, 0);
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(id); document.removeEventListener('pointerdown', close); window.removeEventListener('scroll', close, true); document.removeEventListener('keydown', onKey); };
  }, [at]);
  return (
    <>
      <button ref={button} type="button" className="kc-shortblock kc-press-row" aria-label={spoken} aria-expanded={!!at} aria-controls={at ? cardId : undefined}
        onPointerDown={e => e.stopPropagation()}
        onClick={e => {
          const b = e.currentTarget.getBoundingClientRect();
          const above = b.bottom + 4 + CARD_ROOM > window.innerHeight;
          setAt(cur => (cur ? null : { x: b.left, y: above ? Math.max(8, b.top - 4 - CARD_ROOM) : b.bottom + 4, above }));
        }}
        style={{ display: 'block', width: '100%', height: '100%', boxSizing: 'border-box', padding, border: 'none', background: 'none',
          textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
        {children}
      </button>
      {/* In a portal: the grid's stacked blocks would otherwise cover the card. */}
      {at && createPortal(
        <div ref={card} id={cardId} style={{
          position: 'fixed', left: Math.max(8, Math.min(at.x, window.innerWidth - CARD_WIDTH - 8)), top: at.y, zIndex: 60, width: CARD_WIDTH,
          boxSizing: 'border-box', padding: '10px 12px', background: STAFF.card, borderRadius: 16,
          boxShadow: '0 4px 14px rgba(15,23,42,0.12)', color: STAFF.plum, textAlign: 'left',
          transformOrigin: at.above ? 'bottom left' : 'top left',
        }}>
          <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>{name}</div>
          <div style={{ marginTop: 2, fontSize: 12, color: STAFF.ink, fontVariantNumeric: 'tabular-nums' }}>{time}</div>
          {where && <div style={{ marginTop: 2, fontSize: 12, color: STAFF.ink }}>{where}</div>}
        </div>,
        document.body,
      )}
    </>
  );
}
