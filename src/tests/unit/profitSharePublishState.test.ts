import { describe, it, expect } from 'vitest';
import {
  amountProblem, changedSincePublished, eligibilityLine, hitAmounts, outcomesDiffer, poolTrackLabel, publishRowState, reasonLengthProblem,
  reasonProblem, STAFF_MONTH_CHIP_WORD, staffMonthState, typedAmount,
} from '../../pages/profitSharing/publishState';

// Profit sharing — what each month shows: to Finance (publish or not) and to staff (only once published).

const month = (over: Partial<Parameters<typeof publishRowState>[0]> = {}): Parameters<typeof publishRowState>[0] =>
  ({ monthIdx: 0, finished: true, livePool: 1000, liveBonus: 500, liveHit: true, suggestedIfHit: { pool: 1000, bonus: 500 }, published: null, ...over });
/** Published as suggested then (ADR 0069: the suggestion is stored beside what was published). */
const published = {
  poolAmount: 1000, annualBonusAmount: 500, hit: true, publishedAt: '2026-02-02T00:00:00Z', byName: 'Fiona',
  reason: null, suggested: { hit: true, pool: 1000, bonus: 500 }, overridden: false,
};

describe('Profit sharing — publish states', () => {
  it('lets Finance publish a finished month, shows a published one, and waits on one that hasn’t finished', () => {
    expect(publishRowState(month())).toBe('ready');
    expect(publishRowState(month({ published }))).toBe('published');
    expect(publishRowState(month({ finished: false }))).toBe('not-finished');
  });

  it('flags a published month whose figures have moved since — either pool, to the sen, or the target', () => {
    expect(changedSincePublished(month({ published }))).toBe(false);
    expect(changedSincePublished(month({ published, livePool: 1000.004 }))).toBe(false);
    expect(changedSincePublished(month({ published, livePool: 950 }))).toBe(true);
    expect(changedSincePublished(month({ published, liveBonus: 480 }))).toBe(true);
    expect(changedSincePublished(month({ published, liveHit: false }))).toBe(true);
    expect(changedSincePublished(month())).toBe(false);
  });

  it('measures “changed since” against the suggestion stored at publishing, never the amounts Finance chose on purpose (ADR 0069)', () => {
    const chosen = { ...published, poolAmount: 1500, annualBonusAmount: 300, reason: 'Late invoice', overridden: true };
    expect(changedSincePublished(month({ published: chosen }))).toBe(false);
    expect(changedSincePublished(month({ published: chosen, livePool: 1500, liveBonus: 300 }))).toBe(true);
  });

  it('shows staff a month’s result only once published — before that, “not published yet” once it has begun (this month too), else upcoming', () => {
    const today = new Date(2026, 4, 15); // 15 May 2026
    expect(staffMonthState({ monthIdx: 1, hit: true, published: true }, 2026, today)).toBe('hit');
    expect(staffMonthState({ monthIdx: 1, hit: false, published: true }, 2026, today)).toBe('missed');
    expect(staffMonthState({ monthIdx: 1, hit: false, published: false }, 2026, today)).toBe('not-published');
    expect(staffMonthState({ monthIdx: 4, hit: false, published: false }, 2026, today)).toBe('not-published'); // May: begun
    expect(staffMonthState({ monthIdx: 5, hit: false, published: false }, 2026, today)).toBe('upcoming'); // June: not yet
    expect(staffMonthState({ monthIdx: 11, hit: false, published: false }, 2025, today)).toBe('not-published');
  });

  it('labels a month with no result yet “Waiting” once it has begun and “Upcoming” before — never a miss', () => {
    expect(STAFF_MONTH_CHIP_WORD).toEqual({ 'not-published': 'Waiting', upcoming: 'Upcoming' });
  });

  it('reads a pool’s month track out in words for a screen reader — hit, missed, not published or upcoming', () => {
    const today = new Date(2026, 10, 20); // 20 November 2026
    const q4 = [
      { monthIdx: 9, hit: true, published: true },
      { monthIdx: 10, hit: false, published: false },
      { monthIdx: 11, hit: false, published: false },
    ];
    expect(poolTrackLabel(q4, 2026, today)).toBe('October hit target, November not published, December upcoming'); // November has begun
    expect(poolTrackLabel(q4, 2026, new Date(2027, 0, 5))).toBe('October hit target, November not published, December not published');
    expect(poolTrackLabel([{ monthIdx: 0, hit: false, published: true }], 2026, today)).toBe('January missed target');
    expect(poolTrackLabel([], 2026, today)).toBe('');
  });

  it('tells staff in one line whether they’re in the split — per pool, per period — and never names a share', () => {
    expect(eligibilityLine('eligible', 'teamPool')).toBe('You’re eligible this quarter');
    expect(eligibilityLine('eligible', 'annualBonus')).toBe('You’re eligible this year');
    expect(eligibilityLine('notThisPeriod', 'teamPool')).toBe('Not eligible this quarter');
    expect(eligibilityLine('notThisPeriod', 'annualBonus')).toBe('Not eligible this year');
    expect(eligibilityLine('excluded', 'teamPool')).toBe('Not part of profit sharing');
    expect(eligibilityLine('excluded', 'annualBonus')).toBe('Not part of the annual bonus');
  });
});

describe('Profit sharing — publishing with a chosen target and amounts (ADR 0069)', () => {
  it('tells two outcomes apart by the target or either amount to the sen', () => {
    const a = { hit: true, pool: 1500, bonus: 300 };
    expect(outcomesDiffer(a, { ...a })).toBe(false);
    expect(outcomesDiffer(a, { ...a, pool: 1500.004 })).toBe(false);
    expect(outcomesDiffer(a, { ...a, pool: 1500.01 })).toBe(true);
    expect(outcomesDiffer(a, { ...a, bonus: 299 })).toBe(true);
    expect(outcomesDiffer(a, { ...a, hit: false })).toBe(true);
  });

  it('suggests the live amounts for Hit on a month that hit, and the server’s if-hit amounts on a month that missed', () => {
    expect(hitAmounts(month())).toEqual({ pool: 1000, bonus: 500 });
    expect(hitAmounts(month({ liveHit: false, livePool: 0, liveBonus: 0, suggestedIfHit: { pool: 1800, bonus: 360 } }))).toEqual({ pool: 1800, bonus: 360 });
  });

  it('takes an amount from 0 to 1,000,000 with up to two decimals, kept as typed — and says what’s wrong otherwise', () => {
    for (const ok of ['0', '0.5', '1500', '1500.25', ' 1500.00 ', '1000000', '1000000.00']) expect(amountProblem(ok, 'pool'), ok).toBeNull();
    expect(amountProblem('', 'pool')).toBe('Enter the team pool.');
    expect(amountProblem('  ', 'bonus')).toBe('Enter the annual-bonus contribution.');
    for (const bad of ['-5', '1500.001', 'abc', '1,500', '1e3', '.5']) expect(amountProblem(bad, 'pool'), bad).toBe('Enter an amount like 1500.00.');
    expect(amountProblem('1000000.01', 'pool')).toBe('Up to RM 1,000,000.00.');
    expect(typedAmount(' 1500.25 ')).toBe(1500.25);
  });

  it('asks for a reason when the choice differs — and flags one over 500 characters with its length, never cutting it', () => {
    expect(reasonProblem('')).toBe('Give a reason for the change.');
    expect(reasonProblem('   ')).toBe('Give a reason for the change.');
    expect(reasonProblem('Late invoice')).toBeNull();
    expect(reasonProblem('x'.repeat(500))).toBeNull();
    expect(reasonProblem('x'.repeat(501))).toBe('Keep the reason to 500 characters (501 now).');
    expect(reasonLengthProblem('')).toBeNull();
  });
});
