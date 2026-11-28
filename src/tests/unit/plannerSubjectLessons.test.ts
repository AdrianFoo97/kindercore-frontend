import { describe, it, expect } from 'vitest';
import { lessonsByClass, lessonsLeft } from '../../pages/planner/subjectLessons';
import type { Classroom, PlannerSubject, ScheduleBlock } from '../../types/index';

// Planner → a subject's lessons still to plan this week.

const classes = [{ id: 'n1', name: 'N1' }, { id: 'n2', name: 'N2' }, { id: 'p1', name: 'P1' }] as Classroom[];
const math = { id: 'math', name: 'Math', classLessons: { n1: 2, n2: 3 } } as unknown as PlannerSubject;
const lesson = (classroomId: string, subjectId = 'math') => ({ id: `${classroomId}-${Math.random()}`, subjectId, classroomId }) as unknown as ScheduleBlock;

describe('Planner — subject lessons left this week', () => {
  it('starts at the weekly total and goes down as lessons are planned, class by class', () => {
    expect(lessonsLeft(lessonsByClass(math, classes, []))).toBe(5);
    const rows = lessonsByClass(math, classes, [lesson('n1'), lesson('n2'), lesson('n2'), lesson('n1', 'art')]);
    expect(rows).toEqual([
      { classId: 'n1', className: 'N1', wanted: 2, planned: 1 },
      { classId: 'n2', className: 'N2', wanted: 3, planned: 2 },
    ]);
    expect(lessonsLeft(rows)).toBe(2);
  });

  it('counts a class with extra lessons as done, never minus — the weekly number is a minimum', () => {
    expect(lessonsLeft(lessonsByClass(math, classes, [lesson('n1'), lesson('n1'), lesson('n1')]))).toBe(3);
  });
});
