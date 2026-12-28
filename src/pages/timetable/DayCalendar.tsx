import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { PERSONAL_BLOCK, blockFill } from '../../utils/blockFill.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { clock } from '../planner/timeline.js';
import { useNow } from './useNow.js';
import { useFocusNow, type FocusNow } from './focusNow.js';
import { sideBySide } from './timetableView.js';
import { shortRange } from './dayAgenda.js';
import { ClashMark, DAY_C, TAP_PX, type GridItem } from './DayCard.js';

// Staff app → Timetable on a phone → the Schedule (user, 2026-12-28: "just show it how google calendar works"): the day
// as a calendar — an hour ruler with faint hour lines, each lesson, school task and personal task as a block as tall as it
// lasts, free time as plain space, the time outside working hours lightly shaded, and today's now line. Nothing to add
// here: that's the Planner (DayList). A colleague's timetable and By class show only this.

const C = { ...DAY_C, hourLine: '#eceef2', offHours: '#f8fafc' };

/** Pixels per hour: 15 min is 16 px. */
const HOUR_PX = 64;
/** The hour ruler's width. */
const RULER = 56;
/** Under this a block shows its title only (its time is said to screen readers). */
const TIME_LINE_PX = 40;
/** A block never draws shorter than this. */
const MIN_BLOCK_PX = 22;

/**
 * The calendar day. `work`: their working hours today (null: none — a class, a day off, hours not set) — the hours shown
 * reach them, and the time outside them is shaded.
 */
export function DayCalendar({ items, day, notice, focus, work }: {
  items: GridItem[]; day: number; notice: string | null;
  /** When to open at now: the now line comes a third of the way down the screen. */
  focus: FocusNow;
  work: { from: number; to: number } | null;
}) {
  const starts = [...items.map(it => it.startMinute), ...(work ? [work.from] : [])];
  const ends = [...items.map(it => it.startMinute + it.durationMinutes), ...(work ? [work.to] : [])];
  const from = Math.floor(Math.min(...starts) / 60) * 60;
  const to = Math.ceil(Math.max(...ends) / 60) * 60;
  const y = (minute: number) => ((minute - from) / 60) * HOUR_PX;
  const hours: number[] = [];
  for (let m = from; m <= to; m += 60) hours.push(m);
  const lanes = sideBySide(items);

  const date = useNow();
  const nowMinute = (date.getDay() + 6) % 7 === day ? date.getHours() * 60 + date.getMinutes() : null;
  const showNow = nowMinute !== null && nowMinute >= from && nowMinute <= to;
  const anchor = useFocusNow(focus, showNow ? y(nowMinute) : null);

  return (
    <div style={{ marginTop: 4, paddingTop: 10, paddingBottom: 10 }}>
      {notice && <div role="note" style={{ padding: '0 2px 12px', fontSize: 14, fontWeight: 700, color: C.strong }}>{notice}</div>}
      <div style={{ position: 'relative', height: y(to) }}>
        {/* Outside their working hours: a very light shade, so the working day stands out. */}
        {work && [{ a: from, b: Math.max(from, work.from) }, { a: Math.min(to, work.to), b: to }].filter(s => s.b > s.a).map(s => (
          <div key={s.a} aria-hidden style={{ position: 'absolute', top: y(s.a), height: y(s.b) - y(s.a), left: RULER, right: 0, background: C.offHours }} />
        ))}
        {hours.map(m => (
          <div key={m} aria-hidden style={{ position: 'absolute', top: y(m), left: 0, right: 0, display: 'flex', alignItems: 'center', transform: 'translateY(-50%)' }}>
            <span style={{ width: RULER, paddingRight: 8, boxSizing: 'border-box', textAlign: 'right', fontSize: 13, fontWeight: 600, color: C.muted, whiteSpace: 'nowrap' }}>{clock(m)}</span>
            <span style={{ flex: 1, height: 1, background: C.hourLine }} />
          </div>
        ))}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, position: 'absolute', top: 0, bottom: 0, left: RULER, right: 0, zIndex: 1 }}>
          {items.map((it, i) => {
            const { lane, lanes: of } = lanes[i];
            const isNow = nowMinute !== null && it.startMinute <= nowMinute && nowMinute < it.startMinute + it.durationMinutes;
            const height = Math.max(y(it.startMinute + it.durationMinutes) - y(it.startMinute) - 2, MIN_BLOCK_PX);
            return (
              <li key={i} aria-current={isNow ? 'time' : undefined} style={{
                position: 'absolute', top: y(it.startMinute) + 1, height,
                left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)`,
              }}>
                <Block it={it} height={height} now={isNow} />
              </li>
            );
          })}
        </ol>
        {/* The now line crosses over the blocks, with its dot at the ruler's edge (as Google Calendar) — never behind one. */}
        {showNow && (
          <div aria-hidden data-now-line style={{ position: 'absolute', top: y(nowMinute) - 1, left: RULER, right: 0, height: 2, background: C.accent, zIndex: 3, pointerEvents: 'none' }}>
            <span style={{ position: 'absolute', left: -5, top: -4, width: 10, height: 10, borderRadius: '50%', background: C.accent }} />
          </div>
        )}
        {/* What scrollIntoView centres: from the now line down a sixth of the screen, so now sits a third of the way down. */}
        {showNow && <div ref={anchor} aria-hidden style={{ position: 'absolute', top: y(nowMinute), left: 0, width: 1, height: `min(33vh, ${y(to) - y(nowMinute)}px)`, pointerEvents: 'none' }} />}
      </div>
    </div>
  );
}

/**
 * One block: a lesson in its colour's wash with a bar in its colour and the class chip; a school task (e.g. Lunch break)
 * grey with its icon; your own task white with a violet outline, opening when tapped. The time shows when there's room.
 */
function Block({ it, height, now }: { it: GridItem; height: number; now: boolean }) {
  const roomy = height >= TIME_LINE_PX;
  const time = shortRange(it.startMinute, it.durationMinutes);
  const look: React.CSSProperties = it.kind === 'personal' ? { ...PERSONAL_BLOCK }
    : it.kind === 'task' ? { background: C.taskFill, borderLeft: `4px solid ${C.taskFill}` }
    : { background: blockFill(it.color, false), borderLeft: `4px solid ${it.color}` };
  const said = it.kind === 'personal' ? `${it.whose === 'their' ? 'Their' : 'Your'} task, ` : it.kind === 'task' ? 'Task, ' : '';
  const body = (
    <span style={{ display: 'block', height: '100%', boxSizing: 'border-box', overflow: 'hidden', padding: roomy ? '5px 8px' : '1px 8px', ...look, borderRadius: 10, textAlign: 'left' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, lineHeight: roomy ? '20px' : `${Math.min(height - 2, 20)}px` }}>
        {it.kind === 'personal' && <FontAwesomeIcon icon={faUser} aria-hidden style={{ flex: 'none', fontSize: 12, color: C.accent }} />}
        {it.kind === 'task' && it.icon && <FontAwesomeIcon icon={it.icon} aria-hidden style={{ flex: 'none', fontSize: 13, color: C.muted }} />}
        <span style={{ flex: '0 1 auto', minWidth: 0, fontSize: roomy ? 16 : 14, fontWeight: 800, color: C.heading, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {now && <span style={SR_ONLY}>Now, </span>}<span style={SR_ONLY}>{said}</span>{it.name}
        </span>
        {it.chip && (
          <span style={{ flex: 'none', padding: '0 6px', borderRadius: 6, background: `color-mix(in srgb, ${it.color} 22%, white)`, color: `color-mix(in srgb, ${it.color} 55%, #0f172a)`, fontSize: 12, fontWeight: 800, lineHeight: '18px' }}>
            <span style={SR_ONLY}>Class </span>{it.chip}
          </span>
        )}
        {it.beside && <span style={{ flex: '0 1 auto', minWidth: 0, fontSize: 13, fontWeight: 600, color: C.text, fontStyle: it.subMuted ? 'italic' : 'normal', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.beside}</span>}
        <ClashMark clashes={it.clashes} outside={it.outside} whose={it.whose ?? 'your'} />
      </span>
      {roomy
        ? <span style={{ display: 'block', fontSize: 13, color: C.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{time}{it.where && ` · ${it.where}`}</span>
        : <span style={SR_ONLY}>, {time}</span>}
    </span>
  );
  if (!it.onOpen) return body;
  // The whole block is the button; a short one reaches 44 px through a transparent hit area around it.
  const reach = Math.max(0, (TAP_PX - height) / 2);
  return (
    <button type="button" onClick={it.onOpen} className="kc-ptask" style={{ position: 'relative', display: 'block', width: '100%', height: '100%', padding: 0, border: 'none', background: 'none', font: 'inherit', color: 'inherit', borderRadius: 10, cursor: 'pointer' }}>
      {reach > 0 && <span aria-hidden style={{ position: 'absolute', top: -reach, bottom: -reach, left: 0, right: 0 }} />}
      {body}
    </button>
  );
}

