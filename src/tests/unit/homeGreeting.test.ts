import { describe, it, expect } from 'vitest';
import { greetingAt } from '../../pages/teacherHome/greeting.js';

// Staff Home's greeting above the name (user, 2026-12-30; the small hours decided 2026-12-31): by the Malaysian clock
// (UTC+8), whatever time zone the phone is set to — "Good morning," from 5 am until noon, "Good afternoon," until 6 pm,
// then "Good evening," until 5 am (a late night is never "Good morning").

/** An instant given as Malaysia local time. */
const myt = (time: string) => new Date(`2026-12-31T${time}+08:00`);

describe('Staff Home — the greeting by the Malaysian clock', () => {
  it('says “Good evening,” from midnight to 4:59 — a late night is never “Good morning”', () => {
    expect(['00:00', '04:59'].map(t => greetingAt(myt(t)))).toEqual(['Good evening,', 'Good evening,']);
  });

  it('says “Good morning,” from 5:00 to 11:59, “Good afternoon,” from 12:00 to 17:59 and “Good evening,” from 18:00', () => {
    expect(['05:00', '11:59'].map(t => greetingAt(myt(t)))).toEqual(['Good morning,', 'Good morning,']);
    expect(['12:00', '17:59'].map(t => greetingAt(myt(t)))).toEqual(['Good afternoon,', 'Good afternoon,']);
    expect(['18:00', '23:59'].map(t => greetingAt(myt(t)))).toEqual(['Good evening,', 'Good evening,']);
  });

  it('goes by Malaysia’s hour, not the UTC hour or the device’s: 02:00 UTC is 10 AM there, 22:00 UTC is 6 AM the next day', () => {
    expect(greetingAt(new Date('2026-12-31T02:00:00Z'))).toBe('Good morning,'); // UTC says night
    expect(greetingAt(new Date('2026-12-31T05:30:00Z'))).toBe('Good afternoon,'); // UTC says morning; 1:30 PM in Malaysia
    expect(greetingAt(new Date('2026-12-31T10:00:00Z'))).toBe('Good evening,'); // 6 PM in Malaysia
    expect(greetingAt(new Date('2026-12-31T22:00:00Z'))).toBe('Good morning,'); // UTC says evening; 6 AM on 1 Jan in Malaysia
    expect(greetingAt(new Date('2026-12-31T19:30:00Z'))).toBe('Good evening,'); // 3:30 AM on 1 Jan in Malaysia
  });
});
