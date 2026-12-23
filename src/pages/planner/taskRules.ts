// Operations Planner → a task's planning rules in the browser (the server
// applies the same ones). How often = TIMES A DAY × DAYS A WEEK — e.g. a lunch
// break twice a day on 5 days is 10 a week — per teacher when every teacher
// needs it, else for the branch; only on its ticked days. Pure, unit-tested.

import type { PlannerTask, ScheduleBlock, TaskCategory, Teacher } from '../../types/index.js';
import { teachersOn } from './plannerRules.js';
import { clock } from './timeline.js';

export const MAX_TASKS_PER_DAY = 10;
/** The longest task name the server keeps. */
export const MAX_TASK_NAME = 191;
const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ALL_DAYS = [0, 1, 2, 3, 4];

export interface TaskForm {
  name: string;
  /** Its category (TaskCategory.id) — its colour comes from there. */
  categoryId: string;
  defaultDuration: number;
  /** The days it may be on. */
  days: number[];
  /** A set number (else any number). */
  counted: boolean;
  /** Times a day (when counted). */
  timesPerDay: number | null;
  /** Days a week (when counted): 0 = EVERY ticked day (must happen each of them), else 1 up to the days ticked. Stored as `timesPerWeek` (0 → null). */
  daysAWeek: number;
  requiredForAll: boolean; usesWorkTime: boolean; autoPlanned: boolean;
  /** Icon key; null = the default task icon. */
  icon: string | null;
  /** When in the day it may be done; empty = any time. */
  timeWindows: { start: number; end: number }[];
  /** At most this many at the same time; null = no limit. */
  maxAtOnce: number | null;
  /** The lunch break (FB-126): its length and how often are set per teacher; it never counts as working time. */
  isLunch: boolean;
}

/**
 * The pop-up's fields for a task. A new one: the first category (BR-TCAT-6), any day, any number, Auto-plan plans
 * it, and counts as working time as its category says (`newTasksUseWorkTime`, BR-TCAT-10).
 */
export function taskForm(t?: PlannerTask | null, firstCategory?: Pick<TaskCategory, 'id' | 'newTasksUseWorkTime'>): TaskForm {
  const days = t?.daysOfWeek?.length ? [...t.daysOfWeek] : [...ALL_DAYS];
  const counted = !!(t?.timesPerDay || t?.timesPerWeek);
  return {
    name: t?.name ?? '', categoryId: t?.categoryId ?? firstCategory?.id ?? '', defaultDuration: t?.defaultDuration ?? 30, days, counted,
    timesPerDay: counted ? t?.timesPerDay ?? 1 : 1, daysAWeek: counted && t?.timesPerWeek ? t.timesPerWeek : 0,
    icon: t?.icon ?? null, timeWindows: t?.timeWindows ?? [], maxAtOnce: t?.maxAtOnce ?? null, requiredForAll: !!t?.requiredForAll, usesWorkTime: t ? t.usesWorkTime !== false : firstCategory?.newTasksUseWorkTime !== false, autoPlanned: t ? t.autoPlanned !== false : true,
    isLunch: !!t?.isLunch,
  };
}

export type TaskField = 'name' | 'category' | 'days' | 'windows' | 'perDay' | 'daysAWeek';
/** The task editor's tabs (Basics · When · Planning — the last holds "How often" and Auto-plan). */
export type TaskTab = 'basics' | 'when' | 'often';

/** Which tab of the task editor a field is on — so a problem there is marked on its tab and said in words elsewhere. */
export const taskTabOf = (field: TaskField): TaskTab => (field === 'name' || field === 'category' ? 'basics' : field === 'days' || field === 'windows' ? 'when' : 'often');

/** What's wrong with the pop-up and which field it's about (kept as typed — never changed), or null when it can be saved. */
export function taskFormIssue(f: TaskForm, perDayText: string): { field: TaskField; message: string } | null {
  if (!f.name.trim()) return { field: 'name', message: 'Give the task a name.' };
  if (f.name.trim().length > MAX_TASK_NAME) return { field: 'name', message: `Keep the name to ${MAX_TASK_NAME} characters.` };
  if (!f.categoryId) return { field: 'category', message: 'Pick a category.' };
  if (!f.days.length) return { field: 'days', message: 'Pick at least one day.' };
  if (f.timeWindows.some(w => w.end <= w.start)) return { field: 'windows', message: 'Each time window must end after it starts.' };
  // The lunch break's length and how often are each teacher's (FB-126) — its own length and counts aren't checked.
  if (f.isLunch) return null;
  if (f.timeWindows.some(w => w.end - w.start < f.defaultDuration)) return { field: 'windows', message: 'A time window is shorter than the task itself.' };
  if (!f.counted) return null;
  const n = Number(perDayText);
  if (!perDayText.trim() || !Number.isInteger(n) || n < 1) return { field: 'perDay', message: 'Times a day is a whole number, 1 or more.' };
  if (n > MAX_TASKS_PER_DAY) return { field: 'perDay', message: `At most ${MAX_TASKS_PER_DAY} times a day.` };
  if (f.daysAWeek && f.daysAWeek > f.days.length) return { field: 'daysAWeek', message: `Days a week can’t be more than the ${f.days.length} day${f.days.length === 1 ? '' : 's'} ticked.` };
  return null;
}
export const taskFormProblem = (f: TaskForm, perDayText: string) => taskFormIssue(f, perDayText)?.message ?? null;

/**
 * What a save sends: named fields only — never the form object itself (it carries extra keys such as `id`, which the
 * server's strict schema refuses). How often: a set number → times a day and days a week; any number → neither.
 */
export function taskBody(f: TaskForm, perDay: number) {
  return {
    name: f.name.trim(), categoryId: f.categoryId, defaultDuration: f.defaultDuration, icon: f.icon,
    daysOfWeek: daysToSave(f.days), timeWindows: f.timeWindows.length ? f.timeWindows : null, maxAtOnce: f.maxAtOnce,
    timesPerDay: f.counted ? perDay : null, timesPerWeek: f.counted && f.daysAWeek ? f.daysAWeek : null,
    requiredForAll: f.requiredForAll, usesWorkTime: f.isLunch ? false : f.usesWorkTime, autoPlanned: f.autoPlanned,
    isLunch: f.isLunch,
  };
}
export type TaskBody = ReturnType<typeof taskBody>;

/** Days saved for the task: all five = "any day" (stored as none). */
export const daysToSave = (days: number[]) => (days.length === ALL_DAYS.length ? null : days);

/** Per day and days a week for a task; null = any number. */
function howOften(task: Pick<PlannerTask, 'timesPerWeek' | 'timesPerDay' | 'daysOfWeek'>) {
  if (!task.timesPerDay && !task.timesPerWeek) return null;
  const daysAllowed = task.daysOfWeek?.length || ALL_DAYS.length;
  return { perDay: task.timesPerDay ?? 1, days: Math.min(task.timesPerWeek ?? daysAllowed, daysAllowed) };
}

type Span = Pick<ScheduleBlock, 'startMinute' | 'durationMinutes'>;

/**
 * The most PEOPLE on `others` (same day) at one moment during `b` (BR-PLAN-11 — a block with teachers added counts
 * each). "N at the same time" is at one moment, so a chain (12:00, 12:45, 1:30 for an hour each) is 2 at once, never 3.
 * The server's copy: rules.logic.ts `mostAtOnce`.
 */
export function mostAtOnce(b: Span, others: (Span & Pick<ScheduleBlock, 'teacherId' | 'assignedTeacherIds'>)[]): number {
  const end = b.startMinute + b.durationMinutes;
  const during = others.filter(o => o.startMinute < end && b.startMinute < o.startMinute + o.durationMinutes);
  const moments = [b.startMinute, ...during.map(o => o.startMinute).filter(m => m > b.startMinute)];
  return Math.max(0, ...moments.map(m => during
    .filter(o => o.startMinute <= m && m < o.startMinute + o.durationMinutes)
    .reduce((people, o) => people + teachersOn(o).length, 0)));
}

/** Why this task can't go on this day, or be planned again — or null. */
export function taskProblem(task: PlannerTask | undefined, b: Pick<ScheduleBlock, 'id' | 'dayOfWeek' | 'teacherId' | 'assignedTeacherIds' | 'branchId'>, others: ScheduleBlock[], teachers: Teacher[]): string | null {
  if (!task) return null;
  const allowed = task.daysOfWeek ?? [];
  if (allowed.length && !allowed.includes(b.dayOfWeek)) return `${task.name} is only on ${allowed.map(d => DAY[d].slice(0, 3)).join(', ')}.`;
  const windows = task.timeWindows ?? [];
  const at = b as Partial<Pick<ScheduleBlock, 'startMinute' | 'durationMinutes'>>;
  if (windows.length && at.startMinute != null && at.durationMinutes != null && !windows.some(w => at.startMinute! >= w.start && at.startMinute! + at.durationMinutes! <= w.end)) {
    return `${task.name} is only between ${windows.map(w => `${clock(w.start)}–${clock(w.end)}`).join(' or ')}.`;
  }
  if (task.maxAtOnce && at.startMinute != null && at.durationMinutes != null) {
    const same = others.filter(o => o.id !== b.id && o.taskId === task.id && (o.branchId ?? null) === (b.branchId ?? null) && o.dayOfWeek === b.dayOfWeek);
    const atOnce = mostAtOnce({ startMinute: at.startMinute, durationMinutes: at.durationMinutes }, same);
    if (atOnce + teachersOn(b).length > task.maxAtOnce) return `Only ${task.maxAtOnce} can have ${task.name} at the same time.`;
  }
  // The lunch task's own counts are ignored: each teacher's parts are its blocks (ADR 0053; lunchPlacementProblem).
  if (task.isLunch) return null;
  const often = howOften(task);
  if (!often) return null;
  const same = others.filter(o => o.id !== b.id && o.taskId === task.id);
  const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
  const owners = task.requiredForAll
    ? teachersOn(b).map(id => ({ label: teachers.find(t => t.id === id)?.name ?? 'This teacher', mine: same.filter(o => teachersOn(o).includes(id)) }))
    : [{ label: '', mine: same.filter(o => (o.branchId ?? null) === (b.branchId ?? null)) }];
  for (const o of owners) {
    if (o.mine.filter(x => x.dayOfWeek === b.dayOfWeek).length >= often.perDay) {
      return task.requiredForAll ? `${o.label} already has ${task.name} ${often.perDay}× on ${DAY[b.dayOfWeek]}.` : `${task.name} is ${often.perDay}× a day — that’s all planned for ${DAY[b.dayOfWeek]}.`;
    }
    const used = new Set(o.mine.map(x => x.dayOfWeek));
    if (!used.has(b.dayOfWeek) && used.size >= often.days) {
      return task.requiredForAll ? `${o.label} already has ${task.name} on ${plural(often.days)} this week.` : `${task.name} is on ${plural(often.days)} a week — that’s all planned.`;
    }
  }
  return null;
}

/** How many a week: times a day × days a week; null = any number. */
export function weeklyTarget(task: Pick<PlannerTask, 'timesPerWeek' | 'timesPerDay' | 'daysOfWeek'>): number | null {
  const often = howOften(task);
  return often ? often.perDay * often.days : null;
}

/** How many of a task are still to plan this week: per teacher (each teacher's own), or for the branch. */
export function tasksLeft(task: PlannerTask, branchBlocks: ScheduleBlock[], every: ScheduleBlock[], teachers: Teacher[]): { total: number; byTeacher: { name: string; left: number }[] } | null {
  const wanted = weeklyTarget(task);
  if (wanted == null) return null;
  if (!task.requiredForAll) return { total: Math.max(0, wanted - branchBlocks.filter(b => b.taskId === task.id).length), byTeacher: [] };
  const byTeacher = teachers.map(t => ({ name: t.name, left: Math.max(0, wanted - every.filter(b => b.taskId === task.id && teachersOn(b).includes(t.id)).length) }));
  return { total: byTeacher.reduce((s, r) => s + r.left, 0), byTeacher };
}

/** False for a task that doesn't count as working time (e.g. a lunch break) — it doesn't use up a teacher's hours. */
export const usesWorkTime = (b: Pick<ScheduleBlock, 'taskId' | 'task'>, tasks?: PlannerTask[]) => {
  if (!b.taskId) return true;
  const t = tasks?.find(x => x.id === b.taskId) ?? (b.task as PlannerTask | null | undefined);
  return t?.usesWorkTime !== false;
};
