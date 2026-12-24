import { Fragment, useId, useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faMinus, faPlus } from '@fortawesome/free-solid-svg-icons';
import { C } from './plannerStyle.js';
import { DayStrip } from './Segmented.js';
import { DAYS } from './timeline.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { allClassesState, toggleAllClasses, toggleDay, type PreferredDays } from './preferredDays.js';

// A subject's "Each class" rows: lessons a week and preferred days for each class (FB-121; UI-CONVENTIONS §5
// "Preferred days for a subject"). One component for both editors: the Planner's Details → Subjects and
// Settings → Timetable → Subjects. Desktop: a table that hugs its content, Mon to Fri written once at the top — a day's
// name is a button that sets it for every class with lessons; there's no value for the subject as a whole. Phone:
// two-line rows, with "All classes" first doing what the day names do.

const hint: React.CSSProperties = { margin: 0, fontSize: 12, color: C.muted };
/** A class with no lessons: its name reads as "doesn't apply now". */
const OFF_TEXT = '#64748b';
const PROBLEM = '#b91c1c';
// The desktop table's columns: the class name (as wide as the longest, at most NAME_MAX), the stepper, one per day.
const NAME_MAX = 160;
const LESSONS_W = 88;
const DAY_W = 44;
const ROW_H = 40;
const HEAD_H = 32;
const DEFAULT_GAP = 24;
/** A day's column while the pointer is on its name in the head: what pressing it sets. */
const DAY_HOVER = '#f8fafc';

const hasLessons = (v: string | undefined) => { const n = Number(v ?? ''); return (v ?? '').trim() !== '' && Number.isInteger(n) && n > 0; };

interface RowsProps {
  classes: { id: string; name: string }[];
  /** Lessons a week for each class, as typed ('' = none). */
  perClass: Record<string, string>;
  onLessons: (classId: string, value: string) => void;
  preferred: PreferredDays;
  onPreferred: (next: PreferredDays) => void;
  max: number;
  /** A problem with a class's lessons, in the short words shown under its row (its name is beside them). */
  problemFor?: (classId: string) => string | null;
}

export default function ClassLessonsRows({ total, gap = DEFAULT_GAP, ...rows }: RowsProps & {
  /** The week's total, e.g. "12 lessons · 6 h a week" — beside the heading. */
  total: string;
  /** Desktop: the space after the table's name and lessons columns (a narrower pop-up uses less). */
  gap?: number;
}) {
  const { isMobile } = useIsMobile();
  const ids = useId();
  const withLessons = rows.classes.filter(c => hasLessons(rows.perClass[c.id])).map(c => c.id);
  const someWithout = withLessons.length < rows.classes.length;
  const shared = { ...rows, withLessons, whyOff: `${ids}why`, problemId: (classId: string) => `${ids}${classId}` };

  return (
    <div>
      {/* Desktop: as wide as the table, so the total ends where the table ends; leftover width stays at the right. */}
      <div style={isMobile ? undefined : { width: 'fit-content', maxWidth: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>Each class</span>
          {rows.classes.length > 0 && <span style={{ fontSize: 13, color: '#475569', fontVariantNumeric: 'tabular-nums' }}>{total}</span>}
        </div>
        {rows.classes.length > 0 && (isMobile ? <PhoneRows {...shared} /> : <DayTable {...shared} gap={gap} />)}
      </div>
      {rows.classes.length === 0 && <p style={hint}>No classes at this branch yet.</p>}
      {rows.classes.length > 0 && someWithout && <p id={shared.whyOff} style={{ ...hint, marginTop: 8 }}>Days can be picked for a class with lessons.</p>}
    </div>
  );
}

interface LayoutProps extends RowsProps {
  /** The classes that have lessons — the only ones whose days can be picked. */
  withLessons: string[];
  /** The visible "Days can be picked…" line, read out with a day that can't be picked. */
  whyOff: string;
  problemId: (classId: string) => string;
}

function ProblemLine({ id, text }: { id: string; text: string }) {
  return <div id={id} role="alert" style={{ marginTop: 4, fontSize: 12, color: PROBLEM }}>{text}</div>;
}

/** Desktop: a real table — the days across the top once, a box per class and day. The head stays in view while the rows scroll. */
function DayTable({ classes, perClass, onLessons, preferred, onPreferred, max, problemFor, withLessons, whyOff, problemId, gap }: LayoutProps & { gap: number }) {
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const cell: React.CSSProperties = { height: ROW_H, padding: 0, borderTop: `1px solid ${C.border}`, verticalAlign: 'middle' };
  const headCell: React.CSSProperties = {
    fontSize: 12, fontWeight: 600, color: C.muted, height: HEAD_H, padding: 0, textAlign: 'left', whiteSpace: 'nowrap',
    position: 'sticky', top: 0, zIndex: 1, background: '#fff', verticalAlign: 'middle',
  };
  const tint = (day: number): React.CSSProperties => (hoverDay === day ? { background: DAY_HOVER } : {});
  const noneOff = withLessons.length ? null : 'Give a class lessons first';
  return (
    <table style={{ width: 'auto', borderCollapse: 'separate', borderSpacing: 0 }}>
      <caption style={SR_ONLY}>Lessons a week and preferred days for each class</caption>
      <thead>
        <tr>
          <th scope="col" style={{ ...headCell, paddingRight: gap }}>Class</th>
          <th scope="col" style={{ ...headCell, paddingRight: gap, minWidth: LESSONS_W }}>Lessons a week</th>
          {DAYS.map((d, i) => (
            <th key={d} scope="col" aria-label={d} style={{ ...headCell, width: DAY_W, textAlign: 'center', ...(hoverDay === i ? { background: DAY_HOVER } : {}) }}>
              {/* The column's name is the day (aria-label, so the button's changing action name isn't part of it). */}
              <EveryClassDay day={i} every={allClassesState(preferred, withLessons, i) === 'on'} off={noneOff} describedBy={whyOff}
                onHover={on => setHoverDay(on ? i : null)} onToggle={() => onPreferred(toggleAllClasses(preferred, withLessons, i))} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {classes.map(c => {
          const on = hasLessons(perClass[c.id]);
          const problem = problemFor?.(c.id) ?? null;
          return (
            <Fragment key={c.id}>
              <tr>
                <th scope="row" style={{ ...cell, paddingRight: gap, textAlign: 'left', fontSize: 13, fontWeight: 500, color: on ? C.text : OFF_TEXT }}>
                  <span title={c.name} style={{ display: 'block', maxWidth: NAME_MAX, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                </th>
                <td style={{ ...cell, paddingRight: gap }}>
                  <Stepper label={`${c.name}: lessons a week`} value={perClass[c.id] ?? '0'} max={max} onChange={v => onLessons(c.id, v)}
                    invalid={!!problem} describedBy={problem ? problemId(c.id) : undefined} />
                </td>
                {DAYS.map((d, i) => (
                  <td key={d} style={{ ...cell, width: DAY_W, ...tint(i) }}>
                    <DayBox name={`${c.name}: ${d}`} on={(preferred[c.id] ?? []).includes(i)} off={on ? null : `Give ${c.name} lessons first`}
                      describedBy={whyOff} onToggle={() => onPreferred(toggleDay(preferred, c.id, i))} />
                  </td>
                ))}
              </tr>
              {problem && (
                <tr>
                  <td />
                  <td colSpan={DAYS.length + 1} style={{ padding: '0 0 8px' }}><ProblemLine id={problemId(c.id)} text={problem} /></td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * A day's name in the head: an action, not a toggle with its own state — the column under it shows the state. It ticks
 * the day for every class with lessons, or unticks it when they all have it. Pointing at it tints the column it sets.
 */
function EveryClassDay({ day, every, off, describedBy, onHover, onToggle }: {
  day: number; every: boolean; off: string | null; describedBy: string; onHover: (on: boolean) => void; onToggle: () => void;
}) {
  const name = `${every ? 'Untick' : 'Tick'} ${DAYS[day]} for every class`;
  // Tint only for a mouse on a day that can be set; always clear on leave, so a tint never stays behind.
  const enter = (e: React.PointerEvent) => { if (e.pointerType === 'mouse' && !off) onHover(true); };
  return (
    <button type="button" className="day-head" aria-label={name} title={off ?? name} aria-disabled={off ? true : undefined}
      aria-describedby={off ? describedBy : undefined} onClick={() => { if (!off) onToggle(); }}
      onPointerEnter={enter} onPointerLeave={() => onHover(false)}
      style={{ width: 40, height: 28, padding: 0, border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', verticalAlign: 'middle' }}>
      {DAYS[day].slice(0, 3)}
    </button>
  );
}

/**
 * A class's day: the whole cell is the label. The native checkbox stays (focus, Space) but is hidden over a drawn
 * 18 px box (main.tsx `.day-cell` / `.day-box`). Off (no lessons): a day kept from before still shows its tick.
 */
function DayBox({ name, on, off, describedBy, onToggle }: { name: string; on: boolean; off: string | null; describedBy: string; onToggle: () => void }) {
  return (
    <label className={off ? 'day-cell is-off' : 'day-cell'} title={off ?? undefined}
      style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: DAY_W, height: ROW_H }}>
      <input type="checkbox" aria-label={name} checked={on} aria-disabled={off ? true : undefined} aria-describedby={off ? describedBy : undefined}
        onChange={() => { if (!off) onToggle(); }}
        style={{ position: 'absolute', left: '50%', top: '50%', width: 18, height: 18, margin: '-9px 0 0 -9px', opacity: 0, cursor: 'inherit' }} />
      <span className={on ? 'day-box is-on' : 'day-box'} aria-hidden
        style={{ width: 18, height: 18, boxSizing: 'border-box', borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {on && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 10 }} />}
      </span>
    </label>
  );
}

/** Phone: a name line (with the stepper) over the day strip for each class — "All classes" first. */
function PhoneRows({ classes, perClass, onLessons, preferred, onPreferred, max, problemFor, withLessons, whyOff, problemId }: LayoutProps) {
  return (
    <div>
      <PhoneRow first name={<span style={{ fontWeight: 600 }}>All classes</span>}
        strip={<DayStrip label="All classes: preferred days" describedBy={whyOff} off={withLessons.length ? null : 'Give a class lessons first'}
          stateOf={d => allClassesState(preferred, withLessons, d)} onToggle={d => onPreferred(toggleAllClasses(preferred, withLessons, d))} />} />
      {classes.map(c => {
        const problem = problemFor?.(c.id) ?? null;
        return (
          <PhoneRow key={c.id} name={c.name}
            stepper={<Stepper label={`${c.name}: lessons a week`} value={perClass[c.id] ?? '0'} max={max} big onChange={v => onLessons(c.id, v)}
              invalid={!!problem} describedBy={problem ? problemId(c.id) : undefined} />}
            strip={<DayStrip label={`${c.name}: preferred days`} describedBy={whyOff} off={hasLessons(perClass[c.id]) ? null : `Give ${c.name} lessons first`}
              stateOf={d => ((preferred[c.id] ?? []).includes(d) ? 'on' : 'off')} onToggle={d => onPreferred(toggleDay(preferred, c.id, d))} />}
            under={problem && <ProblemLine id={problemId(c.id)} text={problem} />} />
        );
      })}
    </div>
  );
}

function PhoneRow({ name, stepper, strip, under, first }: { name: ReactNode; stepper?: ReactNode; strip: ReactNode; under?: ReactNode; first?: boolean }) {
  return (
    <div style={{ borderTop: first ? 'none' : `1px solid ${C.border}`, padding: '12px 0' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 28 }}>
          <span style={{ flex: 1, fontSize: 13, color: C.text }}>{name}</span>{stepper}
        </div>
        {under}
        {strip}
      </div>
    </div>
  );
}

// The stepper's parts, inside its 1 px border: desktop 26 · 34 · 26 by 26 (88 × 28 in all); phone 44 each by 44.
const STEP = { btn: 26, input: 34, height: 26 };
const STEP_BIG = { btn: 44, input: 44, height: 44 };

/**
 * [ − n + ] — one bordered control (main.tsx `.stepper`) with ghost buttons either side of a borderless number. The
 * number can still be typed; − stops at 0 and + at `max`. Kept as typed (a bad value is refused, never changed): the
 * control turns red and the number names its problem line.
 */
function Stepper({ label: name, value, max, onChange, big, invalid, describedBy }: {
  label: string; value: string; max: number; onChange: (v: string) => void;
  /** Phone: 44 tall. */
  big?: boolean;
  invalid?: boolean;
  /** The problem line under the row, while `invalid`. */
  describedBy?: string;
}) {
  const size = big ? STEP_BIG : STEP;
  const n = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(n);
  const step = (by: number) => onChange(String(Math.min(max, Math.max(0, (valid ? n : 0) + by))));
  // No inline background: the global `.stepper-btn` rule gives it, and its hover tint (main.tsx).
  const btn = (disabled: boolean): React.CSSProperties => ({
    width: size.btn, height: size.height, padding: 0, border: 'none', borderRadius: 5, color: disabled ? '#cbd5e1' : C.muted,
    cursor: disabled ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
  });
  const fewerOff = valid && n <= 0, moreOff = valid && n >= max;
  return (
    <div role="group" aria-label={name} className="stepper"
      style={{ display: 'inline-flex', alignItems: 'center', height: size.height + 2, borderRadius: 6, background: '#fff', verticalAlign: 'middle' }}>
      <button type="button" className="stepper-btn" aria-label="One fewer" disabled={fewerOff} onClick={() => step(-1)} style={btn(fewerOff)}><FontAwesomeIcon icon={faMinus} style={{ fontSize: 9 }} /></button>
      <input className="stepper-input" aria-label={name} inputMode="numeric" value={value} onChange={e => onChange(e.target.value)}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? describedBy : undefined}
        style={{
          width: size.input, height: size.height, padding: 0, borderRadius: 0, boxSizing: 'border-box', background: 'transparent', flex: 'none',
          textAlign: 'center', fontSize: 13, fontVariantNumeric: 'tabular-nums', fontFamily: 'inherit', color: valid && n === 0 ? C.muted : C.text,
        }} />
      <button type="button" className="stepper-btn" aria-label="One more" disabled={moreOff} onClick={() => step(1)} style={btn(moreOff)}><FontAwesomeIcon icon={faPlus} style={{ fontSize: 9 }} /></button>
    </div>
  );
}
