import { describe, it, expect } from 'vitest';
import { dropAction } from '../../pages/planner/dropAction';
import { dropProblem, type CheckCtx } from '../../pages/planner/dropCheck';
import type { Classroom, PlannerSubject, PlannerTask, ScheduleBlock, Teacher } from '../../types/index';

// Planner → the same check decides the "can't drop" cursor and whether a drop happens.

const A = 'branch-a';
const amy = { id: 'amy', name: 'Amy', isActive: true, branchIds: [A], allowedSubjectIds: [], allowedClassroomIds: [], workStartMinute: 480, workEndMinute: 1020, workDays: null, lunchBreakMinutes: 0 } as unknown as Teacher;
const ben = { ...amy, id: 'ben', name: 'Ben', allowedClassroomIds: ['n1'] } as unknown as Teacher;
const n1 = { id: 'n1', name: 'N1', startMinute: 480, endMinute: 720, daysOfWeek: null, isActive: true, branchId: A } as Classroom;
const n2 = { ...n1, id: 'n2', name: 'N2' } as Classroom;
const math = { id: 'math', name: 'Math', defaultDuration: 60, classLessons: { n1: 2 }, maxPerDay: 3 } as unknown as PlannerSubject;
const block = (id: string, over: Partial<ScheduleBlock> = {}): ScheduleBlock => ({ id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 480, durationMinutes: 60, teacherId: null, subjectId: 'math', taskId: null, classroomId: 'n1', assignedTeacherIds: null, notes: null, branchId: A, teacher: null, subject: null, task: null, classroom: null, ...over });

const check = (every: ScheduleBlock[], item: Parameters<typeof dropAction>[0], target: Parameters<typeof dropAction>[1]) => {
  const ctx: CheckCtx = { every, teachers: [amy, ben], classes: [n1, n2], subjects: [math], branchId: A, dayStart: 420, dayEnd: 1080 };
  return dropProblem(dropAction(item, target, { view: 'classroom', blocks: every, subjects: [math], tasks: [] }), ctx);
};

describe('Planner — checking a drop before it happens', () => {
  it('refuses a swap that would double-book a teacher, or put a teacher in a class they can’t teach', () => {
    // Amy teaches N1 at 8; Ben teaches N1 at 9; Amy also teaches N2 at 9.
    const week = [block('x', { teacherId: 'amy' }), block('y', { teacherId: 'ben', startMinute: 540 }), block('z', { teacherId: 'amy', classroomId: 'n2', startMinute: 540 })];
    // Drag x (Amy, 8) onto y (Ben, 9): Amy would be at 9 in N1 while teaching N2 at 9.
    expect(check(week, { type: 'block', id: 'x', grabOffset: 0 }, { day: 0, laneId: 'n1', minute: 540, onBlockId: 'y' })).toBe('Amy is already booked then.');
    // Drag z (Amy, N2 at 9) onto x (Amy, N1 at 8): Ben isn't involved, Amy just swaps her own lessons — fine.
    expect(check(week, { type: 'block', id: 'z', grabOffset: 0 }, { day: 0, laneId: 'n1', minute: 480, onBlockId: 'x' })).toBeNull();
    // Ben may only teach N1 — moving his lesson into N2 is refused.
    expect(check(week, { type: 'block', id: 'y', grabOffset: 0 }, { day: 0, laneId: 'n2', minute: 600 })).toBe('Ben can’t teach this class.');
  });

  it('refuses a drop outside the class’s hours, onto a busy class, or one that can’t do anything', () => {
    const week = [block('x', { teacherId: 'amy' })];
    expect(check(week, { type: 'block', id: 'x', grabOffset: 0 }, { day: 0, laneId: 'n1', minute: 690 })).toBe('N1 runs 8 AM–12 PM.');
    expect(check(week, { type: 'subject', id: 'math' }, { day: 0, laneId: 'n1', minute: 480 })).toBe('N1 already has something then.');
    expect(check(week, { type: 'subject', id: 'math' }, { day: 0, laneId: 'n1', minute: 480, onBlockId: 'x' })).toBe('That can’t go there.');
    expect(check(week, { type: 'subject', id: 'math' }, { day: 0, laneId: 'n1', minute: 600 })).toBeNull();
  });

  it('refuses the same subject twice a day in a class unless allowed', () => {
    const once = { ...math, maxPerDay: null } as unknown as PlannerSubject;
    const week = [block('x', { teacherId: 'amy' })];
    const ctx = { every: week, teachers: [amy, ben], classes: [n1, n2], subjects: [once], branchId: A, dayStart: 420, dayEnd: 1080 };
    expect(dropProblem(dropAction({ type: 'subject', id: 'math' }, { day: 0, laneId: 'n1', minute: 600 }, { view: 'classroom', blocks: week, subjects: [once], tasks: [] }), ctx)).toBe('N1 already has Math on Monday.');
  });

  it('refuses a lesson more than the class’s lessons per week of that subject', () => {
    const week = [block('x', { teacherId: 'amy' }), block('y', { teacherId: 'amy', dayOfWeek: 1 })]; // Math 2× for N1 — all planned
    expect(check(week, { type: 'subject', id: 'math' }, { day: 2, laneId: 'n1', minute: 480 })).toBe('N1 has Math 2× a week — that’s all planned.');
    expect(check(week, { type: 'subject', id: 'math' }, { day: 2, laneId: 'n2', minute: 480 })).toBeNull(); // N2 has no number set
  });

  it('refuses moving a block of a task that has been deleted — “That task no longer exists.”, as the server says — but not a live task', () => {
    const gate = { id: 'gate', name: 'Gate duty', defaultDuration: 30, usesWorkTime: true } as unknown as PlannerTask;
    const week = [block('t', { taskId: 'gone', subjectId: null, classroomId: null, durationMinutes: 30 }), block('g', { taskId: 'gate', subjectId: null, classroomId: null, durationMinutes: 30, dayOfWeek: 1 })];
    const ctx: CheckCtx = { every: week, teachers: [amy, ben], classes: [n1, n2], subjects: [math], tasks: [gate], branchId: A, dayStart: 420, dayEnd: 1080 };
    expect(dropProblem({ kind: 'update', id: 't', data: { startMinute: 600 } }, ctx)).toBe('That task no longer exists.');
    expect(dropProblem({ kind: 'update', id: 'g', data: { startMinute: 600 } }, ctx)).toBeNull();
    // Without the task list there's nothing to judge by — not called deleted.
    expect(dropProblem({ kind: 'update', id: 't', data: { startMinute: 600 } }, { ...ctx, tasks: undefined })).toBeNull();
  });
});
