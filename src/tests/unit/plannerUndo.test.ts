import { describe, it, expect } from 'vitest';
import { changesBetween, renamed, type Snapshot } from '../../pages/planner/undoHistory';

// Planner → undo puts back only what the last change touched.

const data = (day: number, start: number, teacherId: string | null = 'amy') => ({
  dayOfWeek: day, startMinute: start, durationMinutes: 60, teacherId, subjectId: 'math', taskId: null, classroomId: 'n1', assignedTeacherIds: null, notes: null,
});
const week: Snapshot = [{ id: 'a', data: data(0, 480) }, { id: 'b', data: data(1, 540) }, { id: 'c', data: data(2, 600) }];

describe('Planner — undo one change at a time', () => {
  it('undoing a move changes only that block — the rest of the week is left alone', () => {
    const moved: Snapshot = [week[0], { id: 'b', data: data(3, 540) }, week[2]];
    const undo = changesBetween(moved, week);
    expect(undo).toEqual({ deletes: [], updates: [{ id: 'b', data: data(1, 540) }], creates: [], createdFor: [] });
  });

  it('undoing an add removes just that block; undoing a delete brings just that block back', () => {
    const added: Snapshot = [...week, { id: 'd', data: data(4, 480) }];
    expect(changesBetween(added, week)).toMatchObject({ deletes: ['d'], updates: [], creates: [] });
    const deleted: Snapshot = [week[0], week[2]];
    expect(changesBetween(deleted, week)).toMatchObject({ deletes: [], updates: [], creates: [data(1, 540)], createdFor: ['b'] });
  });

  it('relabels a block that came back with a new id, so redo can still find it', () => {
    expect(renamed(week, new Map([['b', 'z']])).map(b => b.id)).toEqual(['a', 'c', 'z']);
  });
});
