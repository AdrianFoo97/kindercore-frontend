// The quiet lunch flags on screen (FB-126 L5; ADR 0053; BR-PLAN-105, 111; UI-CONVENTIONS §5 "Lunch break: HR's length,
// the planner's split"): a lunch part not placed on a working day, a placed lunch block that no longer fits the split,
// and more than 5 hours of working time without a 30-minute lunch part. Amber, never refused, never a header chip,
// never stops Publish; By teacher only (lunch is a teacher's). Worked out once per week view from every branch's blocks.
// Pure, unit-tested.

import type { PlannerTask, ScheduleBlock, Teacher } from '../../types/index.js';
import { lunchMismatches, lunchPartsOf, lunchTaskOf, missingLunchParts, type MissingLunch } from './lunchParts.js';
import { restBreakWarnings, MIN_BREAK_MINUTES, type RestBreakWarning } from './restBreak.js';
import { clock } from './timeline.js';
import { daysPhrase } from './planningDetails.js';

const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "5 h 30 min", "6 h", "45 min". */
export function lengthText(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ') || '0 min';
}

export interface LunchFlags {
  missing: MissingLunch[];
  rest: RestBreakWarning[];
  /** Placed lunch blocks that no longer fit: the day and the reason. */
  mismatched: { day: number; reason: string }[];
}

const isEmpty = (f: LunchFlags) => !f.missing.length && !f.rest.length && !f.mismatched.length;

/**
 * Each teacher's flags this week — only teachers with something to say, and only where it helps (design review,
 * 2026-12-22): no flag for a teacher without working hours (their chip already says "Set working hours"), nor on a day
 * with nothing planned for them; no rest-break line on a day whose lunch isn't fully placed (one cause, one line).
 * No lunch task marked: nothing at all.
 */
export function lunchFlagsFor(
  teachers: Pick<Teacher, 'id' | 'name' | 'workDays' | 'workStartMinute' | 'workEndMinute' | 'lunchPlan' | 'lunchBreakMinutes' | 'lunchParts'>[],
  blocks: Pick<ScheduleBlock, 'id' | 'dayOfWeek' | 'startMinute' | 'durationMinutes' | 'taskId' | 'teacherId' | 'assignedTeacherIds'>[],
  tasks: Pick<PlannerTask, 'id' | 'isLunch' | 'daysOfWeek'>[],
): Map<string, LunchFlags> {
  const out = new Map<string, LunchFlags>();
  const lunch = lunchTaskOf(tasks);
  if (!lunch) return out;
  const dayOf = new Map(blocks.map(b => [b.id, b.dayOfWeek]));
  // The days each teacher has anything planned this week — lunch alone doesn't count (Auto-plan puts it on every day).
  const busy = new Map<string, Set<number>>();
  for (const b of blocks) {
    if (b.taskId === lunch.id) continue;
    for (const id of new Set([b.teacherId, ...(b.assignedTeacherIds ?? [])].filter((x): x is string => !!x))) {
      busy.set(id, (busy.get(id) ?? new Set()).add(b.dayOfWeek));
    }
  }
  for (const t of teachers) {
    if (t.workStartMinute == null || t.workEndMinute == null) continue;
    const planned = busy.get(t.id);
    if (!planned?.size) continue;
    const parts = lunchPartsOf(t);
    if (!parts) continue;
    const lt = { id: t.id, name: t.name, workDays: t.workDays ?? [], parts: parts.parts, partMinutes: parts.partMinutes };
    const workDays = (lt.workDays.length ? lt.workDays : [0, 1, 2, 3, 4]);
    // One cause, one line a day: lunch that doesn't fit, then lunch not (fully) placed, then the rest break.
    const mismatched = [...lunchMismatches(lt, blocks, lunch.id)].map(([id, reason]) => ({ day: dayOf.get(id) ?? 0, reason }));
    const misfit = new Set(mismatched.map(m => m.day));
    const missing = missingLunchParts(lt, blocks, lunch.id, lunch.daysOfWeek ?? []).filter(m => planned.has(m.day) && !misfit.has(m.day));
    const lunchShort = new Set(missing.map(m => m.day));
    const flags: LunchFlags = {
      missing,
      rest: workDays.filter(day => planned.has(day) && !lunchShort.has(day) && !misfit.has(day)).flatMap(day => restBreakWarnings(t, day, blocks, lunch.id)),
      mismatched,
    };
    if (!isEmpty(flags)) out.set(t.id, flags);
  }
  return out;
}

/** Group items by a key, keeping first-seen order: key → days. */
function daysBy<T>(items: T[], key: (x: T) => string, day: (x: T) => number): [string, number[]][] {
  const out = new Map<string, number[]>();
  for (const x of items) out.set(key(x), [...(out.get(key(x)) ?? []), day(x)]);
  return [...out];
}

/**
 * The missing-lunch lines, grouped by how many parts were placed: "Lunch not placed on Mon to Fri" (nothing placed:
 * no count) · "Only 1 of 2 lunch parts placed on Tue, Wed".
 */
export function missingLines(missing: MissingLunch[]): string[] {
  return daysBy(missing, m => `${m.placed}/${m.parts}`, m => m.day).map(([k, days]) => {
    const [placed, parts] = k.split('/').map(Number);
    return placed === 0 ? `Lunch not placed on ${daysPhrase(days)}.` : `Only ${placed} of ${parts} lunch parts placed on ${daysPhrase(days)}.`;
  });
}

/** One day's missing-lunch words, for a lane: "Lunch not placed." / "Only 1 of 2 lunch parts placed." */
const missingDayLine = (m: MissingLunch) => (m.placed === 0 ? 'Lunch not placed.' : `Only ${m.placed} of ${m.parts} lunch parts placed.`);

/** "Mei works 5 h 30 min in a row without a 30-minute break on Tue, Thu." — days with the same length together. */
export function restLines(name: string, rest: RestBreakWarning[]): string[] {
  return daysBy(rest, w => String(w.minutes), w => w.day)
    .map(([mins, days]) => `${name} works ${lengthText(Number(mins))} in a row without a ${MIN_BREAK_MINUTES}-minute break on ${daysPhrase(days)}.`);
}

/** The lane's rest line, for one day: "Mei works 5 h 30 min in a row without a 30-minute break." */
const restDayLine = (name: string, w: RestBreakWarning) => `${name} works ${lengthText(w.minutes)} in a row without a ${MIN_BREAK_MINUTES}-minute break.`;

/** "Lunch on Tue, Wed doesn’t fit: Mei’s lunch is now planned as one 45-min break." */
export function mismatchLines(mismatched: LunchFlags['mismatched']): string[] {
  return daysBy(mismatched, m => m.reason, m => m.day).map(([reason, days]) => `Lunch on ${daysPhrase(days)} doesn’t fit: ${reason}`);
}

/** The chip's breakdown: one line each. */
export function chipLines(name: string, f: LunchFlags): string[] {
  return [...missingLines(f.missing), ...restLines(name, f.rest), ...mismatchLines(f.mismatched)];
}

/** A By teacher lane's lines for one day (none: []). */
export function laneLines(name: string, f: LunchFlags | undefined, day: number): string[] {
  if (!f) return [];
  const m = f.missing.find(x => x.day === day);
  return [
    m ? missingDayLine(m) : null,
    ...f.rest.filter(w => w.day === day).map(w => restDayLine(name, w)),
    ...[...new Set(f.mismatched.filter(x => x.day === day).map(x => `Lunch doesn’t fit: ${x.reason}`))],
  ].filter((x): x is string => !!x);
}

/** A By teacher lane's reason for one day, as one sentence — or null. */
export function laneReason(name: string, f: LunchFlags | undefined, day: number): string | null {
  const lines = laneLines(name, f, day);
  return lines.length ? lines.join(' ') : null;
}

/** Each lane's lines by day, for the timeline. */
export function laneFlagsOf(teachers: Pick<Teacher, 'id' | 'name'>[], flags: Map<string, LunchFlags>): Map<string, Map<number, string[]>> {
  const out = new Map<string, Map<number, string[]>>();
  for (const t of teachers) {
    const f = flags.get(t.id);
    if (!f) continue;
    const byDay = new Map<number, string[]>();
    for (let day = 0; day < 7; day++) { const r = laneLines(t.name, f, day); if (r.length) byDay.set(day, r); }
    if (byDay.size) out.set(t.id, byDay);
  }
  return out;
}

/** The Auto-plan result's rest-break rows: "Mei · Thursday" and "5 h 30 min in a row, 8:30 AM to 2 PM, without a 30-minute break." */
export interface RestRow { teacherId: string; name: string; day: number; title: string; sentence: string }
export function restRows(teachers: Pick<Teacher, 'id' | 'name'>[], flags: Map<string, LunchFlags>): RestRow[] {
  return teachers.flatMap(t => (flags.get(t.id)?.rest ?? []).map(w => ({
    teacherId: t.id, name: t.name, day: w.day, title: `${t.name} · ${DAY[w.day]}`,
    sentence: `${lengthText(w.minutes)} in a row, ${clock(w.start)} to ${clock(w.end)}, without a ${MIN_BREAK_MINUTES}-minute break.`,
  }))).sort((a, b) => a.name.localeCompare(b.name) || a.day - b.day);
}

export const dayName = (day: number) => DAY[day] ?? '';
