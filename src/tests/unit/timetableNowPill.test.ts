import { describe, it, expect } from 'vitest';
import { hidesUnderNowPill, nowPillTime } from '../../pages/timetable/DayCard.js';

// Timetable's now pill in the hour gutter (v4-tabs/timetable SPEC, "The now marker"): the time as the hour labels show it,
// without AM / PM, and the hour label it would overlap hides — any label nearer than 20 px to the now line (the pill's half
// height with its white ring, 13, and half a label's line, 7).

describe('Timetable — the now pill’s time', () => {
  it('shows the time as the hour labels do, without AM or PM — 10:29, 12:00 at midnight, 1:05 after noon', () => {
    expect([629, 0, 13 * 60 + 5].map(nowPillTime)).toEqual(['10:29', '12:00', '1:05']);
  });
});

describe('Timetable — the hour label beside the now pill', () => {
  it('hides an hour label nearer than 20 px to the now line, above or below it — and none on a day with no now line', () => {
    expect(hidesUnderNowPill(100, null)).toBe(false);
    expect([hidesUnderNowPill(100, 119), hidesUnderNowPill(119, 100)]).toEqual([true, true]);
    expect([hidesUnderNowPill(100, 120), hidesUnderNowPill(120, 100)]).toEqual([false, false]);
  });
});
