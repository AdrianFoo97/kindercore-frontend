import type { PoolAppraisal, PoolEligibility, PoolMonthStatus } from '../api/finance.js';
import { usePayPoolsShown } from './useTeacherPayPools.js';

export type AnnualBonusMonth = PoolMonthStatus;

export interface AnnualBonusSummary {
  year: number;
  monthlyPools: AnnualBonusMonth[];
  poolAmount: number;
  hitsCount: number;
  /** Months published so far. */
  elapsedCount: number;
  /** The year-to-date minimum average appraisal against theirs; null until the server has answered. */
  appraisal: PoolAppraisal | null;
  /** The server's answer; null until it has answered. */
  eligibility: PoolEligibility | null;
  /** No answer yet and no failed read: nothing is shown as fact. */
  isLoading: boolean;
  /** The read failed with nothing to show; Retry is on its way while `retrying` (useFailedLoad). */
  failed: boolean;
  retrying: boolean;
  retry: () => void;
  /** A read failed while the last good answer stays shown — e.g. another quarter that couldn't load (usePayPoolsShown). */
  refreshFailed: boolean;
  refreshing: boolean;
  /** Reads again, data or not (`retry` reads only what has nothing to show). */
  refresh: () => void;
}

/**
 * This year's TEAM annual bonus pool as staff see it — which published months
 * hit target and the pool so far, plus whether this person is in the split.
 * Never a personal share: it isn't final until payout. Worked out on the
 * server, so the phone never downloads the school's finance figures.
 */
export function useAnnualBonusSummary(teacherId: string | undefined): AnnualBonusSummary {
  const { data, ...load } = usePayPoolsShown(teacherId);
  const p = data?.annualBonus;
  return {
    year: data?.year ?? new Date().getFullYear(),
    monthlyPools: p?.months ?? [],
    poolAmount: p?.poolAmount ?? 0,
    hitsCount: p?.hitsCount ?? 0,
    elapsedCount: p?.elapsedCount ?? 0,
    appraisal: p?.appraisal ?? null,
    eligibility: p?.eligibility ?? null,
    ...load,
  };
}
