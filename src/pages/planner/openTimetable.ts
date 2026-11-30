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

// ── Is the working copy exactly what's saved? ─────────────────────────────
// The working copy lives on the server and is shared (another browser or
// planner may load something else into it), so "a draft is open here" alone
// never proves nothing is unsaved. The editor records the working copy's
// snapshot key whenever it's saved into / loaded from a timetable; the
// Planner home compares it with the working copy it reads from the server.

export interface Synced { id: string; key: string }
const syncedKey = (branchId: string) => `kc-planner-synced:${branchId}`;
const loadedKey = (branchId: string) => `kc-planner-loaded:${branchId}`;

export function readSynced(branchId: string | null): Synced | null {
  if (!branchId) return null;
  try {
    const v = JSON.parse(localStorage.getItem(syncedKey(branchId)) ?? 'null') as Synced | null;
    return v && typeof v.id === 'string' && typeof v.key === 'string' ? v : null;
  } catch { return null; }
}

export function writeSynced(branchId: string | null, v: Synced | null) {
  if (!branchId) return;
  try { if (v) localStorage.setItem(syncedKey(branchId), JSON.stringify(v)); else localStorage.removeItem(syncedKey(branchId)); } catch { /* fine */ }
}

/** How long a "just loaded" mark is trusted — the editor opens right after the Planner home's Open. */
export const LOADED_MARK_MS = 2 * 60_000;

/** A saved timetable was just loaded into the working copy — the editor records its snapshot once the blocks arrive. */
export function markLoaded(branchId: string | null, id: string, now: number = Date.now()) {
  if (!branchId) return;
  try { localStorage.setItem(loadedKey(branchId), JSON.stringify({ id, at: now })); localStorage.removeItem(syncedKey(branchId)); } catch { /* fine */ }
}

/** The mark's id while it's fresh (a mark the editor never took — e.g. the tab was closed — goes stale). */
function freshLoaded(branchId: string, now: number): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(loadedKey(branchId)) ?? 'null') as { id?: unknown; at?: unknown } | null;
    return v && typeof v.id === 'string' && typeof v.at === 'number' && now - v.at >= 0 && now - v.at <= LOADED_MARK_MS ? v.id : null;
  } catch { return null; }
}

/** The id marked as just loaded, without clearing the mark. */
export function peekLoaded(branchId: string | null, now: number = Date.now()): string | null {
  return branchId ? freshLoaded(branchId, now) : null;
}

/** The id marked as just loaded (and clear the mark), or null. */
export function takeLoaded(branchId: string | null, now: number = Date.now()): string | null {
  if (!branchId) return null;
  const id = freshLoaded(branchId, now);
  try { localStorage.removeItem(loadedKey(branchId)); } catch { /* fine */ }
  return id;
}

/** True when the working copy is exactly what was last saved into / loaded from `id`. */
export const inSyncWith = (branchId: string | null, id: string | undefined, workingKey: string): boolean => {
  const s = readSynced(branchId);
  return !!id && !!s && s.id === id && s.key === workingKey;
};

/**
 * The editor opening: may it treat the working copy as timetable `id` (from ?t= or the remembered one)?
 * Only right after the Planner home loaded it (a fresh mark), or when the copy is exactly what was last saved into it.
 */
export const workingCopyIs = (branchId: string | null, id: string, workingKey: string, now: number = Date.now()): boolean =>
  peekLoaded(branchId, now) === id || inSyncWith(branchId, id, workingKey);
