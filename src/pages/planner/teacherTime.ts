// Operations Planner → a teacher's time left, DAY BY DAY: their working hours
// that day minus lunch, minus everything they're booked for that day (at any
// branch). e.g. works 9 h with a 1 h lunch, teaches 1 h → 7 h left. Pure, unit-tested.

import type { ScheduleBlock, Teacher } from '../../types/index.js';
import { teachersOn } from './plannerRules.js';

/** Mon–Fri — the days the planner shows. */
export const PLANNED_DAYS = 5;

/** workMinutes = the time they can be planned that day (working hours minus lunch). */
export interface DayTime { day: number; workMinutes: number; leftMinutes: number }

/** Each day they work: how long they work and how much of it is still free. Null when no working hours are set. */
export function timeLeftByDay(t: Teacher, everyBlock: ScheduleBlock[]): DayTime[] | null {
  if (t.workStartMinute == null || t.workEndMinute == null) return null;
  const workMinutes = Math.max(0, t.workEndMinute - t.workStartMinute - (t.lunchBreakMinutes ?? 0));
  const days = Array.from({ length: PLANNED_DAYS }, (_, d) => d).filter(d => !t.workDays?.length || t.workDays.includes(d));
  // A task that isn't working time (e.g. a lunch break) doesn't use up their hours.
  const mine = everyBlock.filter(b => teachersOn(b).includes(t.id) && b.task?.usesWorkTime !== false);
  return days.map(day => ({
    day,
    workMinutes,
    leftMinutes: workMinutes - mine.filter(b => b.dayOfWeek === day).reduce((s, b) => s + b.durationMinutes, 0),
  }));
}

/** Minutes → "3h", "2.5h", "0h", "-1h" (over-booked). */
export const hoursText = (minutes: number) => `${Math.round(minutes / 6) / 10}h`;
