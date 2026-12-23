// A branch's opening days and hours, set on the branch (Settings → Company → Branches). Nothing is
// planned while the branch is closed — the Planner greys that time and the
// server refuses it (rules.logic.ts `branchTimeProblems`). Pure, unit-tested.

import { clock } from '../planner/timeline.js';
import { TIME_STEP_MINUTES } from '../../utils/timeChoices.js';

/** Stored on each branch in the `company_branches` setting. Not set = no branch limit. */
export interface BranchHours {
  /** 0 = Monday … 6 = Sunday. */
  openDays?: number[] | null;
  /** Minutes from midnight. */
  openMinute?: number | null;
  closeMinute?: number | null;
}

export const DEFAULT_OPEN_DAYS = [0, 1, 2, 3, 4];
export const DEFAULT_OPEN_MINUTE = 7 * 60;
export const DEFAULT_CLOSE_MINUTE = 19 * 60;

/** Has this branch got opening hours set? */
export const hasBranchHours = (b: BranchHours | null | undefined): boolean =>
  !!b && (!!b.openDays?.length || (b.openMinute != null && b.closeMinute != null));

/** What's wrong with these hours (null = fine). Mirrors the server's `branchHoursProblem` — refused, never silently fixed. */
export function branchHoursProblem(b: BranchHours): string | null {
  if (b.openDays != null && !b.openDays.length) return 'Pick at least one opening day.';
  if ((b.openMinute == null) !== (b.closeMinute == null)) return 'Set both the opening and the closing time.';
  if (b.openMinute != null && b.closeMinute != null && b.closeMinute <= b.openMinute) return 'Closing time must be after opening time.';
  return null;
}

export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const OPENING_FROM = 5 * 60;
const OPENING_TO = 23 * 60;
/** Opening / closing times offered: 5 AM to 11 PM (wider than the Planner's day), every quarter hour (BR-PLAN-112). */
export const TIME_OPTIONS = Array.from({ length: (OPENING_TO - OPENING_FROM) / TIME_STEP_MINUTES + 1 }, (_, i) => OPENING_FROM + i * TIME_STEP_MINUTES);
export const NO_HOURS_TEXT = 'No opening hours set — the planner goes by each class’s and teacher’s own hours.';

/** The days stored for this branch: the days set, else every day when only the times are set (never a silent Mon–Fri). */
const daysOf = (b: BranchHours): number[] => (b.openDays?.length ? b.openDays : ALL_DAYS);

/** Days as people read them: runs of 3+ take a dash ("Mon–Fri"), the rest commas ("Sat, Sun"; "Mon, Wed, Fri"). */
export function formatDays(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  const runs: number[][] = [];
  for (const d of sorted) {
    const run = runs[runs.length - 1];
    if (run && d === run[run.length - 1] + 1) run.push(d); else runs.push([d]);
  }
  return runs.flatMap(r => (r.length >= 3 ? [`${DAY_SHORT[r[0]]}–${DAY_SHORT[r[r.length - 1]]}`] : r.map(d => DAY_SHORT[d]))).join(', ');
}

/** The branch's hours in one line ("Mon–Fri · 7 AM–7 PM"), or null when none are set. */
export function formatOpeningHours(b: BranchHours | null | undefined): string | null {
  if (!b || !hasBranchHours(b)) return null;
  const days = formatDays(daysOf(b));
  return b.openMinute != null && b.closeMinute != null ? `${days} · ${clock(b.openMinute)}–${clock(b.closeMinute)}` : days;
}

/** Time choices for a select showing `value`: the quarter hours, plus `value` itself if it's off them — a stored time is never shown as another. */
export const timeOptionsFor = (value: number): number[] =>
  TIME_OPTIONS.includes(value) ? TIME_OPTIONS : [...TIME_OPTIONS, value].sort((a, b) => a - b);

/** A branch's hours as a form edits them. */
export interface HoursDraft { on: boolean; days: number[]; open: number; close: number }

/** The form's starting hours: exactly what's stored; the defaults (Mon–Fri, 7 AM–7 PM) only when none are set. */
export function hoursDraftOf(b: BranchHours): HoursDraft {
  const on = hasBranchHours(b);
  return { on, days: on ? daysOf(b) : DEFAULT_OPEN_DAYS, open: b.openMinute ?? DEFAULT_OPEN_MINUTE, close: b.closeMinute ?? DEFAULT_CLOSE_MINUTE };
}

/** What the form's hours store on the branch (all null = no hours). */
export const storedHours = (d: HoursDraft): Required<BranchHours> =>
  d.on ? { openDays: [...d.days].sort((a, b) => a - b), openMinute: d.open, closeMinute: d.close } : { openDays: null, openMinute: null, closeMinute: null };

/** What's wrong with the form's hours (null = fine, or no hours). */
export const hoursDraftProblem = (d: HoursDraft): string | null => (d.on ? branchHoursProblem(storedHours(d)) : null);
