import { describe, it, expect } from 'vitest';
import { dropAction } from '../../pages/planner/dropAction';
import { NONE_LANE } from '../../pages/planner/timeline';
import type { PlannerSubject, PlannerTask, ScheduleBlock } from '../../types/index';

// Operations Planner — what each kind of drop does.

const block = (id: string, over: Partial<ScheduleBlock> = {}): ScheduleBlock => ({ id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 480, durationMinutes: 60, teacherId: null, subjectId: null, taskId: null, classroomId: 'n1', assignedTeacherIds: null, notes: null, teacher: null, subject: null, task: null, classroom: null, ...over });
const subjects = [{ id: 'math', name: 'Math', defaultDuration: 45 }] as PlannerSubject[];
const tasks = [{ id: 'duty', name: 'Duty', defaultDuration: 30 }] as unknown as PlannerTask[];
const at = { day: 2, laneId: 'n2', minute: 600 };

describe('Planner — dropping', () => {
  it('makes a new block where a teacher, subject or task is dropped — in that class', () => {
    const ctx = { view: 'classroom' as const, blocks: [], subjects, tasks };
    expect(dropAction({ type: 'teacher', id: 'amy' }, at, ctx)).toEqual({ kind: 'create', data: { dayOfWeek: 2, startMinute: 600, durationMinutes: 30, classroomId: 'n2', teacherId: 'amy' } });
    expect(dropAction({ type: 'subject', id: 'math' }, at, ctx)).toMatchObject({ kind: 'create', data: { subjectId: 'math', durationMinutes: 45, classroomId: 'n2' } });
    expect(dropAction({ type: 'task', id: 'duty' }, { ...at, laneId: NONE_LANE }, ctx)).toMatchObject({ kind: 'create', data: { taskId: 'duty', classroomId: null } });
  });

  it('moves a block to the time and class it’s dropped on — or to the teacher, in the teacher view', () => {
    const blocks = [block('a', { teacherId: 'amy', subjectId: 'math' })];
    expect(dropAction({ type: 'block', id: 'a', grabOffset: 0 }, at, { view: 'classroom', blocks, subjects, tasks })).toEqual({ kind: 'update', id: 'a', data: { dayOfWeek: 2, startMinute: 600, classroomId: 'n2' } });
    expect(dropAction({ type: 'block', id: 'a', grabOffset: 0 }, { ...at, laneId: 'ben' }, { view: 'teacher', blocks, subjects, tasks })).toEqual({ kind: 'update', id: 'a', data: { dayOfWeek: 2, startMinute: 600, teacherId: 'ben' } });
  });

  it('fills in what a block is missing when dropped onto it, or swaps two whole blocks', () => {
    const lesson = block('lesson', { subjectId: 'math' });
    const teacherOnly = block('t', { teacherId: 'amy', dayOfWeek: 1, startMinute: 540 });
    const duty = block('duty', { taskId: 'duty', assignedTeacherIds: ['cal'], classroomId: null });
    const full = block('full', { teacherId: 'ben', subjectId: 'math', dayOfWeek: 3 });
    const ctx = { view: 'classroom' as const, blocks: [lesson, teacherOnly, duty, full], subjects, tasks };
    expect(dropAction({ type: 'teacher', id: 'amy' }, { ...at, onBlockId: 'lesson' }, ctx)).toEqual({ kind: 'update', id: 'lesson', data: { teacherId: 'amy' } });
    expect(dropAction({ type: 'teacher', id: 'amy' }, { ...at, onBlockId: 'duty' }, ctx)).toEqual({ kind: 'update', id: 'duty', data: { assignedTeacherIds: ['cal', 'amy'] } });
    expect(dropAction({ type: 'block', id: 't', grabOffset: 0 }, { ...at, onBlockId: 'lesson' }, ctx)).toEqual({ kind: 'merge', id: 'lesson', data: { teacherId: 'amy' }, removeId: 't' });
    expect(dropAction({ type: 'block', id: 'full', grabOffset: 0 }, { ...at, onBlockId: 't' }, ctx)).toMatchObject({ kind: 'swap', a: { id: 'full', data: { dayOfWeek: 1, startMinute: 540 } }, b: { id: 't', data: { dayOfWeek: 3, startMinute: 480 } } });
    // A subject onto a block that already has one does nothing.
    expect(dropAction({ type: 'subject', id: 'math' }, { ...at, onBlockId: 'full' }, ctx)).toEqual({ kind: 'none' });
  });
});
