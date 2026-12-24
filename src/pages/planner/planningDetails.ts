// Operations Planner → Details menu (Teachers… / Subjects… / Classes…): the
// planning details of a teacher, subject or class, edited without leaving the
// Planner. Only the fields planning uses — the rest stays on the full pages
// (Edit Teacher, Settings → Timetable). A teacher's working days, hours and lunch
// length are NOT set here: they're part of their contract, so only HR sets them,
// on the staff record. The planner chooses how the lunch is split (FB-126).
// Typed values are kept as typed and Save waits with the reason (never clamped).
// Pure, unit-tested.

import type { Classroom, PlannerSubject, Teacher } from '../../types/index.js';
import { allowedToSave, type BranchSubject } from './teacherPlanning.js';
import { lunchSplitsFor } from './lunchParts.js';
import { timeChoicesWith } from '../../utils/timeChoices.js';
import { cleanPreferred, samePreferred, type PreferredDays } from './preferredDays.js';
import { periodChanged, periodFields, periodOf, periodProblem, type SubjectPeriod } from './subjectPeriod.js';

export type DetailsKind = 'teacher' | 'subject' | 'class';

const sameSet = (a: number[] | string[], b: number[] | string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
const WEEKDAYS = [0, 1, 2, 3, 4];

// ── Teacher ──────────────────────────────────────────────────────────────

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "Mon to Fri", "Mon to Wed, Fri", "Mon, Wed, Fri", "Mon", "Every day" — runs of three or more joined with "to". */
export function daysPhrase(days: number[]): string {
  const list = [...new Set(days)].filter(d => d >= 0 && d < 7).sort((a, b) => a - b);
  if (list.length === 7) return 'Every day';
  const parts: string[] = [];
  for (let i = 0; i < list.length;) {
    let j = i;
    while (j + 1 < list.length && list[j + 1] === list[j] + 1) j += 1;
    if (j - i >= 2) parts.push(`${DAY_NAMES[list[i]]} to ${DAY_NAMES[list[j]]}`);
    else for (let k = i; k <= j; k += 1) parts.push(DAY_NAMES[list[k]]);
    i = j + 1;
  }
  return parts.join(', ');
}

/**
 * "Mon to Fri, 1 PM to 9 PM" — the value beside "Works" in the Planner's staff-record facts: shown there, never set
 * (HR's, BR-PLAN-96). Null when they have no working hours yet. `clock` puts minutes into words (passed in so this file
 * stays free of the timeline).
 */
export function workingHoursValue(t: Pick<Teacher, 'workDays' | 'workStartMinute' | 'workEndMinute'>, clock: (m: number) => string): string | null {
  if (t.workStartMinute == null || t.workEndMinute == null) return null;
  const days = t.workDays?.length ? daysPhrase(t.workDays) : daysPhrase(WEEKDAYS);
  return `${days}, ${clock(t.workStartMinute)} to ${clock(t.workEndMinute)}`;
}

export interface TeacherDetails {
  /** The lunch split the planner picked here (1, 2 or 3 parts); null = not touched, the saved one stands. */
  lunchParts: number | null;
  /** "Any subject" / "Any class" — or only the ticked ones. */
  anySubject: boolean; anyClass: boolean;
  subjectIds: string[]; classIds: string[];
}

/** What's wrong, and which field it's about (shown under that field). */
export interface Issue<F extends string> { field: F; message: string }
export type TeacherField = 'subjects' | 'classes';

export const teacherDetails = (t: Teacher): TeacherDetails => ({
  lunchParts: null,
  anySubject: !t.allowedSubjectIds?.length, anyClass: !t.allowedClassroomIds?.length,
  subjectIds: [...(t.allowedSubjectIds ?? [])], classIds: [...(t.allowedClassroomIds ?? [])],
});

export function teacherIssue(d: TeacherDetails): Issue<TeacherField> | null {
  if (!d.anySubject && !d.subjectIds.length) return { field: 'subjects', message: 'Tick at least one subject.' };
  if (!d.anyClass && !d.classIds.length) return { field: 'classes', message: 'Tick at least one class.' };
  return null;
}
export const teacherProblem = (d: TeacherDetails) => teacherIssue(d)?.message ?? null;

/** What to send — only the lunch split, subjects and classes (never working days, hours or the lunch length), and only what changed. Subjects are picked by name across their branches (as on Edit Teacher). */
export function teacherPatch(t: Teacher, d: TeacherDetails, allSubjects: BranchSubject[]) {
  const before = teacherDetails(t);
  const p: Record<string, unknown> = {};
  // A pick saves that pick — "One break" too while a saved split has fallen back (the saved choice is kept only until then).
  if (d.lunchParts != null && d.lunchParts !== (t.lunchParts ?? 1)) p.lunchParts = d.lunchParts;
  // "Any" saves as none listed (the rule's own meaning of an empty list).
  const subjects = d.anySubject ? [] : d.subjectIds, classes = d.anyClass ? [] : d.classIds;
  // None of the ticked ones at their branches → kept as ticked: an empty list would mean "any subject" (as on the server).
  if (!sameSet(subjects, before.subjectIds)) {
    const matched = subjects.length ? allowedToSave(subjects, allSubjects, t.branchIds ?? []) : [];
    p.allowedSubjectIds = !subjects.length ? null : matched.length ? matched : subjects;
  }
  if (!sameSet(classes, before.classIds)) p.allowedClassroomIds = classes.length ? classes : null;
  return p;
}

// ── Lunch split (FB-126; ADR 0053) ───────────────────────────────────────

/** "One break", "2 × 30 min", "3 × 20 min". */
export const splitLabel = (minutes: number, parts: number) => (parts <= 1 ? 'One break' : `${parts} × ${minutes / parts} min`);

/** The value beside "Lunch" in the staff-record facts: "45 min", "60 min (default)" (the school’s), "None". */
export function lunchLengthValue(plan: { minutes: number; usesDefault: boolean }): string {
  if (plan.minutes <= 0) return 'None';
  return `${plan.minutes} min${plan.usesDefault ? ' (default)' : ''}`;
}

/**
 * What "Plan lunch as" offers for this length: the choices (none at 0 min); one only → no control, with the reason; and
 * which is shown chosen — the pick, else the saved split while it fits, else one break.
 */
export function lunchChoice(minutes: number, saved: number | null | undefined, picked: number | null) {
  const offered = minutes > 0 ? lunchSplitsFor(minutes) : [];
  const fits = offered.includes(saved ?? 1);
  const chosen = picked ?? (fits ? saved ?? 1 : 1);
  const onlyOne = offered.length === 1
    ? `One break: ${minutes} min can’t be split into parts of 15 min or more.` : null;
  return { offered, chosen, onlyOne, fellBack: minutes > 0 && !fits && picked == null };
}

// ── Subject ──────────────────────────────────────────────────────────────

export interface SubjectDetails {
  length: number | null;
  maxPerDay: number;
  /** Lessons a week for each class, as typed ('' = none). */
  perClass: Record<string, string>;
  /** Preferred days for each class (FB-121). */
  preferred: PreferredDays;
  /** When it may be taught: any time, or one window for every class (FB-135). */
  period: SubjectPeriod;
}

export const subjectDetails = (s: PlannerSubject): SubjectDetails => ({
  length: s.defaultDuration ?? null,
  maxPerDay: s.maxPerDay ?? 1,
  perClass: Object.fromEntries(Object.entries(s.classLessons ?? {}).map(([id, n]) => [id, String(n)])),
  preferred: { ...(s.classPreferredDays ?? {}) },
  period: periodOf(s),
});

/** A subject's daily limit per class: 1 to this many. */
export const MAX_PER_DAY = 6;

/** The daily limit's choices, 1 to MAX_PER_DAY — both subject forms offer the same list. */
export const PER_DAY_CHOICES = Array.from({ length: MAX_PER_DAY }, (_, i) => i + 1);
/** "1 lesson", "3 lessons" — a choice under "Daily limit per class". */
export const perDayLabel = (n: number) => `${n} lesson${n > 1 ? 's' : ''}`;

/** Most lessons a week a class can have of one subject. */
export const MAX_LESSONS_A_WEEK = 20;

type LessonsFault = 'notWhole' | 'tooMany';

/** What's wrong with one class's lessons a week as typed ('' = none, which is fine). */
function lessonsFault(typed: string | undefined): LessonsFault | null {
  const v = (typed ?? '').trim();
  if (v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) return 'notWhole';
  return n > MAX_LESSONS_A_WEEK ? 'tooMany' : null;
}

/** The words under the class's own row, where its name is beside them: "Use a whole number." / "At most 20 a week." */
export function lessonsRowProblem(typed: string | undefined): string | null {
  const fault = lessonsFault(typed);
  if (fault === 'notWhole') return 'Use a whole number.';
  return fault === 'tooMany' ? `At most ${MAX_LESSONS_A_WEEK} a week.` : null;
}

export function subjectIssue(d: SubjectDetails, classes: Pick<Classroom, 'id' | 'name'>[]): Issue<string> | null {
  for (const c of classes) {
    const fault = lessonsFault(d.perClass[c.id]);
    if (fault === 'notWhole') return { field: c.id, message: `${c.name}: use a whole number of lessons.` };
    if (fault === 'tooMany') return { field: c.id, message: `${c.name}: at most ${MAX_LESSONS_A_WEEK} lessons a week.` };
  }
  // Said under the times by SubjectPeriodFields itself; here it turns Save off.
  const period = periodProblem(d.period, d.length);
  return period ? { field: 'period', message: period } : null;
}
export const subjectProblem = (d: SubjectDetails, classes: Pick<Classroom, 'id' | 'name'>[]) => subjectIssue(d, classes)?.message ?? null;

/** The week's total, e.g. "12 lessons · 6 h a week" (hours only when the lesson length is set). */
export function weeklyTotal(d: SubjectDetails, classes: Pick<Classroom, 'id'>[]): string {
  const n = classes.reduce((sum, c) => { const v = Number(d.perClass[c.id] ?? 0); return sum + (Number.isInteger(v) && v > 0 ? v : 0); }, 0);
  const lessons = `${n} lesson${n === 1 ? '' : 's'}`;
  if (!d.length || !n) return `${lessons} a week`;
  const minutes = n * d.length;
  return `${lessons} · ${Math.round(minutes / 6) / 10} h a week`;
}

/** Lessons a week per class to save: only classes with at least one (none at all = null, as Settings saves it). */
export function classLessonsOf(d: SubjectDetails): Record<string, number> | null {
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(d.perClass)) { const n = Number(v); if (v.trim() !== '' && n > 0) out[id] = n; }
  return Object.keys(out).length ? out : null;
}

export function subjectPatch(s: PlannerSubject, d: SubjectDetails) {
  const p: Record<string, unknown> = {};
  if (d.length !== (s.defaultDuration ?? null)) p.defaultDuration = d.length;
  if (d.maxPerDay !== (s.maxPerDay ?? 1)) p.maxPerDay = d.maxPerDay;
  const lessons = classLessonsOf(d);
  if (JSON.stringify(lessons ?? {}) !== JSON.stringify(Object.fromEntries(Object.entries(s.classLessons ?? {}).filter(([, n]) => n > 0)))) p.classLessons = lessons;
  // A class set to 0 lessons keeps its days; they just do nothing (BR-PLAN-78).
  const preferred = cleanPreferred(d.preferred);
  if (!samePreferred(preferred, s.classPreferredDays)) p.classPreferredDays = preferred;
  if (periodChanged(s, d.period)) Object.assign(p, periodFields(d.period));
  return p;
}

// ── Class ────────────────────────────────────────────────────────────────

export interface ClassDetails { days: number[]; start: number | null; end: number | null }

export const classDetails = (c: Classroom): ClassDetails => ({ days: c.daysOfWeek?.length ? [...c.daysOfWeek] : WEEKDAYS, start: c.startMinute ?? null, end: c.endMinute ?? null });

export type ClassField = 'days' | 'hours';
export function classIssue(d: ClassDetails): Issue<ClassField> | null {
  if (!d.days.length) return { field: 'days', message: 'Pick at least one day.' };
  if (d.start == null || d.end == null) return { field: 'hours', message: 'Set the class’s start and end time.' };
  if (d.end <= d.start) return { field: 'hours', message: 'End time must be after the start time.' };
  return null;
}
export const classProblem = (d: ClassDetails) => classIssue(d)?.message ?? null;

export function classPatch(c: Classroom, d: ClassDetails) {
  const before = classDetails(c);
  const p: Record<string, unknown> = {};
  if (!sameSet(d.days, before.days)) p.daysOfWeek = [...d.days].sort();
  if (d.start !== before.start) p.startMinute = d.start;
  if (d.end !== before.end) p.endMinute = d.end;
  return p;
}

/** Time choices for start / end — the app's one list (6 AM – 9 PM, half hours), plus the current value if it's off that grid. */
export const timeChoices = (current: number | null): number[] => timeChoicesWith(current);
