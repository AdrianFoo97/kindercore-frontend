import { describe, it, expect } from 'vitest';
import {
  PREFERRED_DAYS, allClassesState, cleanPreferred, dayList, daysShort, missedPreferredDays, preferredLine, samePreferred, toggleAllClasses, toggleDay,
} from '../../pages/planner/preferredDays.js';

// A subject's preferred days per class (FB-121; BR-PLAN-78 to 89; ADR 0048): what Settings → Subjects saves, the day
// buttons and their "All classes" row, the quiet marker on a lesson off its class's days, and the words the planner
// shows. 0 = Monday … 4 = Friday. The cleaning is kept in step with the server's by the backend's preferredDays.parity test.

describe('Preferred days — what is saved', () => {
  it('saves each class’s days sorted and once each, drops classes with none and weekend days, and saves nothing as null', () => {
    expect(cleanPreferred({ n1: [3, 0, 3], n2: [], n3: [5, 6], n4: [4, 1] })).toEqual({ n1: [0, 3], n4: [1, 4] });
    expect(cleanPreferred({ n1: [] })).toBeNull();
    expect(cleanPreferred({})).toBeNull();
    expect(cleanPreferred(null)).toBeNull();
    expect(cleanPreferred(undefined)).toBeNull();
    // All five stay five: the class has a wish that's no wish, kept as chosen.
    expect(cleanPreferred({ n1: [4, 3, 2, 1, 0] })).toEqual({ n1: [0, 1, 2, 3, 4] });
    expect(PREFERRED_DAYS).toEqual([0, 1, 2, 3, 4]);
  });

  it('counts two maps as the same when they save the same — order, repeats and empty classes aside — so an unchanged form sends nothing new', () => {
    expect(samePreferred({ n1: [3, 0] }, { n1: [0, 3, 3], n2: [] })).toBe(true);
    expect(samePreferred(null, {})).toBe(true);
    expect(samePreferred(undefined, { n1: [] })).toBe(true);
    expect(samePreferred({ n1: [0] }, { n1: [0, 3] })).toBe(false);
    expect(samePreferred({ n1: [0] }, { n2: [0] })).toBe(false);
  });
});

describe('Preferred days — the day buttons', () => {
  it('turns one class’s day on, in order, and off again, leaving the other classes alone', () => {
    const on = toggleDay({ n1: [3], n2: [1] }, 'n1', 0);
    expect(on).toEqual({ n1: [0, 3], n2: [1] });
    expect(toggleDay(on, 'n1', 3)).toEqual({ n1: [0], n2: [1] });
    expect(toggleDay({}, 'n9', 4)).toEqual({ n9: [4] });
  });

  it('shows a day on “All classes” as on when every class with lessons has it, mixed when only some, off when none — classes without lessons aside', () => {
    const map = { n1: [0, 2], n2: [0], n3: [2] };
    expect(allClassesState(map, ['n1', 'n2'], 0)).toBe('on');
    expect(allClassesState(map, ['n1', 'n2'], 2)).toBe('mixed');
    expect(allClassesState(map, ['n1', 'n2'], 4)).toBe('off');
    expect(allClassesState({}, ['n1'], 0)).toBe('off');
  });

  it('gives a day on “All classes” to every class with lessons when it is off or mixed, and takes it from every one when it is on', () => {
    const lessons = ['n1', 'n2'];
    // Mixed → all on; a class without lessons (n3) isn't touched.
    const all = toggleAllClasses({ n1: [3], n2: [], n3: [1] }, lessons, 3);
    expect(all).toEqual({ n1: [3], n2: [3], n3: [1] });
    // On → all off.
    expect(toggleAllClasses(all, lessons, 3)).toEqual({ n1: [], n2: [], n3: [1] });
    // Off → all on, in day order, never twice.
    expect(toggleAllClasses({ n1: [4] }, lessons, 0)).toEqual({ n1: [0, 4], n2: [0] });
  });
});

describe('Preferred days — the marker on a lesson', () => {
  const music = { classPreferredDays: { n1: [0, 3], n2: [0, 1, 2, 3, 4], n3: [] } };

  it('names the class’s preferred days on a lesson that is off them, and nothing on one of them', () => {
    expect(missedPreferredDays(music, 'n1', 2)).toEqual([0, 3]);
    expect(missedPreferredDays(music, 'n1', 3)).toBeNull();
  });

  it('draws nothing where a class has no preference, or all five days, or the block has no class or subject', () => {
    expect(missedPreferredDays(music, 'n2', 2)).toBeNull();
    expect(missedPreferredDays(music, 'n3', 2)).toBeNull();
    // All five is any day: even a Saturday lesson is not off them.
    expect(missedPreferredDays(music, 'n2', 5)).toBeNull();
    expect(missedPreferredDays(music, 'n9', 2)).toBeNull();
    expect(missedPreferredDays(music, null, 2)).toBeNull();
    expect(missedPreferredDays(undefined, 'n1', 2)).toBeNull();
    expect(missedPreferredDays({ classPreferredDays: null }, 'n1', 2)).toBeNull();
  });
});

describe('Preferred days — the words', () => {
  it('lists days as people say them: “Monday”, “Monday and Thursday”, “Monday, Tuesday and Friday”', () => {
    expect(dayList([0])).toBe('Monday');
    expect(dayList([0, 3])).toBe('Monday and Thursday');
    expect(dayList([0, 1, 4])).toBe('Monday, Tuesday and Friday');
    expect(dayList([])).toBe('');
    expect(dayList([0, 4], ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], 'or')).toBe('Mon or Fri');
  });

  it('writes the hover card’s line with one day or several, and the Settings chip short, or Mon–Fri for all five', () => {
    expect(preferredLine('N1', 'Music', [4])).toBe('N1’s preferred day for Music: Friday');
    expect(preferredLine('N1', 'Music', [0, 3])).toBe('N1’s preferred days for Music: Monday and Thursday');
    expect(daysShort([0, 3])).toBe('Mon, Thu');
    expect(daysShort([0, 1, 2, 3, 4])).toBe('Mon–Fri');
  });
});
