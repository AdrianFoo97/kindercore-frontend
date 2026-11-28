// Planner home → what needs attention, worked out from the branch's data:
// the working copy's health (unfinished lessons, double-bookings, classes
// short of their weekly lessons) and the setup that stops Auto-plan working
// (teachers without hours, classes without hours or subjects). Pure, unit-tested.

import type { Classroom, PlannerSubject, ScheduleBlock, Teacher } from '../../../types/index.js';
import { clashesIn, missingIn } from '../plannerRules.js';
import { lessonsByClass, lessonsLeft } from '../subjectLessons.js';

export interface WeekHealth {
  lessons: number;
  /** Lessons missing a subject or teacher (tasks without a teacher too). */
  incomplete: number;
  /** Blocks double-booked (a teacher in two places, or a class with two things). */
  clashes: number;
  /** Classes still short of their weekly lessons, most short first. */
  short: { className: string; missing: number }[];
}

export function weekHealth(blocks: ScheduleBlock[], every: ScheduleBlock[], teachers: Teacher[], classes: Classroom[], subjects: PlannerSubject[]): WeekHealth {
  const missingByClass = new Map<string, number>();
  for (const s of subjects) {
    for (const row of lessonsByClass(s, classes, blocks)) {
      const left = lessonsLeft([row]);
      if (left) missingByClass.set(row.className, (missingByClass.get(row.className) ?? 0) + left);
    }
  }
  return {
    lessons: blocks.filter(b => !b.taskId).length,
    incomplete: blocks.filter(b => missingIn(b)).length,
    clashes: clashesIn(blocks, every, teachers).size,
    short: [...missingByClass].map(([className, missing]) => ({ className, missing })).sort((a, b) => b.missing - a.missing || a.className.localeCompare(b.className)),
  };
}

export interface SetupIssue { key: string; text: string; names: string[]; to: string; action: string }

/** Setup that stops planning (and Auto-plan) from working — each with where to fix it. Empty when all is set. */
export function setupIssues(teachers: Teacher[], classes: Classroom[], subjects: PlannerSubject[]): SetupIssue[] {
  const out: SetupIssue[] = [];
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const noHours = teachers.filter(t => t.workStartMinute == null || t.workEndMinute == null);
  if (noHours.length) out.push({ key: 'teacher-hours', text: `${plural(noHours.length, 'teacher has', 'teachers have')} no working hours — they can’t be planned`, names: noHours.map(t => t.name), to: '/teachers', action: 'Open staff' });
  const classNoHours = classes.filter(c => c.startMinute == null || c.endMinute == null);
  if (classNoHours.length) out.push({ key: 'class-hours', text: `${plural(classNoHours.length, 'class has', 'classes have')} no hours set`, names: classNoHours.map(c => c.name), to: '/settings/timetable/classes', action: 'Set class hours' });
  const taught = new Set(subjects.flatMap(s => Object.entries(s.classLessons ?? {}).filter(([, n]) => n > 0).map(([id]) => id)));
  const noSubjects = classes.filter(c => !taught.has(c.id));
  if (noSubjects.length) out.push({ key: 'class-subjects', text: `${plural(noSubjects.length, 'class has', 'classes have')} no subjects — Auto-plan has nothing to fill them with`, names: noSubjects.map(c => c.name), to: '/settings/timetable/subjects', action: 'Set lessons per week' });
  if (!subjects.length) out.push({ key: 'subjects', text: 'No subjects at this branch yet', names: [], to: '/settings/timetable/subjects', action: 'Add subjects' });
  return out;
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", then the date. */
export function ago(iso: string, now: Date = new Date()): string {
  const mins = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
}
