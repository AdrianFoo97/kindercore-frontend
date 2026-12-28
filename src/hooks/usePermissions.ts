import { useQuery } from '@tanstack/react-query';
import { fetchMyPermissions } from '../api/me.js';
import { ModuleKey, ViewKey } from '../constants/authModules.js';
import { viewedStaffId } from '../utils/staffAppWindow.js';

// Reads the currently logged-in user id straight from localStorage (same
// place Navbar.tsx reads `user` from) so the query key below can be scoped
// per-account.
function currentUserId(): string | null {
  try {
    const raw = localStorage.getItem('user');
    return raw ? (JSON.parse(raw) as { id?: string }).id ?? null : null;
  } catch {
    return null;
  }
}

export function usePermissions() {
  // Keyed by user id, not just 'my-permissions' — without this, switching
  // which account is logged in (e.g. testing Test Teacher then Test
  // Supervisor in the same tab/session, or localStorage changing under a
  // tab that never reloaded) could keep serving one account's cached
  // module/view grants to a completely different account, since React
  // Query has no other way to know the identity behind a bare
  // 'my-permissions' key changed. Confirmed this exact symptom: a
  // teacher-only account briefly showing the Improvement Inbox and its
  // Approve/Reject buttons after switching from a supervisor account.
  // React Query 5 puts a query with no data back to `pending` (error cleared) whenever it refetches, so "failed" is
  // judged from `errorUpdateCount`, not `isError`. And no refetch on mount after an error: the failed card mounting
  // its own observer would otherwise refetch, unmount itself and loop.
  const { data, isPending, isFetching, errorUpdateCount, refetch } = useQuery({
    // A View Staff App window gets the person's grants (the server answers as them, ADR 0067): its own key.
    queryKey: ['my-permissions', viewedStaffId() ? `view-as:${viewedStaffId()}` : currentUserId()],
    queryFn: fetchMyPermissions,
    retryOnMount: false,
  });
  const failed = !data && errorUpdateCount > 0;

  return {
    isAdmin: data?.isAdmin ?? false,
    hasModule: (m: ModuleKey) => !!data && (data.isAdmin || data.modules.includes(m)),
    hasView: (v: ViewKey) => !!data && (data.isAdmin || data.views.includes(v)),
    /** Holds any module at all — no access role (or one granting nothing) means nothing to show. */
    hasAnyModule: !!data && (data.isAdmin || data.modules.length > 0),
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
