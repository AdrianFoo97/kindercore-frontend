import { describe, it, expect } from 'vitest';
import { matchesStaff, noBranchLine, personLine, saveNotice, staffAtBranch } from '../../pages/planner/staffToPlan.js';

// The Planner's Staff to plan pop-up, its pure parts (operations-planner.md BR-PLAN-64, 69, 76, 107 to 110; AC-PLAN-83, 95,
// 132 to 136, 139; ADR 0041; FB-127): the branch being planned, the search, each person's grey line, staff with no branch,
// and the quiet line beside Save. Pure — no server.

const A = { name: 'Aina', positionName: 'Assistant EI', branches: ['Bukit Indah', 'Skudai'], branchIds: ['x', 'y'] };
const B = { name: 'Badrul', positionName: null, branches: ['Skudai'], branchIds: ['y'] };
const C = { name: 'Chong', positionName: 'Cook', branches: ['Bukit Indah'], branchIds: ['x'] };
const F = { name: 'Farah', positionName: 'Admin', branches: [], branchIds: [] };
const T = { name: 'Tan', positionName: 'Teacher', branches: ['Bukit Indah', 'Skudai', 'Tebrau'], branchIds: ['x', 'y', 'z'] };

describe('Staff to plan — only the branch being planned (FB-127)', () => {
  it('lists only the staff at the editor’s branch, by its id — someone at two branches from both (AC-PLAN-132, 134)', () => {
    const names = (branchId: string | null) => staffAtBranch([A, B, C, F, T], branchId).here.map(p => p.name);
    expect(names('x')).toEqual(['Aina', 'Chong', 'Tan']);
    expect(names('y')).toEqual(['Aina', 'Badrul', 'Tan']);
    expect(names('gone')).toEqual([]);
  });

  it('keeps staff with no branch apart from every branch’s list, a one-branch school too, and lists everyone with no branch chosen yet (AC-PLAN-136, 139)', () => {
    expect(staffAtBranch([A, B, C, F], 'x').noBranch.map(p => p.name)).toEqual(['Farah']);
    expect(staffAtBranch([C, F], 'x')).toEqual({ here: [C], noBranch: [F] });
    expect(staffAtBranch([A, F], null)).toEqual({ here: [A, F], noBranch: [] });
  });

  it('names staff with no branch, and counts four or more (AC-PLAN-136)', () => {
    expect(noBranchLine([])).toBeNull();
    expect(noBranchLine(['Mei'])).toBe('Mei has no branch, so they aren’t listed. HR sets it on their staff record.');
    expect(noBranchLine(['Mei', 'Ali'])).toBe('Mei and Ali have no branch, so they aren’t listed. HR sets it on their staff record.');
    expect(noBranchLine(['Mei', 'Ali', 'Siti'])).toBe('Mei, Ali and Siti have no branch, so they aren’t listed. HR sets it on their staff record.');
    expect(noBranchLine(['Mei', 'Ali', 'Siti', 'Raj'])).toBe('4 staff have no branch, so they aren’t listed. HR sets it on their staff record.');
  });
});

describe('Staff to plan — search', () => {
  it('finds people by name or position, ignoring case and spaces around the words — never by branch, as the list is one branch’s (AC-PLAN-133)', () => {
    const find = (q: string) => [A, B, C, F].filter(p => matchesStaff(p, q)).map(p => p.name);
    expect(find('cook')).toEqual(['Chong']);
    expect(find('  COOK ')).toEqual(['Chong']);
    expect(find('aina')).toEqual(['Aina']);
    expect(find('EI')).toEqual(['Aina']);
    expect(find('skudai')).toEqual([]);
    expect(find('bukit')).toEqual([]);
  });

  it('matches everyone with an empty search, and nobody for words that are nowhere — a missing position never matches “null”', () => {
    expect([A, B, C, F].every(p => matchesStaff(p, ''))).toBe(true);
    expect([A, B, C, F].every(p => matchesStaff(p, '   '))).toBe(true);
    expect([A, B, C, F].filter(p => matchesStaff(p, 'zzz'))).toEqual([]);
    expect([A, B, C, F].filter(p => matchesStaff(p, 'null'))).toEqual([]);
  });
});

describe('Staff to plan — each person’s line', () => {
  it('reads the position, and for someone at more than one branch their branches and that the tick applies at each (AC-PLAN-134)', () => {
    expect(personLine(A, true, null)).toBe('Assistant EI · Bukit Indah, Skudai · applies at both');
    expect(personLine(T, true, null)).toBe('Teacher · Bukit Indah, Skudai, Tebrau · applies at all 3');
    expect(personLine(B, true, null)).toBe('No position');
    expect(personLine(C, true, null)).toBe('Cook');
    expect(personLine(A, true, 'Last day 31 Dec')).toBe('Assistant EI · Bukit Indah, Skudai · applies at both · Last day 31 Dec');
  });

  it('leaves out branches altogether with a single branch', () => {
    expect(personLine(A, false, null)).toBe('Assistant EI');
    expect(personLine(F, false, null)).toBe('Admin');
    expect(personLine(B, false, 'Last day today')).toBe('No position · Last day today');
    expect(personLine({ positionName: '', branches: [] }, false, null)).toBe('No position');
  });
});

describe('Staff to plan — the line beside Save', () => {
  const people = [
    { id: 'kamal', name: 'Kamal', planned: true }, { id: 'siti', name: 'Siti', planned: true }, { id: 'mei', name: 'Mei', planned: true },
    { id: 'ravi', name: 'Ravi', planned: true }, { id: 'zara', name: 'Zara', planned: false },
  ];
  const off = (...ids: string[]) => ids.map(teacherId => ({ teacherId, planned: false }));
  const on = (...ids: string[]) => ids.map(teacherId => ({ teacherId, planned: true }));

  it('says nothing with nothing changed', () => {
    expect(saveNotice([], people, [{ teacherId: 'kamal' }])).toBeNull();
  });

  it('counts the blocks in this timetable on people being switched off — as main teacher or added to a task, a block with two of them once (AC-PLAN-83)', () => {
    const blocks = [
      { teacherId: 'kamal' }, { teacherId: 'kamal' }, { teacherId: 'ravi', assignedTeacherIds: ['kamal'] },
      { teacherId: 'siti' }, { teacherId: null, assignedTeacherIds: null }, { teacherId: 'kamal', assignedTeacherIds: ['siti'] },
    ];
    expect(saveNotice(off('kamal'), people, blocks)).toBe('4 blocks on Kamal in this timetable will need another teacher.');
    expect(saveNotice(off('siti'), people, blocks)).toBe('2 blocks on Siti in this timetable will need another teacher.');
    expect(saveNotice(off('kamal', 'siti'), people, blocks)).toBe('5 blocks on Kamal and Siti in this timetable will need other teachers.');
    expect(saveNotice(off('ravi'), people, [{ teacherId: 'ravi' }])).toBe('1 block on Ravi in this timetable will need another teacher.');
  });

  it('names only the people switched off who have blocks, in the order changed — four or more become “N staff”', () => {
    const blocks = [{ teacherId: 'kamal' }, { teacherId: 'siti' }, { teacherId: 'mei' }, { teacherId: 'ravi' }];
    expect(saveNotice([...off('mei', 'kamal'), ...on('zara')], people, blocks)).toBe('2 blocks on Mei and Kamal in this timetable will need other teachers.');
    expect(saveNotice(off('kamal', 'siti', 'mei'), people, blocks)).toBe('3 blocks on Kamal, Siti and Mei in this timetable will need other teachers.');
    expect(saveNotice(off('kamal', 'siti', 'mei', 'ravi'), people, blocks)).toBe('4 blocks on 4 staff in this timetable will need other teachers.');
  });

  it('with no blocks on them, says who won’t be planned and who will — or that nobody will be (AC-PLAN-83)', () => {
    expect(saveNotice(off('kamal'), people, [])).toBe('Kamal won’t be planned.');
    expect(saveNotice(on('zara'), people, [])).toBe('Zara will be planned.');
    expect(saveNotice([...off('kamal', 'siti'), ...on('zara')], people, [])).toBe('Kamal and Siti won’t be planned; Zara will.');
    expect(saveNotice(off('kamal', 'siti', 'mei', 'ravi'), people, [{ teacherId: 'zara' }])).toBe('Nobody will be planned — only placeholders.');
    expect(saveNotice(off('kamal', 'siti', 'mei'), people, [])).toBe('Kamal, Siti and Mei won’t be planned.');
    const many = [...people, { id: 'tan', name: 'Tan', planned: false }];
    expect(saveNotice(on('zara', 'tan'), many, [])).toBe('Zara and Tan will be planned.');
  });

  it('ignores blocks on people being switched on, and on someone already off who isn’t being changed', () => {
    expect(saveNotice(on('zara'), people, [{ teacherId: 'zara' }])).toBe('Zara will be planned.');
    expect(saveNotice(off('kamal'), people, [{ teacherId: 'zara' }])).toBe('Kamal won’t be planned.');
  });
});
