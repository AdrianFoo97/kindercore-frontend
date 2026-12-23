import { describe, it, expect } from 'vitest';
import { busyTimes, classTimeProblem, clashesIn, missingIn, slotProblem } from '../../pages/planner/plannerRules';
import { DAY_END, DAY_START, LANE_LABEL_MAX, LANE_LABEL_MIN, NONE_LANE, clock, laneLabelWidth, lanesFor, toggleFilter, visibleRange, lanesOfBlock, minuteAt, nearestMinuteAt, pctOf, SNAP_MINUTES, stackRows } from '../../pages/planner/timeline';
import type { Classroom, ScheduleBlock, Teacher } from '../../types/index';

// Operations Planner — the rules shown while dragging, and the week laid out as day rows with time across.

const A = 'branch-a';
const B = 'branch-b';
const amy = { id: 'amy', name: 'Amy', color: '#7c3aed', isActive: true, branchIds: [A, B], allowedSubjectIds: ['math'], allowedClassroomIds: ['n1'], workStartMinute: 480, workEndMinute: 840, workDays: [0, 1, 2, 3, 4] } as unknown as Teacher;
const block = (over: Partial<ScheduleBlock>): ScheduleBlock => ({ id: 'b', weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 540, durationMinutes: 60, teacherId: null, subjectId: null, taskId: null, classroomId: null, assignedTeacherIds: null, notes: null, branchId: A, teacher: null, subject: null, task: null, classroom: null, ...over });

describe('Planner — rules while dragging', () => {
  it('greys out a teacher’s time outside their hours and when they’re booked — here or at another branch', () => {
    const blocks = [block({ id: 'x', teacherId: 'amy', branchId: B, startMinute: 600 }), block({ id: 'y', assignedTeacherIds: ['amy'], startMinute: 720, taskId: 'duty' })];
    expect(busyTimes(amy, 0, blocks, A, DAY_START, DAY_END)).toEqual([
      { from: DAY_START, to: 480, reason: 'Amy works 8 AM–2 PM.' },
      { from: 840, to: DAY_END, reason: 'Amy works 8 AM–2 PM.' },
      { from: 600, to: 660, reason: 'Amy is at another branch then.' },
      { from: 720, to: 780, reason: 'Amy is already booked then.' },
    ]);
    expect(busyTimes({ ...amy, workDays: [0] } as Teacher, 2, [], A, DAY_START, DAY_END)).toEqual([{ from: DAY_START, to: DAY_END, reason: 'Amy doesn’t work on Wednesday.' }]);
  });

  it('says why a slot won’t take the teacher — branch, class, subject, or time — and nothing when it will', () => {
    const slot = { day: 0, start: 480, duration: 60, classId: 'n1', subjectId: 'math' };
    expect(slotProblem(amy, slot, [], A, DAY_START, DAY_END)).toBeNull();
    expect(slotProblem(amy, { ...slot, classId: 'n2' }, [], A, DAY_START, DAY_END)).toBe('Amy can’t teach this class.');
    expect(slotProblem(amy, { ...slot, subjectId: 'art' }, [], A, DAY_START, DAY_END)).toBe('Amy can’t teach this subject.');
    expect(slotProblem({ ...amy, branchIds: [B] } as Teacher, slot, [], A, DAY_START, DAY_END)).toBe('Amy doesn’t work at this branch.');
    expect(slotProblem(amy, { ...slot, start: 450 }, [], A, DAY_START, DAY_END)).toBe('Amy works 8 AM–2 PM.');
  });
});

describe('Planner — what can’t be planned, and what’s unfinished', () => {
  it('keeps everything inside a class’s own days and hours, and a teacher with no working hours off the plan', () => {
    const n1 = { name: 'N1', startMinute: 480, endMinute: 720, daysOfWeek: [0, 1, 2, 3] } as Classroom;
    expect(classTimeProblem(n1, 0, 480, 60)).toBeNull();
    expect(classTimeProblem(n1, 0, 690, 60)).toBe('N1 runs 8 AM–12 PM.');
    expect(classTimeProblem(n1, 4, 480, 60)).toBe('N1 doesn’t meet on Friday.');
    const noHours = { ...amy, workStartMinute: null, workEndMinute: null } as unknown as Teacher;
    expect(slotProblem(noHours, { day: 0, start: 540, duration: 30, classId: 'n1' }, [], A, DAY_START, DAY_END)).toBe('Amy has no working hours set.');
  });

  it('refuses a booking that would leave a teacher no time for lunch that day', () => {
    // Amy works 8 AM–2 PM (6 h) with a 1 h lunch → 5 h to plan.
    const lunchy = { ...amy, lunchBreakMinutes: 60 } as Teacher;
    const day = [block({ id: 'x', teacherId: 'amy', startMinute: 480, durationMinutes: 270 })]; // 8:00–12:30 booked
    const slot = { day: 0, start: 750, duration: 60, classId: 'n1', subjectId: 'math' }; // +1 h → 5.5 h > 5 h
    expect(slotProblem(lunchy, slot, day, A, DAY_START, DAY_END)).toBe('Amy would have no time for lunch on Monday.');
    expect(slotProblem(lunchy, { ...slot, duration: 30 }, [], A, DAY_START, DAY_END)).toBeNull();
  });

  it('flags a lesson missing its subject or teacher, and a task with no teacher', () => {
    expect(missingIn(block({ subjectId: 'math', teacherId: 'amy' }))).toBeNull();
    expect(missingIn(block({ teacherId: 'amy' }))).toBe('Needs a subject');
    expect(missingIn(block({ subjectId: 'math' }))).toBe('Needs a teacher');
    expect(missingIn(block({}))).toBe('Needs a subject and a teacher');
    expect(missingIn(block({ taskId: 'duty' }))).toBe('Needs a teacher');
    expect(missingIn(block({ taskId: 'duty', assignedTeacherIds: ['amy'] }))).toBeNull();
  });
});

describe('Planner — marking old double-bookings', () => {
  it('marks a block whose teacher is booked twice at that time — here or at another branch — so it can be moved', () => {
    const here = block({ id: 'a', teacherId: 'amy', classroomId: 'n1' });
    const twin = block({ id: 'b', teacherId: 'amy', classroomId: 'n2', startMinute: 570 });
    const fine = block({ id: 'c', teacherId: 'amy', classroomId: 'n1', startMinute: 660 });
    const clashes = clashesIn([here, twin, fine], [here, twin, fine], [amy]);
    expect(clashes.get('a')).toBe('Amy is booked twice at this time.');
    expect(clashes.has('c')).toBe(false);
  });
});

describe('Planner — the week as rows', () => {
  it('writes times as people read them — 9 AM, 2:30 PM, 12 PM at noon, and 12 AM at midnight at either end of the day', () => {
    expect([0, 540, 720, 870, 1439, 1440].map(clock)).toEqual(['12 AM', '9 AM', '12 PM', '2:30 PM', '11:59 PM', '12 AM']);
  });

  it('places time across the day and snaps a drop to the quarter hour, keeping the block inside the day', () => {
    expect(pctOf(DAY_START)).toBe(0);
    expect(pctOf(DAY_END)).toBe(100);
    const day = { start: 7 * 60, end: 18 * 60 }; // 7 AM–6 PM shown
    const width = 1100; // 11 hours → 100 px an hour
    expect(pctOf(8 * 60, day)).toBe(100 / 11);
    expect(SNAP_MINUTES).toBe(15);
    expect(minuteAt(140, width, 60, day)).toBe(8 * 60 + 15); // 8:24 → snaps down to 8:15
    // AC-PLAN-142: dropped at about 9:20 → 9:15; dragged by its start to about 10:40 → the nearest quarter, 10:45, never 10:40.
    expect(minuteAt(233, width, 15, day)).toBe(9 * 60 + 15);
    expect(nearestMinuteAt(366, width, 15, day)).toBe(10 * 60 + 45);
    // A nudge under half a step leaves a dragged block where it was.
    expect(nearestMinuteAt(207, width, 15, day)).toBe(9 * 60);
    expect(nearestMinuteAt(width, width, 60, day)).toBe(day.end - 60);
    expect(minuteAt(width, width, 60, day)).toBe(day.end - 60);
    expect(minuteAt(-20, width, 30, day)).toBe(day.start);
  });

  it('gives each day a lane per class, or per teacher', () => {
    const classes = [{ id: 'n2', name: 'N2', isActive: true }, { id: 'n1', name: 'N1', isActive: true }] as Classroom[];
    expect(lanesFor('classroom', [], classes, [], [], true).map(l => l.label)).toEqual(['N1', 'N2']);
    expect(lanesFor('classroom', ['n2'], classes, [], [], true).map(l => l.label)).toEqual(['N2']);
    expect(lanesFor('teacher', [], [], [amy], [], false).map(l => l.label)).toEqual(['Amy']);
    // A task with two teachers shows in both teachers' lanes.
    expect(lanesOfBlock(block({ teacherId: 'amy', assignedTeacherIds: ['ben'] }), 'teacher')).toEqual(['amy', 'ben']);
    expect(lanesOfBlock(block({}), 'classroom')).toEqual([NONE_LANE]);
  });

  it('shows only the classes picked (several at once), and All shows every class again', () => {
    const classes = [{ id: 'n2', name: 'N2', isActive: true }, { id: 'n1', name: 'N1', isActive: true }] as Classroom[];
    const two = toggleFilter(toggleFilter([], 'n1'), 'n2');
    expect(lanesFor('classroom', two, classes, [], [], true).map(l => l.label)).toEqual(['N1', 'N2']);
    expect(lanesFor('classroom', toggleFilter(two, 'n1'), classes, [], [], true).map(l => l.label)).toEqual(['N2']);
    expect(toggleFilter(two, 'all')).toEqual([]);
  });

  it('shows an hour either side of the classes on screen — a 5:30 PM close shows to 6:30 PM', () => {
    const n1 = { id: 'n1', name: 'N1', isActive: true, startMinute: 8 * 60, endMinute: 14 * 60 } as Classroom;
    const n2 = { id: 'n2', name: 'N2', isActive: true, startMinute: 9 * 60, endMinute: 15 * 60 } as Classroom;
    const lanes = lanesFor('classroom', [], [n1, n2], [], [], true);
    expect(visibleRange(lanes, [n1, n2], [], [])).toEqual({ start: 7 * 60, end: 16 * 60 });
    expect(visibleRange(lanes.slice(1), [n1, n2], [], [])).toEqual({ start: 8 * 60, end: 16 * 60 });
    const late = { ...n2, endMinute: 17 * 60 + 30 } as Classroom;
    expect(visibleRange(lanesFor('classroom', [], [late], [], [], true), [late], [], []).end).toBe(18 * 60 + 30);
    // Filter the late class out → back to an hour after the others.
    expect(visibleRange(lanesFor('classroom', ['n1'], [n1, late], [], [], true), [n1, late], [], []).end).toBe(15 * 60);
  });

  it('sizes the name column to the longest name, never wider than the maximum', () => {
    expect(laneLabelWidth([14, 16])).toBe(34 < LANE_LABEL_MIN ? LANE_LABEL_MIN : 34); // short names like N1 → just enough
    expect(laneLabelWidth([90])).toBe(108);
    expect(laneLabelWidth([400])).toBe(LANE_LABEL_MAX);
    expect(laneLabelWidth([])).toBe(LANE_LABEL_MIN);
  });

  it('stacks blocks that overlap in a lane so none hides another', () => {
    const { rowOf, rows } = stackRows([
      { id: 'a', startMinute: 480, durationMinutes: 60 },
      { id: 'b', startMinute: 510, durationMinutes: 60 },
      { id: 'c', startMinute: 540, durationMinutes: 60 },
    ]);
    expect(rows).toBe(2);
    expect([rowOf.get('a'), rowOf.get('b'), rowOf.get('c')]).toEqual([0, 1, 0]);
  });
});

describe('Planner — blocks on staff who aren’t planned, By teacher (BR-PLAN-62, 63)', () => {
  const planned = (id: string) => id === 'amy';

  it('puts a block on someone who isn’t planned under No teacher — they have no lane of their own — and keeps a planned co-teacher’s lane', () => {
    expect(lanesOfBlock(block({ teacherId: 'lea' }), 'teacher', planned)).toEqual([NONE_LANE]);
    expect(lanesOfBlock(block({ teacherId: 'amy', assignedTeacherIds: ['kim'] }), 'teacher', planned)).toEqual(['amy']);
    expect(lanesOfBlock(block({ teacherId: 'amy', assignedTeacherIds: ['ben'] }), 'teacher')).toEqual(['amy', 'ben']); // not told: everyone counts
    expect(lanesOfBlock(block({ teacherId: 'lea', classroomId: 'n1' }), 'classroom', planned)).toEqual(['n1']); // By class is unchanged
  });

  it('keeps the No-teacher lane while unassigned blocks are hidden when it holds them — so their blocks never drop out of view', () => {
    expect(lanesFor('teacher', [], [], [amy], [], false).map(l => l.id)).toEqual(['amy']);
    expect(lanesFor('teacher', [], [], [amy], [], false, true).map(l => l.id)).toEqual(['amy', NONE_LANE]);
    expect(lanesFor('teacher', ['amy'], [], [amy], [], false, true).map(l => l.id)).toEqual(['amy']); // a teacher filter on: only theirs
  });
});
