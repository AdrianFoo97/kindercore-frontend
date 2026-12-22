import { describe, it, expect } from 'vitest';
import type { AutoPlanResult } from '../../api/planner.js';
import type { PlannerTask, ScheduleBlock, Teacher } from '../../types/index.js';
import { restBreakWarnings } from '../../pages/planner/restBreak.js';
import {
  chipLines, dayName, laneFlagsOf, laneLines, laneReason, lengthText, lunchFlagsFor, mismatchLines, missingLines, restLines, restRows,
} from '../../pages/planner/lunchFlags.js';
import { lunchPartsOf, lunchTaskOf } from '../../pages/planner/lunchParts.js';
import { lunchPlacementProblem } from '../../pages/planner/plannerRules.js';
import { dropProblem } from '../../pages/planner/dropCheck.js';
import { bannerText, hasReport, lunchPlacedSentence, lunchUnplacedCount } from '../../pages/planner/autoPlanReport.js';
import { taskBody, taskForm, taskFormIssue, taskProblem } from '../../pages/planner/taskRules.js';

// The lunch break in the Planner (FB-126; ADR 0053; operations-planner.md BR-PLAN-104, 105, 111; AC-PLAN-130, 137, 140; UI-
// CONVENTIONS §5 "Lunch break"): the browser's copy of the server's placement rules (the drop check), the quiet flags —
// a lunch part not placed, a placed block that no longer fits, more than 5 hours without a 30-minute lunch part — and
// Auto-plan's lunch words. The flags are amber only: never refused, never stop Publish. Pure.

const LUNCH = 'k-lunch';
const NOON = 720;
const lunchTask = (over: Partial<PlannerTask> = {}) => ({
  id: LUNCH, name: 'Lunch Break', categoryId: 'c', color: '#888', defaultDuration: 30, daysOfWeek: null, usesWorkTime: false, isLunch: true,
  timeWindows: [{ start: NOON, end: 840 }], createdAt: '', ...over,
}) as PlannerTask;
const duty = { id: 'k-duty', name: 'Gate duty', categoryId: 'c', color: '#888', defaultDuration: 30, usesWorkTime: true, createdAt: '' } as PlannerTask;
const tea = { id: 'k-tea', name: 'Tea break', categoryId: 'c', color: '#888', defaultDuration: 30, usesWorkTime: false, createdAt: '' } as PlannerTask;
/** Mei works 8 AM to 5 PM, lunch planned as 2 × 30 (as the server sends it to planners). */
const mei = (over: Partial<Teacher> = {}) => ({
  id: 'mei', name: 'Mei', branchIds: ['a'], workStartMinute: 480, workEndMinute: 1020, workDays: null, lunchBreakMinutes: 60, lunchParts: 2,
  lunchPlan: { minutes: 60, usesDefault: false, parts: 2, partMinutes: 30, fellBack: false }, ...over,
}) as Teacher;
let n = 0;
const block = (over: Partial<ScheduleBlock>) => ({
  id: `b${n++}`, branchId: 'a', dayOfWeek: 0, startMinute: 480, durationMinutes: 60, teacherId: 'mei', assignedTeacherIds: null, subjectId: null, taskId: null, classroomId: null, ...over,
}) as ScheduleBlock;
const part = (day: number, start: number, minutes = 30, over: Partial<ScheduleBlock> = {}) => block({ dayOfWeek: day, startMinute: start, durationMinutes: minutes, taskId: LUNCH, ...over });

describe('Rest break warning — over 5 hours without a 30-minute lunch part (AC-PLAN-137)', () => {
  const t = { id: 'mei', workStartMinute: 480, workEndMinute: 1020, workDays: null };

  it('warns about a day planned as 3 × 15 min: a part under 30 minutes isn’t a break', () => {
    const blocks = [part(1, 600, 15), part(1, NOON, 15), part(1, 900, 15)];
    expect(restBreakWarnings(t, 1, blocks, LUNCH)).toEqual([{ day: 1, start: 480, end: 1020, minutes: 540 }]);
  });

  it('is quiet with one 30-minute part at 12 noon, and at exactly 5 hours (a part at 1 PM)', () => {
    expect(restBreakWarnings(t, 1, [part(1, NOON)], LUNCH)).toEqual([]);
    expect(restBreakWarnings(t, 1, [part(1, 780)], LUNCH)).toEqual([]);
  });

  it('still warns when free time or a tea break comes before 2 PM: only a lunch part ends the stretch', () => {
    expect(restBreakWarnings(t, 1, [part(1, 840)], LUNCH)).toEqual([{ day: 1, start: 480, end: 840, minutes: 360 }]);
    const withTea = [block({ dayOfWeek: 1, taskId: 'k-tea', startMinute: 660, durationMinutes: 30 }), part(1, 840)];
    expect(restBreakWarnings(t, 1, withTea, LUNCH)).toHaveLength(1);
  });

  it('says nothing without a lunch task, without working hours, or on a day they don’t work — and counts a part on someone else’s block', () => {
    expect(restBreakWarnings(t, 1, [], null)).toEqual([]);
    expect(restBreakWarnings({ ...t, workStartMinute: null }, 1, [], LUNCH)).toEqual([]);
    expect(restBreakWarnings({ ...t, workDays: [0, 2] }, 1, [], LUNCH)).toEqual([]);
    expect(restBreakWarnings(t, 1, [part(1, NOON, 30, { teacherId: null, assignedTeacherIds: ['mei'] })], LUNCH)).toEqual([]);
  });
});

describe('Quiet lunch flags — which teachers and days (BR-PLAN-105)', () => {
  const tasks = [lunchTask(), duty];
  const lesson = (day: number, start = 480, minutes = 60) => block({ dayOfWeek: day, startMinute: start, durationMinutes: minutes, subjectId: 'math' });

  it('flags nothing at all with no lunch task marked', () => {
    expect(lunchFlagsFor([mei()], [lesson(0)], [duty]).size).toBe(0);
  });

  it('flags lunch not placed only on days with something planned for them — never a teacher without hours, nor a day with only lunch', () => {
    const flags = lunchFlagsFor([mei(), mei({ id: 'ali', name: 'Ali', workStartMinute: null, workEndMinute: null })],
      [lesson(0), part(2, NOON), block({ teacherId: 'ali' })], tasks);
    expect([...flags.keys()]).toEqual(['mei']);
    expect(flags.get('mei')!.missing).toEqual([{ day: 0, placed: 0, parts: 2 }]);
  });

  it('flags a placed lunch that no longer fits, and then says nothing more about that day', () => {
    // HR changed Mei's lunch to 45 min: one 45-min break now, but Monday still holds 2 × 30.
    const after45 = mei({ lunchPlan: { minutes: 45, usesDefault: false, parts: 1, partMinutes: 45, fellBack: true } });
    const flags = lunchFlagsFor([after45], [lesson(0, 480, 240), part(0, NOON), part(0, 780)], tasks).get('mei')!;
    expect(flags.mismatched).toEqual([{ day: 0, reason: 'Mei’s lunch is now planned as one 45-min break.' }, { day: 0, reason: 'Mei’s lunch is now planned as one 45-min break.' }]);
    expect(flags.missing).toEqual([]);
    expect(flags.rest).toEqual([]);
  });

  it('flags lunch only partly placed, without a rest-break line that day too — one cause, one line', () => {
    const flags = lunchFlagsFor([mei()], [lesson(1, 480, 300), part(1, 900)], tasks).get('mei')!;
    expect(flags.missing).toEqual([{ day: 1, placed: 1, parts: 2 }]);
    expect(flags.rest).toEqual([]);
  });

  it('counts lunch placed at another branch, and warns about the rest break once lunch is all placed', () => {
    const blocks = [lesson(2, 480, 300), part(2, 840, 30, { branchId: 'b' }), part(2, 900, 30, { branchId: 'b' })];
    const flags = lunchFlagsFor([mei()], blocks, tasks).get('mei')!;
    expect(flags.missing).toEqual([]);
    expect(flags.rest).toEqual([{ day: 2, start: 480, end: 840, minutes: 360 }]);
  });

  it('reads the split from the staff row when the read didn’t send the plan, and none when there’s no length either', () => {
    expect(lunchPartsOf({ lunchBreakMinutes: 45, lunchParts: 3 })).toEqual({ parts: 3, partMinutes: 15 });
    expect(lunchPartsOf({ lunchBreakMinutes: 45, lunchParts: 2 })).toEqual({ parts: 1, partMinutes: 45 });
    expect(lunchPartsOf({ lunchBreakMinutes: null })).toBeNull();
    expect(lunchTaskOf([duty, lunchTask()])?.id).toBe(LUNCH);
    expect(lunchTaskOf([duty])).toBeNull();
  });
});

describe('Quiet lunch flags — the words', () => {
  it('puts lengths and days into words', () => {
    expect([lengthText(330), lengthText(360), lengthText(45), lengthText(0)]).toEqual(['5 h 30 min', '6 h', '45 min', '0 min']);
    expect(dayName(3)).toBe('Thursday');
  });

  it('groups missing lunch by how much was placed, rest breaks by length, and mismatches by reason, naming the days', () => {
    expect(missingLines([{ day: 0, placed: 0, parts: 2 }, { day: 1, placed: 0, parts: 2 }, { day: 2, placed: 0, parts: 2 }, { day: 4, placed: 1, parts: 2 }]))
      .toEqual(['Lunch not placed on Mon to Wed.', 'Only 1 of 2 lunch parts placed on Fri.']);
    expect(restLines('Mei', [{ day: 1, start: 480, end: 810, minutes: 330 }, { day: 3, start: 480, end: 810, minutes: 330 }]))
      .toEqual(['Mei works 5 h 30 min in a row without a 30-minute break on Tue, Thu.']);
    expect(mismatchLines([{ day: 1, reason: 'Mei’s lunch is now planned as one 45-min break.' }, { day: 2, reason: 'Mei’s lunch is now planned as one 45-min break.' }]))
      .toEqual(['Lunch on Tue, Wed doesn’t fit: Mei’s lunch is now planned as one 45-min break.']);
  });

  it('gives the chip every line and each lane its own day’s, one sentence — and none for a day or teacher with nothing to say', () => {
    const f = { missing: [{ day: 0, placed: 1, parts: 2 }], rest: [{ day: 1, start: 480, end: 840, minutes: 360 }], mismatched: [{ day: 2, reason: 'Mei has no lunch break now.' }] };
    expect(chipLines('Mei', f)).toEqual([
      'Only 1 of 2 lunch parts placed on Mon.', 'Mei works 6 h in a row without a 30-minute break on Tue.', 'Lunch on Wed doesn’t fit: Mei has no lunch break now.',
    ]);
    expect(laneLines('Mei', f, 0)).toEqual(['Only 1 of 2 lunch parts placed.']);
    expect(laneLines('Mei', { ...f, missing: [{ day: 0, placed: 0, parts: 2 }] }, 0)).toEqual(['Lunch not placed.']);
    expect(laneReason('Mei', f, 1)).toBe('Mei works 6 h in a row without a 30-minute break.');
    expect(laneReason('Mei', f, 2)).toBe('Lunch doesn’t fit: Mei has no lunch break now.');
    expect(laneReason('Mei', f, 3)).toBeNull();
    expect(laneReason('Mei', undefined, 0)).toBeNull();
    const lanes = laneFlagsOf([{ id: 'mei', name: 'Mei' }, { id: 'ali', name: 'Ali' }], new Map([['mei', f]]));
    expect([...lanes.keys()]).toEqual(['mei']);
    expect([...lanes.get('mei')!.keys()]).toEqual([0, 1, 2]);
  });

  it('gives Auto-plan’s result one rest-break row per teacher and day, A to Z', () => {
    const flags = new Map([
      ['mei', { missing: [], rest: [{ day: 3, start: 510, end: 840, minutes: 330 }], mismatched: [] }],
      ['ali', { missing: [], rest: [{ day: 0, start: 480, end: 840, minutes: 360 }], mismatched: [] }],
    ]);
    expect(restRows([{ id: 'mei', name: 'Mei' }, { id: 'ali', name: 'Ali' }], flags)).toEqual([
      { teacherId: 'ali', name: 'Ali', day: 0, title: 'Ali · Monday', sentence: '6 h in a row, 8 AM to 2 PM, without a 30-minute break.' },
      { teacherId: 'mei', name: 'Mei', day: 3, title: 'Mei · Thursday', sentence: '5 h 30 min in a row, 8:30 AM to 2 PM, without a 30-minute break.' },
    ]);
  });
});

describe('Lunch parts — the drop check (the server’s placement rules, same words; AC-PLAN-130)', () => {
  const teachers = [mei()];

  it('refuses a lunch block of the wrong length or one more than planned that day, and allows a part moved inside the window', () => {
    expect(lunchPlacementProblem(part(0, NOON, 45), [], teachers, lunchTask())).toBe('Mei’s lunch is planned as 2 × 30 min.');
    const two = [part(0, NOON), part(0, 780)];
    expect(lunchPlacementProblem(part(0, 810), two, teachers, lunchTask())).toBe('Mei already has all 2 lunch parts on Monday.');
    expect(lunchPlacementProblem(part(0, 810), two.slice(1), teachers, lunchTask())).toBeNull();
    expect(lunchPlacementProblem(part(0, NOON, 30, { assignedTeacherIds: ['ali'] }), [], teachers, lunchTask())).toBe('Each Lunch Break is one teacher’s.');
  });

  it('refuses a working block that takes the last room for lunch — and skips breaks, other days and no lunch task', () => {
    const lesson = block({ dayOfWeek: 1, startMinute: NOON, durationMinutes: 90, subjectId: 'math' });
    expect(lunchPlacementProblem(lesson, [], teachers, lunchTask())).toBe('That leaves Mei no room for lunch on Tuesday (2 × 30 min between 12 PM–2 PM).');
    expect(lunchPlacementProblem({ ...lesson, durationMinutes: 60 }, [], teachers, lunchTask())).toBeNull();
    expect(lunchPlacementProblem({ ...lesson, taskId: 'k-tea' }, [], teachers, lunchTask(), [tea])).toBeNull();
    expect(lunchPlacementProblem(lesson, [], teachers, lunchTask({ daysOfWeek: [0] }))).toBeNull();
    expect(lunchPlacementProblem(lesson, [], teachers, null)).toBeNull();
    // A day that already had no room: not refused.
    expect(lunchPlacementProblem(lesson, [block({ dayOfWeek: 1, startMinute: NOON, durationMinutes: 120, branchId: 'b' })], teachers, lunchTask())).toBeNull();
  });

  it('is part of the drop check', () => {
    const plan = { kind: 'create', data: { dayOfWeek: 1, startMinute: NOON, durationMinutes: 90, teacherId: 'mei', taskId: 'k-duty' } } as const;
    const problem = dropProblem(plan as never, { every: [], teachers, classes: [], subjects: [], tasks: [lunchTask(), duty], branchId: 'a', dayStart: 420, dayEnd: 1140 });
    expect(problem).toBe('That leaves Mei no room for lunch on Tuesday (2 × 30 min between 12 PM–2 PM).');
  });

  it('ignores the lunch task’s own counts, and a lunch task’s own length when editing it', () => {
    expect(taskProblem(lunchTask({ timesPerDay: 1 }), part(0, 780), [part(0, NOON)], teachers)).toBeNull();
    const f = { ...taskForm(lunchTask({ timeWindows: [{ start: NOON, end: 735 }] })), isLunch: true };
    expect(taskFormIssue(f, '1')).toBeNull();
    expect(taskBody({ ...f, usesWorkTime: true }, 1)).toMatchObject({ isLunch: true, usesWorkTime: false });
  });
});

describe('Auto-plan result — lunch', () => {
  const result = (over: Partial<AutoPlanResult> = {}): AutoPlanResult => ({ added: 0, load: [], unplaced: [], ...over });
  const day = (placed: number, parts: number) => ({ teacherId: 'mei', teacherName: 'Mei', day: 0, placed, parts, partMinutes: 30, reason: 'No free time for it inside the lunch times.' });

  it('reports lunch parts it couldn’t place, and counts them', () => {
    expect(hasReport(result({ lunchUnplaced: [] }))).toBe(false);
    expect(hasReport(result({ lunchUnplaced: [day(1, 2)] }))).toBe(true);
    expect(lunchUnplacedCount(result({ lunchUnplaced: [day(1, 2), day(0, 3)] }))).toBe(4);
    expect(lunchUnplacedCount(result())).toBe(0);
  });

  it('says how much of a day’s lunch was placed, and “Lunch not placed.” when none was', () => {
    expect(lunchPlacedSentence(0, 2)).toBe('Lunch not placed.');
    expect(lunchPlacedSentence(0, 1)).toBe('Lunch not placed.');
    expect(lunchPlacedSentence(1, 2)).toBe('1 of 2 lunch parts placed.');
    expect(lunchPlacedSentence(1, 1)).toBe('1 of 1 lunch part placed.');
  });

  it('adds the lunch counts and the rest-break days to the banner’s sentence', () => {
    expect(bannerText(result({ added: 10, lessons: 10, lunchUnplaced: [day(0, 2), day(1, 2)] }), 2))
      .toBe('Planned 10 lessons. 3 lunch parts couldn’t be placed, and 2 days have more than 5 hours without a break.');
    expect(bannerText(result({ added: 10, lessons: 10, lunchUnplaced: [day(1, 2)] }))).toBe('Planned 10 lessons. 1 lunch part couldn’t be placed.');
    expect(bannerText(result({ added: 10, lessons: 10 }), 1)).toBe('Planned 10 lessons. 1 day has more than 5 hours without a break.');
  });
});
