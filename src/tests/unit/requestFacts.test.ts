import { describe, it, expect } from 'vitest';
import type { WaitingPointsRequest } from '../../api/points.js';
import {
  alreadyDecidedText, alsoWaitingText, approvedText, howOftenText, ordinalWord, requestDay, ruleOffShort, ruleOffText,
} from '../../pages/hr/points/requestFacts.js';

// A colleague's points request as the person deciding it reads it (ADR 0045 piece 6; points-rewards.md BR-PTS-175, 176,
// 177, 179, 226; UI-CONVENTIONS §5 "Review"): which of the requester's requests it is that month, how many others wait,
// what was approved between the two this year, why it can't be approved, and who decided it first. Plain facts.

const REQ = { requesterName: 'Mei Ling', colleague: { teacherId: 't-ai', name: 'Nurul Aisyah' } } as Pick<WaitingPointsRequest, 'requesterName' | 'colleague'>;

describe('Review request — the facts', () => {
  it('counts which request it is: first, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st, 22nd, 23rd, 31st', () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 31, 101, 111].map(ordinalWord))
      .toEqual(['first', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '23rd', '31st', '101st', '111th']);
  });

  it('says how often in the month the request was sent, never “this month”, by first names (BR-PTS-226)', () => {
    expect(howOftenText({ ...REQ, ordinal: 4, sentMonth: '2026-12' })).toBe('Mei’s 4th request for Nurul under this rule in December.');
    expect(howOftenText({ ...REQ, ordinal: 1, sentMonth: '2027-01' })).toBe('Mei’s first request for Nurul under this rule in January.');
  });

  it('says how many others asked for the same, or None', () => {
    expect([0, 1, 2].map(alsoWaitingText)).toEqual(['None', '1 other asked for the same.', '2 others asked for the same.']);
  });

  it('says what was approved between the two this year, each way, or None between them (BR-PTS-176)', () => {
    expect(approvedText({ ...REQ, approvedThisYear: { toThem: 2, fromThem: 1 } })).toBe('Mei for Nurul: 2 · Nurul for Mei: 1');
    expect(approvedText({ ...REQ, approvedThisYear: { toThem: 0, fromThem: 3 } })).toBe('Mei for Nurul: 0 · Nurul for Mei: 3');
    expect(approvedText({ ...REQ, approvedThisYear: { toThem: 0, fromThem: 0 } })).toBe('None between them');
  });

  it('says why it can’t be approved when the rule was deleted or made inactive — and nothing while it’s on (BR-PTS-177)', () => {
    expect(ruleOffText(null)).toBe('This earning rule was deleted, so it can’t be approved.');
    expect(ruleOffText({ amount: 20, active: false, coreValues: [] })).toBe('This earning rule is inactive, so it can’t be approved.');
    expect(ruleOffText({ amount: 20, active: true, coreValues: [] })).toBeNull();
    expect(ruleOffShort(null)).toBe('Rule deleted. Only Decline is possible.');
    expect(ruleOffShort({ amount: 20, active: false, coreValues: [] })).toBe('Rule inactive. Only Decline is possible.');
    expect(ruleOffShort({ amount: 20, active: true, coreValues: [] })).toBeNull();
  });

  it('gives the day it was asked as the Malaysian day — a request at 11 PM UTC is the next day in Malaysia', () => {
    expect(requestDay('2026-12-20T23:30:00.000Z')).toBe('2026-12-21');
    expect(requestDay('2026-12-21T15:59:00.000Z')).toBe('2026-12-21');
  });
});

describe('Review request — decided first by someone else (BR-PTS-179)', () => {
  const today = '2026-12-21';
  it('says who approved or declined it and on which day, or what ended it', () => {
    const at = '2026-12-19T02:00:00.000Z';
    expect(alreadyDecidedText({ status: 'APPROVED', decidedByName: 'Siti Rahman', endedAt: at }, REQ, today)).toBe('Siti already approved this on 19 Dec.');
    expect(alreadyDecidedText({ status: 'DECLINED', decidedByName: 'Siti Rahman', endedAt: at }, REQ, today)).toBe('Siti already declined this on 19 Dec.');
    expect(alreadyDecidedText({ status: 'APPROVED', decidedByName: null, endedAt: null }, REQ, today)).toBe('Someone already approved this.');
    expect(alreadyDecidedText({ status: 'WITHDRAWN' }, REQ, today)).toBe('Mei withdrew this request.');
    expect(alreadyDecidedText({ status: 'CLOSED' }, REQ, today)).toBe('Nurul has left, so this closed.');
    expect(alreadyDecidedText({}, REQ, today)).toBe('This request is no longer waiting.');
  });

  it('adds the year for a day in another year', () => {
    expect(alreadyDecidedText({ status: 'APPROVED', decidedByName: 'Siti', endedAt: '2025-12-30T02:00:00.000Z' }, REQ, today)).toBe('Siti already approved this on 30 Dec 2025.');
  });
});
