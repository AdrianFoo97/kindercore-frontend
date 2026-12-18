// Details → Staff to plan (BR-PLAN-64–69; ADR 0041): the pop-up's search, each person's grey line, and the quiet line
// beside Save saying what it will do. Pure, unit-tested.

import type { StaffToPlanPerson } from '../../api/planner.js';

/** This person's own unsaved ticks: id → planned. */
export type StaffEdits = Map<string, boolean>;

/** Search matches the name, the position or any branch, ignoring case. An empty search matches everyone. */
export function matchesStaff(p: Pick<StaffToPlanPerson, 'name' | 'positionName' | 'branches'>, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [p.name, p.positionName ?? '', ...p.branches].some(x => x.toLowerCase().includes(q));
}

/**
 * The grey line under a name: "Teacher · Bukit Indah, Taman Jaya · Last day 31 Dec". Position, or "No position";
 * then the branches A–Z, or "No branch" — only when the school has more than one branch; then the last-day note.
 */
export function personLine(p: Pick<StaffToPlanPerson, 'positionName' | 'branches'>, showBranches: boolean, lastDay: string | null): string {
  const parts = [p.positionName || 'No position'];
  if (showBranches) parts.push(p.branches.length ? p.branches.join(', ') : 'No branch');
  if (lastDay) parts.push(lastDay);
  return parts.join(' · ');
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
