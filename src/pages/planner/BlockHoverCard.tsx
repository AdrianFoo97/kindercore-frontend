import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarDay, faCircleExclamation, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';

// Operations Planner → rest on a block (1 s) to see everything about it — the week
// view's blocks are too narrow to show it all. The card lives outside the grid
// and is told what to show through a tiny store, so hovering never re-renders
// the (large) grid.

export interface BlockDetails {
  title: string;
  teachers: string[];
  className: string | null;
  when: string;
  notes: string | null;
  /** What is wrong with the block, worst first: red = breaks a rule / on someone not planned, amber = missing a subject or teacher. */
  problems?: { tone: 'red' | 'amber'; text: string }[];
  /** Task view: the title is the teacher, so the task shows as a row instead of "Teacher". */
  taskName?: string;
  /** Task view: each teacher's time on this task — per day and the week. */
  taskTime?: { teacher: string; days: { label: string; hours: string; current?: boolean }[]; week: string }[];
  color: string;
  /** Off its class's preferred days, e.g. "N1’s preferred day for Music: Friday" — a wish, never a problem (FB-121). */
  preferred?: string | null;
}

type State = { details: BlockDetails; x: number; y: number } | null;
let state: State = null;
const listeners = new Set<(s: State) => void>();
const emit = () => listeners.forEach(l => l(state));

/** The card appears only after resting on a block this long — moving across the week doesn't flash cards. */
export const HOVER_DELAY_MS = 1000;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Where the cursor is now — the card appears there. */
let cursor = { x: 0, y: 0 };
/** Show the card for a block at the cursor — after HOVER_DELAY_MS resting on it. */
export function showBlockHover(details: BlockDetails, x: number, y: number) {
  if (timer) clearTimeout(timer);
  cursor = { x, y };
  timer = setTimeout(() => { timer = null; state = { details, ...cursor }; emit(); }, HOVER_DELAY_MS);
}
/** The cursor moved on the block — before the card shows, follow it. */
export function moveBlockHover(x: number, y: number) { cursor = { x, y }; }
export function hideBlockHover() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (state) { state = null; emit(); }
}

const CARD_WIDTH = 240;
/** The card sits just below-right of the cursor tip. */
const CURSOR_OFFSET = 14;
const CARD_HEIGHT_GUESS = 140;
const EDGE = 8;

export default function BlockHoverCard() {
  const [s, setS] = useState<State>(state);
  useEffect(() => { listeners.add(setS); return () => { listeners.delete(setS); }; }, []);
  if (!s) return null;
  const { details: d } = s;
  // At the cursor; flips to the other side near the right / bottom edge so it stays on screen.
  const left = s.x + CURSOR_OFFSET + CARD_WIDTH > window.innerWidth - EDGE ? Math.max(EDGE, s.x - CURSOR_OFFSET - CARD_WIDTH) : s.x + CURSOR_OFFSET;
  const top = s.y + CURSOR_OFFSET + CARD_HEIGHT_GUESS > window.innerHeight - EDGE ? Math.max(EDGE, s.y - CURSOR_OFFSET - CARD_HEIGHT_GUESS) : s.y + CURSOR_OFFSET;
  return createPortal(
    <div role="tooltip" style={{
      position: 'fixed', left, top, width: CARD_WIDTH, zIndex: 2000, pointerEvents: 'none',
      background: '#fff', border: '1px solid #e2e8f0', borderLeft: `4px solid ${d.color}`, borderRadius: 10,
      boxShadow: '0 8px 24px rgba(15,23,42,0.14)', padding: '10px 12px', fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>{d.title}</div>
      {!!d.problems?.length && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
          {d.problems.map(p => (
            <div key={p.text} style={{ display: 'flex', gap: 6, fontSize: 12, lineHeight: 1.4, fontWeight: 600, color: p.tone === 'red' ? '#b91c1c' : '#b45309' }}>
              <FontAwesomeIcon icon={p.tone === 'red' ? faTriangleExclamation : faCircleExclamation} style={{ marginTop: 2, flexShrink: 0 }} />
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{p.text}</span>
            </div>
          ))}
        </div>
      )}
      {d.taskName ? <Row label="Task">{d.taskName}</Row> : <Row label="Teacher">{d.teachers.length ? d.teachers.join(', ') : 'Not assigned'}</Row>}
      {d.className && <Row label="Class">{d.className}</Row>}
      <Row label="When">{d.when}</Row>
      {d.notes && <Row label="Notes">{d.notes}</Row>}
      {d.preferred && (
        <div style={{ display: 'flex', gap: 6, marginTop: 8, fontSize: 12, lineHeight: 1.4, color: '#475569' }}>
          <FontAwesomeIcon icon={faCalendarDay} style={{ marginTop: 2, flexShrink: 0, fontSize: 11, color: '#64748b' }} />
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{d.preferred}</span>
        </div>
      )}
      {d.taskTime?.map(t => (
        <div key={t.teacher} style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', marginBottom: 2 }}>{d.taskTime!.length > 1 ? `${t.teacher} on this task` : 'On this task'}</div>
          {t.days.map(d => <Row key={d.label} label={d.label} current={d.current}>{d.hours}</Row>)}
          <Row label="Week"><b>{t.week}</b></Row>
        </div>
      ))}
    </div>,
    document.body,
  );
}

/** current = the hovered block's day: tinted + bold (not colour alone). */
function Row({ label, children, current }: { label: string; children: React.ReactNode; current?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 8, fontSize: 12, lineHeight: 1.5, ...(current && { background: '#eef2ff', borderRadius: 4, margin: '0 -4px', padding: '0 4px', fontWeight: 700 }) }}>
      <span style={{ width: 52, flexShrink: 0, color: current ? '#0f172a' : '#64748b' }}>{label}</span>
      <span style={{ color: current ? '#0f172a' : '#334155', minWidth: 0, overflowWrap: 'anywhere' }}>{children}</span>
    </div>
  );
}
