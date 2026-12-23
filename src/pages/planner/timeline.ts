import type { Classroom, PlannerTask, ScheduleBlock, Teacher } from '../../types/index.js';
import { teachersOn } from './plannerRules.js';
import type { BranchHours } from '../branches/branchHours.js';

/** Overlapping / touching spans joined into one — so greyed time is shaded once, never darker where two overlap. */
export function mergeSpans(spans: { from: number; to: number }[]): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (const s of [...spans].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && s.from <= last.to) last.to = Math.max(last.to, s.to);
    else out.push({ ...s });
  }
  return out;
}

// Operations Planner — the week laid out as rows: each day is a band, each
// band has a lane per class (or per teacher / task, by view), and time runs
// left to right. Pure maths, unit-tested; the grid just draws it.

/** The outer bounds the grid can ever show (the shown hours follow the classes / teachers on screen). */
export const DAY_START = 6 * 60;
export const DAY_END = 21 * 60;
/** Shown before the earliest opening and after the latest closing. */
export const RANGE_MARGIN = 60;
/** When nothing shown has hours set. */
const DEFAULT_RANGE = { start: 7 * 60, end: 17 * 60 };
/** Drops snap to the quarter hour (BR-PLAN-112; ADR 0057) — how blocks are placed, never a rule a block can break. */
export const SNAP_MINUTES = 15;
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export type ViewMode = 'classroom' | 'teacher' | 'task';
export interface Lane { id: string; label: string; kind: 'class' | 'teacher' | 'task' | 'none'; color?: string; /** A task row's icon key (pages/planner/taskIcons.ts). */ icon?: string | null }

/** Lane id for blocks with no class (class view) / no teacher (teacher view). */
export const NONE_LANE = '__none__';

/** A time of day as people read it: "9 AM", "2:30 PM". */
export const clock = (m: number) => { const h = Math.floor(m / 60), mm = m % 60, h12 = h % 12 === 0 ? 12 : h % 12; return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h < 12 || h === 24 ? 'AM' : 'PM'}`; }; // 1440 = midnight at the day's end: "12 AM"

/** The hours the grid shows. */
export interface TimeRange { start: number; end: number }
export const FULL_DAY: TimeRange = { start: DAY_START, end: DAY_END };

/**
 * The hours to show for what's on screen: an hour before the earliest opening
 * (class hours in the class view, working hours in the teacher view) to an hour
 * after the latest closing (not rounded — Daycare closing 5:30 PM shows to 6:30 PM),
 * and always wide enough for every block shown. e.g. classes open 8 AM, close
 * 2 PM / 3 PM → 7 AM–4 PM. Each row greys its own closed time.
 */
export function visibleRange(lanes: Lane[], classes: Classroom[], teachers: Teacher[], blocks: ScheduleBlock[]): TimeRange {
  const spans: TimeRange[] = [];
  for (const lane of lanes) {
    const owner = lane.kind === 'class' ? classes.find(c => c.id === lane.id) : lane.kind === 'teacher' ? teachers.find(t => t.id === lane.id) : undefined;
    const from = owner && ('workStartMinute' in owner ? owner.workStartMinute : (owner as Classroom).startMinute);
    const to = owner && ('workEndMinute' in owner ? owner.workEndMinute : (owner as Classroom).endMinute);
    if (from != null && to != null) spans.push({ start: from - RANGE_MARGIN, end: to + RANGE_MARGIN });
  }
  for (const b of blocks) spans.push({ start: b.startMinute, end: b.startMinute + b.durationMinutes });
  if (!spans.length) return DEFAULT_RANGE;
  const start = Math.max(DAY_START, Math.floor(Math.min(...spans.map(s => s.start)) / 60) * 60);
  const end = Math.min(DAY_END, Math.max(...spans.map(s => s.end)));
  return end - start >= 60 ? { start, end } : DEFAULT_RANGE;
}

/** Where a minute sits across the shown hours, as a % of their width. */
export const pctOf = (minute: number, r: TimeRange = FULL_DAY) => ((minute - r.start) / (r.end - r.start)) * 100;

/** The quarter hour under `x` px of a `width` px day (a chip dropped there), so a block of `duration` still ends by the end of the shown hours. */
export function minuteAt(x: number, width: number, duration: number, r: TimeRange = FULL_DAY): number {
  return withinRange(Math.floor(rawMinuteAt(x, width, r) / SNAP_MINUTES) * SNAP_MINUTES, duration, r);
}

/**
 * The quarter hour NEAREST to `x` — for a block dragged by its grab offset (`x` = where its start would be), so a nudge
 * smaller than half a step leaves it where it was instead of jumping a quarter back (AC-PLAN-142).
 */
export function nearestMinuteAt(x: number, width: number, duration: number, r: TimeRange = FULL_DAY): number {
  return withinRange(Math.round(rawMinuteAt(x, width, r) / SNAP_MINUTES) * SNAP_MINUTES, duration, r);
}

const rawMinuteAt = (x: number, width: number, r: TimeRange) => r.start + (Math.max(0, Math.min(width, x)) / Math.max(1, width)) * (r.end - r.start);
const withinRange = (minute: number, duration: number, r: TimeRange) => Math.max(r.start, Math.min(minute, r.end - duration));

/**
 * The class / teacher name column: as wide as the longest name needs, never wider than LANE_LABEL_MAX (longer names get "…").
 * At least LANE_LABEL_MIN, so the day filter ("All days ⌄", "Mon, Tue ⌄") fits in the corner above it without running into the first hour.
 */
export const LANE_LABEL_MIN = 56;
export const LANE_LABEL_MAX = 160;
export const LANE_LABEL_PADDING = 18;
export function laneLabelWidth(textWidths: number[]): number {
  const longest = textWidths.length ? Math.max(...textWidths) : 0;
  return Math.round(Math.min(LANE_LABEL_MAX, Math.max(LANE_LABEL_MIN, longest + LANE_LABEL_PADDING)));
}

/** The hour marks across the top. */
export const hourMarks = (r: TimeRange = FULL_DAY): number[] => Array.from({ length: (r.end - r.start) / 60 + 1 }, (_, i) => r.start + i * 60);

/** Tap a filter chip: "All" clears; any other chip turns on/off (several can be on). Empty = show everything. */
export function toggleFilter(shown: string[], id: string): string[] {
  if (id === 'all') return [];
  return shown.includes(id) ? shown.filter(x => x !== id) : [...shown, id];
}

/** The lanes in each day band, for the view and the filters on (none on = all). Only what's SHOWN — the plan itself is untouched. */
/** `keepNoTeacher`: show the No-teacher lane in By teacher even when unassigned blocks are hidden — a block on someone who
 * isn't planned goes there, and is never dropped from view. */
export function lanesFor(view: ViewMode, shown: string[], classes: Classroom[], teachers: Teacher[], tasks: PlannerTask[], showUnassigned: boolean, keepNoTeacher = false): Lane[] {
  const all = shown.length === 0;
  const picked = (id: string) => all || shown.includes(id);
  if (view === 'task') {
    return tasks.filter(t => picked(t.id)).map(t => ({ id: t.id, label: t.name, kind: 'task' as const, color: t.color, icon: t.icon ?? null }));
  }
  if (view === 'teacher') {
    const list = teachers.filter(t => t.isActive && picked(t.id)).sort((a, b) => a.name.localeCompare(b.name));
    return [...list.map(t => ({ id: t.id, label: t.name, kind: 'teacher' as const, color: t.color })),
      ...(all && (showUnassigned || keepNoTeacher) ? [{ id: NONE_LANE, label: 'No teacher', kind: 'none' as const }] : [])];
  }
  const list = classes.filter(c => c.isActive && picked(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  // Class view: one row per class only — blocks without a class (e.g. a duty) show in the Teacher and Task views.
  return list.map(c => ({ id: c.id, label: c.name, kind: 'class' as const }));
}

/** The lanes a block shows in (a block with two teachers shows in both teacher lanes). */
/** The lanes a block shows in. By teacher, someone who isn't planned has no lane — their block shows under No teacher (BR-PLAN-62). */
export function lanesOfBlock(b: ScheduleBlock, view: ViewMode, isPlanned: (id: string) => boolean = () => true): string[] {
  if (view === 'teacher') { const ts = teachersOn(b).filter(isPlanned); return ts.length ? ts : [NONE_LANE]; }
  if (view === 'task') return b.taskId ? [b.taskId] : [];
  return [b.classroomId ?? NONE_LANE];
}

/**
 * Blocks overlapping in one lane are stacked into rows so none hides another:
 * row index for each block, and how many rows the lane needs.
 */
export function stackRows(blocks: Pick<ScheduleBlock, 'id' | 'startMinute' | 'durationMinutes'>[]): { rowOf: Map<string, number>; rows: number } {
  const ends: number[] = [];
  const rowOf = new Map<string, number>();
  for (const b of [...blocks].sort((a, c) => a.startMinute - c.startMinute || a.id.localeCompare(c.id))) {
    let row = ends.findIndex(end => end <= b.startMinute);
    if (row < 0) { row = ends.length; ends.push(0); }
    ends[row] = b.startMinute + b.durationMinutes;
    rowOf.set(b.id, row);
  }
  return { rowOf, rows: Math.max(1, ends.length) };
}

/**
 * When the branch is open on a day: from the earliest start to the latest finish of its classes
 * meeting that day and its staff working that day. Null = closed all day. Task rows grey the rest.
 */
export function branchOpenOn(day: number, classes: Classroom[], teachers: Teacher[], branchId: string | null, hours?: BranchHours | null): TimeRange | null {
  // Set on the branch (Settings → Company → Branches): those are the hours.
  if (hours?.openDays?.length && !hours.openDays.includes(day)) return null;
  if (hours?.openMinute != null && hours.closeMinute != null) return { start: hours.openMinute, end: hours.closeMinute };
  const spans: TimeRange[] = [];
  for (const c of classes) {
    if (c.daysOfWeek?.length && !c.daysOfWeek.includes(day)) continue;
    if (c.startMinute != null && c.endMinute != null) spans.push({ start: c.startMinute, end: c.endMinute });
  }
  for (const t of teachers) {
    if (!(t.branchIds ?? []).includes(branchId ?? '')) continue;
    if (!t.workDays?.length || !t.workDays.includes(day)) continue;
    if (t.workStartMinute != null && t.workEndMinute != null) spans.push({ start: t.workStartMinute, end: t.workEndMinute });
  }
  if (!spans.length) return null;
  return { start: Math.min(...spans.map(s => s.start)), end: Math.max(...spans.map(s => s.end)) };
}

/** Is this day shown? Day filter (Mon, Tue…) — none picked = every day. Display only. */
export const dayShown = (days: number[], day: number): boolean => days.length === 0 || days.includes(day);
