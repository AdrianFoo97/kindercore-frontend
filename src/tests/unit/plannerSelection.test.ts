import { describe, it, expect } from 'vitest';
import { blocksInColumn, blocksInRange, blocksInRows, blocksLike, type ShownRow } from '../../pages/planner/selection';
import { draftLimitProblem, firstOfNextYear, publishDateProblem } from '../../pages/planner/publishing';
import { PLACEHOLDER_COLORS, freeColor } from '../../pages/planner/placeholderColor';
import type { ScheduleBlock } from '../../types/index';

// Planner → selecting many blocks, publishing dates, the draft limit, placeholder colours.

const block = (id: string, day: number, start: number) => ({ id, dayOfWeek: day, startMinute: start, durationMinutes: 60 }) as ScheduleBlock;
const rows: ShownRow[] = [{ day: 0, laneId: 'n1' }, { day: 0, laneId: 'n2' }, { day: 1, laneId: 'n1' }];
const byRow = new Map<string, ScheduleBlock[]>([
  ['0|n1', [block('a', 0, 480), block('b', 0, 540), block('c', 0, 600)]],
  ['0|n2', [block('d', 0, 480), block('e', 0, 600)]],
  ['1|n1', [block('f', 1, 540)]],
]);

describe('Planner — selecting many, publishing, drafts, placeholder colours', () => {
  it('selects a whole row, a whole column, or the rectangle between two blocks', () => {
    expect(blocksInRows([rows[0]], byRow)).toEqual(['a', 'b', 'c']);
    expect(blocksInColumn(rows, byRow, 540, 600).sort()).toEqual(['b', 'f']);
    // From a (Mon N1, 8 AM) to e (Mon N2, 10 AM): both rows, 8–11 AM.
    expect(blocksInRange(rows, byRow, { block: block('a', 0, 480), row: rows[0] }, { block: block('e', 0, 600), row: rows[1] }).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('double-click picks every block of the same subject with the same teacher', () => {
    const lesson = (id: string, subjectId: string, teacherId: string) => ({ id, subjectId, teacherId, taskId: null, assignedTeacherIds: null }) as unknown as ScheduleBlock;
    const week = [lesson('a', 'chinese', 'sue'), lesson('b', 'chinese', 'sue'), lesson('c', 'chinese', 'tom'), lesson('d', 'math', 'sue')];
    expect(blocksLike(week[0], week)).toEqual(['a', 'b']);
  });

  it('schedules publishing for a day after today, defaulting to 1 January next year', () => {
    const now = new Date(2026, 10, 27, 12);
    expect(firstOfNextYear(now)).toBe('2027-01-01');
    expect(publishDateProblem('2027-01-01', now)).toBeNull();
    expect(publishDateProblem('2026-11-27', now)).toBe('Pick a day after today — or choose Now.');
  });

  it('allows at most 10 drafts per branch, and gives a placeholder a colour no one else has', () => {
    expect(draftLimitProblem(9)).toBeNull();
    expect(draftLimitProblem(10)).toBe('This branch already has 10 drafts — delete one to start another.');
    expect(freeColor([])).toBe(PLACEHOLDER_COLORS[0]);
    expect(freeColor([PLACEHOLDER_COLORS[0]])).toBe(PLACEHOLDER_COLORS[1]);
    expect(PLACEHOLDER_COLORS).not.toContain(freeColor(PLACEHOLDER_COLORS));
  });
});
