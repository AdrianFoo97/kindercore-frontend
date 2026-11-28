import { describe, it, expect } from 'vitest';
import { hoursText, timeLeftByDay } from '../../pages/planner/teacherTime';
import type { ScheduleBlock, Teacher } from '../../types/index';

// Planner → a teacher's time left each day.

const amy = { id: 'amy', name: 'Amy', workStartMinute: 8 * 60, workEndMinute: 12 * 60, workDays: null } as unknown as Teacher;
const block = (day: number, minutes: number, teacherId = 'amy') =>
  ({ id: `${day}-${minutes}-${teacherId}`, dayOfWeek: day, startMinute: 480, durationMinutes: minutes, teacherId, teacherIds: [teacherId] }) as unknown as ScheduleBlock;

describe('Planner — time left each day', () => {
  it('takes each day’s lessons off that day’s working hours only', () => {
    const left = timeLeftByDay(amy, [block(0, 60), block(2, 90), block(0, 30, 'ben')])!;
    expect(left.map(d => d.leftMinutes)).toEqual([180, 240, 150, 240, 240]);
    expect(hoursText(left[0].leftMinutes)).toBe('3h');
    expect(hoursText(left[2].leftMinutes)).toBe('2.5h');
  });

  it('takes their lunch break off each day before counting what’s left', () => {
    const left = timeLeftByDay({ ...amy, lunchBreakMinutes: 60 } as Teacher, [block(0, 60)])!;
    expect(left[0]).toMatchObject({ workMinutes: 180, leftMinutes: 120 });
    expect(left[1]).toMatchObject({ workMinutes: 180, leftMinutes: 180 });
  });

  it('lists only the days they work, and nothing when no working hours are set', () => {
    expect(timeLeftByDay({ ...amy, workDays: [0, 3] } as Teacher, [])!.map(d => d.day)).toEqual([0, 3]);
    expect(timeLeftByDay({ ...amy, workStartMinute: null } as unknown as Teacher, [])).toBeNull();
  });
});
