import { describe, it, expect } from 'vitest';
import { fmtSubmitted } from '../../pages/purchases/staffPurchaseDisplay';

// The teacher app's Requests: "Submitted …" on each request, read on the Malaysian clock (UTC+8). The year is left out
// in the current Malaysian year and shown in any other — so the year boundary is Malaysia's midnight, not UTC's.
// Expected strings are written out by hand from a calendar (1 Jan 2027 is a Friday; 30 Dec 2025 a Tuesday).

describe('Requests — when a request was submitted', () => {
  it('leaves the year out for a request made this year, on the Malaysian clock', () => {
    // 02:10 UTC is 10:10 am in Malaysia.
    expect(fmtSubmitted('2026-12-30T02:10:00Z', new Date('2026-12-31T04:00:00Z'))).toBe('Wed 30 Dec, 10:10 am');
  });

  it('shows the year for a request made in another year', () => {
    expect(fmtSubmitted('2025-12-30T02:10:00Z', new Date('2026-12-31T04:00:00Z'))).toBe('Tue 30 Dec 2025, 10:10 am');
  });

  it('counts 16:30 UTC on 31 December as 12:30 am on 1 January in Malaysia — a new year, judged on the Malaysian clock', () => {
    const newYearsMorning = '2026-12-31T16:30:00Z';
    // Still New Year's Eve in Malaysia (8 pm): the request is in next year, so its year shows.
    expect(fmtSubmitted(newYearsMorning, new Date('2026-12-31T12:00:00Z'))).toBe('Fri 1 Jan 2027, 12:30 am');
    // A moment later in Malaysia it's 2027 too — though still 31 December in UTC — so the year is left out.
    expect(fmtSubmitted(newYearsMorning, new Date('2026-12-31T16:45:00Z'))).toBe('Fri 1 Jan, 12:30 am');
    // And the other way: 11 pm on 31 Dec in Malaysia, seen just after Malaysian midnight, is last year.
    expect(fmtSubmitted('2026-12-31T15:00:00Z', new Date('2026-12-31T16:45:00Z'))).toBe('Thu 31 Dec 2026, 11:00 pm');
  });
});
