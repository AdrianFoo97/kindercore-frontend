// A subject's allowed time (FB-135; BR-PLAN-117 to 124; ADR 0058), as both subject forms edit it — Settings → Timetable
// → Subjects and the Planner's Details → Subjects. One window for every class and day; "Any time" = none. What's typed
// stays as typed: a problem turns Save off with the reason (never clamped). The words match the server's
// (rules.logic.ts `subjectWindowProblem`). Pure, unit-tested.

import type { Classroom, PlannerSubject } from '../../types/index.js';
import { lengthLabel } from './plannerStyle.js';
import { subjectWindow } from './plannerRules.js';
import { clock } from './timeline.js';

/** As the form holds it: "Only between" on or off, and the two times picked. */
export interface SubjectPeriod { only: boolean; start: number | null; end: number | null }

/** A lesson's length when the subject has none set (the server's DEFAULT_LESSON_MINUTES). */
export const DEFAULT_LESSON_MINUTES = 60;
/** "Only between" with no class hours to start from: a class's default hours (Auto-plan's DEFAULT_START / END). */
const FALLBACK_START = 8 * 60;
const FALLBACK_END = 15 * 60;

export const periodOf = (s: Pick<PlannerSubject, 'allowedStartMinute' | 'allowedEndMinute'> | null | undefined): SubjectPeriod => {
  const w = subjectWindow(s);
  return w ? { only: true, start: w.start, end: w.end } : { only: false, start: null, end: null };
};

/**
 * Switching to "Only between" starts at the branch's earliest class start and latest class end, so nothing is refused
 * until it's narrowed; back to "Any time" clears both.
 */
export function pickOnly(only: boolean, classes: Pick<Classroom, 'startMinute' | 'endMinute'>[]): SubjectPeriod {
  if (!only) return { only: false, start: null, end: null };
  const starts = classes.map(c => c.startMinute).filter((m): m is number => m != null);
  const ends = classes.map(c => c.endMinute).filter((m): m is number => m != null);
  return { only: true, start: starts.length ? Math.min(...starts) : FALLBACK_START, end: ends.length ? Math.max(...ends) : FALLBACK_END };
}

/** What's wrong with it, said under the times (Save off), or null — the server's words. */
export function periodProblem(p: SubjectPeriod, lessonMinutes: number | null): string | null {
  if (!p.only || (p.start == null && p.end == null)) return null;
  if (p.start == null || p.end == null) return 'Set both the start and the end time.';
  if (p.end <= p.start) return 'End after the start time.';
  const lesson = lessonMinutes ?? DEFAULT_LESSON_MINUTES;
  return p.end - p.start < lesson ? `The allowed time is shorter than one lesson (${lengthLabel(lesson)}).` : null;
}

/** What Save sends: both times, or both null for "Any time". */
export const periodFields = (p: SubjectPeriod) => (p.only ? { allowedStartMinute: p.start, allowedEndMinute: p.end } : { allowedStartMinute: null, allowedEndMinute: null });

/** Whether Save would change the saved window — then the form asks how many lessons it puts outside (BR-PLAN-121 (1)). */
export function periodChanged(saved: Pick<PlannerSubject, 'allowedStartMinute' | 'allowedEndMinute'> | null | undefined, p: SubjectPeriod): boolean {
  const next = periodFields(p);
  return (saved?.allowedStartMinute ?? null) !== next.allowedStartMinute || (saved?.allowedEndMinute ?? null) !== next.allowedEndMinute;
}

/**
 * A must-know caveat, one line per class of the subject with no room for a lesson inside the window (its hours miss it,
 * or overlap it by less than a lesson): "N3 runs 10:30 AM–1 PM, so it can’t have Music then." It still saves (BR-PLAN-120).
 * `classes`: the subject's classes (those with lessons a week); a class without hours set isn't judged.
 */
export function classesWithoutRoom(p: SubjectPeriod, lessonMinutes: number | null, subjectName: string, classes: Pick<Classroom, 'id' | 'name' | 'startMinute' | 'endMinute'>[]): string[] {
  if (!p.only || p.start == null || p.end == null || periodProblem(p, lessonMinutes)) return [];
  const lesson = lessonMinutes ?? DEFAULT_LESSON_MINUTES;
  return classes
    .filter(c => c.startMinute != null && c.endMinute != null && Math.min(c.endMinute, p.end!) - Math.max(c.startMinute, p.start!) < lesson)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map(c => `${c.name} runs ${clock(c.startMinute!)}–${clock(c.endMinute!)}, so it can’t have ${subjectName || 'this subject'} then.`);
}

/** The subject's classes: those with at least one lesson a week typed. */
export const classesTaking = <C extends Pick<Classroom, 'id'>>(classes: C[], perClass: Record<string, string>): C[] =>
  classes.filter(c => Number(perClass[c.id] ?? 0) > 0);

/** "8 AM–10 AM" — the Settings list's note after the name; null for Any time. */
export function periodText(s: Pick<PlannerSubject, 'allowedStartMinute' | 'allowedEndMinute'> | null | undefined): string | null {
  const w = subjectWindow(s);
  return w ? `${clock(w.start)}–${clock(w.end)}` : null;
}

/** The notice before saving a window that puts lessons outside: bold line, then what follows (§6 "save with side effects"). */
export function outsideNotice(count: number, subjectName: string, p: SubjectPeriod): { lead: string; rest: string } | null {
  if (count <= 0 || !p.only || p.start == null || p.end == null) return null;
  return {
    lead: `${count} ${subjectName} ${count === 1 ? 'lesson falls' : 'lessons fall'} outside ${clock(p.start)}–${clock(p.end)}.`,
    rest: `${count === 1 ? 'It’ll' : 'They’ll'} break a rule, and the timetable can’t be published until ${count === 1 ? 'it’s' : 'they’re'} moved.`,
  };
}

/** Whether the primary should read "Save anyway": lessons would fall outside, or the check couldn't say (§6). */
export const saveAnyway = (c: { count: number | null; failed: boolean }) => (c.count ?? 0) > 0 || c.failed;
