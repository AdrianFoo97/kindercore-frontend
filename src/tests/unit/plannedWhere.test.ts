import { describe, it, expect } from 'vitest';
import { deleteHint, deletePlaces, leftOutNotice, placeLabel } from '../../pages/planner/plannedWhere.js';
import type { PlannedPlace } from '../../api/planner.js';

// Planner → deleting a task that is planned somewhere: how the refusal lists where (operations-planner.md BR-PLAN-34,
// AC-PLAN-29), and the notice when opening a timetable leaves a deleted task out (BR-PLAN-35, AC-PLAN-39).

const A = 'branch-a';
const B = 'branch-b';
const place = (over: Partial<PlannedPlace>): PlannedPlace => ({
  branchId: A, branchName: 'Bukit Indah', kind: 'working', timetableId: null, timetableName: null, publishAt: null, savedAt: null, count: 1, ...over,
});

describe('Deleting a task — where it’s planned, as the dialog says it', () => {
  it('names each place: the working copy, a published, scheduled (with its day) or draft timetable by name', () => {
    expect(placeLabel(place({}))).toBe('Working copy');
    expect(placeLabel(place({ kind: 'published', timetableName: 'Term 1' }))).toBe('Published “Term 1”');
    expect(placeLabel(place({ kind: 'scheduled', timetableName: 'Term 2', publishAt: '2027-01-01T04:00:00.000Z' }))).toBe('Scheduled “Term 2” · 1 Jan');
    expect(placeLabel(place({ kind: 'scheduled', timetableName: 'Term 2' }))).toBe('Scheduled “Term 2”');
    expect(placeLabel(place({ kind: 'draft', timetableName: 'Term 2 v2' }))).toBe('Draft “Term 2 v2”');
  });

  it('lists the branch on screen first, then the others A–Z; within a branch published, scheduled (soonest first), working copy, drafts (newest first) — grouped by branch, with counts (AC-PLAN-29)', () => {
    const places = [
      place({ branchId: B, branchName: 'Skudai', kind: 'draft', timetableName: 'Term 2', count: 1 }),
      place({ branchId: 'branch-c', branchName: 'Austin', kind: 'working', count: 4 }),
      place({ kind: 'working', count: 2 }),
      place({ kind: 'draft', timetableName: 'Old', savedAt: '2026-10-01T00:00:00Z' }),
      place({ kind: 'draft', timetableName: 'New', savedAt: '2026-11-20T00:00:00Z' }),
      place({ kind: 'scheduled', timetableName: 'Term 3', publishAt: '2027-06-01T04:00:00Z' }),
      place({ kind: 'scheduled', timetableName: 'Term 2', publishAt: '2027-01-01T04:00:00Z' }),
      place({ kind: 'published', timetableName: 'Term 1', count: 3 }),
    ];
    expect(deletePlaces(places, B).map(p => [p.group, p.count])).toEqual([
      ['Skudai', 1], ['Austin', 4], ['Bukit Indah', 3], ['Bukit Indah', 1], ['Bukit Indah', 1], ['Bukit Indah', 2], ['Bukit Indah', 1], ['Bukit Indah', 1],
    ]);
    expect(deletePlaces(places, A).map(p => `${p.group}: ${p.label}`)).toEqual([
      'Bukit Indah: Published “Term 1”',
      'Bukit Indah: Scheduled “Term 2” · 1 Jan',
      'Bukit Indah: Scheduled “Term 3” · 1 Jun',
      'Bukit Indah: Working copy',
      'Bukit Indah: Draft “New”',
      'Bukit Indah: Draft “Old”',
      'Austin: Working copy',
      'Skudai: Draft “Term 2”',
    ]);
  });

  it('says to take its blocks off first — and adds that published and scheduled ones change only when published again, only when one is listed', () => {
    expect(deleteHint([place({}), place({ kind: 'draft' })])).toBe('Take its blocks off each of these first.');
    expect(deleteHint([place({ kind: 'published' })])).toBe('Take its blocks off each of these first. Published and scheduled ones change only when you publish or schedule them again.');
    expect(deleteHint([place({ kind: 'scheduled' })])).toContain('Published and scheduled ones change only when you publish or schedule them again.');
  });
});

describe('Opening a timetable that held a deleted task', () => {
  it('says what was left out by name and count — “Left out: Lunch duty (2), deleted.” — and nothing when nothing was (AC-PLAN-39)', () => {
    expect(leftOutNotice([{ name: 'Lunch duty', count: 2 }])).toBe('Left out: Lunch duty (2), deleted.');
    expect(leftOutNotice([{ name: 'Lunch duty', count: 2 }, { name: 'A deleted task', count: 1 }])).toBe('Left out: Lunch duty (2), A deleted task (1), deleted.');
    expect(leftOutNotice([])).toBeNull();
    expect(leftOutNotice(undefined)).toBeNull(); // an older server that doesn't say
  });
});
