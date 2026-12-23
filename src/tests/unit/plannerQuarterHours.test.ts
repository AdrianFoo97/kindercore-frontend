import { describe, it, expect } from 'vitest';
import { LENGTH_CHOICES, LENGTH_STEP_MINUTES, MAX_BLOCK_MINUTES, MIN_BLOCK_MINUTES, lengthChoicesWith, lengthLabel } from '../../pages/planner/plannerStyle';
import { dropAction } from '../../pages/planner/dropAction';
import { dropProblem, lengthChangeProblem, type CheckCtx } from '../../pages/planner/dropCheck';
import { classCell, rowStep, timetableRows } from '../../pages/planner/exportTimetable';
import { mostAtOnce, taskProblem } from '../../pages/planner/taskRules';
import type { Classroom, PlannerSubject, PlannerTask, ScheduleBlock, Teacher } from '../../types/index';

// The Planner in 15-minute steps (FB-134; ADR 0057; operations-planner.md BR-PLAN-11, 112 to 116; AC-PLAN-142, 143, 146,
// 147, 161): every length picker offers 15 min to 4 h, a length saved off that list stays choosable, the shortest block
// is 15 minutes (lunch parts keep HR's split), Edit duration says why a length can't be used, the export shows a
// 15-minute block, and "at most N at once" counts people at one moment.

const A = 'branch-a';
const amy = { id: 'amy', name: 'Amy', isActive: true, branchIds: [A], allowedSubjectIds: [], allowedClassroomIds: [], workStartMinute: 480, workEndMinute: 1020, workDays: null, lunchBreakMinutes: 0 } as unknown as Teacher;
const ben = { ...amy, id: 'ben', name: 'Ben' } as unknown as Teacher;
const cat = { ...amy, id: 'cat', name: 'Cat' } as unknown as Teacher;
const n1 = { id: 'n1', name: 'N1', startMinute: 480, endMinute: 720, daysOfWeek: null, isActive: true, branchId: A } as Classroom;
const block = (id: string, over: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 480, durationMinutes: 60, teacherId: null, subjectId: null, taskId: null, classroomId: null,
  assignedTeacherIds: null, notes: null, branchId: A, teacher: null, subject: null, task: null, classroom: null, ...over,
});
const task = (id: string, over: Partial<PlannerTask> = {}) => ({ id, name: id, defaultDuration: 30, usesWorkTime: true, timeWindows: null, maxAtOnce: null, daysOfWeek: null, ...over }) as unknown as PlannerTask;
const ctxOf = (every: ScheduleBlock[], tasks: PlannerTask[] = [], subjects: PlannerSubject[] = []): CheckCtx =>
  ({ every, teachers: [amy, ben, cat], classes: [n1], subjects, tasks, branchId: A, dayStart: 420, dayEnd: 1080 });

describe('Planner — lengths in 15-minute steps (BR-PLAN-113; AC-PLAN-143)', () => {
  it('offers 15 min, 30 min, 45 min, 1 h … up to 4 h, every 15 minutes', () => {
    expect([MIN_BLOCK_MINUTES, LENGTH_STEP_MINUTES, MAX_BLOCK_MINUTES]).toEqual([15, 15, 240]);
    expect(LENGTH_CHOICES).toHaveLength(16);
    expect(LENGTH_CHOICES.slice(0, 5)).toEqual([15, 30, 45, 60, 75]);
    expect(LENGTH_CHOICES[LENGTH_CHOICES.length - 1]).toBe(240);
  });

  it('writes each length as "15 min", "1 h", "1 h 15 min" or "4 h" — never "1.5 hours"', () => {
    expect([15, 45, 60, 75, 90, 135, 240].map(lengthLabel)).toEqual(['15 min', '45 min', '1 h', '1 h 15 min', '1 h 30 min', '2 h 15 min', '4 h']);
  });

  it('keeps a length saved off the list (a 20-minute lunch part, a 5-hour lesson) choosable, in order — never rounded', () => {
    expect(lengthChoicesWith(60)).toEqual([...LENGTH_CHOICES]);
    expect(lengthChoicesWith(null)).toEqual([...LENGTH_CHOICES]);
    const twenty = lengthChoicesWith(20);
    expect(twenty.slice(0, 3)).toEqual([15, 20, 30]);
    const withOff = lengthChoicesWith(300);
    expect(withOff[withOff.length - 1]).toBe(300);
    // The shared list is never changed.
    lengthChoicesWith(20).push(1);
    expect(LENGTH_CHOICES).toHaveLength(16);
  });
});

describe('Planner — the shortest block is 15 minutes (BR-PLAN-113, 115)', () => {
  it('places a 15-minute "Snack duty" at 9:15 to 9:30 (AC-PLAN-142)', () => {
    const snack = task('snack', { name: 'Snack duty', defaultDuration: 15 });
    const plan = dropAction({ type: 'task', id: 'snack' }, { day: 0, laneId: 'amy', minute: 555 }, { view: 'teacher', blocks: [], subjects: [], tasks: [snack] });
    expect(plan).toMatchObject({ kind: 'create', data: { startMinute: 555, durationMinutes: 15, taskId: 'snack' } });
    expect(dropProblem(plan, ctxOf([], [snack]))).toBeNull();
  });

  it('refuses making a block shorter than 15 minutes with "A block is at least 15 min long." — a lunch part may be shorter', () => {
    const duty = task('duty', { name: 'Duty' });
    const lunch = task('lunch', { name: 'Lunch', isLunch: true, usesWorkTime: false });
    const week = [block('d', { taskId: 'duty', teacherId: 'amy', durationMinutes: 30 }), block('l', { taskId: 'lunch', teacherId: 'ben', startMinute: 720, durationMinutes: 30 })];
    expect(dropProblem({ kind: 'update', id: 'd', data: { durationMinutes: 10 } }, ctxOf(week, [duty, lunch]))).toBe('A block is at least 15 min long.');
    expect(dropProblem({ kind: 'update', id: 'd', data: { durationMinutes: 15 } }, ctxOf(week, [duty, lunch]))).toBeNull();
    expect(dropProblem({ kind: 'update', id: 'l', data: { durationMinutes: 10 } }, ctxOf(week, [duty, lunch]))).not.toBe('A block is at least 15 min long.');
  });

  it('never marks a block off the quarter hour — a 20-minute lunch part from before moves like any other (AC-PLAN-146)', () => {
    const duty = task('duty', { name: 'Duty' });
    const week = [block('d', { taskId: 'duty', teacherId: 'amy', startMinute: 730, durationMinutes: 20 })];
    expect(dropProblem({ kind: 'update', id: 'd', data: { startMinute: 750 } }, ctxOf(week, [duty]))).toBeNull();
  });
});

describe('Planner — Edit duration says why a length can’t be used', () => {
  const math = { id: 'math', name: 'Math', defaultDuration: 60, classLessons: { n1: 5 }, maxPerDay: 3 } as unknown as PlannerSubject;

  it('gives the first rule a new length would break — a block running into the next one — and nothing for a length that fits', () => {
    const duty = task('duty', { name: 'Duty' });
    const week = [block('d', { taskId: 'duty', teacherId: 'amy', startMinute: 480, durationMinutes: 30 }), block('m', { subjectId: 'math', classroomId: 'n1', teacherId: 'amy', startMinute: 540 })];
    const ctx = ctxOf(week, [duty], [math]);
    expect(lengthChangeProblem([week[0]], 45, ctx)).toBeNull();
    expect(lengthChangeProblem([week[0]], 90, ctx)).toBe('Amy is already booked then.');
  });

  it('checks nothing for a block already that long, so Save with the length unchanged just closes', () => {
    // An old 10-minute block would be refused if it were checked.
    const duty = task('duty', { name: 'Duty' });
    const week = [block('d', { taskId: 'duty', teacherId: 'amy', durationMinutes: 10 })];
    expect(lengthChangeProblem(week, 10, ctxOf(week, [duty]))).toBeNull();
    expect(lengthChangeProblem(week, 5, ctxOf(week, [duty]))).toBe('A block is at least 15 min long.');
  });

  it('checks each of several blocks at the new length, against the rest of the week as it is', () => {
    const duty = task('duty', { name: 'Duty' });
    const week = [block('a', { taskId: 'duty', teacherId: 'amy', durationMinutes: 30 }), block('b', { taskId: 'duty', teacherId: 'ben', durationMinutes: 30 }),
      block('x', { taskId: 'duty', teacherId: 'ben', startMinute: 540, durationMinutes: 30 })];
    expect(lengthChangeProblem(week.slice(0, 2), 60, ctxOf(week, [duty]))).toBeNull();
    expect(lengthChangeProblem(week.slice(0, 2), 90, ctxOf(week, [duty]))).toBe('Ben is already booked then.');
  });
});

describe('Planner — the export shows a 15-minute block (BR-PLAN-116; AC-PLAN-147)', () => {
  const lesson = (over: Partial<ScheduleBlock>) => block('b', { subjectId: 'math', classroomId: 'n1', subject: { id: 'math', name: 'Math' } as never, ...over });

  it('keeps half-hour rows while every block starts and ends on a half hour — and turns to quarter-hour rows otherwise', () => {
    expect(rowStep([lesson({ startMinute: 510, durationMinutes: 60 })])).toBe(30);
    expect(rowStep([lesson({ startMinute: 555, durationMinutes: 15 })])).toBe(15);
    expect(rowStep([lesson({ startMinute: 540, durationMinutes: 45 })])).toBe(15);
    expect(rowStep([])).toBe(30);
  });

  it('lists a 9:15 to 9:30 block on Tuesday in its own row', () => {
    const rows = timetableRows([lesson({ startMinute: 540, durationMinutes: 60 }), lesson({ id: 'snack', dayOfWeek: 1, startMinute: 555, durationMinutes: 15, subject: { id: 's', name: 'Snack duty' } as never })], classCell);
    expect(rows.map(r => r[0])).toEqual(['Time', '9 AM', '9:15 AM', '9:30 AM', '9:45 AM']);
    expect(rows[2]).toEqual(['9:15 AM', 'Math', 'Snack duty', '', '', '']);
    expect(rows.slice(1).filter(r => r[2] === 'Snack duty')).toHaveLength(1);
  });

  it('starts a sheet with a 12:20 lunch part at the row before it, 12:15, and shows the part in the 12:30 row', () => {
    const rows = timetableRows([lesson({ startMinute: 740, durationMinutes: 20, subject: { id: 'l', name: 'Lunch' } as never })], classCell);
    expect(rows.slice(1).map(r => r[0])).toEqual(['12:15 PM', '12:30 PM']);
    expect(rows[2][1]).toBe('Lunch');
  });

  it('never leaves out a block of 15 minutes or more, wherever it starts', () => {
    for (let start = 480; start < 540; start += 5) {
      for (const minutes of [15, 20, 25, 45]) {
        const rows = timetableRows([lesson({ startMinute: 540, durationMinutes: 60 }), lesson({ id: 'x', dayOfWeek: 2, startMinute: start, durationMinutes: minutes, subject: { id: 'x', name: 'X' } as never })], classCell);
        expect(rows.some(r => r[3] === 'X'), `${start}+${minutes}`).toBe(true);
      }
    }
  });
});

describe('Planner — "at most N at once" counts people at one moment (BR-PLAN-11; AC-PLAN-161)', () => {
  const lunch = task('lunch', { name: 'Lunch', defaultDuration: 60, maxAtOnce: 2, usesWorkTime: false });
  const at = (id: string, start: number, who: string, over: Partial<ScheduleBlock> = {}) => block(id, { taskId: 'lunch', teacherId: who, startMinute: start, durationMinutes: 60, ...over });

  it('counts chained lunches at 12:00, 12:45 and 1:30 PM as 2 at once, and a block with two teachers as 2', () => {
    const chain = [at('a', 720, 'amy'), at('b', 765, 'ben'), at('c', 810, 'cat')];
    expect(mostAtOnce({ startMinute: 720, durationMinutes: 150 }, chain)).toBe(2);
    expect(mostAtOnce({ startMinute: 720, durationMinutes: 60 }, [at('a', 720, 'amy', { assignedTeacherIds: ['ben'] })])).toBe(2);
    expect(mostAtOnce({ startMinute: 600, durationMinutes: 60 }, chain)).toBe(0);
  });

  it('allows the chain, refuses a fourth at 12:15 with "Only 2 can have Lunch at the same time.", and lets B join A’s block but not C', () => {
    const chain = [at('a', 720, 'amy'), at('b', 765, 'ben'), at('c', 810, 'cat')];
    expect(taskProblem(lunch, at('c', 810, 'cat'), chain, [amy, ben, cat])).toBeNull();
    expect(taskProblem(lunch, at('d', 735, 'dan'), chain, [amy, ben, cat])).toBe('Only 2 can have Lunch at the same time.');
    const aOnly = at('a', 720, 'amy');
    expect(taskProblem(lunch, { ...aOnly, assignedTeacherIds: ['ben'] }, [aOnly], [amy, ben, cat])).toBeNull();
    expect(taskProblem(lunch, { ...aOnly, assignedTeacherIds: ['ben', 'cat'] }, [{ ...aOnly, assignedTeacherIds: ['ben'] }], [amy, ben, cat])).toBe('Only 2 can have Lunch at the same time.');
    // Lunches at another branch at the same times don't count.
    expect(taskProblem(lunch, at('d', 735, 'dan'), chain.map(b => ({ ...b, branchId: 'branch-b' })), [amy, ben, cat])).toBeNull();
  });
});
