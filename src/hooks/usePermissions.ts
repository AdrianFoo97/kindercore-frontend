import { useQuery } from '@tanstack/react-query';
import { fetchMyPermissions } from '../api/me.js';
import { accessOf, myPermissionsKey } from '../utils/access.js';

export function usePermissions() {
  // React Query 5 puts a query with no data back to `pending` (error cleared) whenever it refetches, so "failed" is
  // judged from `errorUpdateCount`, not `isError`. And no refetch on mount after an error: the failed card mounting
  // its own observer would otherwise refetch, unmount itself and loop.
  const { data, isPending, isFetching, errorUpdateCount, refetch } = useQuery({
    queryKey: myPermissionsKey(),
    queryFn: fetchMyPermissions,
    retryOnMount: false,
  });
  const failed = !data && errorUpdateCount > 0;

  return {
    ...accessOf(data),
    // No answer yet — fetching, retrying, or paused while offline (`isLoading` is false when paused, which let a slow or
    // dropped first read look like "no access").
    loading: isPending && !failed,
    /** The read failed and nothing is cached: unknown, not "no access". */
    failed,
    retry: () => void refetch(),
    /** A read is under way (a Retry after `failed`, which stays true until it answers). */
    retrying: isFetching,
    /** The answer as read (null until then). */
    permissions: data ?? null,
  };
}
