import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchTeacherPayPools, type PoolQuarter } from '../api/finance.js';

/**
 * A teacher's own pool figures, worked out on the server (a quarter's team pool + that year's annual bonus). With no
 * quarter picked, the server shows the latest quarter with a published month. One request and one cache entry shared
 * by the Home, My Pay, Team Pool and Annual Bonus pages, so they never disagree. While another quarter loads, the
 * last one stays on screen.
 */
export function useTeacherPayPools(teacherId: string | undefined, pick?: PoolQuarter) {
  return useQuery({
    queryKey: ['teacher-pay-pools', teacherId, pick ? `${pick.year}-Q${pick.quarterIdx + 1}` : 'latest'],
    queryFn: () => fetchTeacherPayPools(teacherId!, pick),
    enabled: !!teacherId,
    placeholderData: keepPreviousData,
  });
}
