// The rest-break warning (FB-126; ADR 0053; BR-PLAN-111; user, 2026-12-22): more than 5 hours of working time in a row
// without a break of at least 30 minutes (Employment Act s.60A, to be confirmed with JTK). Exactly 5 hours is fine.
// Only a placed lunch part of 30 minutes or more is a break — free time on site isn't (staff are still on duty), nor
// a shorter part or another task that doesn't count as working time. A quiet flag only: never refused, never on the
// server, never stops Publish. Pure, unit-tested.

import { teachersOn } from './plannerRules.js';

/** The longest working time in a row before a break is needed (minutes). */
export const MAX_MINUTES_WITHOUT_BREAK = 5 * 60;
/** The shortest lunch part that counts as a break (minutes). */
export const MIN_BREAK_MINUTES = 30;

export interface RestBreakWarning { day: number; start: number; end: number; minutes: number }

/**
 * Each stretch of this teacher's working day, on `day`, that runs over 5 hours without a lunch part of 30 minutes or
 * more. Their working hours are the day; `blocks` is the week's blocks, every branch. No hours, not a working day or no
 * lunch task: nothing to say.
 */
export function restBreakWarnings(
  t: { id: string; workStartMinute: number | null; workEndMinute: number | null; workDays?: number[] | null },
  day: number,
  blocks: { dayOfWeek: number; startMinute: number; durationMinutes: number; taskId: string | null; teacherId: string | null; assignedTeacherIds: string[] | null }[],
  lunchTaskId: string | null | undefined,
): RestBreakWarning[] {
  if (!lunchTaskId || t.workStartMinute == null || t.workEndMinute == null) return [];
  if (t.workDays?.length && !t.workDays.includes(day)) return [];
  const dayStart = t.workStartMinute, dayEnd = t.workEndMinute;
  const breaks = blocks
    .filter(b => b.taskId === lunchTaskId && b.dayOfWeek === day && b.durationMinutes >= MIN_BREAK_MINUTES && teachersOn(b).includes(t.id))
    .map(b => ({ from: Math.max(dayStart, b.startMinute), to: Math.min(dayEnd, b.startMinute + b.durationMinutes) }))
    .filter(b => b.to - b.from >= MIN_BREAK_MINUTES)
    .sort((a, b) => a.from - b.from);
  const out: RestBreakWarning[] = [];
  let from = dayStart;
  for (const br of [...breaks, { from: dayEnd, to: dayEnd }]) {
    if (br.from > from && br.from - from > MAX_MINUTES_WITHOUT_BREAK) out.push({ day, start: from, end: br.from, minutes: br.from - from });
    from = Math.max(from, br.to);
  }
  return out;
}
