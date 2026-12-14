import { describe, it, expect } from 'vitest';
import { ago, blocksText, myDay, statusByText, weekHealth } from '../../pages/planner/home/plannerHome';
import type { SavedTimetable, TimetableLastAction } from '../../api/planner';
import type { Classroom, PlannerSubject, ScheduleBlock, Teacher } from '../../types/index';

// Planner home → the working copy and save times.

const amy = { id: 'amy', name: 'Amy', isActive: true, workStartMinute: 480, workEndMinute: 1020, workDays: null } as unknown as Teacher;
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

  it('says how long ago something was saved, in plain words', () => {
    const now = new Date('2026-11-27T12:00:00Z');
    expect(ago('2026-11-27T11:59:30Z', now)).toBe('just now');
    expect(ago('2026-11-27T11:45:00Z', now)).toBe('15 min ago');
    expect(ago('2026-11-26T10:00:00Z', now)).toBe('yesterday');
    expect(ago('2026-11-23T12:00:00Z', now)).toBe('4 days ago');
  });
});

describe('Planner home — who changed a timetable’s status (BR-PLAN-59; UI-CONVENTIONS §5)', () => {
  const NOW = new Date('2026-12-20T04:00:00Z'); // noon, 20 December 2026 in Malaysia
  const did = (kind: TimetableLastAction['kind'], at: string, byName = 'Aisyah'): TimetableLastAction => ({ kind, byName, at });
  const tt = (status: SavedTimetable['status'], lastAction: TimetableLastAction | null, publishedAt: string | null = null) => ({ status, lastAction, publishedAt });

  it('writes a day as Malaysia’s, short — the year only when it isn’t this Malaysian year', () => {
    // 00:30 on 14 December in Malaysia is still the 13th in UTC (AC-PLAN-70).
    expect(myDay('2026-12-13T16:30:00Z', NOW)).toBe('14 Dec');
    expect(myDay('2025-11-30T02:00:00Z', NOW)).toBe('30 Nov 2025');
    // 2026-12-31T16:30Z is already 1 January 2027 in Malaysia: a new year there, so it gets one…
    expect(myDay('2026-12-31T16:30:00Z', NOW)).toBe('1 Jan 2027');
    // …and on that Malaysian New Year's morning, "this year" is 2027 already.
    expect(myDay('2026-12-31T16:30:00Z', new Date('2026-12-31T16:45:00Z'))).toBe('1 Jan');
    expect(myDay('2026-12-31T15:59:00Z', new Date('2026-12-31T16:45:00Z'))).toBe('31 Dec 2026');
  });

  it('says who published, scheduled, unpublished or cancelled — one line per status (AC-PLAN-70, 71)', () => {
    expect(statusByText(tt('published', did('PUBLISHED', '2026-12-13T16:30:00Z'), '2026-12-13T16:30:00Z'), NOW)).toBe('Published by Aisyah on 14 Dec');
    expect(statusByText(tt('scheduled', did('SCHEDULED', '2026-12-14T02:00:00Z')), NOW)).toBe('Scheduled by Aisyah');
    expect(statusByText(tt('past', did('PUBLISHED', '2025-11-30T02:00:00Z'), '2025-11-30T02:00:00Z'), NOW)).toBe('Was published by Aisyah on 30 Nov 2025');
    expect(statusByText(tt('draft', did('UNPUBLISHED', '2026-12-20T01:00:00Z', 'Ben')), NOW)).toBe('Unpublished by Ben on 20 Dec');
    expect(statusByText(tt('draft', did('UNSCHEDULED', '2026-12-20T01:00:00Z', 'Ben')), NOW)).toBe('Schedule cancelled by Ben on 20 Dec');
  });

  it('names the scheduler as the publisher of a timetable that went live by itself, dated the day it went live (AC-PLAN-71)', () => {
    const live = tt('published', did('SCHEDULED', '2026-12-14T02:00:00Z'), '2026-12-31T16:00:00Z');
    expect(statusByText(live, new Date('2027-01-02T04:00:00Z'))).toBe('Published by Aisyah on 1 Jan');
    expect(statusByText(tt('past', did('SCHEDULED', '2026-12-14T02:00:00Z'), '2026-12-31T16:00:00Z'), new Date('2027-03-01T04:00:00Z'))).toBe('Was published by Aisyah on 1 Jan');
  });

  it('shows no name when nothing was recorded, or when the recorded action doesn’t fit the status (AC-PLAN-71, 72)', () => {
    for (const s of ['draft', 'scheduled', 'published', 'past'] as const) {
      expect(statusByText(tt(s, null, '2026-12-01T00:00:00Z'), NOW), s).toBeNull();
      expect(statusByText({ status: s, publishedAt: null }, NOW), s).toBeNull();
    }
    const mismatched: [SavedTimetable['status'], TimetableLastAction['kind']][] = [
      ['published', 'UNPUBLISHED'], ['published', 'UNSCHEDULED'], ['past', 'UNPUBLISHED'], ['past', 'UNSCHEDULED'],
      ['scheduled', 'PUBLISHED'], ['scheduled', 'UNPUBLISHED'], ['scheduled', 'UNSCHEDULED'], ['draft', 'PUBLISHED'], ['draft', 'SCHEDULED'],
    ];
    for (const [status, kind] of mismatched) expect(statusByText(tt(status, did(kind, '2026-12-14T02:00:00Z'), '2026-12-14T02:00:00Z'), NOW), `${status} ${kind}`).toBeNull();
    expect(statusByText(tt('published', did('PUBLISHED', '2026-12-14T02:00:00Z', ''), '2026-12-14T02:00:00Z'), NOW)).toBeNull();
    expect(statusByText(tt('published', { kind: 'SOMETHING' as never, byName: 'Aisyah', at: '2026-12-14T02:00:00Z' }, '2026-12-14T02:00:00Z'), NOW)).toBeNull();
  });

  it('counts blocks in plain words — “1 block”, “0 blocks”, “112 blocks”', () => {
    expect([blocksText(1), blocksText(0), blocksText(112)]).toEqual(['1 block', '0 blocks', '112 blocks']);
  });
});
