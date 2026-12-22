import { describe, it, expect } from 'vitest';
import { DEFAULT_LUNCH_MINUTES, LUNCH_SETTING, defaultLunch, hoursLabel, lunchOf, lunchProblem } from '../../utils/lunchBreak';

// Lunch break: the default from Settings, or a teacher's own.

describe('Lunch break', () => {
  it('uses the teacher’s own lunch break when set, otherwise the default from Settings (1 hour when not set)', () => {
    expect(defaultLunch(undefined)).toBe(DEFAULT_LUNCH_MINUTES);
    expect(defaultLunch({ [LUNCH_SETTING]: 45 })).toBe(45);
    expect(defaultLunch({ [LUNCH_SETTING]: '30' })).toBe(30);
    expect(lunchOf({ lunchBreakMinutes: null }, 45)).toBe(45);
    expect(lunchOf({ lunchBreakMinutes: 0 }, 45)).toBe(0);
  });

  it('says what’s wrong with a typed length instead of changing it', () => {
    expect(lunchProblem('60')).toBeNull();
    expect(lunchProblem('')).toBe('Enter the lunch break in minutes.');
    expect(lunchProblem('12.5')).toBe('Use a whole number of minutes.');
    expect(lunchProblem('300')).toBe('At most 240 minutes.');
  });

  it('writes a time to plan as hours and minutes — “7 h 30 min”, “8 h”, “45 min” — and never less than “0 h”', () => {
    expect(hoursLabel(450)).toBe('7 h 30 min');
    expect(hoursLabel(480)).toBe('8 h');
    expect(hoursLabel(45)).toBe('45 min');
    expect(hoursLabel(0)).toBe('0 h');
    expect(hoursLabel(-30)).toBe('0 h'); // a lunch longer than the day
  });
});
