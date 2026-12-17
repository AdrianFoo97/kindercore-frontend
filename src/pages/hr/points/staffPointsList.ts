import type { StaffPointsRow } from '../../../api/points.js';

// HR's staff points list (FB-102 F1 §3): sorting kept in the address, and the search. Pure — unit-tested.

export type SortKey = 'name' | 'balance' | 'month' | 'last';
export interface Sort { key: SortKey; reversed: boolean }

/** `?sort=month` / `?sort=-month`; absent or unknown = by name. */
export function parseSort(param: string | null): Sort {
  const reversed = !!param?.startsWith('-');
  const key = (reversed ? param!.slice(1) : param) as SortKey;
  return ['name', 'balance', 'month', 'last'].includes(key) ? { key, reversed } : { key: 'name', reversed: false };
}

/** The address value: null for the default (A–Z). */
export const sortParam = (s: Sort): string | null => (s.key === 'name' && !s.reversed ? null : `${s.reversed ? '-' : ''}${s.key}`);

/** A header clicked: the same column reverses; another starts in its useful order (figures high first, newest first). */
export const nextSort = (current: Sort, key: SortKey): Sort => (current.key === key ? { key, reversed: !current.reversed } : { key, reversed: false });

/** Whether the column reads high → low (or newest first) as sorted now — for aria-sort and the arrow. */
export const isDescending = (s: Sort): boolean => (s.key === 'name' ? s.reversed : !s.reversed);

/** Sorted by the column; ties by name. Figures start high → low, Last granted newest first (never granted last). */
export function sortStaff(rows: StaffPointsRow[], s: Sort): StaffPointsRow[] {
  const byName = (a: StaffPointsRow, b: StaffPointsRow) => a.name.localeCompare(b.name);
  const value = (r: StaffPointsRow): number | string =>
    s.key === 'balance' ? r.balance : s.key === 'month' ? r.earnedThisMonth : s.key === 'last' ? (r.lastGrant?.date ?? '') : r.name;
  const sign = s.reversed ? -1 : 1;
  return [...rows].sort((a, b) => {
    if (s.key === 'name') return sign * byName(a, b);
    const va = value(a), vb = value(b);
    const diff = typeof va === 'number' ? (vb as number) - va : (vb as string).localeCompare(va as string);
    return sign * diff || byName(a, b);
  });
}

/** Search by name or position, every word. */
export function matchesStaff(r: StaffPointsRow, query: string): boolean {
  const text = `${r.name} ${r.positionName ?? ''}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(w => text.includes(w));
}
