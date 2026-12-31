import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchTeacherPayPools, type PoolPeriod, type TeacherPayPools } from '../api/finance.js';
import { ApiError } from '../api/client.js';
import { useFailedLoad } from './useFailedLoad.js';

/**
 * A teacher's own pool figures, worked out on the server (a quarter's team pool + that year's annual bonus). With no
 * quarter picked, the server shows this quarter (Malaysia time); a year alone ('YYYY' in the key) is the
 * Annual Bonus page opened on that year (ADR 0092). One request and one cache entry shared
 * by the Home, My Pay, Team Pool and Annual Bonus pages, so they never disagree. While another quarter loads, the
 * last one stays on screen — the same person's only, never someone else's.
 */
export function useTeacherPayPools(teacherId: string | undefined, pick?: PoolPeriod) {
  return useQuery({
    queryKey: ['teacher-pay-pools', teacherId, periodKey(pick)],
    queryFn: () => fetchTeacherPayPools(teacherId!, pick),
    enabled: !!teacherId,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === teacherId ? previous : undefined),
  });
}

/** A pick's cache key part: 'latest', 'YYYY' or 'YYYY-Qn' — all under ['teacher-pay-pools'], so every invalidation reaches them. */
const periodKey = (pick?: PoolPeriod) => (!pick ? 'latest'
  : pick.quarterIdx === undefined ? String(pick.year) : `${pick.year}-Q${pick.quarterIdx + 1}`);

export interface PayPoolsShown {
  /** The answer on screen: the one asked for, or — when that read failed — the last good one. */
  data: TeacherPayPools | undefined;
  /** No answer yet and no failed read: nothing is shown as fact. */
  isLoading: boolean;
  /** A read failed and nothing has ever loaded: the failed card, with Retry (useFailedLoad). */
  failed: boolean;
  /** The server refused the period asked for (a 400, e.g. a year before anything was published) and nothing is shown:
   *  Retry can't help — the page offers the period with nothing asked for instead. Never also `failed`. */
  refused: boolean;
  retrying: boolean;
  retry: () => void;
  /** A read failed while the last good answer stays shown (e.g. another quarter that couldn't load). */
  refreshFailed: boolean;
  refreshing: boolean;
  /** Reads again what was asked for — the quarter that failed. */
  refresh: () => void;
}

/**
 * The pool answer to show, and its load state. React Query drops keepPreviousData's placeholder once the new read
 * fails, so on its own a quarter that couldn't load would swap the last good quarter for the failed card. This keeps
 * the last good answer (this person's) instead: "failed" only when nothing has ever loaded, "refreshFailed" otherwise.
 */
export function usePayPoolsShown(teacherId: string | undefined, pick?: PoolPeriod): PayPoolsShown {
  const query = useTeacherPayPools(teacherId, pick);
  const load = useFailedLoad(query);
  const last = useRef<{ teacherId: string | undefined; data: TeacherPayPools }>();
  if (query.data && !query.isPlaceholderData) last.current = { teacherId, data: query.data };
  const kept = last.current;
  const lastGood = kept && teacherId && kept.teacherId === teacherId ? kept.data : undefined;
  const data = query.data ?? (query.isError ? lastGood : undefined);
  // Kept from the error until data arrives: while a read runs again React Query 5 clears the error (see useFailedLoad).
  const refusal = useRef(false);
  if (query.error) refusal.current = query.error instanceof ApiError && query.error.status === 400;
  if (query.data !== undefined) refusal.current = false;
  const refused = load.failed && !lastGood && refusal.current;
  const failed = load.failed && !lastGood && !refused;
  // A read failed while something is shown: a refresh of what's on screen (its own data stays, isError), or another
  // quarter with nothing of its own yet. That second case is keyed on the error's time, not isError: React Query 5 turns
  // a query with no data back to pending with no error while Retry runs, and the line (with "Trying again…") must stay
  // until the read succeeds. (Not errorUpdatedAt > dataUpdatedAt: under a frozen or same-millisecond clock the two times
  // are equal and a failed refresh would go unsaid.)
  const refreshFailed = !!lastGood && query.errorUpdatedAt > 0
    && (query.isError || query.data === undefined || query.isPlaceholderData);
  return {
    data,
    // A first fetch paused offline is neither loading nor an error: it counts as loading.
    isLoading: !data && !failed && !refused,
    failed,
    refused,
    retrying: failed && load.retrying,
    retry: load.retry,
    refreshFailed,
    refreshing: query.isFetching,
    refresh: () => { void query.refetch(); },
  };
}
