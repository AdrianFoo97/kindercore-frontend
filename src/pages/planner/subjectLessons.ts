// Operations Planner → a subject's lessons still to plan this week: for each
// class, the lessons per week set in Settings → Subjects minus the ones already
// on the timetable. The set number is a minimum, so a class with extra lessons
// counts as done (never "minus"). Pure, unit-tested.

import type { Classroom, PlannerSubject, ScheduleBlock } from '../../types/index.js';

export interface ClassLessons { classId: string; className: string; wanted: number; planned: number }

/** Per class that should have this subject: how many lessons it wants and how many are planned. Empty when none are set. */
export function lessonsByClass(subject: PlannerSubject, classes: Classroom[], blocks: ScheduleBlock[]): ClassLessons[] {
  const wantedOf = subject.classLessons ?? {};
  return classes
    .filter(c => (wantedOf[c.id] ?? 0) > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(c => ({
      classId: c.id, className: c.name, wanted: wantedOf[c.id],
      planned: blocks.filter(b => b.subjectId === subject.id && b.classroomId === c.id).length,
    }));
}

/** Lessons still to plan across those classes. */
export const lessonsLeft = (rows: ClassLessons[]) => rows.reduce((s, r) => s + Math.max(0, r.wanted - r.planned), 0);
