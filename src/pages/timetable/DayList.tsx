import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { PERSONAL_BLOCK, blockFill } from '../../utils/blockFill.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { categoryTone } from '../../components/common/categoryTone.js';
import { clock } from '../planner/timeline.js';
import { useNow } from './useNow.js';
import { useFocusNow, type FocusNow } from './focusNow.js';
import { STAFF } from '../../components/common/staffTheme.js';
import { AddLink, BLOCK_RADIUS, ClashMark, ClassChip, DAY_C, type GridItem } from './DayCard.js';
import { PLAN_MAX_MINUTES, TALL_FREE_MINUTES, columnTime, dayAgenda, durationText, shortRange, type AgendaRow } from './dayAgenda.js';

// Staff app → Timetable on a phone → the Planner (your own Mine; user, 2026-12-28: "the planner should show like before"):
// the day as an agenda — a one-line time column, each lesson, school task and personal task, the free time inside your
// working hours with "+ Add task" on it, the end of the day with a hairline, and today's now line.

const C = { ...DAY_C, freeFill: STAFF.lilacSoft, freeEdge: '#c4b5fd', endLine: STAFF.hairline };

/** The time column: "8:30 AM", one quiet line (user's mock-up, 2026-12-27). */
const TIME_W = 72;
const TIME: React.CSSProperties = { flex: 'none', width: TIME_W, fontSize: 15, fontWeight: 600, lineHeight: '20px', color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

type AddAt = (startMinute: number, durationMinutes: number) => void;

/**
 * The Planner's agenda. `work`: your working hours today, to show free time in (null: none — a day off, hours not set).
 * `onAdd`: "Add task" on a free time — a new task on it (at most an hour).
 */
export function DayList({ items, day, notice, focus, work, onAdd }: {
  items: GridItem[]; day: number; notice: string | null;
  /** When to open at now: the row holding now comes to the middle of the screen. */
  focus: FocusNow;
  work: { from: number; to: number } | null;
  onAdd: AddAt;
}) {
  const date = useNow();
  const nowMinute = (date.getDay() + 6) % 7 === day ? date.getHours() * 60 + date.getMinutes() : null;
  const rows = dayAgenda(items, work);
  const target = nowRow(rows, nowMinute);
  const anchor = useFocusNow(focus, target === null ? null : rows[target].startMinute);
  const line = nowLine(rows, nowMinute);
  return (
    <div style={{ marginTop: 8 }}>
      {notice && <div role="note" style={{ padding: '0 2px 10px', fontSize: 14, fontWeight: 700, color: C.strong }}>{notice}</div>}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {rows.map((row, i) => {
          const isNow = nowMinute !== null && row.kind !== 'end' && nowMinute >= row.startMinute && nowMinute < row.startMinute + rowLength(row);
          const focusAnchor = i === target && <div ref={anchor} aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />;
          const nowMark = line?.row === i && <NowLine at={line.at} />;
          const time = `${columnTime(row.startMinute).hm} ${columnTime(row.startMinute).half}`;
          return (
            // The end: its time with a hairline running from it to the edge (the mock-up), not a row of its own above.
            row.kind === 'end' ? (
              <li key={i} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0 14px' }}>
                {focusAnchor}
                <span aria-hidden style={TIME}>{time}</span>
                <span style={SR_ONLY}>Ends {clock(row.startMinute)}</span>
                <span aria-hidden style={{ flex: 1, height: 1, background: C.endLine }} />
                {nowMark}
              </li>
            ) : (
              <li key={i} aria-current={isNow ? 'time' : undefined} style={{ position: 'relative', display: 'flex', gap: 10, padding: '8px 0', borderTop: `1px solid ${C.hairline}` }}>
                {focusAnchor}
                <div style={{ flex: 'none', width: TIME_W, paddingTop: 10 }}>
                  <div aria-hidden style={TIME}>{time}</div>
                  {isNow && <span style={SR_ONLY}>Now</span>}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}><RowBody row={row} onAdd={onAdd} /></div>
                {nowMark}
              </li>
            )
          );
        })}
      </ol>
    </div>
  );
}

/**
 * The row to bring to the middle at now: the one holding it (the first, where items overlap) — or, in a gap too short to
 * show (under 15 min), the row before it. Null when now is outside the day shown (another day, before it starts, after it ends).
 */
function nowRow(rows: AgendaRow<GridItem>[], now: number | null): number | null {
  if (now === null || !rows.length || now < rows[0].startMinute || now > rows[rows.length - 1].startMinute) return null;
  const holding = rows.findIndex(r => r.startMinute <= now && now < r.startMinute + rowLength(r));
  if (holding >= 0) return holding;
  const before = rows.filter(r => r.startMinute <= now).pop()!;
  return rows.indexOf(rows.find(r => r.startMinute === before.startMinute)!);
}

/**
 * Where today's now line goes: across the entry holding now, as far down it as now is through it (a slim row: its top); between entries, on
 * the boundary (the next row's top); before the first, at its top; after the end, under the end. Null on another day.
 */
function nowLine(rows: AgendaRow<GridItem>[], now: number | null): { row: number; at: number | 'top' | 'bottom' } | null {
  if (now === null || !rows.length) return null;
  const holding = rows.findIndex(r => r.kind !== 'end' && r.startMinute <= now && now < r.startMinute + rowLength(r));
  if (holding >= 0) {
    const r = rows[holding];
    // A slim row (free time under an hour, a school task's one-line row — under ~60 px) has the line on its top edge, so it
    // never runs through the text like a strikethrough; a tall one has it as far down as now is through it.
    const slim = (r.kind === 'free' && r.durationMinutes < TALL_FREE_MINUTES) || (r.kind === 'item' && r.item.kind === 'task');
    return { row: holding, at: slim ? 'top' : (now - r.startMinute) / rowLength(r) };
  }
  const next = rows.findIndex(r => r.startMinute > now);
  return next >= 0 ? { row: next, at: 'top' } : { row: rows.length - 1, at: 'bottom' };
}

/**
 * The now line: 2 px violet from just past the time column (its dot sits in the gap) across the entry. Laid over the row
 * (so nothing moves), `at` = how far through the entry (inside the row's 8 px padding), or the row's top / bottom edge.
 * Decorative — screen readers hear "Now" on the row holding it.
 */
function NowLine({ at }: { at: number | 'top' | 'bottom' }) {
  const top = at === 'top' ? '0px' : at === 'bottom' ? '100%' : `calc(8px + ${at} * (100% - 16px))`;
  return (
    <div aria-hidden data-now-line style={{ position: 'absolute', top, left: TIME_W + 5, right: 0, height: 2, marginTop: -1, background: C.accent, zIndex: 2, pointerEvents: 'none' }}>
      <span style={{ position: 'absolute', left: -5, top: -4, width: 10, height: 10, borderRadius: '50%', background: C.accent }} />
    </div>
  );
}

const rowLength = (r: AgendaRow<GridItem>) => (r.kind === 'item' ? r.item.durationMinutes : r.kind === 'free' ? r.durationMinutes : 0);

function RowBody({ row, onAdd }: { row: Exclude<AgendaRow<GridItem>, { kind: 'end' }>; onAdd: AddAt }) {
  if (row.kind === 'free') return <FreeTime startMinute={row.startMinute} minutes={row.durationMinutes} onAdd={onAdd} />;
  const it = row.item;
  if (it.kind === 'personal') return <PersonalRow it={it} />;
  if (it.kind === 'task') return <SchoolTaskRow it={it} />;
  return <LessonRow it={it} />;
}

/** A lesson: its colour's wash with a bar in its colour; the class chip (or who teaches it) beside the title. */
function LessonRow({ it }: { it: GridItem }) {
  return (
    <div style={{ padding: '10px 12px', background: blockFill(it.color, false), borderLeft: `4px solid ${it.color}`, borderRadius: BLOCK_RADIUS }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 2 }}>
        <span style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.3, color: C.heading, overflowWrap: 'anywhere' }}>{it.name}</span>
        {it.chip && <ClassChip name={it.chip} color={it.color} fontSize={13} />}
        {it.beside && <span style={{ fontSize: 14, fontWeight: 600, color: C.text, fontStyle: it.subMuted ? 'italic' : 'normal' }}>{it.beside}</span>}
      </div>
      <div style={{ marginTop: 2, fontSize: 14, color: C.text, fontVariantNumeric: 'tabular-nums' }}>
        {shortRange(it.startMinute, it.durationMinutes)}{it.where && ` · ${it.where}`}
      </div>
    </div>
  );
}

/** A school task (e.g. Lunch break): a grey row with its category's colour on the bar and the icon (BR-TCAT-17), its title, how long on the right. */
function SchoolTaskRow({ it }: { it: GridItem }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '8px 12px', boxSizing: 'border-box', background: C.taskFill, borderLeft: `4px solid ${it.color}`, borderRadius: BLOCK_RADIUS }}>
      {it.icon && <FontAwesomeIcon icon={it.icon} aria-hidden style={{ flex: 'none', fontSize: 15, color: categoryTone(it.color).fg }} />}
      <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 800, color: C.text, overflowWrap: 'anywhere' }}>
        <span style={SR_ONLY}>Task, </span>{it.name}<span style={SR_ONLY}>, {shortRange(it.startMinute, it.durationMinutes)}</span>
      </span>
      <span aria-hidden style={{ flex: 'none', fontSize: 14, color: C.muted }}>{durationText(it.durationMinutes)}</span>
    </div>
  );
}

/** Their own task: the outlined look; tapping it opens its sheet. */
function PersonalRow({ it }: { it: GridItem }) {
  const body = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <FontAwesomeIcon icon={faUser} aria-hidden style={{ flex: 'none', fontSize: 13, color: C.accent }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 800, color: C.heading, overflowWrap: 'anywhere' }}>
          <span style={SR_ONLY}>{it.whose === 'their' ? 'Their' : 'Your'} task, </span>{it.name}
        </span>
        <ClashMark clashes={it.clashes} outside={it.outside} whose={it.whose ?? 'your'} />
      </div>
      <div style={{ marginTop: 2, fontSize: 14, color: C.text, fontVariantNumeric: 'tabular-nums' }}>{shortRange(it.startMinute, it.durationMinutes)}</div>
    </>
  );
  const frame: React.CSSProperties = { ...PERSONAL_BLOCK, display: 'block', width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: BLOCK_RADIUS, textAlign: 'left', color: C.strong };
  return it.onOpen
    ? <button type="button" onClick={it.onOpen} className="kc-ptask kc-press-row" style={{ ...frame, font: 'inherit', cursor: 'pointer' }}>{body}</button>
    : <div style={frame}>{body}</div>;
}

/**
 * Free time inside your working hours: an hour or more is a tall box, shorter a slim row; light violet with a solid edge
 * (never dashed — user), each with "+ Add task" (a violet text link, named with the free time so each is told apart from
 * the header's).
 */
function FreeTime({ startMinute, minutes, onAdd }: { startMinute: number; minutes: number; onAdd: AddAt }) {
  const box: React.CSSProperties = { background: C.freeFill, border: `1px solid ${C.freeEdge}`, boxSizing: 'border-box' };
  const range = `${clock(startMinute)} – ${clock(startMinute + minutes)}`;
  const add = <AddLink onClick={() => onAdd(startMinute, Math.min(minutes, PLAN_MAX_MINUTES))} label={`Add task, ${range.replace('–', 'to')}`} />;
  if (minutes >= TALL_FREE_MINUTES) {
    return (
      <div style={{ ...box, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 132, padding: '16px 12px 8px', borderRadius: 14, textAlign: 'center' }}>
        <div style={{ fontSize: 18, fontWeight: 800, color: C.heading }}>{durationText(minutes)} free</div>
        <div style={{ fontSize: 14, color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{range}</div>
        <div style={{ marginTop: 4 }}>{add}</div>
      </div>
    );
  }
  return (
    <div style={{ ...box, display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 2px 0 12px', borderRadius: BLOCK_RADIUS }}>
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: C.text }}>
        {durationText(minutes)}<span style={SR_ONLY}> free, {range}</span>
      </span>
      {add}
    </div>
  );
}
