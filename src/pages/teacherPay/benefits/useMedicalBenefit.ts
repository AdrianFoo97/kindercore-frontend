import { useQuery } from '@tanstack/react-query';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import {
  fetchMedicalBenefit, fetchMyMedicalBenefit, medicalBenefitKey, myMedicalBenefitKey, type MyMedicalBenefit, type SchoolLimit,
} from '../../../api/medicalClaims.js';

/**
 * The Medical benefit card's figures — loading, failed (with a retry) or read. With `teacherId` (the person's own
 * Benefits page) it's their own limit, used and left this period (ADR 0065); without (the admin view of someone's pay
 * page) the school's limit (ADR 0063).
 */
export type MedicalBenefit =
  /** `slow`: still loading after 250 ms — only then is "Loading…" said, so a fast read never flashes it. */
  | { state: 'loading'; slow: boolean }
  /** `retrying`: a Try again is under way (the error stays until it answers). */
  | { state: 'failed'; retry: () => void; retrying: boolean }
  | { state: 'ready'; limit: SchoolLimit | null; mine?: MyMedicalBenefit | null };

/** The signed-in person's own staff record id, if they have one. */
function myTeacherId(): string | null {
  try {
    const raw = localStorage.getItem('user');
    return raw ? (JSON.parse(raw) as { teacherId?: string | null }).teacherId ?? null : null;
  } catch {
    return null;
  }
}

export function useMedicalBenefit(forTeacherId?: string): MedicalBenefit {
  // Only the person themselves gets their own figures (the server allows no one else); anyone else viewing the page
  // sees the school's limit.
  const teacherId = forTeacherId && forTeacherId === myTeacherId() ? forTeacherId : undefined;
  // `errorUpdateCount`, not `isError`: React Query 5 clears the error while a query with no data refetches, which would
  // turn a Try again back into "Loading…" instead of "Trying again…".
  const q = useQuery({
    queryKey: teacherId ? myMedicalBenefitKey(teacherId) : medicalBenefitKey,
    queryFn: async () => {
      if (!teacherId) return { limit: (await fetchMedicalBenefit()).limit, mine: undefined };
      const { benefit } = await fetchMyMedicalBenefit(teacherId);
      return { limit: benefit ? { amountSen: benefit.limitSen, period: benefit.period } : null, mine: benefit };
    },
    retryOnMount: false,
  });
  const failed = !q.data && q.errorUpdateCount > 0;
  const slow = useDelayedFlag(q.isPending && !failed);
  if (q.data) return { state: 'ready', limit: q.data.limit, mine: q.data.mine };
  if (failed) return { state: 'failed', retry: () => void q.refetch(), retrying: q.isFetching };
  return { state: 'loading', slow };
}
