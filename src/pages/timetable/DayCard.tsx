import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCircleExclamation, faPlus } from '@fortawesome/free-solid-svg-icons';
import { SR_ONLY } from '../../utils/srOnly.js';
import { categoryTone } from '../../components/common/categoryTone.js';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { WEEK_DAYS } from './timetableView.js';

// Staff app → Timetable on a phone: what the Schedule (DayCalendar, an hour grid) and the Planner (DayList, an agenda)
// share — the day card, one block's data, the "+ Add task" link, the clash mark and the now pill.

/** The phone's day in the staff app's tokens (staffTheme.ts): plum headings, ink text, dusk quiet lines. */
export const DAY_C = {
  card: STAFF.card, hairline: STAFF.hairline, heading: STAFF.plum, strong: STAFF.plum, text: STAFF.ink, muted: STAFF.dusk,
  accent: STAFF.violet, accentText: STAFF.violetText,
  /** A school task's (a break's) fill — ink on it is 10.2:1. */
  taskFill: '#F1EEF8',
};
/** A block's corners, on the phone and a computer's grid. */
export const BLOCK_RADIUS = STAFF_RADIUS.block;

/** The tap area every block and link reaches (UI-CONVENTIONS: 44 px). */
export const TAP_PX = 44;

/** Outside working hours on a day grid, the phone's and a computer's: a plain light grey with no label (user, 2026-12-01). */
export const OFF_HOURS = '#f4f5f8';

/**
 * The class pill after a lesson's name (Mine, My team, shadowing) — on the phone and a computer's grid, in the lesson's
 * colour by the shared category tone (its deeper wash, the text mixed half with plum: at least 4.79:1 for every palette
 * colour); screen readers hear "Class N1".
 */
export function ClassChip({ name, color, fontSize = 12 }: { name: string; color: string; fontSize?: number }) {
  const tone = categoryTone(color);
  return (
    <span style={{ flex: 'none', padding: '0 8px', borderRadius: STAFF_RADIUS.pill, background: tone.strongBg, color: tone.fg, fontSize, fontWeight: 800, lineHeight: '20px' }}>
      <span style={SR_ONLY}>Class </span>{name}
    </span>
  );
}

/** One block in the day, as the phone and a computer's grid show it. */
export type GridItem = {
  startMinute: number; durationMinutes: number; color: string; title: ReactNode; sub: string | null; subMuted?: boolean;
  /** A lesson (wash), a school task (grey / stripes) or the person's own task (outline) — never colour alone. */
  kind: 'lesson' | 'task' | 'personal';
  /** How a clash names it ("Science · N1"). */
  label: string;
  /** The plain title (the phone sets its own icon). */
  name: string;
  /** The chip beside a lesson's title: the class (Mine, My team). */
  chip?: string | null;
  /** Beside a lesson's title where Mine has the chip: who teaches it (By class). */
  beside?: string | null;
  /** A lesson's branch, when they work at more than one — after its time. */
  where?: string | null;
  /** A school task's icon. */
  icon?: IconDefinition;
  /** A personal task's clashes (the others' labels) — marked on it and read to screen readers. */
  clashes?: string[];
  /** A personal task outside today's working hours (HR changed them, BR-PTASK-27) — marked like a clash. */
  outside?: boolean;
  /** Tapping it opens the task (personal tasks only; school blocks stay inert). */
  onOpen?: () => void;
  /** A personal task's owner, as screen readers hear it ("Your task" / "Their task"). */
  whose?: 'your' | 'their';
  /** A lesson of a colleague you shadow (ADR 0079) that you teach together — "With you" on its time line. */
  withYou?: boolean;
};

/** The phone's day card: the weekday (and, in the Planner, "+ Add task" on its right), then the day. */
export function DayCard({ day, onAdd, children }: {
  day: number;
  /** The Planner: "+ Add task" beside the weekday — a blank task, on any day (BR-PTASK-21). */
  onAdd?: () => void;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="tt-day-name" style={{ padding: '16px 16px 12px', background: DAY_C.card, borderRadius: STAFF_RADIUS.group }}>
      {/* Add task's padding hangs into the card's edge (-6), so its 44 px stay and its text lines up with the rows. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: TAP_PX, margin: `-4px ${onAdd ? -6 : 0}px 0 0`, paddingLeft: 2 }}>
        <h2 id="tt-day-name" style={{ flex: 1, minWidth: 0, margin: 0, fontSize: 22, fontWeight: 800, color: DAY_C.heading, letterSpacing: '-0.01em', lineHeight: 1.25 }}>{WEEK_DAYS[day]}</h2>
        {onAdd && <AddLink onClick={onAdd} />}
      </div>
      {children}
    </section>
  );
}

/** "+ Add task" as a violet text link, 44 px to tap — the day card's header and the Planner's free time. */
export function AddLink({ onClick, label }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="kc-plan-text kc-press-text"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: TAP_PX, padding: '0 6px', border: 'none', borderRadius: 8, background: 'none', color: DAY_C.accentText, fontSize: 15, fontWeight: 800, fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: 'pointer' }}>
      <FontAwesomeIcon icon={faPlus} aria-hidden />Add task
    </button>
  );
}

/**
 * On a personal task that overlaps something: an amber mark at the end of its title line (never cut off by the ellipsis),
 * and the clash read out with the title (screen-reader text right after it).
 */
export function ClashMark({ clashes, outside, whose }: { clashes: string[] | undefined; outside?: boolean; whose: 'your' | 'their' }) {
  if (!clashes?.length && !outside) return null;
  return (
    <>
      <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ flex: 'none', fontSize: 12, color: '#b45309' }} />
      {!!clashes?.length && <span style={SR_ONLY}>. Clashes with {clashes.join(', ')}.</span>}
      {outside && <span style={SR_ONLY}>. Outside {whose} working hours.</span>}
    </>
  );
}

/**
 * How near (px) the now line an hour label hides, so the now pill never covers it: the pill's half height and white ring
 * (13) and half an hour label's line (7).
 */
const NOW_PILL_CLEARANCE = 20;

/** Whether the hour label at `hourY` hides under the now pill at `nowY` (null: no now line on this day). */
export const hidesUnderNowPill = (hourY: number, nowY: number | null): boolean => nowY !== null && Math.abs(hourY - nowY) < NOW_PILL_CLEARANCE;

/** "10:29": the time as the hour labels show it, without AM / PM. */
export const nowPillTime = (minute: number): string => `${Math.floor(minute / 60) % 12 || 12}:${String(minute % 60).padStart(2, '0')}`;

/**
 * Now, in the hour gutter: a violet capsule with the time, centred on the now line (in place of the line's dot).
 * Decorative: screen readers hear "Now" on the block or line. It steps a minute at a time with no animation, so Reduce
 * Motion has nothing to still.
 */
export function NowPill({ top, minute }: { top: number; minute: number }) {
  return (
    <span aria-hidden data-now-pill style={{
      position: 'absolute', top, left: 0, width: 48, height: 22, transform: 'translateY(-50%)', zIndex: 3, pointerEvents: 'none',
      display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: STAFF_RADIUS.pill, background: STAFF.violet,
      boxShadow: `0 0 0 2px ${STAFF.card}`, color: '#ffffff', fontSize: 11, fontWeight: 800, fontVariantNumeric: 'tabular-nums',
    }}>
      {nowPillTime(minute)}
    </span>
  );
}
