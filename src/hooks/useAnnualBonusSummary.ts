import type { PoolAppraisal, PoolEligibility, PoolMonthStatus } from '../api/finance.js';
import { useTeacherPayPools } from './useTeacherPayPools.js';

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
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/**
 * This year's TEAM annual bonus pool as staff see it — which published months
 * hit target and the pool so far, plus whether this person is in the split.
 * Never a personal share: it isn't final until payout. Worked out on the
 * server, so the phone never downloads the school's finance figures.
 */
export function useAnnualBonusSummary(teacherId: string | undefined): AnnualBonusSummary {
  const { data, isError, refetch } = useTeacherPayPools(teacherId);
  const p = data?.annualBonus;
  return {
    year: data?.year ?? new Date().getFullYear(),
    monthlyPools: p?.months ?? [],
    poolAmount: p?.poolAmount ?? 0,
    hitsCount: p?.hitsCount ?? 0,
    elapsedCount: p?.elapsedCount ?? 0,
    appraisal: p?.appraisal ?? null,
    eligibility: p?.eligibility ?? null,
    // No answer yet — including a first fetch paused offline, which is neither
    // loading nor an error — counts as loading, so nothing is shown as fact.
    isLoading: !data && !isError,
    isError: isError && !data,
    refetch: () => { void refetch(); },
  };
}
