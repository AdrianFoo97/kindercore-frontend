import type { MissionWithProgress } from '../../api/career-missions.js';

// The Mission board's order and groups — one copy for the staff board (StaffMissionBoard) and HR's (?view=hr).

const isDone = (m: MissionWithProgress) => m.progress?.status === 'COMPLETED';

/** High-priority required first, then required, then optional; done ones last; then the set order. A new array. */
export function sortMissions<M extends MissionWithProgress>(list: M[]): M[] {
  const rank = (m: M) => (m.highPriority ? 0 : 1) + (m.required ? 0 : 2);
  return [...list].sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || rank(a) - rank(b) || a.displayOrder - b.displayOrder);
}

/**
 * Required: this position's required missions not done. Optional: this position's optional ones and every later
 * position's (a head start — completing one counts when they reach it, whatever its flag there), not done. Done: anything
 * done, by title. The list's order is kept within Required and Optional.
 */
export function groupMissions<M extends MissionWithProgress>(list: M[], currentPositionId: string | null): { required: M[]; optional: M[]; done: M[] } {
  const current = (m: M) => m.positionId === currentPositionId;
  return {
    required: list.filter(m => current(m) && m.required && !isDone(m)),
    optional: list.filter(m => !isDone(m) && (!current(m) || !m.required)),
    done: list.filter(isDone).sort((a, b) => a.title.localeCompare(b.title)),
  };
}
