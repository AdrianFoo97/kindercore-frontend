import { describe, it, expect } from 'vitest';
import type { WaitingPointsRequest } from '../../api/points.js';
import {
  alreadyDecidedText, alsoWaitingText, approveNoticeTail, approvedText, givenThisMonthText, howOftenText, incidentReminderText, nominatedBy,
  ordinalWord, requestDay, ruleOffShort, ruleOffText, selfWaitingText,
} from '../../pages/hr/points/requestFacts.js';

// A nomination as the person deciding it reads it (ADR 0045 piece 6, ADR 0055; points-rewards.md BR-PTS-175, 176, 177,
// 179, 226, 251; UI-CONVENTIONS §5 "Review"): which of the sender's nominations it is that month, how many others wait,
// what was approved between the two this year — or, for yourself, how often they were given points under the rule — why
// it can't be approved, and who decided it first. Plain facts.

const REQ = { requesterName: 'Mei Ling', colleague: { teacherId: 't-ai', name: 'Nurul Aisyah' } } as Pick<WaitingPointsRequest, 'requesterName' | 'colleague'>;

describe('Review nomination — the facts', () => {
  it('counts which nomination it is: first, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st, 22nd, 23rd, 31st', () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 31, 101, 111].map(ordinalWord))
      .toEqual(['first', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '23rd', '31st', '101st', '111th']);
  });

  it('says how often in the month the nomination was sent, never “this month”, by first names (BR-PTS-226)', () => {
    expect(howOftenText({ ...REQ, ordinal: 4, sentMonth: '2026-12' })).toBe('Mei’s 4th nomination of Nurul under this rule in December.');
    expect(howOftenText({ ...REQ, ordinal: 1, sentMonth: '2027-01' })).toBe('Mei’s first nomination of Nurul under this rule in January.');
  });

  it('says how often someone nominated themselves under the rule that month (ADR 0055)', () => {
    expect(howOftenText({ ...REQ, ordinal: 2, sentMonth: '2026-12', self: true })).toBe('Nurul’s 2nd self-nomination under this rule in December.');
  });

  it('says how many others nominated the same, or None', () => {
    expect([0, 1, 2].map(alsoWaitingText)).toEqual(['None', '1 other nominated the same.', '2 others nominated the same.']);
    expect([0, 1, 3].map(n => selfWaitingText(n, 'Nurul Aisyah'))).toEqual(['None', '1 other waiting for Nurul under this rule.', '3 others waiting for Nurul under this rule.']);
  });

  it('says what was approved between the two this year, each way, or None between them — and None for a nomination of yourself, which has no counts (BR-PTS-176)', () => {
    expect(approvedText({ ...REQ, approvedThisYear: { toThem: 2, fromThem: 1 } })).toBe('Mei for Nurul: 2 · Nurul for Mei: 1');
    expect(approvedText({ ...REQ, approvedThisYear: { toThem: 0, fromThem: 3 } })).toBe('Mei for Nurul: 0 · Nurul for Mei: 3');
    expect(approvedText({ ...REQ, approvedThisYear: { toThem: 0, fromThem: 0 } })).toBe('None between them');
    expect(approvedText({ ...REQ, approvedThisYear: null })).toBe('None between them');
  });

  it('says, for a self-nomination, how often they were given points under the rule in the month it was sent (BR-PTS-251)', () => {
    expect(givenThisMonthText({ givenThisMonth: 0, sentMonth: '2026-12' })).toBe('None in December');
    expect(givenThisMonthText({ sentMonth: '2026-12' })).toBe('None in December');
    expect(givenThisMonthText({ givenThisMonth: 1, sentMonth: '2026-12' })).toBe('Happiness points under this rule once in December.');
    expect(givenThisMonthText({ givenThisMonth: 3, sentMonth: '2027-01' })).toBe('Happiness points under this rule 3 times in January.');
  });

  it('names the sender by first name, or “Self-nominated” for a nomination of yourself', () => {
    expect(nominatedBy({ requesterName: 'Mei Ling' })).toBe('Mei');
    expect(nominatedBy({ requesterName: 'Nurul Aisyah', self: true })).toBe('Self-nominated');
  });

  it('says why it can’t be approved when the rule was deleted or made inactive — and nothing while it’s on (BR-PTS-177)', () => {
    expect(ruleOffText(null)).toBe('This earning rule was deleted, so it can’t be approved.');
    expect(ruleOffText({ amount: 20, active: false, coreValues: [] })).toBe('This earning rule is inactive, so it can’t be approved.');
    expect(ruleOffText({ amount: 20, active: true, coreValues: [] })).toBeNull();
    expect(ruleOffShort(null)).toBe('Rule deleted. Only Decline is possible.');
    expect(ruleOffShort({ amount: 20, active: false, coreValues: [] })).toBe('Rule inactive. Only Decline is possible.');
    expect(ruleOffShort({ amount: 20, active: true, coreValues: [] })).toBeNull();
  });

  it('gives the day it was sent as the Malaysian day — one at 11 PM UTC is the next day in Malaysia', () => {
    expect(requestDay('2026-12-20T23:30:00.000Z')).toBe('2026-12-21');
    expect(requestDay('2026-12-21T15:59:00.000Z')).toBe('2026-12-21');
  });

  it('reminds the approver to check the Incident Log, naming the files when there are any (BR-PTS-181, 235)', () => {
    expect(incidentReminderText('')).toBe('If this describes an incident, check that it’s in the Incident Log.');
    expect(incidentReminderText('photos')).toBe('If the words or photos show an incident, check that it’s in the Incident Log.');
  });

  it('tells the approver the person can see the files only when the rule has a core value, so there is a moment to open them from (BR-PTS-241)', () => {
    expect(approveNoticeTail('Mei', 'photo', true)).toBe(', is told Mei nominated them, and can see the photo.');
    expect(approveNoticeTail('Mei', 'photo', false)).toBe(' and is told Mei nominated them.');
    expect(approveNoticeTail('Mei', '', true)).toBe(' and is told Mei nominated them.');
  });
});

describe('Review nomination — decided first by someone else (BR-PTS-179)', () => {
  const today = '2026-12-21';
  it('says who approved or declined it and on which day, or what ended it', () => {
    const at = '2026-12-19T02:00:00.000Z';
    expect(alreadyDecidedText({ status: 'APPROVED', decidedByName: 'Siti Rahman', endedAt: at }, REQ, today)).toBe('Siti already approved this on 19 Dec.');
    expect(alreadyDecidedText({ status: 'DECLINED', decidedByName: 'Siti Rahman', endedAt: at }, REQ, today)).toBe('Siti already declined this on 19 Dec.');
    expect(alreadyDecidedText({ status: 'APPROVED', decidedByName: null, endedAt: null }, REQ, today)).toBe('Someone already approved this.');
    expect(alreadyDecidedText({ status: 'WITHDRAWN' }, REQ, today)).toBe('Mei withdrew this nomination.');
    expect(alreadyDecidedText({ status: 'CLOSED' }, REQ, today)).toBe('Nurul has left, so this closed.');
    expect(alreadyDecidedText({}, REQ, today)).toBe('This nomination is no longer waiting.');
  });

  it('adds the year for a day in another year', () => {
    expect(alreadyDecidedText({ status: 'APPROVED', decidedByName: 'Siti', endedAt: '2025-12-30T02:00:00.000Z' }, REQ, today)).toBe('Siti already approved this on 30 Dec 2025.');
  });
});
