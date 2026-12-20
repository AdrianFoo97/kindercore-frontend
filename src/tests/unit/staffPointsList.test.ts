import { describe, it, expect } from 'vitest';
import { isDescending, matchesStaff, nextSort, parseSort, sortParam, sortStaff, type Sort } from '../../pages/hr/points/staffPointsList.js';
import type { StaffPointsRow } from '../../api/points.js';

// HR's staff points list (FB-102 F1 §3; points-rewards.md BR-PTS-96; AC-PTS-114, 115): the sort kept in the address
// (`?sort=month`, `?sort=-month`), what a header click does, the order itself (ties by name) and the search.

const row = (name: string, over: Partial<StaffPointsRow> = {}): StaffPointsRow => ({
  teacherId: `t-${name.toLowerCase().replace(/\s+/g, '-')}`, name, positionName: null, balance: 0, earnedThisMonth: 0,
  lastGrant: null, lastWorkingDay: null, hasLeft: false, changeRefusal: null, ...over,
});
const names = (rows: StaffPointsRow[]) => rows.map(r => r.name);

describe('Staff points list — the sort in the address (AC-PTS-114)', () => {
  it('reads “month” as This month high to low and “-month” as reversed; nothing, or anything unknown, is by name A–Z', () => {
    expect(parseSort('month')).toEqual({ key: 'month', reversed: false });
    expect(parseSort('-month')).toEqual({ key: 'month', reversed: true });
    expect(parseSort('-name')).toEqual({ key: 'name', reversed: true });
    expect(parseSort('last')).toEqual({ key: 'last', reversed: false });
    for (const bad of [null, '', '-', 'bogus', '-bogus', 'Month', '--month']) expect(parseSort(bad), String(bad)).toEqual({ key: 'name', reversed: false });
  });

  it('writes nothing for the default A–Z, and the key with a leading minus when reversed — reading back the same sort', () => {
    expect(sortParam({ key: 'name', reversed: false })).toBeNull();
    expect(sortParam({ key: 'name', reversed: true })).toBe('-name');
    expect(sortParam({ key: 'balance', reversed: false })).toBe('balance');
    expect(sortParam({ key: 'last', reversed: true })).toBe('-last');
    for (const s of [{ key: 'balance', reversed: true }, { key: 'month', reversed: false }, { key: 'name', reversed: true }] as Sort[]) {
      expect(parseSort(sortParam(s))).toEqual(s);
    }
  });
});

describe('Staff points list — clicking a column header (AC-PTS-115)', () => {
  it('reverses the column when it’s clicked again, and starts another column in its useful order', () => {
    expect(nextSort({ key: 'name', reversed: false }, 'month')).toEqual({ key: 'month', reversed: false });
    expect(nextSort({ key: 'month', reversed: false }, 'month')).toEqual({ key: 'month', reversed: true });
    expect(nextSort({ key: 'month', reversed: true }, 'month')).toEqual({ key: 'month', reversed: false });
    expect(nextSort({ key: 'month', reversed: true }, 'balance')).toEqual({ key: 'balance', reversed: false });
  });

  it('marks figures and Last granted as high to low (newest first) at the start, and names as A–Z — the other way once reversed', () => {
    expect(isDescending({ key: 'name', reversed: false })).toBe(false);
    expect(isDescending({ key: 'name', reversed: true })).toBe(true);
    for (const key of ['balance', 'month', 'last'] as const) {
      expect(isDescending({ key, reversed: false }), key).toBe(true);
      expect(isDescending({ key, reversed: true }), key).toBe(false);
    }
  });
});

describe('Staff points list — the order (AC-PTS-115)', () => {
  const rows = [
    row('Siti', { balance: 40, earnedThisMonth: 30, lastGrant: { date: '2026-12-10', label: 'x' } }),
    row('Aisyah', { balance: 90, earnedThisMonth: 30, lastGrant: { date: '2026-12-15', label: 'x' } }),
    row('Mei', { balance: 40, earnedThisMonth: 0 }),
    row('Bea', { balance: 10, earnedThisMonth: 50, lastGrant: { date: '2025-12-31', label: 'x' } }),
  ];

  it('sorts This month high to low, then low to high, with ties by name A–Z both ways', () => {
    expect(names(sortStaff(rows, { key: 'month', reversed: false }))).toEqual(['Bea', 'Aisyah', 'Siti', 'Mei']);
    expect(names(sortStaff(rows, { key: 'month', reversed: true }))).toEqual(['Mei', 'Aisyah', 'Siti', 'Bea']);
  });

  it('sorts Balance high to low with ties by name, and names A–Z or Z–A', () => {
    expect(names(sortStaff(rows, { key: 'balance', reversed: false }))).toEqual(['Aisyah', 'Mei', 'Siti', 'Bea']);
    expect(names(sortStaff(rows, { key: 'name', reversed: false }))).toEqual(['Aisyah', 'Bea', 'Mei', 'Siti']);
    expect(names(sortStaff(rows, { key: 'name', reversed: true }))).toEqual(['Siti', 'Mei', 'Bea', 'Aisyah']);
  });

  it('sorts Last granted newest first — across a year end — with someone never granted last', () => {
    expect(names(sortStaff(rows, { key: 'last', reversed: false }))).toEqual(['Aisyah', 'Siti', 'Bea', 'Mei']);
    // Reversed: the oldest grant before the newest.
    const reversed = names(sortStaff(rows, { key: 'last', reversed: true })).filter(n => n !== 'Mei');
    expect(reversed).toEqual(['Bea', 'Siti', 'Aisyah']);
  });

  it('leaves the list it was given as it was', () => {
    const before = names(rows);
    sortStaff(rows, { key: 'balance', reversed: false });
    expect(names(rows)).toEqual(before);
  });
});

describe('Staff points list — the search (AC-PTS-114)', () => {
  const aisyah = row('Aisyah binti Rahman', { positionName: 'Senior Teacher' });

  it('finds someone by any part of their name or position, in any case, needing every word typed', () => {
    expect(matchesStaff(aisyah, 'aisyah')).toBe(true);
    expect(matchesStaff(aisyah, 'RAHMAN')).toBe(true);
    expect(matchesStaff(aisyah, 'senior')).toBe(true);
    expect(matchesStaff(aisyah, '  ais   teach ')).toBe(true);
    expect(matchesStaff(aisyah, 'ais assistant')).toBe(false);
    expect(matchesStaff(aisyah, 'siti')).toBe(false);
  });

  it('finds everyone for an empty search, and searches a person with no position by name alone', () => {
    expect(matchesStaff(aisyah, '')).toBe(true);
    expect(matchesStaff(aisyah, '   ')).toBe(true);
    expect(matchesStaff(row('Mei'), 'mei')).toBe(true);
    expect(matchesStaff(row('Mei'), 'null')).toBe(false);
  });
});
