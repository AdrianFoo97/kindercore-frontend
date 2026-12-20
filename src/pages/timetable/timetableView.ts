// Staff app → Timetable: which day to show and what's on it. Pure, unit-tested.

import { clock } from '../planner/timeline.js';
import { DEFAULT_CLOSE_MINUTE, DEFAULT_OPEN_MINUTE } from '../branches/branchHours.js';

/** The school week (Monday = 0), as the planner plans it. */
export const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/** The day to open on: today (Mon–Fri), else Monday — at the weekend the coming week matters. */
export function openingDay(today: Date = new Date()): number {
  const day = (today.getDay() + 6) % 7; // JS: Sunday = 0 → Monday = 0
  return day < WEEK_DAYS.length ? day : 0;
}

/** The day in the address (`?day=0`–`4`, Monday first); anything else — missing, empty, out of range — is today. */
export function dayFromParam(raw: string | null, today: Date = new Date()): number {
  return raw !== null && /^\d$/.test(raw) && Number(raw) < WEEK_DAYS.length ? Number(raw) : openingDay(today);
}

/** One day's blocks, earliest first. */
export function blocksOn<T extends { dayOfWeek: number; startMinute: number }>(blocks: T[], day: number): T[] {
  return blocks.filter(b => b.dayOfWeek === day).sort((a, b) => a.startMinute - b.startMinute);
}

/** "9 AM–10:30 AM". */
export function timeRange(startMinute: number, durationMinutes: number): string {
  return `${clock(startMinute)}–${clock(startMinute + durationMinutes)}`;
}

type Timed = { startMinute: number; durationMinutes: number };

type Hours = { openMinute: number | null; closeMinute: number | null };

/** A branch's opening hours for the day grid — the Working-day defaults (7 AM–7 PM) when none are set. */
export const schoolHours = (h: Hours): Hours =>
  h.openMinute != null && h.closeMinute != null ? h : { openMinute: DEFAULT_OPEN_MINUTE, closeMinute: DEFAULT_CLOSE_MINUTE };

/**
 * The hours the day grid shows, in whole hours: the branch's opening hours (every branch given, when set),
 * stretched to cover any block outside them — so the whole school day shows, not just the busy part.
 */
export function hourSpan(blocks: Timed[], hours: Hours[] = []): { from: number; to: number } {
  const open = hours.filter(h => h.openMinute != null && h.closeMinute != null);
  const starts = [...blocks.map(b => b.startMinute), ...open.map(h => h.openMinute!)];
  const ends = [...blocks.map(b => b.startMinute + b.durationMinutes), ...open.map(h => h.closeMinute!)];
  return { from: Math.floor(Math.min(...starts) / 60) * 60, to: Math.ceil(Math.max(...ends) / 60) * 60 };
}

/** Two blocks overlap by at least a minute; one ending as the other starts isn't a clash (BR-PTASK-8). */
export const overlaps = (a: Timed, b: Timed): boolean =>
  a.startMinute < b.startMinute + b.durationMinutes && b.startMinute < a.startMinute + a.durationMinutes;

/**
 * What each of `items` clashes with (the others' labels, in order), for the ones `asked` picks; undefined for the rest.
 * Only worked out for display — a clash never blocks anything (BR-PTASK-9).
 */
export function clashLabels<T extends Timed & { label: string }>(items: T[], asked: (item: T) => boolean): (string[] | undefined)[] {
  return items.map((item, i) => (asked(item) ? items.filter((other, j) => j !== i && overlaps(item, other)).map(o => o.label) : undefined));
}

/** Blocks that overlap sit side by side: each block's column and how many columns its group of overlapping blocks needs. */
export function sideBySide(blocks: Timed[]): { lane: number; lanes: number }[] {
  const out = blocks.map(() => ({ lane: 0, lanes: 1 }));
  const order = blocks.map((_, i) => i).sort((a, b) => blocks[a].startMinute - blocks[b].startMinute);
  let group: number[] = [];
  let groupEnd = -1;
  let laneEnds: number[] = [];
  const closeGroup = () => { for (const i of group) out[i].lanes = laneEnds.length; group = []; laneEnds = []; };
  for (const i of order) {
    const { startMinute, durationMinutes } = blocks[i];
    const end = startMinute + durationMinutes;
    if (startMinute >= groupEnd) closeGroup();
    let lane = laneEnds.findIndex(e => e <= startMinute);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(end); } else laneEnds[lane] = end;
    out[i].lane = lane;
    group.push(i);
    groupEnd = Math.max(groupEnd, end);
  }
  closeGroup();
  return out;
}

/**
 * The parts of the shown hours outside someone's working hours on this day (a class: outside its hours) — greyed in the grid.
 * A day they don't work is grey throughout; working hours not set = nothing greyed.
 */
export function offHours(day: number, work: { startMinute: number | null; endMinute: number | null; days: number[] }, span: { from: number; to: number }): { from: number; to: number }[] {
  if (work.days.length && !work.days.includes(day)) return [span];
  if (work.startMinute == null || work.endMinute == null) return [];
  return [
    { from: span.from, to: Math.min(work.startMinute, span.to) },
    { from: Math.max(work.endMinute, span.from), to: span.to },
  ].filter(s => s.to > s.from);
}

type DayBlock = Timed & { dayOfWeek: number };
export type NextUp<T> = { block: T; when: 'now' | 'today' | 'later'; day: number; then: T | null };

/** Home's "Next up": what's on now (and what follows), else the next block today, else the first block of the next school day. */
export function nextUp<T extends DayBlock>(blocks: T[], now: Date = new Date()): NextUp<T> | null {
  if (!blocks.length) return null;
  const today = (now.getDay() + 6) % 7;
  const minute = now.getHours() * 60 + now.getMinutes();
  if (today < WEEK_DAYS.length) {
    const todays = blocksOn(blocks, today);
    const i = todays.findIndex(b => b.startMinute + b.durationMinutes > minute);
    if (i >= 0) {
      const on = todays[i].startMinute <= minute;
      // "Then" = the next block that hasn't started yet (an overlapping one already under way isn't "then").
      return { block: todays[i], when: on ? 'now' : 'today', day: today, then: on ? todays.find(b => b.startMinute > minute) ?? null : null };
    }
  }
  const first = today < WEEK_DAYS.length ? today + 1 : 0;
  for (let k = 0; k < WEEK_DAYS.length; k++) {
    const day = (first + k) % WEEK_DAYS.length;
    const [block] = blocksOn(blocks, day);
    if (block) return { block, when: 'later', day, then: null };
  }
  return null;
}

/**
 * The class By class opens on: the one they're teaching now, else the one they teach next (as Next up works it out), among
 * the classes the picker offers. Null when they teach none — then they choose.
 */
export function classNowOrNext(blocks: (DayBlock & { kind: string; classId: string | null })[], classIds: string[], now: Date = new Date()): string | null {
  const lessons = blocks.filter(b => b.kind === 'lesson' && b.classId !== null && classIds.includes(b.classId));
  return nextUp(lessons, now)?.block.classId ?? null;
}

/** The card's small heading: "Now · until 10:30 AM", "Next · 10:30 AM", "Tomorrow · 8:30 AM", "Monday · 8:30 AM". */
export function nextUpHeading(n: NextUp<DayBlock>, now: Date = new Date()): string {
  const end = n.block.startMinute + n.block.durationMinutes;
  if (n.when === 'now') return `Now · until ${clock(end)}`;
  if (n.when === 'today') return `Next · ${clock(n.block.startMinute)}`;
  const tomorrow = now.getDay(); // tomorrow's index (Monday = 0) is today's JS day (Sunday = 0)
  return `${n.day === tomorrow ? 'Tomorrow' : WEEK_DAYS[n.day]} · ${clock(n.block.startMinute)}`;
}

/** A class lesson's teacher line — never blank: an unnamed teacher says so. */
export const teacherLine = (teachers: string[]): string => (teachers.length ? teachers.join(', ') : 'Teacher to be confirmed');

