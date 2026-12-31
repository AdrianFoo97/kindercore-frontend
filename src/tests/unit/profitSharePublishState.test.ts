import { describe, it, expect } from 'vitest';
import { poolMonth, type PublicationMonth, type PublishMonth } from '../../api/profitSharePublish';
import {
  amountProblem, changedSincePublished, eligibilityLine, hitAmount, liveSuggestion, outcomesDiffer, poolTrackLabel, publishRowState, reasonLengthProblem,
  reasonProblem, STAFF_MONTH_CHIP_WORD, staffMonthState, typedAmount,
} from '../../pages/profitSharing/publishState';

// Profit sharing and the annual bonus — what each month shows: to Finance (publish or not) and to staff (only once
// published). Since the split (ADR 0090) the rules work on one month of one kind, `PublishMonth` — the annual bonus's
// month as the server sends it, and the team pool's mapped into it by `poolMonth()`.

const month = (over: Partial<PublishMonth> = {}): PublishMonth =>
  ({ monthIdx: 0, finished: true, liveAmount: 1000, liveHit: true, suggestedIfHit: { amount: 1000 }, published: null, ...over });
/** Published as suggested then (ADR 0069: the suggestion is stored beside what was published). */
const published: NonNullable<PublishMonth['published']> = {
  amount: 1000, hit: true, publishedAt: '2026-02-02T00:00:00Z', byName: 'Fiona',
  reason: null, suggested: { hit: true, amount: 1000 }, overridden: false,
};

describe('Profit sharing — publish states', () => {
  it('lets Finance publish a finished month, shows a published one, and waits on one that hasn’t finished', () => {
    expect(publishRowState(month())).toBe('ready');
    expect(publishRowState(month({ published }))).toBe('published');
    expect(publishRowState(month({ finished: false }))).toBe('not-finished');
  });

  it('flags a published month whose figures have moved since — the amount, to the sen, or the target', () => {
    expect(liveSuggestion(month({ liveAmount: 950, liveHit: false }))).toEqual({ hit: false, amount: 950 });
    expect(changedSincePublished(month({ published }))).toBe(false);
    expect(changedSincePublished(month({ published, liveAmount: 1000.004 }))).toBe(false);
    expect(changedSincePublished(month({ published, liveAmount: 950 }))).toBe(true);
    expect(changedSincePublished(month({ published, liveHit: false }))).toBe(true);
    expect(changedSincePublished(month())).toBe(false);
  });

  it('measures “changed since” against the suggestion stored at publishing, never the amounts Finance chose on purpose (ADR 0069)', () => {
    const chosen = { ...published, amount: 1500, reason: 'Late invoice', overridden: true };
    expect(changedSincePublished(month({ published: chosen }))).toBe(false);
    expect(changedSincePublished(month({ published: chosen, liveAmount: 1500 }))).toBe(true);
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

  it('says “You were eligible in 2026” for a period that has ended — the same “Not eligible …” and “Not part of …” lines as before (ADR 0092; design)', () => {
    expect(eligibilityLine('eligible', 'annualBonus', 'in 2026', true)).toBe('You were eligible in 2026');
    expect(eligibilityLine('eligible', 'teamPool', 'in Q2 2025', true)).toBe('You were eligible in Q2 2025');
    expect(eligibilityLine('notThisPeriod', 'annualBonus', 'in 2026', true)).toBe('Not eligible in 2026');
    expect(eligibilityLine('notThisPeriod', 'teamPool', 'in Q2 2025', true)).toBe('Not eligible in Q2 2025');
    expect(eligibilityLine('excluded', 'teamPool', 'in Q2 2025', true)).toBe('Not part of profit sharing');
    expect(eligibilityLine('excluded', 'annualBonus', 'in 2026', true)).toBe('Not part of the annual bonus');
    // This period keeps the present tense.
    expect(eligibilityLine('eligible', 'annualBonus', 'this year', false)).toBe('You’re eligible this year');
  });
});

describe('Profit sharing — publishing with a chosen target and amounts (ADR 0069)', () => {
  it('tells two outcomes apart by the target or the amount to the sen — one pool at a time, the team pool or the annual bonus (ADR 0090)', () => {
    const a = { hit: true, amount: 1500 };
    expect(outcomesDiffer(a, { ...a })).toBe(false);
    expect(outcomesDiffer(a, { ...a, amount: 1500.004 })).toBe(false);
    expect(outcomesDiffer(a, { ...a, amount: 1500.01 })).toBe(true);
    expect(outcomesDiffer(a, { ...a, hit: false })).toBe(true);
  });

  it('suggests the live amount for Hit on a month that hit, and the server’s if-hit amount on a month that missed', () => {
    expect(hitAmount(month())).toBe(1000);
    expect(hitAmount(month({ liveHit: false, liveAmount: 0, suggestedIfHit: { amount: 1800 } }))).toBe(1800);
  });

  it('reads a team-pool month as one month of the pool alone — its pool now, if-hit pool, published pool and suggestion — never its annual bonus', () => {
    const pool: PublicationMonth = {
      monthIdx: 3, finished: true, livePool: 1500, liveBonus: 300, liveHit: false, suggestedIfHit: { pool: 1800, bonus: 360 },
      published: {
        poolAmount: 1400, annualBonusAmount: null, hit: true, publishedAt: '2026-05-02T00:00:00Z', byName: 'Fiona',
        reason: 'Late invoice', suggested: { hit: false, pool: 0 }, overridden: true,
      },
    } as unknown as PublicationMonth;
    expect(poolMonth(pool)).toEqual({
      monthIdx: 3, finished: true, liveHit: false, liveAmount: 1500, suggestedIfHit: { amount: 1800 },
      published: { amount: 1400, hit: true, publishedAt: '2026-05-02T00:00:00Z', byName: 'Fiona', reason: 'Late invoice', suggested: { hit: false, amount: 0 }, overridden: true },
    });
    expect(poolMonth({ ...pool, published: null } as PublicationMonth).published).toBeNull();
    // A month published together before the split: its suggestion held the bonus too — only the pool's is read.
    const joint = { ...pool, published: { ...pool.published!, annualBonusAmount: 700, suggested: { hit: true, pool: 1400, bonus: 700 } } } as unknown as PublicationMonth;
    expect(poolMonth(joint).published).toMatchObject({ amount: 1400, suggested: { hit: true, amount: 1400 } });
    expect(changedSincePublished(poolMonth(joint))).toBe(true); // live: missed, RM 1,500.00 — not what was suggested
  });

  it('takes an amount from 0 to 1,000,000 with up to two decimals, kept as typed — and says what’s wrong otherwise', () => {
    for (const ok of ['0', '0.5', '1500', '1500.25', ' 1500.00 ', '1000000', '1000000.00']) expect(amountProblem(ok, 'pool'), ok).toBeNull();
    expect(amountProblem('', 'pool')).toBe('Enter the team pool.');
    expect(amountProblem('  ', 'bonus')).toBe('Enter the annual bonus.');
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
