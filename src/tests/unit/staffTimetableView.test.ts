import { describe, it, expect } from 'vitest';
import { blocksOn, openingDay, teacherLine, timeRange } from '../../pages/timetable/timetableView';

// Staff app → Timetable: the day it opens on and what each row says.

describe('Staff timetable — the day view', () => {
  it('opens on today, or Monday at the weekend', () => {
    expect(openingDay(new Date('2026-11-25T09:00:00'))).toBe(2); // a Wednesday
    expect(openingDay(new Date('2026-11-28T09:00:00'))).toBe(0); // Saturday → Monday
    expect(openingDay(new Date('2026-11-29T09:00:00'))).toBe(0); // Sunday → Monday
  });

  it('lists one day’s blocks earliest first, with their times', () => {
    const blocks = [{ dayOfWeek: 1, startMinute: 600 }, { dayOfWeek: 0, startMinute: 540 }, { dayOfWeek: 1, startMinute: 510 }];
    expect(blocksOn(blocks, 1)).toEqual([{ dayOfWeek: 1, startMinute: 510 }, { dayOfWeek: 1, startMinute: 600 }]);
    expect(timeRange(540, 90)).toBe('9 AM–10:30 AM');
  });

  it('never leaves a class lesson’s teacher blank — an unnamed one says so', () => {
    expect(teacherLine(['Amy', 'Ben'])).toBe('Amy, Ben');
    expect(teacherLine([])).toBe('Teacher to be confirmed');
  });
});
