import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCircleExclamation, faPlus } from '@fortawesome/free-solid-svg-icons';
import { SR_ONLY } from '../../utils/srOnly.js';
import { WEEK_DAYS } from './timetableView.js';

// Staff app → Timetable on a phone: what the Schedule (DayCalendar, an hour grid) and the Planner (DayList, an agenda)
// share — the day card, one block's data, the "+ Add task" link and the clash mark.

export const DAY_C = {
  card: '#ffffff', border: '#eceef2', hairline: '#eef0f4', heading: '#1e293b', strong: '#334155', text: '#475569', muted: '#64748b',
  accent: '#7c3aed', taskFill: '#eef0f4',
};

/** The tap area every block and link reaches (UI-CONVENTIONS: 44 px). */
export const TAP_PX = 44;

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
};

/** The phone's day card: the weekday (and, in the Planner, "+ Add task" on its right), then the day. */
export function DayCard({ day, onAdd, children }: {
  day: number;
  /** The Planner: "+ Add task" beside the weekday — a blank task, on any day (BR-PTASK-21). */
  onAdd?: () => void;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="tt-day-name" style={{ padding: '12px 14px 4px', background: DAY_C.card, border: `1px solid ${DAY_C.border}`, borderRadius: 20 }}>
      {/* Add task's padding hangs into the card's edge (-6), so its 44 px stay and its text lines up with the rows. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: TAP_PX, paddingLeft: 2, marginRight: onAdd ? -6 : 0 }}>
        <h2 id="tt-day-name" style={{ flex: 1, minWidth: 0, margin: 0, fontSize: 22, fontWeight: 800, color: DAY_C.heading, letterSpacing: '-0.01em' }}>{WEEK_DAYS[day]}</h2>
        {onAdd && <AddLink onClick={onAdd} />}
      </div>
      {children}
    </section>
  );
}

/** "+ Add task" as a violet text link, 44 px to tap — the day card's header and the Planner's free time. */
export function AddLink({ onClick, label }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="kc-plan-text"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: TAP_PX, padding: '0 6px', border: 'none', borderRadius: 8, background: 'none', color: DAY_C.accent, fontSize: 15, fontWeight: 800, fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: 'pointer' }}>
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
