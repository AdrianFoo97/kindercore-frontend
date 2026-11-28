// Operations Planner → how much time a teacher spends on one task: each day
// and the whole week (every branch counts) — e.g. Training: Monday 2h,
// Thursday 1h, week 3h. Pure, unit-tested.

import type { ScheduleBlock } from '../../types/index.js';
import { teachersOn } from './plannerRules.js';

export interface TaskTime { days: { day: number; minutes: number }[]; weekMinutes: number }

export function taskTimeFor(teacherId: string, taskId: string, every: ScheduleBlock[]): TaskTime {
  const mine = every.filter(b => b.taskId === taskId && teachersOn(b).includes(teacherId));
  const byDay = new Map<number, number>();
  for (const b of mine) byDay.set(b.dayOfWeek, (byDay.get(b.dayOfWeek) ?? 0) + b.durationMinutes);
  const days = [...byDay].sort((a, b) => a[0] - b[0]).map(([day, minutes]) => ({ day, minutes }));
  return { days, weekMinutes: days.reduce((s, d) => s + d.minutes, 0) };
}
