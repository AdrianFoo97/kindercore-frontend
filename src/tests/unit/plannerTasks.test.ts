import { describe, it, expect } from 'vitest';
import { MAX_TASK_NAME, daysToSave, taskBody, taskForm, taskFormIssue, taskFormProblem, taskProblem, taskTabOf, tasksLeft, weeklyTarget } from '../../pages/planner/taskRules';
import type { PlannerTask, ScheduleBlock, Teacher } from '../../types/index';

// Planner → tasks: how often, which days, every teacher's own or the branch's.

const amy = { id: 'amy', name: 'Amy' } as Teacher;
const ben = { id: 'ben', name: 'Ben' } as Teacher;
const lunch = { id: 'lunch', name: 'Lunch', categoryId: 'break', color: '#22c55e', defaultDuration: 60, timesPerWeek: 2, daysOfWeek: [0, 1, 2], requiredForAll: true, usesWorkTime: false, autoPlanned: true } as PlannerTask;
const duty = { ...lunch, id: 'duty', name: 'Gate duty', daysOfWeek: null, requiredForAll: false, timesPerWeek: 1 } as PlannerTask;
/** The first category in the school's list (a new task starts on it). */
const DUTY = { id: 'duty', newTasksUseWorkTime: true };
const block = (id: string, over: Partial<ScheduleBlock>): ScheduleBlock => ({ id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 720, durationMinutes: 60, teacherId: 'amy', subjectId: null, taskId: 'lunch', classroomId: null, assignedTeacherIds: null, notes: null, branchId: 'a', teacher: null, subject: null, task: null, classroom: null, ...over });

describe('Planner — task rules', () => {
  it('keeps a task to its days and its times a week — per teacher, or for the branch', () => {
    const week = [block('a1', {}), block('a2', { dayOfWeek: 1 })];
    expect(taskProblem(lunch, block('x', { dayOfWeek: 4 }), week, [amy])).toBe('Lunch is only on Mon, Tue, Wed.');
    expect(taskProblem(lunch, block('x', { dayOfWeek: 2 }), week, [amy])).toBe('Amy already has Lunch on 2 days this week.');
    expect(taskProblem(lunch, block('x', { dayOfWeek: 0 }), week, [amy])).toBe('Amy already has Lunch 1× on Monday.');
    expect(taskProblem(lunch, block('x', { dayOfWeek: 2, teacherId: 'ben' }), week, [amy, ben])).toBeNull();
    const duties = [block('d1', { taskId: 'duty' })];
    expect(taskProblem(duty, block('x', { taskId: 'duty', teacherId: 'ben', dayOfWeek: 3 }), duties, [amy, ben])).toBe('Gate duty is on 1 day a week — that’s all planned.');
  });

  it('keeps a task inside its allowed times', () => {
    const timed = { ...lunch, timesPerWeek: null, timeWindows: [{ start: 660, end: 900 }] } as PlannerTask;
    expect(taskProblem(timed, block('x', { startMinute: 600, dayOfWeek: 0, teacherId: 'ben' }), [], [ben])).toBe('Lunch is only between 11 AM–3 PM.');
    expect(taskProblem(timed, block('x', { startMinute: 720, dayOfWeek: 0, teacherId: 'ben' }), [], [ben])).toBeNull();
    expect(taskFormProblem({ ...taskForm(null, DUTY), name: 'Lunch', defaultDuration: 60, timeWindows: [{ start: 660, end: 690 }] }, '1')).toBe('A time window is shorter than the task itself.');
  });

  it('lets only so many do a task at the same time', () => {
    const limited = { ...lunch, timesPerWeek: null, maxAtOnce: 1 } as PlannerTask;
    const busy = [block('a1', { startMinute: 720, teacherId: 'amy' })];
    expect(taskProblem(limited, block('x', { startMinute: 750, teacherId: 'ben' }), busy, [amy, ben])).toBe('Only 1 can have Lunch at the same time.');
    expect(taskProblem(limited, block('x', { startMinute: 780, teacherId: 'ben' }), busy, [amy, ben])).toBeNull();
  });

  it('counts how many are left — each teacher’s own, or the branch’s', () => {
    const week = [block('a1', {}), block('b1', { teacherId: 'ben' }), block('b2', { teacherId: 'ben', dayOfWeek: 1 })];
    expect(tasksLeft(lunch, week, week, [amy, ben])).toEqual({ total: 1, byTeacher: [{ name: 'Amy', left: 1 }, { name: 'Ben', left: 0 }] });
    expect(tasksLeft(duty, [], [], [amy])).toEqual({ total: 1, byTeacher: [] });
    expect(tasksLeft({ ...duty, timesPerWeek: null } as PlannerTask, [], [], [amy])).toBeNull();
  });

  it('works out times a day × days a week, and checks the task pop-up without changing what was typed', () => {
    const f = taskForm(null, DUTY);
    expect(f).toMatchObject({ categoryId: 'duty', days: [0, 1, 2, 3, 4], counted: false, daysAWeek: 0, usesWorkTime: true, autoPlanned: true });
    expect(weeklyTarget({ timesPerDay: 2, timesPerWeek: 5, daysOfWeek: null })).toBe(10);
    expect(weeklyTarget({ timesPerDay: 2, timesPerWeek: null, daysOfWeek: [0, 2] })).toBe(4); // every ticked day
    expect(taskFormProblem({ ...f, name: 'Duty' }, '1')).toBeNull();
    expect(taskFormProblem({ ...f, name: '' }, '1')).toBe('Give the task a name.');
    expect(taskFormProblem({ ...f, name: 'Duty', days: [] }, '1')).toBe('Pick at least one day.');
    expect(taskFormProblem({ ...f, name: 'Duty', counted: true }, '2.5')).toBe('Times a day is a whole number, 1 or more.');
    expect(taskFormProblem({ ...f, name: 'Duty', counted: true, days: [0, 1], daysAWeek: 3 }, '1')).toBe('Days a week can’t be more than the 2 days ticked.');
    // …and each problem names the field it’s about, so the reason shows under that field
    expect(taskFormIssue({ ...f, name: '' }, '1')?.field).toBe('name');
    expect(taskFormIssue({ ...f, name: 'Duty', days: [] }, '1')?.field).toBe('days');
    expect(taskFormIssue({ ...f, name: 'Duty', timeWindows: [{ start: 600, end: 540 }] }, '1')?.field).toBe('windows');
    expect(taskFormIssue({ ...f, name: 'Duty', counted: true }, '0')?.field).toBe('perDay');
    expect(taskFormIssue({ ...f, name: 'Duty', counted: true, days: [0, 1], daysAWeek: 3 }, '1')?.field).toBe('daysAWeek');
    expect(daysToSave([0, 1, 2, 3, 4])).toBeNull();
    expect(daysToSave([0, 2])).toEqual([0, 2]);
  });
  it('starts a new task on the first category in the list, counting as working time only if that category says so', () => {
    expect(taskForm(null, { id: 'break', newTasksUseWorkTime: false })).toMatchObject({ categoryId: 'break', usesWorkTime: false });
    expect(taskForm(null, { id: 'duty', newTasksUseWorkTime: true })).toMatchObject({ categoryId: 'duty', usesWorkTime: true });
    // Before the list has arrived: no category yet (the editor fills it in), and Save waits with the reason
    expect(taskForm().categoryId).toBe('');
    // An existing task keeps its own category and its own switch, whatever the list says
    expect(taskForm({ ...lunch, usesWorkTime: false }, { id: 'duty', newTasksUseWorkTime: true })).toMatchObject({ categoryId: 'break', usesWorkTime: false });
  });

  it('needs a category, and a name of at most 191 characters — kept as typed — and says which tab each problem is on', () => {
    const f = { ...taskForm(null, DUTY), name: 'Duty' };
    expect(taskFormIssue({ ...f, categoryId: '' }, '1')).toEqual({ field: 'category', message: 'Pick a category.' });
    expect(taskFormIssue({ ...f, name: 'x'.repeat(MAX_TASK_NAME + 1) }, '1')).toEqual({ field: 'name', message: 'Keep the name to 191 characters.' });
    expect(taskFormIssue({ ...f, name: 'x'.repeat(MAX_TASK_NAME) }, '1')).toBeNull();
    expect(taskFormIssue({ ...f, name: `  ${'x'.repeat(MAX_TASK_NAME)}  ` }, '1')).toBeNull(); // spaces at the ends don't count
    // Basics · When · Planning
    expect((['name', 'category', 'days', 'windows', 'perDay', 'daysAWeek'] as const).map(taskTabOf)).toEqual(['basics', 'basics', 'when', 'when', 'often', 'often']);
  });

  it('sends only the task’s own named fields when saved — never its id, a colour or a category code (the server refuses them)', () => {
    const form = { id: 't1', color: '#000000', category: 'BREAK', ...taskForm(null, DUTY), name: '  Gate duty  ', days: [0, 2], timeWindows: [{ start: 420, end: 480 }], maxAtOnce: 2, icon: 'door' };
    const body = taskBody(form, 1);
    expect(Object.keys(body).sort()).toEqual(['autoPlanned', 'categoryId', 'daysOfWeek', 'defaultDuration', 'icon', 'isLunch', 'maxAtOnce', 'name', 'requiredForAll', 'timeWindows', 'timesPerDay', 'timesPerWeek', 'usesWorkTime']);
    expect(body).toMatchObject({ name: 'Gate duty', categoryId: 'duty', daysOfWeek: [0, 2], timeWindows: [{ start: 420, end: 480 }], maxAtOnce: 2, icon: 'door', timesPerDay: null, timesPerWeek: null });
    // A set number: times a day, and days a week when picked; all five days = any day; no windows = any time
    expect(taskBody({ ...form, counted: true, daysAWeek: 3, days: [0, 1, 2, 3, 4], timeWindows: [] }, 2)).toMatchObject({ timesPerDay: 2, timesPerWeek: 3, daysOfWeek: null, timeWindows: null });
    expect(taskBody({ ...form, counted: true, daysAWeek: 0 }, 2)).toMatchObject({ timesPerDay: 2, timesPerWeek: null });
  });
});
