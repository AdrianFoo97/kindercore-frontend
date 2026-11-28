// Staff app → Timetable: which day to show and what's on it. Pure, unit-tested.

import { clock } from '../planner/timeline.js';

/** The school week (Monday = 0), as the planner plans it. */
export const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/** The day to open on: today (Mon–Fri), else Monday — at the weekend the coming week matters. */
export function openingDay(today: Date = new Date()): number {
  const day = (today.getDay() + 6) % 7; // JS: Sunday = 0 → Monday = 0
  return day < WEEK_DAYS.length ? day : 0;
}

/** One day's blocks, earliest first. */
export function blocksOn<T extends { dayOfWeek: number; startMinute: number }>(blocks: T[], day: number): T[] {
  return blocks.filter(b => b.dayOfWeek === day).sort((a, b) => a.startMinute - b.startMinute);
}

/** "9 AM–10:30 AM". */
export function timeRange(startMinute: number, durationMinutes: number): string {
  return `${clock(startMinute)}–${clock(startMinute + durationMinutes)}`;
}

/** A class lesson's teacher line — never blank: an unnamed teacher says so. */
export const teacherLine = (teachers: string[]): string => (teachers.length ? teachers.join(', ') : 'Teacher to be confirmed');

