// Operations Planner → which saved timetable the editor has open, per branch —
// so the Planner home can say what the working copy came from ("from Term 1").
// Kept in this browser only; a convenience, never the source of truth.

export interface OpenTimetable { id: string; name: string }

const key = (branchId: string) => `kc-planner-open:${branchId}`;

export function readOpenTimetable(branchId: string | null): OpenTimetable | null {
  if (!branchId) return null;
  try {
    const v = JSON.parse(localStorage.getItem(key(branchId)) ?? 'null') as OpenTimetable | null;
    return v && typeof v.id === 'string' && typeof v.name === 'string' ? v : null;
  } catch { return null; }
}

export function writeOpenTimetable(branchId: string | null, t: OpenTimetable | null) {
  if (!branchId) return;
  try { if (t) localStorage.setItem(key(branchId), JSON.stringify(t)); else localStorage.removeItem(key(branchId)); } catch { /* fine */ }
}
