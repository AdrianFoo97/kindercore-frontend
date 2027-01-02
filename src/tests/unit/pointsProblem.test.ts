import { describe, it, expect } from 'vitest';
import { POINTS_LIMITS, nominationsLine, pointsProblem, requestLimitProblem } from '../../api/points.js';

// The points forms check what was typed against the server's limits (points-rewards.md; backend services/points.logic.ts)
// so Save stays off with the reason, rather than failing on save. pointsProblem only reads the text — it never changes it.

const rule = (text: string) => pointsProblem(text, POINTS_LIMITS.ruleMin, POINTS_LIMITS.ruleMax);
const cost = (text: string) => pointsProblem(text, POINTS_LIMITS.costMin, POINTS_LIMITS.costMax);

describe('Points — what’s wrong with a typed number of points', () => {
  it('keeps the same limits as the server: grants up to 10,000, a rule worth 1 to 10,000, a reward costing 1 to 100,000, the longest reason, note, voucher code, instructions, name, Chinese name and description, a request limit of 1 to 31 a month, a reward used within 1 to 3,650 days and an ask-to-use note of 500', () => {
    // The backend reads this file and checks each against its own (pointsLimits.parity.test.ts); this pins them here too.
    expect(POINTS_LIMITS).toEqual({
      grantMax: 10_000, ruleMin: 1, ruleMax: 10_000, costMin: 1, costMax: 100_000,
      labelMax: 191, noteMax: 2000, reasonMax: 500, voucherCodeMax: 60, instructionsMax: 2000,
      itemLabelMax: 191, labelZhMax: 191, ruleDescriptionMax: 2000, rewardDescriptionMax: 191, requestNoteMax: 500,
      requestLimitMin: 1, requestLimitMax: 31, useWithinMin: 1, useWithinMax: 3650, useNoteMax: 500,
    });
  });

  it('asks for the points when nothing (or only spaces) is typed', () => {
    expect(rule('')).toBe('Enter the happiness points.');
    expect(rule('   ')).toBe('Enter the happiness points.');
  });

  it('asks for a whole number when the text is a fraction, words or a number with commas', () => {
    expect(rule('1.5')).toBe('Use a whole number.');
    expect(rule('abc')).toBe('Use a whole number.');
    expect(rule('10,000')).toBe('Use a whole number.');
    expect(rule('5e2')).toBe('Use a whole number.');
  });

  it('takes a rule worth exactly 1 or 10,000 points, and refuses 0, a negative or 10,001 with the range', () => {
    expect(rule('1')).toBeNull();
    expect(rule('10000')).toBeNull();
    expect(rule(' 42 ')).toBeNull(); // spaces around a number are fine
    for (const text of ['0', '-5', '10001']) expect(rule(text), text).toBe('Use 1 to 10,000 points.');
  });

  it('takes a reward costing up to 100,000 points, and refuses 100,001 or 0 with the range', () => {
    expect(cost('100000')).toBeNull();
    expect(cost('100001')).toBe('Use 1 to 100,000 points.');
    expect(cost('0')).toBe('Use 1 to 100,000 points.');
  });
});

describe('Earning rules — what’s wrong with a typed request limit (ADR 0049; BR-PTS-223)', () => {
  it('takes any whole number from 1 to 31, spaces around it included, and reads nothing as wrong in it', () => {
    for (const text of ['1', '10', '31', ' 7 ', '01']) expect(requestLimitProblem(text), text).toBeNull();
  });

  it('asks for the limit when nothing is typed, for a whole number for a fraction or words, and for 1 to 31 past either end (AC-PTS-255)', () => {
    expect(['', '   '].map(requestLimitProblem)).toEqual(['Enter the limit.', 'Enter the limit.']);
    expect(['2.5', '1.5', 'ten', '-1', '1e1', '3 4'].map(requestLimitProblem)).toEqual(Array(6).fill('Use a whole number.'));
    expect(['0', '32', '100'].map(requestLimitProblem)).toEqual(Array(3).fill('Use 1 to 31.'));
  });
});

describe('The earning rules list says when a nomination needs evidence (ADR 0081; UI-CONVENTIONS §5)', () => {
  const rule = { staffCanRequest: true, requestLimit: 3, staffCanRequestSelf: false, selfRequestLimit: 1, receiveLimit: null };

  it('ends the nominations line with “Evidence needed” when Required, and says nothing when Optional', () => {
    expect(nominationsLine({ ...rule, evidenceRequired: true })).toBe('Nominate a colleague (3 a month) · Evidence needed');
    expect(nominationsLine({ ...rule, evidenceRequired: false })).toBe('Nominate a colleague (3 a month)');
  });

  it('says nothing of evidence when nobody can nominate under the rule', () => {
    expect(nominationsLine({ ...rule, staffCanRequest: false, evidenceRequired: true })).toBeNull();
  });
});
