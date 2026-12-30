// Staff app → Timetable → the personal-task form (personal-tasks.md BR-PTASK-1 to 3, 11, 16, 27; UI-CONVENTIONS §5 "Your
// own blocks on the grid"). What's wrong with what was typed, said beside its field, and what it clashes with. The server
// checks the same rules (backend personalTasks.logic fieldsProblem) and has the last word. Pure, unit-tested.

import { clock } from '../planner/timeline.js';
import { WEEK_DAYS, overlaps, timeRange } from './timetableView.js';

export const TITLE_MAX = 80;
export const MINUTE_STEP = 5;
/** Shortest task — same as the server's MIN_TASK_MINUTES (user, 2026-12-30). */
export const MIN_TASK_MINUTES = 15;
export const MAX_PER_DAY = 20;
/** With no working hours on the staff record, a task fits anywhere 7 AM–7 PM (the grid's default day). */
const DEFAULT_DAY = { startMinute: 7 * 60, endMinute: 19 * 60 };

export interface WorkHours { startMinute: number | null; endMinute: number | null; days: number[] }

export interface TaskDraft {
  title: string;
  /** null = not chosen yet. */
  dayOfWeek: number | null;
  startMinute: number | null;
  endMinute: number | null;
}

/** 'missing' = still to fill in (grey); 'wrong' = fix it (red). */
export type Problem = { tone: 'missing' | 'wrong'; text: string };
export interface DraftProblems { title?: Problem; day?: Problem; time?: Problem }

const hoursSet = (w: WorkHours) => w.startMinute != null && w.endMinute != null && w.endMinute > w.startMinute;

/** The hours a task may use: their working hours, or 7 AM–7 PM when none are set. */
export const allowedHours = (w: WorkHours) => (hoursSet(w) ? { startMinute: w.startMinute!, endMinute: w.endMinute! } : DEFAULT_DAY);

/** A day they can't plan on (working days set, and this isn't one). */
export const isOffDay = (w: WorkHours, day: number) => w.days.length > 0 && !w.days.includes(day);

/** The limit, said before they type: "Your hours: 8:30 AM–5:30 PM.", or "Any time 7 AM–7 PM." when hours aren't set. */
export const hoursHint = (w: WorkHours): string => {
  const { startMinute, endMinute } = allowedHours(w);
  return `${hoursSet(w) ? 'Your hours: ' : 'Any time '}${clock(startMinute)}–${clock(endMinute)}.`;
};

/** "You don't work on Wednesdays or Fridays." — under the day choice, when some school days are off. */
export function offDaysText(w: WorkHours): string | null {
  const off = WEEK_DAYS.filter((_, i) => isOffDay(w, i)).map(d => `${d}s`);
  if (!off.length) return null;
  const list = off.length === 1 ? off[0] : `${off.slice(0, -1).join(', ')} or ${off[off.length - 1]}`;
  return `You don’t work on ${list}.`;
}

/**
 * What's wrong with the draft, field by field (none = valid). `title` is only 'missing' once something was typed and
 * cleared (`titleTouched`). `othersOnDay` = their other tasks on the chosen day, for the day's limit.
 */
export function draftProblems(d: TaskDraft, w: WorkHours, othersOnDay: number, titleTouched: boolean): DraftProblems {
  const out: DraftProblems = {};
  const title = d.title.trim();
  if (!title) { if (titleTouched) out.title = { tone: 'missing', text: 'Add a title.' }; }
  else if (title.length > TITLE_MAX) out.title = { tone: 'wrong', text: `Keep it to ${TITLE_MAX} characters — it’s ${title.length}.` };

  if (d.dayOfWeek === null) out.day = { tone: 'missing', text: 'Choose a day.' };
  // Only a saved task can be on such a day (the picker greys it out): HR changed the days since (BR-PTASK-27). This red
  // reason replaces the off-days note (UI-CONVENTIONS §5 weekday picker).
  else if (isOffDay(w, d.dayOfWeek)) out.day = { tone: 'wrong', text: `You don’t work on ${WEEK_DAYS[d.dayOfWeek]}s any more.` };
  else if (othersOnDay >= MAX_PER_DAY) out.day = { tone: 'wrong', text: `${WEEK_DAYS[d.dayOfWeek]} already has ${MAX_PER_DAY} tasks, the most for a day.` };

  out.time = timeProblem(d, w) ?? undefined;
  if (!out.time) delete out.time;
  return out;
}

function timeProblem(d: TaskDraft, w: WorkHours): Problem | null {
  if (d.startMinute === null) return { tone: 'missing', text: 'Choose a start time.' };
  if (d.endMinute === null) return { tone: 'missing', text: 'Choose an end time.' };
  if (d.endMinute < d.startMinute) return { tone: 'wrong', text: 'Ends before it starts.' };
  if (d.endMinute === d.startMinute) return { tone: 'wrong', text: 'Ends when it starts.' };
  if (d.endMinute - d.startMinute < MIN_TASK_MINUTES) return { tone: 'wrong', text: `Make it at least ${MIN_TASK_MINUTES} minutes.` };
  if (d.startMinute % MINUTE_STEP || d.endMinute % MINUTE_STEP) return { tone: 'wrong', text: 'Use 5-minute steps, like 10:00 or 10:05.' };
  const { startMinute, endMinute } = allowedHours(w);
  const early = d.startMinute < startMinute;
  const late = d.endMinute > endMinute;
  const yours = hoursSet(w) ? 'your hours' : 'the school day';
  if (early && late) return { tone: 'wrong', text: `Outside ${yours}, ${clock(startMinute)}–${clock(endMinute)}.` };
  if (early) return { tone: 'wrong', text: `Starts before ${yours} (${clock(startMinute)}).` };
  if (late) return { tone: 'wrong', text: `Ends after ${yours} (${clock(endMinute)}).` };
  return null;
}

export const isValid = (p: DraftProblems) => !p.title && !p.day && !p.time;

/** A saved task that no longer fits their working hours (HR changed them, BR-PTASK-27) — marked on the grid. */
export const outsideHours = (t: { dayOfWeek: number; startMinute: number; durationMinutes: number }, w: WorkHours): boolean => {
  const { startMinute, endMinute } = allowedHours(w);
  return isOffDay(w, t.dayOfWeek) || t.startMinute < startMinute || t.startMinute + t.durationMinutes > endMinute;
};

/**
 * Why a team member's saved task is marked (BR-PTASK-27), for the read-only sheet: "They don’t work on Wednesdays any
 * more." / "Outside their working hours (8 AM–3 PM)." — null when it fits.
 */
export function outsideTheirHoursText(t: { dayOfWeek: number; startMinute: number; durationMinutes: number }, w: WorkHours): string | null {
  if (isOffDay(w, t.dayOfWeek)) return `They don’t work on ${WEEK_DAYS[t.dayOfWeek]}s any more.`;
  if (!outsideHours(t, w)) return null;
  const { startMinute, endMinute } = allowedHours(w);
  return hoursSet(w) ? `Outside their working hours (${clock(startMinute)}–${clock(endMinute)}).` : `Outside ${clock(startMinute)}–${clock(endMinute)}.`;
}

type Timed = { startMinute: number; durationMinutes: number };

/**
 * What the draft clashes with, as lines for the form ("Science · N1, 9:30 AM–10:30 AM"), in time order. `onDay` = the
 * school blocks and their other tasks on the chosen day, each with its label.
 */
export function clashLines(d: TaskDraft, onDay: (Timed & { label: string })[]): string[] {
  if (d.startMinute === null || d.endMinute === null || d.endMinute <= d.startMinute) return [];
  const me = { startMinute: d.startMinute, durationMinutes: d.endMinute - d.startMinute };
  return onDay.filter(o => overlaps(me, o)).sort((a, b) => a.startMinute - b.startMinute)
    .map(o => `${o.label}, ${timeRange(o.startMinute, o.durationMinutes)}`);
}
