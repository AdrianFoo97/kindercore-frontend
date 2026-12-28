import { describe, it, expect } from 'vitest';
import type { GrowMyPay } from '../../api/growMyPay.js';
import {
  appraisalProblem, conditionTooLong, conditionsProblem, descriptionProblem, noteProblem, rateInput, textProblem, tierFlags, tiersOf, tiersProblem,
  type TierDraft,
} from '../../pages/growMyPay/growWords.js';
import { commissionRangeText, commissionTierLabels, growCardText } from '../../pages/teacherPay/growCards.js';

// Settings → Grow my pay in the browser, without the screen (grow-my-pay.md BR-GMP-4, 5, 8, 12 to 15; AC-GMP-3, 5, 9, 10):
// the form's checks, in the server's words, so Save is off with the reason before anything is sent — what's typed is
// never cut or re-sorted, only flagged — and what a staff card shows from the setting: HR's words else the default (a
// blank note shows no note line), the commission range and each tier's label.

const tier = (enrolments: string, rate: string, key = `${enrolments}-${rate}`): TierDraft => ({ key, enrolments, rate });

describe('Grow my pay form — the words (AC-GMP-3)', () => {
  it('needs a description of at most 300 characters, saying how long it is now — never cutting it', () => {
    expect(descriptionProblem('')).toBe('Enter a description.');
    expect(descriptionProblem('   ')).toBe('Enter a description.');
    expect(descriptionProblem('x'.repeat(300))).toBeNull();
    expect(descriptionProblem('x'.repeat(301))).toBe('Keep the description to 300 characters (301 now).');
  });

  it('takes a blank note (no note), and refuses one over 150 characters', () => {
    expect(noteProblem('')).toBeNull();
    expect(noteProblem('n'.repeat(150))).toBeNull();
    expect(noteProblem('n'.repeat(151))).toBe('Keep the note to 150 characters (151 now).');
  });

  it('says an empty description is only still to fill in (grey), and a long one or a long note is a real problem', () => {
    expect(textProblem({ description: '', note: '' })).toEqual({ problem: 'Enter a description.', missing: true });
    expect(textProblem({ description: 'x'.repeat(301), note: '' })).toEqual({ problem: 'Keep the description to 300 characters (301 now).', missing: false });
    expect(textProblem({ description: 'Fine.', note: 'n'.repeat(151) })).toEqual({ problem: 'Keep the note to 150 characters (151 now).', missing: false });
    expect(textProblem({ description: 'Fine.', note: '' })).toEqual({ problem: null, missing: false });
  });
});

describe('Grow my pay form — the numbers (AC-GMP-5, 9, 10)', () => {
  it('needs the average appraisal as a whole number from 1 to 100 — 101 and “7.5” are refused', () => {
    expect(appraisalProblem('')).toBe('Enter the average appraisal needed.');
    for (const bad of ['0', '101', '7.5', 'abc', '-5']) expect(appraisalProblem(bad), bad).toBe('The average appraisal needed must be a whole number from 1 to 100.');
    for (const ok of ['1', '70', ' 100 ']) expect(appraisalProblem(ok), ok).toBeNull();
  });

  it('checks the condition lines: an empty line or one over 120 characters is flagged, and at most 10', () => {
    const line = (text: string, key = text) => ({ key, text });
    expect(conditionsProblem([])).toBeNull();
    expect(conditionsProblem([line('Form in'), line('  ', 'b')])).toBe('Enter each condition, or remove the empty one.');
    expect(conditionsProblem([line('c'.repeat(121))])).toBe('Keep each condition to 120 characters (121 now).');
    expect(conditionsProblem(Array.from({ length: 11 }, (_, i) => line('Line', String(i))))).toBe('Up to 10 conditions.');
    expect(conditionTooLong('c'.repeat(121))).toBe(true);
    expect(conditionTooLong(` ${'c'.repeat(120)} `)).toBe(false);
  });

  it('checks the tiers in order and never re-sorts them: a tier “from 2” after “from 3” is flagged where it was typed', () => {
    const typed = [tier('1', '15'), tier('3', '25'), tier('2', '20')];
    expect(tiersProblem(typed)).toEqual({ problem: 'Each tier needs more enrolments than the one above.', missing: false });
    expect(tierFlags(typed, 2)).toEqual({ enrolments: true, rate: false });
    expect(tierFlags(typed, 1)).toEqual({ enrolments: false, rate: false });
    expect(tiersOf(typed).map(t => t.enrolments)).toEqual([1, 3, 2]);
  });

  it('refuses no tiers, more than 10, enrolments that aren’t whole from 1, and a rate of 0, over 100 or with 3 decimals', () => {
    expect(tiersProblem([])).toEqual({ problem: 'Add at least one tier.', missing: true });
    expect(tiersProblem(Array.from({ length: 11 }, (_, i) => tier(String(i + 1), '10'))).problem).toBe('Up to 10 tiers.');
    expect(tiersProblem([tier('', '10')])).toEqual({ problem: 'Enrolments must be a whole number from 1.', missing: true });
    expect(tiersProblem([tier('1.5', '10')])).toEqual({ problem: 'Enrolments must be a whole number from 1.', missing: false });
    expect(tiersProblem([tier('1', '')])).toEqual({ problem: 'Commission must be more than 0% and at most 100%.', missing: true });
    expect(tiersProblem([tier('1', '0')]).problem).toBe('Commission must be more than 0% and at most 100%.');
    expect(tiersProblem([tier('1', '101')]).problem).toBe('Commission must be more than 0% and at most 100%.');
    expect(tiersProblem([tier('1', '12.345')]).problem).toBe('Use at most 2 decimal places for the commission.');
    expect(tierFlags([tier('1', '101')], 0)).toEqual({ enrolments: false, rate: true });
    expect(tiersProblem([tier('1', '12.5'), tier('2', '100')])).toEqual({ problem: null, missing: false });
  });

  it('flags nothing in a box that’s still empty', () => {
    expect(tierFlags([tier('', '')], 0)).toEqual({ enrolments: false, rate: false });
  });

  it('sends the tiers as numbers in the order typed, and shows a rate as the box does', () => {
    expect(tiersOf([tier(' 1 ', ' 15 '), tier('4', '12.5')])).toEqual([{ enrolments: 1, ratePct: 15 }, { enrolments: 4, ratePct: 12.5 }]);
    expect(rateInput(15)).toBe('15');
    expect(rateInput(12.5)).toBe('12.5');
    expect(rateInput(12.345)).toBe('12.35');
  });
});

describe('Grow my pay — what a staff card shows (AC-GMP-3, 4, 9)', () => {
  const g = (over: Partial<GrowMyPay['cards']['level']> = {}): GrowMyPay => ({
    cards: { level: { enabled: true, description: null, note: null, ...over } } as GrowMyPay['cards'],
    defaults: { level: { description: 'Default words.', note: 'Default note.' } } as GrowMyPay['defaults'],
  });

  it('shows HR’s words where saved, else the default', () => {
    expect(growCardText(g(), 'level')).toEqual({ description: 'Default words.', note: 'Default note.' });
    expect(growCardText(g({ description: 'Our words.', note: 'Our note.' }), 'level')).toEqual({ description: 'Our words.', note: 'Our note.' });
  });

  it('shows no note line for a blank note', () => {
    expect(growCardText(g({ note: '' }), 'level').note).toBeUndefined();
    expect(growCardText(g({ note: '   ' }), 'level').note).toBeUndefined();
  });

  it('reads the commission as a range — “15% – 30%” — or one rate for one tier or equal rates, and nothing with no tiers', () => {
    const t = (...rates: number[]) => rates.map((ratePct, i) => ({ enrolments: i + 1, ratePct }));
    expect(commissionRangeText(t(15, 20, 25, 30))).toBe('15% – 30% of monthly fees');
    expect(commissionRangeText(t(15, 20, 25, 35))).toBe('15% – 35% of monthly fees');
    expect(commissionRangeText(t(15))).toBe('15% of monthly fees');
    expect(commissionRangeText(t(20, 20))).toBe('20% of monthly fees');
    expect(commissionRangeText(t(12.5, 30))).toBe('12.5% – 30% of monthly fees');
    expect(commissionRangeText([])).toBeNull();
  });

  it('labels each tier by its enrolments, in HR’s order, the last with “+”', () => {
    expect(commissionTierLabels([{ enrolments: 1, ratePct: 15 }, { enrolments: 2, ratePct: 20 }, { enrolments: 3, ratePct: 25 }, { enrolments: 4, ratePct: 30 }]))
      .toEqual(['1', '2', '3', '4+']);
    expect(commissionTierLabels([{ enrolments: 5, ratePct: 10 }])).toEqual(['5+']);
    expect(commissionTierLabels([])).toEqual([]);
  });
});
