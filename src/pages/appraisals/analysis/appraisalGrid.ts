// HRMS → Appraisal analysis: the grid's maths — which corner a dot is in,
// where it sits on screen, and the filters. Pure, unit-tested.

/** Scores run 0–100 on both axes. */
export const SCORE_MAX = 100;

export type Quadrant = 'both' | 'xOnly' | 'yOnly' | 'neither';

/** Which corner, split at the High Performer mark on each axis (Settings → Score bands). At the mark counts as reaching it. */
export function quadrantOf(x: number, y: number, mark: number): Quadrant {
  if (x >= mark && y >= mark) return 'both';
  if (x >= mark) return 'xOnly';
  if (y >= mark) return 'yOnly';
  return 'neither';
}

/** Each corner in words — shown in the table, so a dot's meaning is never colour or position alone. */
export function quadrantText(q: Quadrant, xName: string, yName: string): string {
  switch (q) {
    case 'both': return 'Strong on both';
    case 'xOnly': return `Strong on ${xName}`;
    case 'yOnly': return `Strong on ${yName}`;
    default: return 'Room to grow on both';
  }
}

/** A 0–100 score to a pixel along an axis `size` long (y grows downward on screen, so pass `flip` for the Y axis). */
export function toPixel(score: number, size: number, flip = false): number {
  const p = (Math.max(0, Math.min(SCORE_MAX, score)) / SCORE_MAX) * size;
  return flip ? size - p : p;
}

export interface GridFilter { branchId: string | null; position: string | null }

/** The dots for the branch / position picked (null = all). */
export function filterPoints<T extends { branchIds: string[]; position: string | null }>(points: T[], f: GridFilter): T[] {
  return points.filter(p => (!f.branchId || p.branchIds.includes(f.branchId)) && (!f.position || p.position === f.position));
}

/** The positions among the dots, for the filter. */
export const positionsIn = (points: { position: string | null }[]): string[] =>
  [...new Set(points.map(p => p.position).filter((p): p is string => !!p))].sort((a, b) => a.localeCompare(b));
