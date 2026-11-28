import { describe, it, expect } from 'vitest';
import { classCell, timetableRows } from '../../pages/planner/exportTimetable';
import type { ScheduleBlock } from '../../types/index';

// Planner → Export: a class's sheet is its own timetable — subjects only.

const block = (over: Partial<ScheduleBlock>): ScheduleBlock => ({ id: 'b', weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 510, durationMinutes: 60, teacherId: 'amy', subjectId: 'math', taskId: null, classroomId: 'n1', assignedTeacherIds: null, notes: null, teacher: { id: 'amy', name: 'Amy' }, subject: { id: 'math', name: 'Math' }, task: null, classroom: { id: 'n1', name: 'N1' }, ...over } as unknown as ScheduleBlock);

describe('Planner — export', () => {
  it('gives each class a timetable showing only the subject — no teacher, no class name', () => {
    const rows = timetableRows([block({}), block({ dayOfWeek: 1, subject: { id: 'art', name: 'Art' } as never })], classCell);
    expect(rows[0]).toEqual(['Time', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
    expect(rows[1]).toEqual(['8:30 AM', 'Math', 'Art', '', '', '']);
    expect(rows[2]).toEqual(['9 AM', 'Math', 'Art', '', '', '']);
    expect(rows).toHaveLength(3);
  });
});
