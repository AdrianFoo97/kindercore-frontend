import { describe, it, expect } from 'vitest';
import {
  classDetails, classPatch, classProblem, daysPhrase, lessonsRowProblem, lunchChoice, lunchLengthValue, perDayLabel, PER_DAY_CHOICES, splitLabel, subjectDetails, subjectPatch, subjectProblem, teacherDetails, teacherIssue, teacherPatch, teacherProblem,
  timeChoices, weeklyTotal, workingHoursValue,
} from '../../pages/planner/planningDetails';
import type { Classroom, PlannerSubject, Teacher } from '../../types/index';

// Planner → Details menu: a teacher's, subject's or class's planning details, edited in the Planner.

const amy = { id: 'amy', name: 'Amy', branchIds: ['a', 'b'], workStartMinute: 480, workEndMinute: 1020, workDays: null, lunchBreakMinutes: null, allowedSubjectIds: [], allowedClassroomIds: ['n1'] } as unknown as Teacher;
const subjects = [
  { id: 'math-a', name: 'Math', color: '#f00', branchId: 'a' }, { id: 'math-b', name: 'Math', color: '#f00', branchId: 'b' },
  { id: 'art-a', name: 'Art', color: '#0f0', branchId: 'a' }, { id: 'math-c', name: 'Math', color: '#f00', branchId: 'c' },
];

describe('Planner — Details: teacher', () => {
  it('sends only the lunch split, subjects and classes that changed — a subject is allowed at every branch they work at', () => {
    const d = teacherDetails(amy);
    expect(d).toEqual({ lunchParts: null, anySubject: true, anyClass: false, subjectIds: [], classIds: ['n1'] }); // no working days, hours or lunch length here
    expect(teacherPatch(amy, d, subjects)).toEqual({}); // nothing changed
    expect(teacherPatch(amy, { ...d, anySubject: false, subjectIds: ['math-a'], lunchParts: 2 }, subjects))
      .toEqual({ lunchParts: 2, allowedSubjectIds: ['math-a', 'math-b'] }); // not math-c: not their branch
    expect(teacherPatch(amy, { ...d, anyClass: true }, subjects)).toEqual({ allowedClassroomIds: null }); // “Any class” = none listed
  });

  it('waits with the reason — “Only these” with none ticked; a teacher without working hours is no problem here', () => {
    const d = teacherDetails(amy);
    expect(teacherProblem(d)).toBeNull();
    // “Only these” with nothing ticked waits — and the problem is shown under its own field
    expect(teacherIssue({ ...d, anySubject: false, subjectIds: [] })).toEqual({ field: 'subjects', message: 'Tick at least one subject.' });
    // Working days and hours are set on Edit Teacher, not here — none set doesn't hold up Save
    const noHours = { ...amy, workStartMinute: null, workEndMinute: null, workDays: [] } as unknown as Teacher;
    expect(teacherIssue(teacherDetails(noHours))).toBeNull();
  });

  it('saves the classes ticked, and a lunch split only when it differs from the saved one — “One break” too while a saved split has fallen back', () => {
    const split = { ...amy, lunchBreakMinutes: 45, lunchParts: 2 } as unknown as Teacher;
    const d = teacherDetails(split);
    expect(teacherPatch(split, { ...d, classIds: ['n1'] }, subjects)).toEqual({}); // the same class: nothing to save
    expect(teacherPatch(split, { ...d, lunchParts: 2 }, subjects)).toEqual({}); // the saved split picked again
    // 2 parts don't fit 45 min (it fell back to one break): picking one break saves it.
    expect(teacherPatch(split, { ...d, lunchParts: 1 }, subjects)).toEqual({ lunchParts: 1 });
    expect(teacherPatch(amy, { ...teacherDetails(amy), lunchParts: 1 }, subjects)).toEqual({}); // none saved = one break
    expect(teacherPatch(split, { ...d, classIds: ['n1', 'n2'] }, subjects)).toEqual({ allowedClassroomIds: ['n1', 'n2'] });
    expect(teacherIssue({ ...d, anyClass: false, classIds: [] })).toEqual({ field: 'classes', message: 'Tick at least one class.' });
  });

  it('never sends working days, hours or the lunch length — whatever the teacher has set, and whatever else is passed in', () => {
    const allowed = ['allowedClassroomIds', 'allowedSubjectIds', 'lunchParts'];
    const teachers = [
      amy,
      { ...amy, workStartMinute: null, workEndMinute: null, workDays: null, allowedSubjectIds: ['math-a'] },
      { ...amy, workStartMinute: 420, workEndMinute: 1140, workDays: [0, 2], lunchBreakMinutes: 45, allowedClassroomIds: [] },
    ] as unknown as Teacher[];
    for (const t of teachers) {
      const d = teacherDetails(t);
      expect(Object.keys(d).sort()).toEqual(['anyClass', 'anySubject', 'classIds', 'lunchParts', 'subjectIds']);
      const variants = [
        d,
        { ...d, lunchParts: 3, anySubject: !d.anySubject, subjectIds: ['art-a'], anyClass: !d.anyClass, classIds: ['n2'] },
        // Old-style fields slipped in (e.g. a stale form) are never passed on
        { ...d, lunch: '30', lunchBreakMinutes: 30, workDays: [1], start: 300, end: 360, workStartMinute: 300, workEndMinute: 360 } as unknown as typeof d,
      ];
      for (const v of variants) {
        const keys = Object.keys(teacherPatch(t, v, subjects));
        expect(keys.filter(k => !allowed.includes(k)), JSON.stringify(v)).toEqual([]);
      }
    }
  });

  it('says a teacher’s working days and hours as the Planner shows them — set by HR, never here (BR-PLAN-96)', () => {
    expect([daysPhrase([0, 1, 2, 3, 4]), daysPhrase([0, 1, 2, 4]), daysPhrase([0, 2, 4]), daysPhrase([3]), daysPhrase([0, 1, 2, 3, 4, 5, 6]), daysPhrase([4, 0, 0, 1])])
      .toEqual(['Mon to Fri', 'Mon to Wed, Fri', 'Mon, Wed, Fri', 'Thu', 'Every day', 'Mon, Tue, Fri']);
    const clock = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
    // The value beside “Works” in the staff-record facts.
    expect(workingHoursValue({ workDays: [0, 1, 2], workStartMinute: 510, workEndMinute: 1050 }, clock)).toBe('Mon to Wed, 8:30 to 17:30');
    // No days listed: the five weekdays
    expect(workingHoursValue({ workDays: null, workStartMinute: 480, workEndMinute: 1020 }, clock)).toBe('Mon to Fri, 8:00 to 17:00');
    expect(workingHoursValue({ workDays: [0], workStartMinute: null, workEndMinute: 1020 }, clock)).toBeNull();
  });

  it('says the lunch length — the school’s default named — and each split as “One break” or “2 × 30 min” (AC-PLAN-125, 126)', () => {
    // The value beside “Lunch” in the staff-record facts.
    expect(lunchLengthValue({ minutes: 45, usesDefault: false })).toBe('45 min');
    expect(lunchLengthValue({ minutes: 60, usesDefault: true })).toBe('60 min (default)');
    expect(lunchLengthValue({ minutes: 0, usesDefault: false })).toBe('None');
    expect([splitLabel(60, 1), splitLabel(60, 2), splitLabel(60, 3), splitLabel(45, 3)]).toEqual(['One break', '2 × 30 min', '3 × 20 min', '3 × 15 min']);
  });

  it('offers only the splits that fit the length; one choice says why; a saved split that no longer fits falls back to one break until a pick (AC-PLAN-127, 128)', () => {
    expect(lunchChoice(60, 2, null)).toEqual({ offered: [1, 2, 3], chosen: 2, onlyOne: null, fellBack: false });
    expect(lunchChoice(45, null, null)).toEqual({ offered: [1, 3], chosen: 1, onlyOne: null, fellBack: false });
    expect(lunchChoice(20, null, null)).toEqual({ offered: [1], chosen: 1, onlyOne: 'One break: 20 min can’t be split into parts of 15 min or more.', fellBack: false });
    // 2 × 30 saved, HR makes it 45: one break, and it says so — until the planner picks
    expect(lunchChoice(45, 2, null)).toEqual({ offered: [1, 3], chosen: 1, onlyOne: null, fellBack: true });
    expect(lunchChoice(45, 2, 3)).toMatchObject({ chosen: 3, fellBack: false });
    // 90 min: the saved 2 now means 2 × 45
    expect(lunchChoice(90, 2, null)).toMatchObject({ offered: [1, 2, 3], chosen: 2, fellBack: false });
    // No lunch break: nothing to choose
    expect(lunchChoice(0, 2, null)).toEqual({ offered: [], chosen: 1, onlyOne: null, fellBack: false });
  });

  // FB-123 (ADR 0051): a teacher can be left with subjects ticked that aren't at the branches they work at any more (their
  // branches changed). The Planner lists them, ticked, as "not at their branches". Music is taught only at branch c, where Amy doesn't work.
  const withMusic = [...subjects, { id: 'music-c', name: 'Music', color: '#00f', branchId: 'c' }];
  it('saves the ticked subjects at their branches by name; with only subjects not at their branches ticked, saves those as ticked — never as “any subject”', () => {
    const d = teacherDetails(amy);
    // Ticked at their branches: every same-name record at the branches they work at (a and b), never c's.
    expect(teacherPatch(amy, { ...d, anySubject: false, subjectIds: ['math-a', 'art-a'] }, withMusic)).toEqual({ allowedSubjectIds: ['math-a', 'math-b', 'art-a'] });
    // Only a stray one ticked (Music, at c only): kept as ticked, not emptied to "any subject".
    expect(teacherPatch(amy, { ...d, anySubject: false, subjectIds: ['music-c'] }, withMusic)).toEqual({ allowedSubjectIds: ['music-c'] });
    // An id whose subject is gone, alone: kept too.
    expect(teacherPatch(amy, { ...d, anySubject: false, subjectIds: ['gone-1'] }, withMusic)).toEqual({ allowedSubjectIds: ['gone-1'] });
    // A teacher left with only stray subjects who unticks one: the rest is saved as ticked.
    const stray = { ...amy, allowedSubjectIds: ['music-c', 'gone-1'] } as unknown as Teacher;
    expect(teacherPatch(stray, { ...teacherDetails(stray), subjectIds: ['music-c'] }, withMusic)).toEqual({ allowedSubjectIds: ['music-c'] });
  });

  it('saves “Any subject” — or no subjects at all — as none listed, whatever was ticked before', () => {
    const only = { ...amy, allowedSubjectIds: ['math-a', 'math-b'] } as unknown as Teacher;
    const d = teacherDetails(only);
    expect(d.anySubject).toBe(false);
    expect(teacherPatch(only, { ...d, anySubject: true }, withMusic)).toEqual({ allowedSubjectIds: null });
    expect(teacherPatch(only, { ...d, subjectIds: [] }, withMusic)).toEqual({ allowedSubjectIds: null });
    const stray = { ...amy, allowedSubjectIds: ['music-c'] } as unknown as Teacher;
    expect(teacherPatch(stray, { ...teacherDetails(stray), anySubject: true }, withMusic)).toEqual({ allowedSubjectIds: null });
  });

  it('drops a ticked subject not at their branches once a subject at their branches is ticked too — Music at another branch and Art save as Art only (as intended)', () => {
    const stray = { ...amy, allowedSubjectIds: ['music-c'] } as unknown as Teacher;
    const d = teacherDetails(stray);
    expect(teacherPatch(stray, { ...d, subjectIds: ['music-c', 'art-a'] }, withMusic)).toEqual({ allowedSubjectIds: ['art-a'] });
  });
});

describe('Planner — Details: subject and class', () => {
  const math = { id: 'math-a', name: 'Math', defaultDuration: 60, maxPerDay: 1, classLessons: { n1: 3 } } as unknown as PlannerSubject;
  const n1 = { id: 'n1', name: 'N1' } as Classroom, n2 = { id: 'n2', name: 'N2' } as Classroom;

  it('a subject: length, daily limit and lessons a week per class — kept as typed, refused with the class’s name, with the week’s total', () => {
    const d = subjectDetails(math);
    expect(subjectPatch(math, d)).toEqual({});
    expect(subjectPatch(math, { ...d, perClass: { n1: '3', n2: '2' }, maxPerDay: 2 })).toEqual({ maxPerDay: 2, classLessons: { n1: 3, n2: 2 } });
    expect(subjectPatch(math, { ...d, perClass: { n1: '0' } })).toEqual({ classLessons: null }); // none left
    expect(subjectProblem({ ...d, perClass: { n2: '1.5' } }, [n1, n2])).toBe('N2: use a whole number of lessons.');
    // The week's total under the list
    expect(weeklyTotal({ ...d, perClass: { n1: '3', n2: '3' } }, [n1, n2])).toBe('6 lessons · 6 h a week');
    expect(weeklyTotal({ ...d, length: null, perClass: { n1: '1' } }, [n1, n2])).toBe('1 lesson a week');
  });

  it('a subject’s preferred days per class: saved only when they changed, tidied, kept for a class set to 0 lessons, and none at all saved as none (FB-121, BR-PLAN-78, 79)', () => {
    const music = { ...math, classPreferredDays: { n1: [0, 3] } } as unknown as PlannerSubject;
    const d = subjectDetails(music);
    expect(d.preferred).toEqual({ n1: [0, 3] });
    // Unchanged — in another order or with an empty class beside it — sends nothing.
    expect(subjectPatch(music, d)).toEqual({});
    expect(subjectPatch(music, { ...d, preferred: { n1: [3, 0], n2: [] } })).toEqual({});
    expect(subjectPatch(music, { ...d, preferred: { n1: [3, 0], n2: [1] } })).toEqual({ classPreferredDays: { n1: [0, 3], n2: [1] } });
    expect(subjectPatch(music, { ...d, preferred: { n1: [] } })).toEqual({ classPreferredDays: null });
    // A class set to 0 lessons keeps its days.
    expect(subjectPatch(music, { ...d, perClass: { n1: '0' } })).toEqual({ classLessons: null });
    // A subject that never had any: picking one sends it.
    const plain = subjectDetails(math);
    expect(plain.preferred).toEqual({});
    expect(subjectPatch(math, { ...plain, preferred: { n1: [4] } })).toEqual({ classPreferredDays: { n1: [4] } });
  });

  it('a class: its days and hours', () => {
    const c = { id: 'n1', name: 'N1', startMinute: 480, endMinute: 720, daysOfWeek: null } as unknown as Classroom;
    const d = classDetails(c);
    expect(classPatch(c, { ...d, days: [0, 1, 2] })).toEqual({ daysOfWeek: [0, 1, 2] });
    expect(classProblem({ ...d, end: 420 })).toBe('End time must be after the start time.');
    expect(timeChoices(495)).toContain(495); // an off-grid time already set stays choosable
  });

  it('a subject: at most 20 lessons a week per class, never a negative number — a class left blank simply has none', () => {
    const d = subjectDetails(math);
    expect(subjectProblem({ ...d, perClass: { n1: '20' } }, [n1, n2])).toBeNull();
    expect(subjectProblem({ ...d, perClass: { n1: '21' } }, [n1, n2])).toBe('N1: at most 20 lessons a week.');
    expect(subjectProblem({ ...d, perClass: { n1: '-1' } }, [n1, n2])).toBe('N1: use a whole number of lessons.');
    expect(subjectProblem({ ...d, perClass: { n1: '', n2: ' ' } }, [n1, n2])).toBeNull();
    // Under the class's own row, where its name is beside the words.
    expect([lessonsRowProblem('21'), lessonsRowProblem('-1'), lessonsRowProblem('1.5'), lessonsRowProblem('20'), lessonsRowProblem(''), lessonsRowProblem(undefined)])
      .toEqual(['At most 20 a week.', 'Use a whole number.', 'Use a whole number.', null, null, null]);
    // The daily limit's choices: 1 to 6 lessons, the same in both subject forms.
    expect([PER_DAY_CHOICES, perDayLabel(1), perDayLabel(3)]).toEqual([[1, 2, 3, 4, 5, 6], '1 lesson', '3 lessons']);
    expect(subjectPatch(math, { ...d, perClass: { n1: '3', n2: '' } })).toEqual({}); // blank N2 = no lessons, nothing changed
    expect(subjectPatch(math, { ...d, length: 45 })).toEqual({ defaultDuration: 45 });
    expect(weeklyTotal({ ...d, length: 90, perClass: { n1: '1' } }, [n1, n2])).toBe('1 lesson · 1.5 h a week');
  });

  it('a class needs at least one day and both times; only what changed is saved, days in order', () => {
    const c = { id: 'n1', name: 'N1', startMinute: 480, endMinute: 720, daysOfWeek: [0, 2] } as unknown as Classroom;
    const d = classDetails(c);
    expect(classPatch(c, d)).toEqual({});
    expect(classPatch(c, { ...d, days: [4, 0, 2], start: 510 })).toEqual({ daysOfWeek: [0, 2, 4], startMinute: 510 });
    expect(classProblem({ ...d, days: [] })).toBe('Pick at least one day.');
    expect(classProblem({ ...d, start: null })).toBe('Set the class’s start and end time.');
    expect(classProblem(d)).toBeNull();
    // Times offered: 6 AM to 9 PM every quarter hour (the one list every hours picker uses); an off-grid time already set slots in, in order
    const grid = timeChoices(null);
    expect([grid.length, grid[0], grid[grid.length - 1]]).toEqual([61, 360, 1260]);
    expect(timeChoices(470).slice(7, 10)).toEqual([465, 470, 480]);
  });
});
