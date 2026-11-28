import { describe, it, expect } from 'vitest';
import { taskTimeFor } from '../../pages/planner/taskTime';
import type { ScheduleBlock } from '../../types/index';

// Planner → a teacher's time on one task: each day and the whole week.

const block = (day: number, minutes: number, teacherId = 'amy', taskId = 'training') => ({ id: `${day}-${minutes}-${teacherId}-${taskId}`, dayOfWeek: day, startMinute: 600, durationMinutes: minutes, teacherId, assignedTeacherIds: null, taskId }) as unknown as ScheduleBlock;

describe('Planner — time on a task', () => {
  it('adds up a teacher’s time on one task, day by day and for the week', () => {
    const week = [block(0, 60), block(0, 60), block(3, 60), block(0, 30, 'ben'), block(1, 30, 'amy', 'lunch')];
    expect(taskTimeFor('amy', 'training', week)).toEqual({ days: [{ day: 0, minutes: 120 }, { day: 3, minutes: 60 }], weekMinutes: 180 });
  });
});
