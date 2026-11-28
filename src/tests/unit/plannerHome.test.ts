import { describe, it, expect } from 'vitest';
import { ago, setupIssues, weekHealth } from '../../pages/planner/home/plannerHome';
import type { Classroom, PlannerSubject, ScheduleBlock, Teacher } from '../../types/index';

// Planner home → what needs attention.

const amy = { id: 'amy', name: 'Amy', isActive: true, workStartMinute: 480, workEndMinute: 1020, workDays: null } as unknown as Teacher;
const ben = { ...amy, id: 'ben', name: 'Ben', workStartMinute: null, workEndMinute: null } as unknown as Teacher;
const n1 = { id: 'n1', name: 'N1', startMinute: 480, endMinute: 720, daysOfWeek: null, isActive: true } as Classroom;
const n2 = { id: 'n2', name: 'N2', startMinute: null, endMinute: null, daysOfWeek: null, isActive: true } as Classroom;
const math = { id: 'math', name: 'Math', classLessons: { n1: 3 } } as unknown as PlannerSubject;
const block = (id: string, over: Partial<ScheduleBlock> = {}): ScheduleBlock => ({ id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 480, durationMinutes: 60, teacherId: 'amy', subjectId: 'math', taskId: null, classroomId: 'n1', assignedTeacherIds: null, notes: null, teacher: null, subject: null, task: null, classroom: null, ...over });

describe('Planner home — what needs attention', () => {
  it('sums up the working copy: lessons, unfinished ones, double-bookings and classes still short', () => {
    const week = [block('a'), block('b', { startMinute: 480, classroomId: 'n2', subjectId: null }), block('c', { dayOfWeek: 1, teacherId: null })];
    expect(weekHealth(week, week, [amy], [n1, n2], [math])).toEqual({
      lessons: 3, incomplete: 2, clashes: 2, short: [{ className: 'N1', missing: 1 }],
    });
  });

  it('lists the setup that stops planning — with where to fix it — and nothing when all is set', () => {
    const issues = setupIssues([amy, ben], [n1, n2], [math]);
    expect(issues.map(i => [i.key, i.names])).toEqual([
      ['teacher-hours', ['Ben']], ['class-hours', ['N2']], ['class-subjects', ['N2']],
    ]);
    expect(setupIssues([amy], [n1], [math])).toEqual([]);
  });

  it('says how long ago something was saved, in plain words', () => {
    const now = new Date('2026-11-27T12:00:00Z');
    expect(ago('2026-11-27T11:59:30Z', now)).toBe('just now');
    expect(ago('2026-11-27T11:45:00Z', now)).toBe('15 min ago');
    expect(ago('2026-11-26T10:00:00Z', now)).toBe('yesterday');
    expect(ago('2026-11-23T12:00:00Z', now)).toBe('4 days ago');
  });
});
