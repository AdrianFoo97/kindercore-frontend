import { describe, it, expect } from 'vitest';
import type { DatedTask, OnboardingGroup } from '../../api/staffOnboarding.js';
import {
  WHEN_CHOICES, currentPeriodLabel, fullDay, groupId, homeCardTasks, isUnderway, isWhenUnit, leftToComplete, longDay, opensOpen, overdueLine, periodCount,
  periodDates, periodName, readyToComplete, shortDay, updateLine, whenChoiceOf, whenNumberProblem, whenOf, whenProblemsLine,
} from '../../pages/staffOnboarding/periods.js';

// Staff onboarding by day, week and month — the words (FB-109, FB-141; ADR 0043, 0062; staff-onboarding.md BR-ONB-16 to
// 19, 35 to 38, 49 to 57; UI-CONVENTIONS §5 "Staff onboarding"). The server works out the periods and dates; these only
// say them. J starts on Monday 4 January 2027.

const TODAY = '2027-01-12';
let n = 0;
const task = (done = false, over: Partial<DatedTask> = {}): DatedTask => ({ task: `Task ${n++}`, done, list: 'own', index: n, overdue: false, ...over });
const group = (key: OnboardingGroup['key'], state: OnboardingGroup['state'], start: string | null, due: string | null, tasks: DatedTask[]): OnboardingGroup =>
  ({ key, state, start, due, tasks });

describe('Staff onboarding words — periods and dates', () => {
  it('names each period: Before start, First day for Day 1, Day 45, Week 6, Month 9 and Any time (BR-ONB-52, 56)', () => {
    expect([periodName('beforeStart'), periodName('day1'), periodName('day45'), periodName('week6'), periodName('month9'), periodName('week2'), periodName('any')])
      .toEqual(['Before start', 'First day', 'Day 45', 'Week 6', 'Month 9', 'Week 2', 'Any time']);
    expect(groupId('day45')).toBe('period-day45');
  });

  it('writes a day short, long and in full — with the year only when it isn’t this year', () => {
    expect([shortDay('2027-01-10', TODAY), shortDay('2028-01-10', TODAY), shortDay('2027-01-10')]).toEqual(['10 Jan', '10 Jan 2028', '10 Jan 2027']);
    expect([longDay('2027-01-17', TODAY), longDay('2028-01-17', TODAY)]).toEqual(['17 January', '17 January 2028']);
    expect(fullDay('2027-01-04')).toBe('4 January 2027');
  });

  it('gives each period its dates: a span, a due day for Before start and any Day (First day too), “Was due” when overdue and “No due date” for Any time (AC-ONB-3, 12, 42)', () => {
    expect(periodDates(group('week2', 'open', '2027-01-11', '2027-01-17', []), TODAY)).toBe('11 – 17 Jan');
    expect(periodDates(group('month1', 'open', '2027-01-04', '2027-02-03', []), TODAY)).toBe('4 Jan – 3 Feb');
    expect(periodDates(group('week6', 'later', '2027-02-08', '2027-02-14', []), TODAY)).toBe('8 – 14 Feb');
    expect(periodDates(group('day1', 'done', '2027-01-04', '2027-01-04', []), TODAY)).toBe('Due 4 Jan');
    // A one-day span that isn't a Day still reads as the day.
    expect(periodDates(group('week1', 'open', '2027-01-10', '2027-01-10', []), TODAY)).toBe('10 Jan');
    expect(periodDates(group('beforeStart', 'open', null, '2027-01-03', []), TODAY)).toBe('Due 3 Jan');
    expect(periodDates(group('day45', 'later', '2027-02-10', '2027-02-17', []), TODAY)).toBe('Due 17 Feb');
    expect(periodDates(group('week1', 'overdue', '2027-01-04', '2027-01-10', []), TODAY)).toBe('Was due 10 Jan');
    expect(periodDates(group('any', 'any', null, null, []), TODAY)).toBe('No due date');
    expect(periodDates(group('week1', 'later', '2026-12-28', '2027-01-03', []), '2026-12-20')).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(periodDates(group('week2', 'later', '2028-01-11', '2028-01-17', []), TODAY)).toBe('11 – 17 Jan 2028');
  });

  it('counts a period’s tasks: overdue, done of all, or all done', () => {
    expect(periodCount(group('week1', 'overdue', null, null, [task(false, { overdue: true }), task(false, { overdue: true }), task(true)]))).toBe('2 overdue');
    expect(periodCount(group('week2', 'open', null, null, [task(true), task(), task()]))).toBe('1 of 3 done');
    expect(periodCount(group('day1', 'done', null, null, [task(true), task(true), task(true)]))).toBe('All 3 done');
    expect(periodCount(group('day1', 'done', null, null, [task(true)]))).toBe('Done');
  });

  it('opens overdue, open and Any time periods, and folds later and finished ones (AC-ONB-12)', () => {
    expect((['overdue', 'open', 'any', 'later', 'done'] as const).map(state => opensOpen({ state }))).toEqual([true, true, true, false, false]);
  });
});

describe('Staff onboarding words — HR’s list and page', () => {
  it('says the period they are in: when they start, First day, Week N, then After their last period (AC-ONB-8, 27, 46)', () => {
    expect(currentPeriodLabel({ kind: 'startsOn', day: '2027-01-04' })).toBe('Starts on 4 Jan 2027');
    expect(currentPeriodLabel({ kind: 'firstDay' })).toBe('First day');
    expect(currentPeriodLabel({ kind: 'week', n: 2 })).toBe('Week 2');
    expect(currentPeriodLabel({ kind: 'week', n: 29 })).toBe('Week 29');
    expect(currentPeriodLabel({ kind: 'after', key: 'month3' })).toBe('After Month 3');
    expect(currentPeriodLabel({ kind: 'after', key: 'week8' })).toBe('After Week 8');
    expect(currentPeriodLabel({ kind: 'after', key: 'day1' })).toBe('After First day');
  });

  it('knows onboarding is under way from the first day until every period has ended — not before the start', () => {
    expect([isUnderway({ kind: 'startsOn', day: '2027-01-04' }), isUnderway({ kind: 'firstDay' }), isUnderway({ kind: 'week', n: 3 }), isUnderway({ kind: 'after', key: 'month3' })])
      .toEqual([false, true, true, false]);
  });

  it('says what is overdue on each list, and nothing when nothing is (AC-ONB-27, 28)', () => {
    expect(overdueLine({ overdue: { hr: 1, own: 2 } })).toBe('1 HR task, 2 of their own');
    expect(overdueLine({ overdue: { hr: 2, own: 0 } })).toBe('2 HR tasks');
    expect(overdueLine({ overdue: { hr: 0, own: 0 } })).toBeNull();
  });

  it('says what is left before onboarding can be completed, or that HR’s list is empty (AC-ONB-23)', () => {
    expect(leftToComplete({ done: { hr: 0, own: 1 }, total: { hr: 2, own: 2 } })).toBe('2 HR tasks and 1 of their own left.');
    expect(leftToComplete({ done: { hr: 0, own: 0 }, total: { hr: 0, own: 2 } })).toBe('Set up the HR tasks first.');
    expect(leftToComplete({ done: { hr: 2, own: 2 }, total: { hr: 2, own: 2 } })).toBeNull();
    expect(readyToComplete({ done: { hr: 2, own: 2 }, total: { hr: 2, own: 2 } })).toBe(true);
    expect(readyToComplete({ done: { hr: 0, own: 0 }, total: { hr: 0, own: 0 } })).toBe(false);
  });

  it('says what “Update to latest steps” would change on a list (AC-ONB-19)', () => {
    expect(updateLine('HR tasks', { added: 2, removed: 1 })).toBe('HR tasks: 2 added, 1 removed.');
    expect(updateLine('Their own tasks', { added: 0, removed: 0 })).toBe('Their own tasks: only the order, descriptions, links or times changed.');
  });
});

describe('Staff onboarding words — Settings’ When (FB-141; BR-ONB-49 to 51)', () => {
  it('offers Any time, Before start, then Day, Week and Month — no separate First day', () => {
    expect(WHEN_CHOICES.map(c => c.label)).toEqual(['Any time', 'Before start', 'Day', 'Week', 'Month']);
    expect(WHEN_CHOICES.map(c => isWhenUnit(c.value))).toEqual([false, false, true, true, true]);
  });

  it('shows a stored When as its unit and number — an old First day as Day 1, a day number as Day N (AC-ONB-47)', () => {
    expect([whenChoiceOf(undefined), whenChoiceOf('beforeStart')]).toEqual(['any', 'beforeStart']);
    expect([whenChoiceOf('firstDay'), whenChoiceOf(45), whenChoiceOf('week6'), whenChoiceOf('month12')]).toEqual([
      { unit: 'day', n: 1 }, { unit: 'day', n: 45 }, { unit: 'week', n: 6 }, { unit: 'month', n: 12 },
    ]);
  });

  it('keeps a typed number as typed and says why it can’t be saved, telling empty and wrong apart, for each unit (AC-ONB-40, 41)', () => {
    expect(whenNumberProblem('  ', 'week')).toEqual({ kind: 'empty', message: 'Enter a number.' });
    for (const bad of ['0', '53', '1.5', '-2', 'six']) expect(whenNumberProblem(bad, 'week'), bad).toEqual({ kind: 'wrong', message: 'Use a whole number from 1 to 52.' });
    expect(whenNumberProblem('13', 'month')).toEqual({ kind: 'wrong', message: 'Use a whole number from 1 to 12.' });
    expect(whenNumberProblem('366', 'day')).toEqual({ kind: 'wrong', message: 'Use a whole number from 1 to 365.' });
    // Day 60 changed to Week: the same 60, checked again.
    expect([whenNumberProblem('60', 'day'), whenNumberProblem('60', 'week')?.message]).toEqual([null, 'Use a whole number from 1 to 52.']);
    for (const [ok, unit] of [['1', 'week'], ['52', 'week'], ['1', 'month'], ['12', 'month'], ['1', 'day'], ['365', 'day'], ['06', 'week'], [' 7 ', 'day']] as const) {
      expect(whenNumberProblem(ok, unit), `${unit} ${ok}`).toBeNull();
    }
  });

  it('saves Day N as the number N and Week or Month as weekN / monthN', () => {
    expect([whenOf('day', 45), whenOf('day', 1), whenOf('week', 6), whenOf('month', 9)]).toEqual([45, 1, 'week6', 'month9']);
  });

  it('says beside Save which steps need a number or fixing — grey for only empty, red when any is wrong', () => {
    const empty = { kind: 'empty' as const, message: 'Enter a number.' };
    const wrong = { kind: 'wrong' as const, message: 'Use a whole number from 1 to 52.' };
    expect(whenProblemsLine([])).toBeNull();
    expect(whenProblemsLine([{ step: 3, problem: empty }])).toEqual({ text: 'Step 3 needs a number.', wrong: false });
    expect(whenProblemsLine([{ step: 3, problem: wrong }])).toEqual({ text: 'Step 3: Use a whole number from 1 to 52.', wrong: true });
    expect(whenProblemsLine([{ step: 3, problem: empty }, { step: 5, problem: empty }])).toEqual({ text: 'Steps 3 and 5 need fixing.', wrong: false });
    expect(whenProblemsLine([{ step: 2, problem: empty }, { step: 4, problem: wrong }, { step: 7, problem: empty }])).toEqual({ text: 'Steps 2, 4 and 7 need fixing.', wrong: true });
  });
});

describe('Staff onboarding words — the Home card (BR-ONB-35)', () => {
  const week1 = task(false, { task: 'Read the handbook', overdue: true });
  const week2 = task(false, { task: 'Meet your buddy' });
  const anyTime = task(false, { task: 'Read the How-To Guides' });
  const month1 = task(false, { task: 'Shadow a class' });
  const groups = [
    group('week1', 'overdue', '2027-01-04', '2027-01-10', [week1, task(true)]),
    group('week2', 'open', '2027-01-11', '2027-01-17', [week2]),
    group('any', 'any', null, null, [anyTime]),
    group('month1', 'later', '2027-01-18', '2027-02-03', [month1]),
    group('day1', 'done', '2027-01-04', '2027-01-04', [task(true)]),
  ];

  it('shows what is due now and unticked — overdue and open first, then Any time — and counts the rest as later (AC-ONB-26)', () => {
    const card = homeCardTasks({ groups, today: TODAY, started: true, dayOne: '2027-01-04' });
    expect(card.rows.map(r => [r.task.task, r.overdue, r.dueLine, r.dueLong])).toEqual([
      ['Read the handbook', true, 'Was due 10 Jan', 'was due 10 January'],
      ['Meet your buddy', false, 'Due 17 Jan', 'was due 17 January'],
      ['Read the How-To Guides', false, null, null],
    ]);
    expect(card.laterCount).toBe(1);
  });

  it('shows nothing as due before the start date — Any time tasks wait as “more later” — and when they start (AC-ONB-38)', () => {
    const before = homeCardTasks({ groups, today: '2026-12-20', started: false, dayOne: '2027-01-04' });
    expect(before.rows).toEqual([]);
    expect(before.laterCount).toBe(4);
    expect(before.startsOn).toBe('4 January 2027');
  });

  it('says nothing is due now when everything due is ticked, and still counts what comes later', () => {
    const ticked = groups.map(g => (g.state === 'later' ? g : { ...g, state: 'done' as const, tasks: g.tasks.map(t => ({ ...t, done: true, overdue: false })) }));
    const card = homeCardTasks({ groups: ticked, today: TODAY, started: true, dayOne: '2027-01-04' });
    expect([card.rows.length, card.laterCount]).toEqual([0, 1]);
  });
});
