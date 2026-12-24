import { useQuery } from '@tanstack/react-query';
import { fetchPersonIncentives, personIncentivesKey, type PersonIncentives } from '../../api/payIncentives.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';

/** The Earn more cards' state: loading (`slow` after 250 ms), failed, or this semester's record. */
export type IncentivesState =
  | { kind: 'loading'; slow: boolean }
  | { kind: 'failed'; retry: () => void }
  | { kind: 'ready'; data: PersonIncentives };

/** A person's required training this semester and their qualification tier — for them, or HR looking at their pay. */
export function usePersonIncentives(teacherId: string | undefined): IncentivesState {
  const q = useQuery({
    queryKey: personIncentivesKey(teacherId ?? ''),
    queryFn: () => fetchPersonIncentives(teacherId!),
    enabled: !!teacherId,
  });
  const slow = useDelayedFlag(q.isPending);
  if (q.data) return { kind: 'ready', data: q.data };
  if (q.isError) return { kind: 'failed', retry: () => void q.refetch() };
  return { kind: 'loading', slow };
}
