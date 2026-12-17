import { describe, it, expect } from 'vitest';
import { daysAgoText, lastDayText, leftDayText, shortDay } from '../../utils/lastDay.js';
import { lastDayText as plannerLastDayText } from '../../pages/planner/plannerStaff.js';

// A staff member's Last Working Day in words (utils/lastDay.ts) — the Planner's chip, HR's staff points list and Rewards
// to deliver (points-rewards.md BR-PTS-37, 95, 109; AC-PTS-114, 124, 127). Days are Malaysian calendar dates.

const TODAY = '2026-12-18';

describe('Last Working Day — in words', () => {
  it('shows a day as “31 Dec” in this year, with the year only outside it', () => {
    expect(shortDay('2026-12-31', TODAY)).toBe('31 Dec');
    expect(shortDay('2026-01-05', TODAY)).toBe('5 Jan');
    expect(shortDay('2027-01-02', TODAY)).toBe('2 Jan 2027');
    expect(shortDay('2025-11-27', TODAY)).toBe('27 Nov 2025');
    // The year is today's Malaysian year: on 1 January, 31 December is last year.
    expect(shortDay('2026-12-31', '2027-01-01')).toBe('31 Dec 2026');
  });

  it('says “Last day today” on the day itself, and “Last day 31 Dec” or “Last day 2 Jan 2027” before it', () => {
    expect(lastDayText(TODAY, TODAY)).toBe('Last day today');
    expect(lastDayText('2026-12-31', TODAY)).toBe('Last day 31 Dec');
    expect(lastDayText('2027-01-02', TODAY)).toBe('Last day 2 Jan 2027');
  });

  it('says “Left 27 Nov” once the day has passed, with the year when it was another year', () => {
    expect(leftDayText('2026-11-27', TODAY)).toBe('Left 27 Nov');
    expect(leftDayText('2025-06-30', TODAY)).toBe('Left 30 Jun 2025');
  });

  it('keeps the Planner’s chip on the same words', () => {
    expect(plannerLastDayText).toBe(lastDayText);
  });
});

describe('How long ago a reward was redeemed (AC-PTS-124)', () => {
  it('says “Today”, “Yesterday” or “17 days ago”, counting whole Malaysian days', () => {
    expect(daysAgoText(TODAY, TODAY)).toBe('Today');
    expect(daysAgoText('2026-12-17', TODAY)).toBe('Yesterday');
    expect(daysAgoText('2026-12-16', TODAY)).toBe('2 days ago');
    expect(daysAgoText('2026-12-01', TODAY)).toBe('17 days ago');
  });

  it('counts across a month end, a year end and 29 February', () => {
    expect(daysAgoText('2026-12-31', '2027-01-01')).toBe('Yesterday');
    expect(daysAgoText('2028-02-28', '2028-03-01')).toBe('2 days ago');
    expect(daysAgoText('2025-12-18', TODAY)).toBe('365 days ago');
  });

  it('says “Today” for a day that hasn’t come yet, never a negative count', () => {
    expect(daysAgoText('2026-12-19', TODAY)).toBe('Today');
  });
});
