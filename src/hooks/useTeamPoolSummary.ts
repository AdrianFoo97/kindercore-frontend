import type { PoolAppraisal, PoolEligibility, PoolMonthStatus, PoolQuarter } from '../api/finance.js';
import { usePayPoolsShown } from './useTeacherPayPools.js';

export const TEAM_POOL_QUARTERS: { label: string; months: number[] }[] = [
  { label: 'Q1 · Jan – Mar', months: [0, 1, 2] },
  { label: 'Q2 · Apr – Jun', months: [3, 4, 5] },
  { label: 'Q3 · Jul – Sep', months: [6, 7, 8] },
  { label: 'Q4 · Oct – Dec', months: [9, 10, 11] },
];

export type TeamPoolMonth = PoolMonthStatus;

export interface TeamPoolSummary {
  year: number;
  quarter: { label: string; months: number[] };
  /** 0-based quarter ("Q4" = 3). */
  quarterIdx: number;
  monthlyPools: TeamPoolMonth[];
  poolAmount: number;
  hitsCount: number;
  /** Months published so far. */
  elapsedCount: number;
  /** The quarter's minimum average appraisal against theirs; null until the server has answered. */
  appraisal: PoolAppraisal | null;
  /** The quarters staff may pick, oldest first. */
  quarters: PoolQuarter[];
  /** The server's answer; null until it has answered. */
  eligibility: PoolEligibility | null;
  /** No answer yet and no failed read: nothing is shown as fact. */
  isLoading: boolean;
  /** The read failed with nothing to show; Retry is on its way while `retrying` (useFailedLoad). */
  failed: boolean;
  /** The server refused the period asked for, and nothing is shown (usePayPoolsShown). */
  refused: boolean;
  retrying: boolean;
  retry: () => void;
  /** A read failed while the last good answer stays shown — e.g. another quarter that couldn't load (usePayPoolsShown). */
  refreshFailed: boolean;
  refreshing: boolean;
  /** Reads again, data or not (`retry` reads only what has nothing to show). */
  refresh: () => void;
}

/**
 * This quarter's TEAM profit-share pool as staff see it — which published
 * months hit target and the pool so far, plus whether this person is in the
 * split. Never a personal share: it isn't final until payout. Worked out on
 * the server, so the phone never downloads the school's finance figures.
 */
export function useTeamPoolSummary(teacherId: string | undefined, pick?: PoolQuarter): TeamPoolSummary {
  // A quarter that couldn't load leaves the last good one shown (usePayPoolsShown): the picker follows `data`.
  const { data, ...load } = usePayPoolsShown(teacherId, pick);
  const now = new Date();
  const p = data?.teamPool;
  const quarterIdx = data?.quarterIdx ?? Math.floor(now.getMonth() / 3);
  return {
    year: data?.year ?? now.getFullYear(),
    quarter: TEAM_POOL_QUARTERS[quarterIdx],
    quarterIdx,
    monthlyPools: p?.months ?? [],
    poolAmount: p?.poolAmount ?? 0,
    hitsCount: p?.hitsCount ?? 0,
    elapsedCount: p?.elapsedCount ?? 0,
    quarters: data?.quarters ?? [],
    appraisal: p?.appraisal ?? null,
    eligibility: p?.eligibility ?? null,
    ...load,
  };
}
