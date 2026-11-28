import { describe, it, expect } from 'vitest';
import { bulkChanges, durationChanges, menuFor, withCount } from '../../pages/planner/bulkActions';
import type { ScheduleBlock } from '../../types/index';

// Planner → one action on several selected blocks at once.

const block = (id: string, over: Partial<ScheduleBlock> = {}): ScheduleBlock => ({ id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 480, durationMinutes: 30, teacherId: null, subjectId: null, taskId: null, classroomId: 'n1', assignedTeacherIds: null, notes: null, teacher: null, subject: null, task: null, classroom: null, ...over });
const a = block('a', { teacherId: 'amy', subjectId: 'math', durationMinutes: 60 });
const b = block('b', { teacherId: 'ben', isLocked: true });
const c = block('c');

describe('Planner — acting on several blocks at once', () => {
  it('keeps the menu the same but switches items on or off for the selection, with the count in the label', () => {
    expect(menuFor([a, b, c])).toMatchObject({ count: 3, allLocked: false, anyTeacher: true, anySubject: true });
    expect(menuFor([a, b, c]).durationTargets.map(x => x.id)).toEqual(['b', 'c']); // a has a subject → its set length
    expect(menuFor([b]).allLocked).toBe(true);
    expect(menuFor([c])).toMatchObject({ anyTeacher: false, anySubject: false });
    expect(withCount('Delete', 3)).toBe('Delete 3 blocks');
    expect(withCount('Delete', 1)).toBe('Delete');
  });

  it('works out one set of changes for the whole selection — only the blocks that actually change', () => {
    expect(bulkChanges([a, b, c], 'lock').updates.map(u => u.id)).toEqual(['a', 'c']); // b is already locked
    expect(bulkChanges([a, b], 'removeTeacher').updates.map(u => [u.id, u.data.teacherId])).toEqual([['a', null], ['b', null]]);
    expect(bulkChanges([a, b, c], 'removeSubject').updates.map(u => u.id)).toEqual(['a']);
    expect(bulkChanges([a, b], 'delete')).toEqual({ deletes: ['a', 'b'], updates: [], creates: [] });
    expect(durationChanges([b, c], 60).updates.map(u => [u.id, u.data.durationMinutes])).toEqual([['b', 60], ['c', 60]]);
  });
});
