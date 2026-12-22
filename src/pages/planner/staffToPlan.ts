// Details → Staff to plan (BR-PLAN-64–69; ADR 0041): the pop-up's search, each person's grey line, and the quiet line
// beside Save saying what it will do. Pure, unit-tested.

import type { StaffToPlanPerson } from '../../api/planner.js';

/** This person's own unsaved ticks: id → planned. */
export type StaffEdits = Map<string, boolean>;

/** Search matches the name or the position, ignoring case (the list is already one branch's). An empty search matches everyone. */
export function matchesStaff(p: Pick<StaffToPlanPerson, 'name' | 'positionName'>, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [p.name, p.positionName ?? ''].some(x => x.toLowerCase().includes(q));
}

/**
 * The grey line under a name (FB-127): the position, or "No position"; for someone at more than one branch, their
 * branches and that the tick counts at each ("Bukit Indah, Skudai · applies at both"); then the last-day note. The
 * list is already this branch's, so a one-branch person's branch would only repeat the subtitle.
 */
export function personLine(p: Pick<StaffToPlanPerson, 'positionName' | 'branches'>, showBranches: boolean, lastDay: string | null): string {
  const parts = [p.positionName || 'No position'];
  if (showBranches && p.branches.length > 1) {
    parts.push(p.branches.join(', '), p.branches.length === 2 ? 'applies at both' : `applies at all ${p.branches.length}`);
  }
  if (lastDay) parts.push(lastDay);
  return parts.join(' · ');
}

/**
 * Staff to plan lists only the branch being planned, matched by id (BR-PLAN-107). Staff with no branch can't be
 * planned anywhere (the Planner keeps only people at its branch), so they're counted apart — in a one-branch school too
 * (BR-PLAN-109). No branch chosen yet: everyone, nobody apart.
 */
export function staffAtBranch<P extends Pick<StaffToPlanPerson, 'branchIds'>>(people: P[], branchId: string | null): { here: P[]; noBranch: P[] } {
  if (!branchId) return { here: people, noBranch: [] };
  return { here: people.filter(p => p.branchIds.includes(branchId)), noBranch: people.filter(p => p.branchIds.length === 0) };
}

/** "Mei has no branch, …" / "Mei and Ali have no branch, …" / "5 staff have no branch, …" (BR-PLAN-109). */
export function noBranchLine(names: string[]): string | null {
  if (!names.length) return null;
  const subject = names.length > 3 ? `${names.length} staff` : who(names);
  return `${subject} ${names.length === 1 ? 'has' : 'have'} no branch, so they aren’t listed. HR sets it on their staff record.`;
}

/** "Kamal", "Kamal and Siti", "Kamal, Siti and Mei" — four or more become "4 staff". */
function who(names: string[]): string {
  if (names.length > 3) return `${names.length} staff`;
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * What Save will do, or null with nothing changed. The first that applies: blocks in this timetable on people being
 * switched off ("6 blocks on Kamal in this timetable will need another teacher."), nobody left planned, then who
 * won't / will be planned. Never blocks Save.
 */
export function saveNotice(
  changes: { teacherId: string; planned: boolean }[],
  people: Pick<StaffToPlanPerson, 'id' | 'name' | 'planned'>[],
  blocks: { teacherId?: string | null; assignedTeacherIds?: string[] | null }[],
): string | null {
  if (!changes.length) return null;
  const nameOf = new Map(people.map(p => [p.id, p.name]));
  const off = changes.filter(c => !c.planned).map(c => c.teacherId);
  const on = changes.filter(c => c.planned).map(c => c.teacherId);

  const offSet = new Set(off);
  const withBlocks = new Set<string>();
  let count = 0;
  for (const b of blocks) {
    const hit = [b.teacherId, ...(b.assignedTeacherIds ?? [])].filter((id): id is string => !!id && offSet.has(id));
    if (!hit.length) continue;
    count++;
    hit.forEach(id => withBlocks.add(id));
  }
  if (count) {
    const names = off.filter(id => withBlocks.has(id)).map(id => nameOf.get(id) ?? 'someone');
    const many = names.length > 1;
    return `${count === 1 ? '1 block' : `${count} blocks`} on ${who(names)} in this timetable will need ${many ? 'other teachers' : 'another teacher'}.`;
  }

  const change = new Map(changes.map(c => [c.teacherId, c.planned]));
  if (people.length && people.every(p => !(change.get(p.id) ?? p.planned))) return 'Nobody will be planned — only placeholders.';

  const offNames = off.map(id => nameOf.get(id) ?? 'someone');
  const onNames = on.map(id => nameOf.get(id) ?? 'someone');
  if (offNames.length && onNames.length) return `${who(offNames)} won’t be planned; ${who(onNames)} will.`;
  if (offNames.length) return `${who(offNames)} won’t be planned.`;
  return `${who(onNames)} will be planned.`;
}
