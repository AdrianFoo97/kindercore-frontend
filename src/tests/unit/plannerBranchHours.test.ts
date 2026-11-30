import { dayFilterLabel } from '../../pages/planner/DayFilter';
import { describe, it, expect } from 'vitest';
import { branchHoursProblem } from '../../pages/branches/branchHours';
import { branchTimeProblem } from '../../pages/planner/plannerRules';
import { branchOpenOn, dayShown, mergeSpans } from '../../pages/planner/timeline';

// Planner → a branch's opening days and hours, and the day filter.

const skudai = { name: 'Skudai', openDays: [0, 1, 2, 3], openMinute: 540, closeMinute: 720 };

describe('Planner — branch opening hours', () => {
  it('refuses anything while the branch is closed — a closed day, before opening or after closing', () => {
    expect(branchTimeProblem(skudai, 0, 540, 60)).toBeNull();
    expect(branchTimeProblem(skudai, 0, 480, 60)).toBe('Skudai is open 9 AM–12 PM.');
    expect(branchTimeProblem(skudai, 0, 690, 60)).toBe('Skudai is open 9 AM–12 PM.');
    expect(branchTimeProblem(skudai, 4, 540, 60)).toBe('Skudai is closed on Friday.');
    expect(branchTimeProblem({ name: 'Skudai' }, 4, 0, 60)).toBeNull();
  });

  it('checks the opening hours form — never fixing it silently', () => {
    expect(branchHoursProblem({ openDays: [0], openMinute: 420, closeMinute: 1140 })).toBeNull();
    expect(branchHoursProblem({ openDays: [] })).toBe('Pick at least one opening day.');
    expect(branchHoursProblem({ openMinute: 600, closeMinute: 600 })).toBe('Closing time must be after opening time.');
  });

  it('greys by the branch’s own hours when set, else from its classes and staff', () => {
    expect(branchOpenOn(0, [], [], 'a', skudai)).toEqual({ start: 540, end: 720 });
    expect(branchOpenOn(4, [], [], 'a', skudai)).toBeNull();
    const cls = { daysOfWeek: [0], startMinute: 510, endMinute: 780 } as never;
    expect(branchOpenOn(0, [cls], [], 'a', null)).toEqual({ start: 510, end: 780 });
    expect(mergeSpans([{ from: 420, to: 540 }, { from: 480, to: 510 }, { from: 720, to: 900 }])).toEqual([{ from: 420, to: 540 }, { from: 720, to: 900 }]);
  });

  it('shows only the picked days — none picked shows every day', () => {
    expect(dayShown([], 3)).toBe(true);
    expect(dayShown([0, 1], 1)).toBe(true);
    expect(dayShown([0, 1], 2)).toBe(false);
  });

  it('labels the day filter plainly: All days, the days picked, or how many', () => {
    expect(dayFilterLabel([])).toBe('All days');
    expect(dayFilterLabel([0, 1])).toBe('Mon, Tue');
    expect(dayFilterLabel([0, 2, 4])).toBe('3 days');
    expect(dayFilterLabel([2])).toBe('Wed');
    expect(dayFilterLabel([0, 1, 2, 3, 4])).toBe('All days'); // every day ticked = no filter
  });
});
