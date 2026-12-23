import { describe, it, expect } from 'vitest';
import {
  classesTaking, classesWithoutRoom, outsideNotice, periodChanged, periodFields, periodOf, periodProblem, periodText, pickOnly, saveAnyway,
} from '../../pages/planner/subjectPeriod';
import { outsideLessonsText, outsideSubjectTimeIn, outsideSubjectTimeReason, subjectTimeProblem, subjectWindow } from '../../pages/planner/plannerRules';
import { subjectDetails, subjectPatch, subjectProblem } from '../../pages/planner/planningDetails';
import { OUTSIDE_SUBJECT_TIME_CODE, outsideSubjectTimeDialog, outsideSubjectTimeRefusalOf } from '../../pages/planner/subjectTimeRefusal';
import { missedWhy } from '../../pages/planner/autoPlanReport';
import { dropAction } from '../../pages/planner/dropAction';
import { dropProblem, type CheckCtx } from '../../pages/planner/dropCheck';
import { ApiError } from '../../api/client';
import type { MissedPreference } from '../../api/planner';
import type { Classroom, PlannerSubject, ScheduleBlock, Teacher } from '../../types/index';

// A subject's allowed time in the browser (FB-135; ADR 0058; operations-planner.md BR-PLAN-117 to 124; AC-PLAN-148,
// 150 to 153): the form's "Only between" (what it starts at, what keeps Save off — the server's words — the classes it
// leaves no room in, the notice before saving one that puts lessons outside), the drops it refuses, the lessons already
// outside it (marked, counted, Publish off) and the refused Publish's words.

const A = 'branch-a';
const music = { id: 'music', name: 'Music', color: '#f00', defaultDuration: 60, classLessons: { n1: 2, n3: 1 }, maxPerDay: 2, allowedStartMinute: 480, allowedEndMinute: 600, branchId: A, createdAt: '' } as unknown as PlannerSubject;
const art = { ...music, id: 'art', name: 'Art', allowedStartMinute: null, allowedEndMinute: null } as unknown as PlannerSubject;
const n1 = { id: 'n1', name: 'N1', startMinute: 480, endMinute: 720, daysOfWeek: null, isActive: true, branchId: A } as Classroom;
const n3 = { ...n1, id: 'n3', name: 'N3', startMinute: 630, endMinute: 780 } as Classroom;
const amy = { id: 'amy', name: 'Amy', isActive: true, branchIds: [A], allowedSubjectIds: [], allowedClassroomIds: [], workStartMinute: 420, workEndMinute: 1080, workDays: null, lunchBreakMinutes: 0 } as unknown as Teacher;
const block = (id: string, over: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 480, durationMinutes: 60, teacherId: 'amy', subjectId: 'music', taskId: null, classroomId: 'n1',
  assignedTeacherIds: null, notes: null, branchId: A, teacher: null, subject: null, task: null, classroom: null, ...over,
});
const ONLY = { only: true, start: 480, end: 600 };

describe('A subject’s allowed time — the form', () => {
  it('reads a subject’s window as "Only between", or "Any time" when it has none', () => {
    expect(periodOf(music)).toEqual(ONLY);
    expect(periodOf(art)).toEqual({ only: false, start: null, end: null });
    expect(subjectWindow({ allowedStartMinute: 480, allowedEndMinute: null })).toBeNull();
  });

  it('switching to "Only between" starts at the branch’s earliest class start and latest class end, so nothing is refused yet; back to "Any time" clears both', () => {
    expect(pickOnly(true, [n1, n3])).toEqual({ only: true, start: 480, end: 780 });
    expect(pickOnly(true, [{ startMinute: null, endMinute: null }])).toEqual({ only: true, start: 480, end: 900 });
    expect(pickOnly(false, [n1])).toEqual({ only: false, start: null, end: null });
  });

  it('keeps Save off with the server’s words — 8:00 to 8:45 for a 1-hour lesson, a 2 h 15 min lesson in 8 to 10, or only one time set (AC-PLAN-150)', () => {
    expect(periodProblem({ only: true, start: 480, end: 525 }, 60)).toBe('The allowed time is shorter than one lesson (1 h).');
    expect(periodProblem(ONLY, 135)).toBe('The allowed time is shorter than one lesson (2 h 15 min).');
    expect(periodProblem({ only: true, start: 480, end: null }, 60)).toBe('Set both the start and the end time.');
    expect(periodProblem({ only: true, start: 600, end: 540 }, 60)).toBe('End after the start time.');
    expect(periodProblem(ONLY, 60)).toBeNull();
    expect(periodProblem({ only: false, start: null, end: null }, 60)).toBeNull();
    // The subject form turns Save off for it, the times kept as typed.
    const d = { ...subjectDetails(music), period: { only: true, start: 480, end: 525 } };
    expect(subjectProblem(d, [n1])).toBe('The allowed time is shorter than one lesson (1 h).');
    expect(d.period).toEqual({ only: true, start: 480, end: 525 });
  });

  it('names each class with no room for a lesson inside the window, still letting it save — "N3 runs 10:30 AM–1 PM, so it can’t have Music then." (AC-PLAN-151)', () => {
    const taking = classesTaking([n3, n1], { n1: '2', n3: '1' });
    expect(classesWithoutRoom(ONLY, 60, 'Music', taking)).toEqual(['N3 runs 10:30 AM–1 PM, so it can’t have Music then.']);
    // Overlapping by less than a lesson counts as no room.
    expect(classesWithoutRoom(ONLY, 60, 'Music', [{ ...n3, startMinute: 570 }])).toHaveLength(1);
    expect(classesWithoutRoom(ONLY, 60, 'Music', [{ ...n3, startMinute: 540 }])).toEqual([]);
    // A class with no lessons of it, or no hours set, isn't judged; a window that can't be saved says nothing more.
    expect(classesTaking([n1, n3], { n1: '2', n3: '0' }).map(c => c.id)).toEqual(['n1']);
    expect(classesWithoutRoom(ONLY, 60, 'Music', [{ ...n3, startMinute: null }])).toEqual([]);
    expect(classesWithoutRoom({ only: true, start: 480, end: 500 }, 60, 'Music', [n3])).toEqual([]);
  });

  it('says how many lessons a new window puts outside before saving, for one lesson or several, and when Save reads "Save anyway"', () => {
    expect(outsideNotice(5, 'Music', ONLY)).toEqual({
      lead: '5 Music lessons fall outside 8 AM–10 AM.', rest: 'They’ll break a rule, and the timetable can’t be published until they’re moved.',
    });
    expect(outsideNotice(1, 'Music', ONLY)).toEqual({
      lead: '1 Music lesson falls outside 8 AM–10 AM.', rest: 'It’ll break a rule, and the timetable can’t be published until it’s moved.',
    });
    expect(outsideNotice(0, 'Music', ONLY)).toBeNull();
    expect(outsideNotice(3, 'Music', { only: false, start: null, end: null })).toBeNull();
    expect([saveAnyway({ count: 2, failed: false }), saveAnyway({ count: 0, failed: false }), saveAnyway({ count: null, failed: true }), saveAnyway({ count: null, failed: false })])
      .toEqual([true, false, true, false]);
  });

  it('writes the window as "8 AM–10 AM" in the Settings list, nothing for Any time — and the end of the day as "12 AM"', () => {
    expect(periodText(music)).toBe('8 AM–10 AM');
    expect(periodText(art)).toBeNull();
    expect(periodText({ allowedStartMinute: 495, allowedEndMinute: 1440 })).toBe('8:15 AM–12 AM');
  });

  it('sends the window only when it changed — both times, or both null for "Any time"', () => {
    const d = subjectDetails(music);
    expect(subjectPatch(music, d)).toEqual({});
    expect(periodChanged(music, ONLY)).toBe(false);
    expect(subjectPatch(music, { ...d, period: { only: true, start: 480, end: 660 } })).toEqual({ allowedStartMinute: 480, allowedEndMinute: 660 });
    expect(subjectPatch(music, { ...d, period: { only: false, start: null, end: null } })).toEqual({ allowedStartMinute: null, allowedEndMinute: null });
    expect(periodFields({ only: false, start: 480, end: 600 })).toEqual({ allowedStartMinute: null, allowedEndMinute: null });
    // A subject with none, left on Any time, sends nothing.
    expect(subjectPatch(art, subjectDetails(art))).toEqual({});
  });
});

describe('A subject’s allowed time — drops in the week (AC-PLAN-148)', () => {
  const ctx = (every: ScheduleBlock[]): CheckCtx => ({ every, teachers: [amy], classes: [n1], subjects: [music, art], tasks: [], branchId: A, dayStart: 420, dayEnd: 1080 });
  const act = (every: ScheduleBlock[], item: Parameters<typeof dropAction>[0], target: Parameters<typeof dropAction>[1]) =>
    dropProblem(dropAction(item, target, { view: 'classroom', blocks: every, subjects: [music, art], tasks: [] }), ctx(every));

  it('places a Music lesson dropped at 9:00 and refuses one at 9:15 with "Music is taught only 8 AM–10 AM."', () => {
    expect(act([], { type: 'subject', id: 'music' }, { day: 0, laneId: 'n1', minute: 540 })).toBeNull();
    expect(act([], { type: 'subject', id: 'music' }, { day: 0, laneId: 'n1', minute: 555 })).toBe('Music is taught only 8 AM–10 AM.');
  });

  it('refuses moving a Music lesson to 10:00, or swapping it with an Art lesson at 10:00', () => {
    const week = [block('m'), block('a', { subjectId: 'art', startMinute: 600, dayOfWeek: 1 })];
    expect(act(week, { type: 'block', id: 'm', grabOffset: 0 }, { day: 0, laneId: 'n1', minute: 600 })).toBe('Music is taught only 8 AM–10 AM.');
    expect(act(week, { type: 'block', id: 'm', grabOffset: 0 }, { day: 1, laneId: 'n1', minute: 600, onBlockId: 'a' })).toBe('Music is taught only 8 AM–10 AM.');
  });

  it('refuses dropping Music onto a teacher’s block at 1 PM, and a lesson with no teacher outside the time too', () => {
    const teacherOnly = block('t', { subjectId: null, classroomId: null, startMinute: 780, durationMinutes: 30 });
    expect(act([teacherOnly], { type: 'subject', id: 'music' }, { day: 0, laneId: 'n1', minute: 780, onBlockId: 't' })).toBe('Music is taught only 8 AM–10 AM.');
    expect(dropProblem({ kind: 'create', data: { dayOfWeek: 0, startMinute: 630, durationMinutes: 60, subjectId: 'music', classroomId: 'n1', teacherId: null } as never }, { ...ctx([]), classes: [{ ...n1, endMinute: 780 }] }))
      .toBe('Music is taught only 8 AM–10 AM.');
  });

  it('never applies to a task, even one on a subject’s lesson time', () => {
    expect(subjectTimeProblem(music, 780, 60)).toBe('Music is taught only 8 AM–10 AM.');
    expect(subjectTimeProblem(art, 780, 60)).toBeNull();
    expect(outsideSubjectTimeIn([block('k', { taskId: 'duty', startMinute: 780 })], [music]).size).toBe(0);
  });
});

describe('A subject’s allowed time — lessons already outside it (BR-PLAN-121; AC-PLAN-152, 153)', () => {
  it('marks each lesson outside its time with the reason and turns Publish off with how many — one subject named, or several not', () => {
    const week = [block('a', { startMinute: 630 }), block('b', { startMinute: 630, dayOfWeek: 1 }), block('c', { startMinute: 630, dayOfWeek: 2 }), block('ok')];
    const outside = outsideSubjectTimeIn(week, [music, art]);
    expect([...outside.keys()]).toEqual(['a', 'b', 'c']);
    expect(outside.get('a')).toBe('Music is taught only 8 AM–10 AM.');
    expect(outsideSubjectTimeReason(outside, week, [music, art])).toBe('3 Music lessons are outside their allowed time — move them to publish');
    expect(outsideSubjectTimeReason(new Map([['a', 'x']]), week, [music])).toBe('1 Music lesson is outside its allowed time — move it to publish');
    expect(outsideSubjectTimeReason(new Map(), week, [music])).toBeNull();
    expect(outsideLessonsText(2, ['music', 'art'], [music, art])).toBe('2 lessons are outside their allowed time');
  });

  it('marks nothing once the window is widened or cleared', () => {
    const week = [block('a', { startMinute: 630 })];
    expect(outsideSubjectTimeIn(week, [{ ...music, allowedEndMinute: 720 }]).size).toBe(0);
    expect(outsideSubjectTimeIn(week, [{ ...music, allowedStartMinute: null, allowedEndMinute: null }]).size).toBe(0);
  });

  it('keeps a locked lesson outside the time marked, like any other', () => {
    expect(outsideSubjectTimeIn([block('l', { startMinute: 630, isLocked: true } as Partial<ScheduleBlock>)], [music]).has('l')).toBe(true);
  });
});

describe('A subject’s allowed time — the server refused Publish or Schedule', () => {
  const refused = (body: Record<string, unknown>, status = 409) => new ApiError('x', status, OUTSIDE_SUBJECT_TIME_CODE, body);

  it('reads the count, the subjects and the first lesson from the 409 — and ignores any other error', () => {
    expect(outsideSubjectTimeRefusalOf(refused({ code: OUTSIDE_SUBJECT_TIME_CODE, count: 3, subjectIds: ['music'], first: { dayOfWeek: 1, startMinute: 630, classroomId: 'n1', subjectId: 'music' } })))
      .toEqual({ count: 3, subjectIds: ['music'], first: { dayOfWeek: 1, startMinute: 630, classroomId: 'n1', subjectId: 'music' } });
    // A first lesson with no class, a bad subjects list, a code only in the body.
    expect(outsideSubjectTimeRefusalOf(new ApiError('x', 409, undefined, { code: OUTSIDE_SUBJECT_TIME_CODE, count: 1, subjectIds: 'music', first: { dayOfWeek: 0, startMinute: 600, subjectId: 'music' } })))
      .toEqual({ count: 1, subjectIds: [], first: { dayOfWeek: 0, startMinute: 600, classroomId: null, subjectId: 'music' } });
    expect(outsideSubjectTimeRefusalOf(refused({ count: 2, first: { dayOfWeek: 'x' } }))?.first).toBeNull();
    expect(outsideSubjectTimeRefusalOf(refused({ count: 0 }))).toBeNull();
    expect(outsideSubjectTimeRefusalOf(refused({ count: 3 }, 400))).toBeNull();
    expect(outsideSubjectTimeRefusalOf(new ApiError('x', 409, 'NOT_PLANNED', { count: 3 }))).toBeNull();
    expect(outsideSubjectTimeRefusalOf(new Error('offline'))).toBeNull();
  });

  it('says why in the editor or from the list, for publishing or scheduling — the subject named when they share one', () => {
    const r = { count: 3, subjectIds: ['music'], first: null };
    expect(outsideSubjectTimeDialog(r, { name: 'Term 2', scheduling: false, inEditor: true, subjects: [music] }))
      .toEqual({ title: 'Can’t publish “Term 2” yet', message: '3 Music lessons are outside their allowed time. Move them into the allowed time, then publish.' });
    expect(outsideSubjectTimeDialog({ count: 1, subjectIds: [], first: { dayOfWeek: 0, startMinute: 630, classroomId: 'n1', subjectId: 'music' } }, { name: 'Term 2', scheduling: true, inEditor: false, subjects: [music] }))
      .toEqual({ title: 'Can’t schedule “Term 2” yet', message: '1 Music lesson is outside its allowed time. Open it in the editor to move it.' });
    expect(outsideSubjectTimeDialog({ count: 2, subjectIds: ['music', 'art'], first: null }, { name: 'T', scheduling: false, inEditor: true, subjects: [music, art] }).message)
      .toBe('2 lessons are outside their allowed time. Move them into the allowed time, then publish.');
  });
});

describe('A subject’s allowed time — Auto-plan’s words for a missed preferred day (BR-PLAN-122)', () => {
  it('says "N1’s Friday 8 AM–10 AM is already taken." when the allowed time on that day was taken', () => {
    const miss = (over: Partial<MissedPreference>): MissedPreference => ({
      classId: 'n1', className: 'N1', subjectId: 'music', subjectName: 'Music', lessons: 1, preferred: [4], used: [2], reasons: [{ day: 4, code: 'SUBJECT_TIME' }], blockIds: ['b1'], ...over,
    } as MissedPreference);
    expect(missedWhy(miss({ allowedTime: { start: 480, end: 600 } } as Partial<MissedPreference>))).toEqual(['N1’s Friday 8 AM–10 AM is already taken.']);
    expect(missedWhy(miss({ preferred: [0, 4], reasons: [{ day: 0, code: 'SUBJECT_TIME' }, { day: 4, code: 'SUBJECT_TIME' }], allowedTime: { start: 480, end: 600 } } as Partial<MissedPreference>)))
      .toEqual(['N1’s Monday and Friday 8 AM–10 AM are already taken.']);
    expect(missedWhy(miss({}))).toEqual(['N1’s Friday is already taken by other lessons or tasks.']);
  });
});
