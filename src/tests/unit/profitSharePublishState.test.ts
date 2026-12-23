import { describe, it, expect } from 'vitest';
import {
  changedSincePublished, eligibilityLine, poolTrackLabel, publishRowState, STAFF_MONTH_CHIP_WORD, staffMonthState,
} from '../../pages/profitSharing/publishState';

// Profit sharing — what each month shows: to Finance (publish or not) and to staff (only once published).

const month = (over: Partial<Parameters<typeof publishRowState>[0]> = {}) =>
  ({ monthIdx: 0, finished: true, livePool: 1000, liveBonus: 500, liveHit: true, published: null, ...over });
const published = { poolAmount: 1000, annualBonusAmount: 500, hit: true, publishedAt: '2026-02-02T00:00:00Z', byName: 'Fiona' };

describe('Profit sharing — publish states', () => {
  it('lets Finance publish a finished month, shows a published one, and waits on one that hasn’t finished', () => {
    expect(publishRowState(month())).toBe('ready');
    expect(publishRowState(month({ published }))).toBe('published');
    expect(publishRowState(month({ finished: false }))).toBe('not-finished');
  });

  it('flags a published month whose figures have moved since — either pool, to the sen', () => {
    expect(changedSincePublished(month({ published }))).toBe(false);
    expect(changedSincePublished(month({ published, livePool: 1000.004 }))).toBe(false);
    expect(changedSincePublished(month({ published, livePool: 950 }))).toBe(true);
    expect(changedSincePublished(month({ published, liveBonus: 480 }))).toBe(true);
  });

  it('shows staff a month’s result only once published — before that, “not published yet” if it has ended, else upcoming', () => {
    const today = new Date(2026, 4, 15); // 15 May 2026
    expect(staffMonthState({ monthIdx: 1, hit: true, published: true }, 2026, today)).toBe('hit');
    expect(staffMonthState({ monthIdx: 1, hit: false, published: true }, 2026, today)).toBe('missed');
    expect(staffMonthState({ monthIdx: 1, hit: false, published: false }, 2026, today)).toBe('not-published');
    expect(staffMonthState({ monthIdx: 4, hit: false, published: false }, 2026, today)).toBe('upcoming');
    expect(staffMonthState({ monthIdx: 11, hit: false, published: false }, 2025, today)).toBe('not-published');
  });

  it('labels a month with no result yet “Waiting” once it has ended and “Upcoming” before — never a miss', () => {
    expect(STAFF_MONTH_CHIP_WORD).toEqual({ 'not-published': 'Waiting', upcoming: 'Upcoming' });
  });

  it('reads a pool’s month track out in words for a screen reader — hit, missed, not published or upcoming', () => {
    const today = new Date(2026, 10, 20); // 20 November 2026
    const q4 = [
      { monthIdx: 9, hit: true, published: true },
      { monthIdx: 10, hit: false, published: false },
      { monthIdx: 11, hit: false, published: false },
    ];
    expect(poolTrackLabel(q4, 2026, today)).toBe('October hit target, November upcoming, December upcoming');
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
