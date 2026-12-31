import { describe, it, expect, vi } from 'vitest';

const sent = vi.hoisted(() => vi.fn(async (_url: string, _init?: RequestInit) => ({})));
vi.mock('../../api/client.js', async orig => ({ ...(await orig<typeof import('../../api/client.js')>()), apiFetch: sent }));

import {
  PAY_INCENTIVE_LIMITS, fetchIncentiveSettings, fetchPersonIncentives, saveTier, saveTiers,
} from '../../api/payIncentives';
import { fetchTrainingCourses, fetchTrainingRecord, saveTrainingCourses, saveTrainingRecord } from '../../api/externalTraining';
import {
  coursesProblem, moneyText, moved, optionalLine, repricedHoldersText, semesterText, senInput, tierPayChangeText, tierRangeText, tiersProblem,
  trainingProgress, type CourseDraft, type TierDraft,
} from '../../pages/payIncentives/incentiveWords';

// Pay incentives' words and rules on the page (incentiveWords.ts, 1.268.0): the money and semesters as shown, where a
// person is with this semester's required training (each mandatory course, plus "at least N optional" as one more
// requirement), the Qualification card's range, and why HR's settings forms can't be saved yet — the same checks the
// server makes (payIncentives.logic), so a form is stopped before it's sent.

const course = (id: string, mandatory: boolean, removed = false) => ({ id, name: id, mandatory, removed });
const draft = (name: string, mandatory = false): CourseDraft => ({ key: name, name, mandatory });
const tierDraft = (name: string, amount = '100.00', condition = ''): TierDraft => ({ key: name, name, condition, amount });
const noAmountProblem = () => null;

describe('Pay incentives — money and semesters as shown', () => {
  it('shows whole ringgit without sen and anything else with it', () => {
    expect(moneyText(20000)).toBe('RM 200');
    expect(moneyText(150000)).toBe('RM 1,500');
    expect(moneyText(0)).toBe('RM 0');
    expect(moneyText(5050)).toMatch(/^RM\s?50\.50$/);
    expect(senInput(20000)).toBe('200.00');
    expect(senInput(5)).toBe('0.05');
  });

  it('names S1 January to June and S2 July to December, and leaves anything else as it is', () => {
    expect(semesterText('2026-S1')).toBe('Jan – Jun 2026');
    expect(semesterText('2026-S2')).toBe('Jul – Dec 2026');
    expect(semesterText('2026-S3')).toBe('2026-S3');
  });

  it('keeps the same limits as the server: names and conditions 120, 100 courses, 20 tiers', () => {
    expect(PAY_INCENTIVE_LIMITS).toEqual({ courseName: 120, tierName: 120, tierCondition: 120, courses: 100, tiers: 20 });
  });
});

describe('Pay incentives — the calls to the server', () => {
  it('reads and saves the settings, and a person’s record, at the right addresses with the right bodies', async () => {
    sent.mockClear();
    await fetchIncentiveSettings();
    await fetchTrainingCourses();
    await saveTrainingCourses({ allowanceSen: 20000, minOptional: 1, courses: [{ id: 'c1', name: 'First aid', mandatory: true, frequency: 'YEAR', positionIds: ['P-TCH'], countsToAllowance: true }] });
    // Without pay the list goes without the amount, the minimum and the ticks (the server never sent them).
    await saveTrainingCourses({ courses: [{ name: 'Child protection', mandatory: true, frequency: 'ONCE', positionIds: 'ALL' }] });
    await saveTiers([{ name: 'Diploma', condition: '', amountSen: 10000 }]);
    await fetchPersonIncentives('t-ann');
    await fetchPersonIncentives('t/ann', '2026-S1');
    // A person's training ticks: the staff record's Training section (ADR 0095 §6), no longer the pay-incentives address.
    await fetchTrainingRecord('t-ann');
    await fetchTrainingRecord('t/ann', '2026-S1');
    // The save says what the page was showing for that semester (baseCourseIds), so a colleague's change isn't undone unseen.
    await saveTrainingRecord('t-ann', '2026-S2', ['c1'], ['c0']);
    await saveTier('t-ann', null);
    expect(sent.mock.calls.map(([url, init]) => [url, init?.method ?? 'GET', init?.body ?? null])).toEqual([
      ['/api/pay-incentives/settings', 'GET', null],
      ['/api/training/courses', 'GET', null],
      ['/api/training/courses', 'PUT', JSON.stringify({ allowanceSen: 20000, minOptional: 1, courses: [{ id: 'c1', name: 'First aid', mandatory: true, frequency: 'YEAR', positionIds: ['P-TCH'], countsToAllowance: true }] })],
      ['/api/training/courses', 'PUT', JSON.stringify({ courses: [{ name: 'Child protection', mandatory: true, frequency: 'ONCE', positionIds: 'ALL' }] })],
      ['/api/pay-incentives/settings/tiers', 'PUT', JSON.stringify({ tiers: [{ name: 'Diploma', condition: '', amountSen: 10000 }] })],
      ['/api/teachers/t-ann/pay-incentives', 'GET', null],
      ['/api/teachers/t%2Fann/pay-incentives?semester=2026-S1', 'GET', null],
      ['/api/teachers/t-ann/training/records', 'GET', null],
      ['/api/teachers/t%2Fann/training/records?semester=2026-S1', 'GET', null],
      ['/api/teachers/t-ann/training/records', 'PUT', JSON.stringify({ semester: '2026-S2', courseIds: ['c1'], baseCourseIds: ['c0'] })],
      ['/api/teachers/t-ann/pay-incentives/tier', 'PUT', JSON.stringify({ tierId: null })],
    ]);
  });
});

describe('Pay incentives — where a person is with this semester’s required training', () => {
  const courses = [course('First aid', true), course('Child safety', true), course('Phonics', false), course('Montessori', false), course('Art', false)];

  it('is eligible only when every mandatory course and at least N optional ones are done', () => {
    const p = trainingProgress({ courses, completedCourseIds: ['First aid', 'Child safety', 'Phonics', 'Art'], minOptional: 2 });
    expect(p).toEqual({
      nothingRequired: false,
      mandatory: [{ id: 'First aid', name: 'First aid', done: true }, { id: 'Child safety', name: 'Child safety', done: true }],
      optionalTotal: 3, optionalDone: 2, need: 2, met: 3, total: 3, eligible: true,
    });
    expect(optionalLine(p)).toBe('At least 2 optional courses (2 done)');
    expect(optionalLine({ need: 1, optionalDone: 0 })).toBe('At least 1 optional course (0 done)');
  });

  it('is in progress with a mandatory course missing, however many optional ones are done', () => {
    const p = trainingProgress({ courses, completedCourseIds: ['First aid', 'Phonics', 'Montessori', 'Art'], minOptional: 2 });
    expect(p).toMatchObject({ met: 2, total: 3, eligible: false });
    expect(p.mandatory.map(c => c.done)).toEqual([true, false]);
  });

  it('is in progress with every mandatory course done but too few optional ones', () => {
    const p = trainingProgress({ courses, completedCourseIds: ['First aid', 'Child safety', 'Phonics'], minOptional: 2 });
    expect(p).toMatchObject({ optionalDone: 1, met: 2, total: 3, eligible: false });
  });

  it('counts no optional requirement when none is needed — the mandatory courses alone decide', () => {
    const p = trainingProgress({ courses, completedCourseIds: ['First aid', 'Child safety'], minOptional: 0 });
    expect(p).toMatchObject({ need: 0, met: 2, total: 2, eligible: true });
  });

  it('says nothing is required — and never eligible — with no courses, or only optional ones and no minimum', () => {
    expect(trainingProgress({ courses: [], completedCourseIds: [], minOptional: 0 })).toMatchObject({ nothingRequired: true, total: 0, eligible: false });
    expect(trainingProgress({ courses: [course('Phonics', false)], completedCourseIds: ['Phonics'], minOptional: 0 }))
      .toMatchObject({ nothingRequired: true, eligible: false });
  });

  it('counts only courses still listed — a removed course done in the semester counts for nothing', () => {
    const withRemoved = [course('First aid', true), course('Old safety', true, true), course('Phonics', false), course('Old art', false, true)];
    const p = trainingProgress({ courses: withRemoved, completedCourseIds: ['First aid', 'Old art'], minOptional: 1 });
    expect(p).toMatchObject({ optionalTotal: 1, optionalDone: 0, met: 1, total: 2, eligible: false });
    expect(p.mandatory.map(c => c.id)).toEqual(['First aid']);
  });
});

describe('Pay incentives — the Qualification card’s range', () => {
  it('shows the lowest to the highest tier a month, one amount when they’re all the same, and nothing with no tiers', () => {
    expect(tierRangeText([{ amountSen: 30000 }, { amountSen: 10000 }, { amountSen: 50000 }])).toBe('RM 100 – RM 500 / month · ongoing');
    expect(tierRangeText([{ amountSen: 10000 }])).toBe('RM 100 / month · ongoing');
    expect(tierRangeText([{ amountSen: 10000 }, { amountSen: 10000 }])).toBe('RM 100 / month · ongoing');
    expect(tierRangeText([])).toBeNull();
  });
});

describe('Pay incentives — what a tier change does to pay (a tier sets the Qualification Allowance)', () => {
  it('says what picking a tier does to their Qualification Allowance: set it, change it, remove it — or nothing when it stays the same', () => {
    expect(tierPayChangeText(null, { amountSen: 30000 }, false)).toBe('Their Qualification Allowance will be RM 300 a month.');
    expect(tierPayChangeText(15000, { amountSen: 30000 }, false)).toBe('Their Qualification Allowance will change from RM 150 to RM 300 a month.');
    expect(tierPayChangeText(10000, { amountSen: 30000 }, true)).toBe('Their Qualification Allowance will change from RM 100 to RM 300 a month.');
    expect(tierPayChangeText(30000, { amountSen: 30000 }, true)).toBeNull();
    // A tier of RM 0 leaves no allowance.
    expect(tierPayChangeText(15000, { amountSen: 0 }, false)).toBe('Their Qualification Allowance of RM 150 a month will be removed.');
    expect(tierPayChangeText(null, { amountSen: 0 }, false)).toBeNull();
  });

  it('says None removes the allowance only for someone who had a tier — a hand-typed amount with no tier stays', () => {
    expect(tierPayChangeText(30000, null, true)).toBe('Their Qualification Allowance of RM 300 a month will be removed.');
    expect(tierPayChangeText(15000, null, false)).toBeNull();
    expect(tierPayChangeText(null, null, true)).toBeNull();
  });

  it('warns how many people’s pay a tier price change rewrites — none, 1 or many', () => {
    expect(repricedHoldersText(0)).toBeNull();
    expect(repricedHoldersText(1)).toBe('Saving changes the Qualification Allowance of 1 staff member.');
    expect(repricedHoldersText(3)).toBe('Saving changes the Qualification Allowance of 3 staff members.');
  });
});

describe('Pay incentives — what stops HR’s settings being saved', () => {
  it('lets a good course list through, and none at all with 0 needed', () => {
    expect(coursesProblem([draft('First aid', true), draft('Phonics'), draft('Montessori')], '2')).toBeNull();
    expect(coursesProblem([], '0')).toBeNull();
  });

  it('needs a name on every course, of at most 120 characters, and no two the same ignoring case', () => {
    expect(coursesProblem([draft('First aid', true), draft('  ')], '0')).toBe('Give every course a name.');
    expect(coursesProblem([draft('x'.repeat(121))], '0')).toBe('Course names can be at most 120 characters.');
    expect(coursesProblem([draft('x'.repeat(120))], '0')).toBeNull();
    expect(coursesProblem([draft('Phonics'), draft(' PHONICS ', true)], '0')).toBe('Two courses are called “PHONICS”.');
    expect(coursesProblem(Array.from({ length: 101 }, (_, i) => draft(`C${i}`)), '0')).toBe('List at most 100 courses.');
  });

  it('needs “at least N optional” to be a whole number no bigger than the optional courses — 1 said as 1', () => {
    for (const bad of ['', ' ', '-1', '1.5', 'two']) {
      expect(coursesProblem([draft('Phonics')], bad), bad).toBe('Enter how many optional courses are needed, 0 or more.');
    }
    expect(coursesProblem([draft('First aid', true), draft('Phonics')], '2')).toBe('There’s only 1 optional course, so at most 1 can be needed.');
    expect(coursesProblem([draft('Phonics'), draft('Art')], '3')).toBe('There are only 2 optional courses, so at most 2 can be needed.');
    expect(coursesProblem([draft('Phonics'), draft('Art')], ' 2 ')).toBeNull();
  });

  it('needs positions on every course — the server’s words, naming the course — and counts only the optional courses that count toward the allowance', () => {
    expect(coursesProblem([draft('First aid', true), { ...draft('Phonics'), positionIds: [] }], '0')).toBe('Choose the positions for “Phonics”, or All positions.');
    expect(coursesProblem([{ ...draft('Phonics'), positionIds: ['P-TCH'] }, { ...draft('Art'), positionIds: 'ALL' }], '2')).toBeNull();
    const oneCounts = [draft('Phonics'), { ...draft('Art'), countsToAllowance: false }];
    expect(coursesProblem(oneCounts, '1')).toBeNull();
    expect(coursesProblem(oneCounts, '2')).toBe('There’s only 1 optional course that counts, so at most 1 can be needed.');
    expect(coursesProblem([{ ...draft('Phonics'), countsToAllowance: false }, { ...draft('Art'), countsToAllowance: false }], '1'))
      .toBe('There are only 0 optional courses that count, so at most 0 can be needed.');
  });

  it('checks no minimum for someone without pay — it isn’t theirs to set — but still checks the courses', () => {
    expect(coursesProblem([draft('Phonics')], null)).toBeNull();
    expect(coursesProblem([{ ...draft('Phonics'), positionIds: [] }], null)).toBe('Choose the positions for “Phonics”, or All positions.');
    expect(coursesProblem([draft('Phonics'), draft('phonics')], null)).toBe('Two courses are called “phonics”.');
  });

  it('lets good tiers through, and needs a name, names and conditions of at most 120, no two the same, and at most 20', () => {
    expect(tiersProblem([tierDraft('Diploma', '100.00', 'CGPA > 3'), tierDraft('Degree', '300')], noAmountProblem)).toBeNull();
    expect(tiersProblem([], noAmountProblem)).toBeNull();
    // A tier someone holds can't be removed — the server's own sentence, before Save.
    const saved = [{ id: 'd', name: 'Diploma' }, { id: 'g', name: 'Degree' }];
    expect(tiersProblem([{ ...tierDraft('Degree'), id: 'g' }], noAmountProblem, { saved, holders: { d: 1 } }))
      .toBe('Diploma is given to 1 staff member. Choose another tier on their staff record before removing it.');
    expect(tiersProblem([{ ...tierDraft('Diploma'), id: 'd' }], noAmountProblem, { saved, holders: { d: 3 } })).toBeNull();
    expect(tiersProblem([], noAmountProblem, { saved, holders: {} })).toBeNull();
    expect(tiersProblem([tierDraft(' ')], noAmountProblem)).toBe('Give every tier a qualification name.');
    expect(tiersProblem([tierDraft('x'.repeat(121))], noAmountProblem)).toBe('Qualification names can be at most 120 characters.');
    expect(tiersProblem([tierDraft('Degree', '1', 'c'.repeat(121))], noAmountProblem)).toBe('Conditions can be at most 120 characters.');
    expect(tiersProblem([tierDraft('Degree'), tierDraft('degree ')], noAmountProblem)).toBe('Two tiers are called “degree”.');
    expect(tiersProblem(Array.from({ length: 21 }, (_, i) => tierDraft(`T${i}`)), noAmountProblem)).toBe('List at most 20 tiers.');
  });

  it('names the tier whose amount is wrong, with the money box’s own words', () => {
    const amountProblem = (text: string) => (text === 'abc' ? 'Use numbers only, e.g. 15.00.' : null);
    expect(tiersProblem([tierDraft('Diploma'), tierDraft(' Degree ', 'abc')], amountProblem)).toBe('Degree: Use numbers only, e.g. 15.00.');
  });

  it('moves a row one place up or down, and leaves the list alone at either end', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    const list = ['a', 'b'];
    expect(moved(list, 0, -1)).toBe(list);
    expect(moved(list, 1, 1)).toBe(list);
  });
});
