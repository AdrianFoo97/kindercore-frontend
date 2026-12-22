import { describe, it, expect } from 'vitest';
import type { DatedTask, OnboardingGroup } from '../../api/staffOnboarding.js';
import {
  currentPeriodLabel, dayNumberProblem, fullDay, groupId, homeCardTasks, leftToComplete, longDay, opensOpen, overdueLine, periodCount, periodDates,
  periodName, readyToComplete, shortDay, updateLine, whenChoiceOf,
} from '../../pages/staffOnboarding/periods.js';

// Staff onboarding by week and month — the words (FB-109; ADR 0043; staff-onboarding.md BR-ONB-16 to 19, 35 to 38;
// UI-CONVENTIONS §5 "Staff onboarding"). The server works out the periods and dates; these only say them. J starts on
// Monday 4 January 2027.

const TODAY = '2027-01-12';
let n = 0;
const task = (done = false, over: Partial<DatedTask> = {}): DatedTask => ({ task: `Task ${n++}`, done, list: 'own', index: n, overdue: false, ...over });
const group = (key: OnboardingGroup['key'], state: OnboardingGroup['state'], start: string | null, due: string | null, tasks: DatedTask[]): OnboardingGroup =>
  ({ key, state, start, due, tasks });

describe('Staff onboarding words — periods and dates', () => {
  it('names a period, a day number and Any time', () => {
    expect([periodName('beforeStart'), periodName('week2'), periodName('month3'), periodName(45), periodName('any')])
      .toEqual(['Before start', 'Week 2', 'Month 3', 'Day 45', 'Any time']);
    expect(groupId(45)).toBe('period-45');
  });

  it('writes a day short, long and in full — with the year only when it isn’t this year', () => {
    expect([shortDay('2027-01-10', TODAY), shortDay('2028-01-10', TODAY), shortDay('2027-01-10')]).toEqual(['10 Jan', '10 Jan 2028', '10 Jan 2027']);
    expect([longDay('2027-01-17', TODAY), longDay('2028-01-17', TODAY)]).toEqual(['17 January', '17 January 2028']);
    expect(fullDay('2027-01-04')).toBe('4 January 2027');
  });

  it('gives each period its dates: a span, one day, a due day, “Was due” when overdue and “No due date” for Any time (AC-ONB-3, 12)', () => {
    expect(periodDates(group('week2', 'open', '2027-01-11', '2027-01-17', []), TODAY)).toBe('11 – 17 Jan');
    expect(periodDates(group('month1', 'later', '2027-01-18', '2027-02-03', []), TODAY)).toBe('18 Jan – 3 Feb');
    expect(periodDates(group('firstDay', 'done', '2027-01-04', '2027-01-04', []), TODAY)).toBe('4 Jan');
    expect(periodDates(group('beforeStart', 'open', null, '2027-01-03', []), TODAY)).toBe('Due 3 Jan');
    expect(periodDates(group(45, 'later', '2027-02-10', '2027-02-17', []), TODAY)).toBe('Due 17 Feb');
    expect(periodDates(group('week1', 'overdue', '2027-01-04', '2027-01-10', []), TODAY)).toBe('Was due 10 Jan');
    expect(periodDates(group('any', 'any', null, null, []), TODAY)).toBe('No due date');
    expect(periodDates(group('week1', 'later', '2026-12-28', '2027-01-03', []), '2026-12-20')).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(periodDates(group('week2', 'later', '2028-01-11', '2028-01-17', []), TODAY)).toBe('11 – 17 Jan 2028');
  });

  it('counts a period’s tasks: overdue, done of all, or all done', () => {
    expect(periodCount(group('week1', 'overdue', null, null, [task(false, { overdue: true }), task(false, { overdue: true }), task(true)]))).toBe('2 overdue');
    expect(periodCount(group('week2', 'open', null, null, [task(true), task(), task()]))).toBe('1 of 3 done');
    expect(periodCount(group('firstDay', 'done', null, null, [task(true), task(true), task(true)]))).toBe('All 3 done');
    expect(periodCount(group('firstDay', 'done', null, null, [task(true)]))).toBe('Done');
  });

  it('opens overdue, open and Any time periods, and folds later and finished ones (AC-ONB-12)', () => {
    expect((['overdue', 'open', 'any', 'later', 'done'] as const).map(state => opensOpen({ state }))).toEqual([true, true, true, false, false]);
  });
});

describe('Staff onboarding words — HR’s list and page', () => {
  it('says the period they are in, or when they start (AC-ONB-8, 27)', () => {
    expect(currentPeriodLabel({ kind: 'startsOn', day: '2027-01-04' })).toBe('Starts on 4 Jan 2027');
    expect(currentPeriodLabel({ kind: 'in', key: 'week2' })).toBe('Week 2');
    expect(currentPeriodLabel({ kind: 'afterMonth3' })).toBe('After Month 3');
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

describe('Staff onboarding words — Settings’ When', () => {
  it('shows a stored When in the dropdown, a day number as “A day number…”', () => {
    expect([whenChoiceOf(undefined), whenChoiceOf('week1'), whenChoiceOf(45)]).toEqual(['any', 'week1', 'day']);
  });

  it('keeps a bad day number as typed and says why, telling empty and wrong apart (AC-ONB-2)', () => {
    expect(dayNumberProblem('  ')).toEqual({ kind: 'empty', message: 'Enter a day number.' });
    for (const bad of ['0', '366', '1.5', 'ten', '-3']) expect(dayNumberProblem(bad), bad).toEqual({ kind: 'wrong', message: 'Use a whole number from 1 to 365.' });
    for (const ok of ['1', '45', '365', ' 7 ']) expect(dayNumberProblem(ok), ok).toBeNull();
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
    group('firstDay', 'done', '2027-01-04', '2027-01-04', [task(true)]),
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
