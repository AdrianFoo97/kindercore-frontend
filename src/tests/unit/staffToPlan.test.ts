import { describe, it, expect } from 'vitest';
import { matchesStaff, personLine, saveNotice } from '../../pages/planner/staffToPlan.js';

// The Planner's Staff to plan pop-up, its pure parts (operations-planner.md BR-PLAN-64, 69, 76; AC-PLAN-83, 95; ADR 0041): the
// search, each person's grey line, and the quiet line beside Save. Pure — no server.

const A = { name: 'Aina', positionName: 'Assistant EI', branches: ['Bukit Indah', 'Skudai'] };
const B = { name: 'Badrul', positionName: null, branches: ['Skudai'] };
const C = { name: 'Chong', positionName: 'Cook', branches: ['Bukit Indah'] };
const F = { name: 'Farah', positionName: 'Admin', branches: [] };

describe('Staff to plan — search', () => {
  it('finds people by name, position or any branch, ignoring case and spaces around the words (AC-PLAN-95)', () => {
    const find = (q: string) => [A, B, C, F].filter(p => matchesStaff(p, q)).map(p => p.name);
    expect(find('cook')).toEqual(['Chong']);
    expect(find('  COOK ')).toEqual(['Chong']);
    expect(find('aina')).toEqual(['Aina']);
    expect(find('skudai')).toEqual(['Aina', 'Badrul']);
    expect(find('bukit')).toEqual(['Aina', 'Chong']);
    expect(find('EI')).toEqual(['Aina']);
  });

  it('matches everyone with an empty search, and nobody for words that are nowhere — a missing position never matches “null”', () => {
    expect([A, B, C, F].every(p => matchesStaff(p, ''))).toBe(true);
    expect([A, B, C, F].every(p => matchesStaff(p, '   '))).toBe(true);
    expect([A, B, C, F].filter(p => matchesStaff(p, 'zzz'))).toEqual([]);
    expect([A, B, C, F].filter(p => matchesStaff(p, 'null'))).toEqual([]);
  });
});

describe('Staff to plan — each person’s line', () => {
  it('reads position · branches · last day, with “No position” and “No branch” — branches only when the school has more than one (AC-PLAN-95)', () => {
    expect(personLine(A, true, null)).toBe('Assistant EI · Bukit Indah, Skudai');
    expect(personLine(B, true, null)).toBe('No position · Skudai');
    expect(personLine(C, true, null)).toBe('Cook · Bukit Indah');
    expect(personLine(F, true, null)).toBe('Admin · No branch');
    expect(personLine(A, true, 'Last day 31 Dec')).toBe('Assistant EI · Bukit Indah, Skudai · Last day 31 Dec');
  });

  it('leaves out branches altogether with a single branch — no names and no “No branch”', () => {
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
