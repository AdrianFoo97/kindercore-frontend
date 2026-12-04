// Settings → Event stages: the page's rules (school-events.md BR-EV-39). The server checks the same (schoolEventStages.logic
// stageNameRefusal), in the same words. Pure, unit-tested.

import { nameKey } from '../../utils/nameKey.js';

/** The longest stage name the server keeps (its STAGE_NAME_MAX). */
export const STAGE_NAME_MAX = 60;
/** What a past event shows as its stage — never a list row, so no stage may take the name. */
export const COMPLETED_STAGE = 'Completed';

/** Why this stage name can't be saved (null = fine). Never changes what was typed. */
export function stageFormProblem(name: string, stages: { id: string; name: string }[], selfId: string | null): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Give the stage a name.';
  if (nameKey(name) === nameKey(COMPLETED_STAGE)) return '“Completed” is shown on its own once an event has ended — pick another name.';
  if (trimmed.length > STAGE_NAME_MAX) return `Keep the name to ${STAGE_NAME_MAX} characters (now ${trimmed.length}).`;
  return stages.some(s => s.id !== selfId && nameKey(s.name) === nameKey(name)) ? `There's already a stage called “${trimmed}”.` : null;
}

/** "3 events" / "1 event" / "No events" — live events only (Planning, or Confirmed and not ended). */
export const eventCountText = (n: number) => (n === 0 ? 'No events' : n === 1 ? '1 event' : `${n} events`);

/** Where a deleted stage's events go first: the stage just before it; for the first stage, the next one (user, 2026-12-04). */
export function moveToDefault<T extends { id: string }>(stages: T[], deletingId: string): T | null {
  const at = stages.findIndex(s => s.id === deletingId);
  if (at < 0) return null;
  return at > 0 ? stages[at - 1] : stages[1] ?? null;
}
