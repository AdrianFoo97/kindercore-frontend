// Where a task is planned, as the delete dialog says it (BR-PLAN-34; UI-CONVENTIONS §4 DeleteDialog `places`), and
// what Load left out (BR-PLAN-35). Pure, unit-tested.

import type { DeletePlace } from '../../components/common/DeleteDialog.js';
import type { LeftOut, PlannedPlace } from '../../api/planner.js';

const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** "Published “Term 2”" / "Scheduled “Term 2” · 1 Jan" / "Working copy" / "Draft “Term 2 v2”". */
export function placeLabel(p: PlannedPlace): string {
  const name = p.timetableName ? ` “${p.timetableName}”` : '';
  if (p.kind === 'working') return 'Working copy';
  if (p.kind === 'published') return `Published${name}`;
  if (p.kind === 'scheduled') return `Scheduled${name}${p.publishAt ? ` · ${DAY_MONTH.format(new Date(p.publishAt))}` : ''}`;
  return `Draft${name}`;
}

const ORDER: PlannedPlace['kind'][] = ['published', 'scheduled', 'working', 'draft'];

/**
 * The dialog's rows: the branch on screen first, then the others A–Z; within a branch published, scheduled (by
 * date), working copy, drafts (newest first).
 */
export function deletePlaces(places: PlannedPlace[], currentBranchId: string | null): DeletePlace[] {
  return [...places].sort((a, b) =>
    Number(b.branchId === currentBranchId) - Number(a.branchId === currentBranchId)
    || a.branchName.localeCompare(b.branchName)
    || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)
    || (a.publishAt ?? '').localeCompare(b.publishAt ?? '')
    || (b.savedAt ?? '').localeCompare(a.savedAt ?? '') // drafts: newest first
    || (a.timetableName ?? '').localeCompare(b.timetableName ?? ''),
  ).map(p => ({ group: p.branchName, label: placeLabel(p), count: p.count }));
}

/** The hint under the list — the second sentence only when a published or scheduled one is listed. */
export const deleteHint = (places: PlannedPlace[]) =>
  'Take its blocks off each of these first.' + (places.some(p => p.kind === 'published' || p.kind === 'scheduled')
    ? ' Published and scheduled ones change only when you publish or schedule them again.' : '');

/** "Left out: Lunch duty (2), deleted." — or null when nothing was left out. */
export function leftOutNotice(leftOut: LeftOut[] | undefined): string | null {
  if (!leftOut?.length) return null;
  return `Left out: ${leftOut.map(l => `${l.name} (${l.count})`).join(', ')}, deleted.`;
}
