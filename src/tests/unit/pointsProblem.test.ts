import { describe, it, expect } from 'vitest';
import { POINTS_LIMITS, pointsProblem } from '../../api/points.js';

// The points forms check what was typed against the server's limits (points-rewards.md; backend services/points.logic.ts)
// so Save stays off with the reason, rather than failing on save. pointsProblem only reads the text — it never changes it.

const rule = (text: string) => pointsProblem(text, POINTS_LIMITS.ruleMin, POINTS_LIMITS.ruleMax);
const cost = (text: string) => pointsProblem(text, POINTS_LIMITS.costMin, POINTS_LIMITS.costMax);

describe('Points — what’s wrong with a typed number of points', () => {
  it('keeps the same limits as the server: grants up to 10,000, a rule worth 1 to 10,000, a reward costing 1 to 100,000, and the longest reason, note, voucher code, instructions, name and description', () => {
    // The backend reads this file and checks each against its own (pointsLimits.parity.test.ts); this pins them here too.
    expect(POINTS_LIMITS).toEqual({
      grantMax: 10_000, ruleMin: 1, ruleMax: 10_000, costMin: 1, costMax: 100_000,
      labelMax: 191, noteMax: 2000, reasonMax: 500, voucherCodeMax: 60, instructionsMax: 2000,
      itemLabelMax: 191, ruleDescriptionMax: 2000, rewardDescriptionMax: 191, requestNoteMax: 500,
    });
  });

  it('asks for the points when nothing (or only spaces) is typed', () => {
    expect(rule('')).toBe('Enter the points.');
    expect(rule('   ')).toBe('Enter the points.');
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
