import { describe, it, expect } from 'vitest';
import { DEFAULT_LUNCH_MINUTES, LUNCH_SETTING, defaultLunch, lunchOf, lunchProblem } from '../../utils/lunchBreak';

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
});
