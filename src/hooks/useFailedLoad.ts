import type { QueryObserverResult } from '@tanstack/react-query';

/** The parts of a query this reads. */
type LoadedQuery = Pick<QueryObserverResult<unknown>, 'data' | 'errorUpdatedAt' | 'isFetching' | 'refetch'>;

export interface FailedLoad {
  /** A read failed and there is nothing to show: the failed card, with Retry. */
  failed: boolean;
  /** A Retry is on its way: "Trying again…", the button off. */
  retrying: boolean;
  /** Reads again what failed. */
  retry: () => void;
}

/**
 * Reads that failed with nothing to show, and their Retry — one query or several a page needs together. React Query 5
 * turns a query with no data back to pending with no error while it refetches, so a card keyed on `isError` would vanish
 * the moment Retry is pressed and "Trying again…" would never show. "Failed" is remembered by the error's time instead,
 * until data arrives. Check `failed` before `isPending`. Data already shown stays on a failed refresh: that isn't `failed`.
 */
export function useFailedLoad(...queries: LoadedQuery[]): FailedLoad {
  const down = queries.filter(q => q.data === undefined && q.errorUpdatedAt > 0);
  return {
    failed: down.length > 0,
    retrying: down.some(q => q.isFetching),
    retry: () => { for (const q of down) void q.refetch(); },
  };
}
