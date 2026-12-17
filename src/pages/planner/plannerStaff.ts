// Who the Planner plans, as the editor shows it (BR-PLAN-60–68, 71; ADR 0039): the planned list, the red marker's
// reason, the Load toast, the refused-Publish reason and the "Last day" chip note. Pure, unit-tested. The full reason
// sentence is word for word the server's (services/planner/plannerStaff.logic.ts `notPlannedMessage`).

import { ApiError } from '../../api/client.js';
import { NOT_PLANNED_CODE, type NotPlanned, type NotPlannedPerson, type NotPlannedReason } from '../../api/planner.js';
import type { Teacher } from '../../types/index.js';

/** The refusal / marker line 1 — the server's sentence. */
export function notPlannedMessage(name: string, reason: NotPlannedReason): string {
  if (reason === 'left') return `${name} has left.`;
  if (reason === 'position') return `${name}’s position isn’t planned (Settings → Operations → Staff to plan).`;
  return 'That teacher isn’t available any more.';
}

/** The in-grid hint: line 1 without the Settings path, which doesn't fit in a lane. */
export function shortReason(name: string, reason: NotPlannedReason): string {
  return reason === 'position' ? `${name}’s position isn’t planned.` : notPlannedMessage(name, reason);
}

/** The marker's line 2 — moving the block is refused, so only what works. */
export const NOT_PLANNED_FIX = 'Give it to another teacher, or delete it.';

const blocksAre = (n: number) => (n === 1 ? '1 block is' : `${n} blocks are`);
/** "Aisyah", "Aisyah and Kamal", "Aisyah, Kamal and Ben", then "Aisyah, Kamal, Ben and 2 others". */
function nameList(names: string[], othersWord: string): string {
  if (names.length <= 1) return names.join('');
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const rest = names.length - 3;
  return `${names.slice(0, 3).join(', ')} and ${rest} ${rest === 1 && othersWord === 'others' ? 'other' : othersWord}`;
}

function onePerson(count: number, p: NotPlannedPerson): string {
  if (p.reason === 'left') return `${blocksAre(count)} on ${p.name}, who has left`;
  if (p.reason === 'position') return `${blocksAre(count)} on ${p.name}, whose position isn’t planned`;
  return `${blocksAre(count)} on a teacher who isn’t available any more`;
}

/** The Load toast's sentence: "3 blocks are on Aisyah, who has left." / "5 blocks are on staff who aren’t planned: Aisyah and Kamal." */
export function notPlannedToast(np: NotPlanned | null | undefined): string | null {
  if (!np?.count || !np.people.length) return null;
  if (np.people.length === 1) return `${onePerson(np.count, np.people[0])}.`;
  return `${blocksAre(np.count)} on staff who aren’t planned: ${nameList(np.people.map(p => p.name), 'others')}.`;
}

/** Publish's reason while blocks are on someone not planned (the button's title and its hidden description). */
export function publishBlockedReason(np: NotPlanned | null | undefined): string | null {
  if (!np?.count || !np.people.length) return null;
  if (np.people.length === 1) return `${onePerson(np.count, np.people[0])} — give them to another teacher to publish`;
  const named = nameList(np.people.map(p => `${p.name} ${p.count}`), 'more');
  return `${blocksAre(np.count)} on staff who aren’t planned (${named}) — give them to other teachers to publish`;
}

const REASON_SHORT: Record<NotPlannedReason, string> = { left: 'has left', position: 'position not planned', removed: 'no longer available' };

/** The server refused Publish / Schedule (NOT_PLANNED): the ConfirmDialog's title and message. */
export function notPlannedRefusal(np: NotPlanned, o: { name: string; scheduling: boolean; inEditor: boolean }): { title: string; message: string } {
  const verb = o.scheduling ? 'schedule' : 'publish';
  const title = `Can’t ${verb} “${o.name}” yet`;
  const first = np.people.length === 1
    ? `${onePerson(np.count, np.people[0])}.`
    : `${blocksAre(np.count)} on staff who aren’t planned: ${nameList(np.people.map(p => `${p.name} (${p.count}, ${REASON_SHORT[p.reason]})`), 'others')}.`;
  const next = !o.inEditor ? 'Open it in the editor to move them.'
    : `Give them to ${np.people.length === 1 ? 'another teacher' : 'other teachers'}, then ${o.scheduling ? 'schedule it' : 'publish'}.`;
  return { title, message: `${first} ${next}` };
}

interface BlockPeople { id: string; teacherId?: string | null; assignedTeacherIds?: string[] | null }

/**
 * The blocks on people who aren't planned (block id → the first such person and why), and the same as a NotPlanned
 * summary for the header chip and Publish. `isPlanned` is true for planned staff and placeholders. An id with no staff
 * record at all (a deleted placeholder) isn't marked — its block just has no teacher, as on the server; a known person
 * the server hasn't given a reason for yet (just loaded) counts as removed until it does.
 */
export function notPlannedIn(
  blocks: BlockPeople[],
  isPlanned: (id: string) => boolean,
  reasonOf: (id: string) => NotPlannedReason | undefined,
  nameOf: (id: string) => string | undefined,
): { byBlock: Map<string, { name: string; reason: NotPlannedReason }>; summary: NotPlanned | null } {
  const byBlock = new Map<string, { name: string; reason: NotPlannedReason }>();
  const people = new Map<string, NotPlannedPerson>();
  for (const b of blocks) {
    const ids = [...new Set([b.teacherId, ...(b.assignedTeacherIds ?? [])].filter((x): x is string => !!x))].filter(id => !isPlanned(id));
    for (const id of ids) {
      const name = nameOf(id);
      if (name === undefined && !reasonOf(id)) continue;
      const reason = reasonOf(id) ?? 'removed';
      if (!byBlock.has(b.id)) byBlock.set(b.id, { name: name ?? 'A removed teacher', reason });
      const p = people.get(id);
      if (p) p.count++; else people.set(id, { id, name: name ?? 'A removed teacher', reason, count: 1 });
    }
  }
  const list = [...people.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { byBlock, summary: byBlock.size ? { count: byBlock.size, people: list } : null };
}

const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The chip note: "Last day today", "Last day 31 Dec", or "Last day 2 Jan 2027" outside this Malaysian year. */
export function lastDayText(lastDay: string, today: string): string {
  if (lastDay === today) return 'Last day today';
  const d = new Date(`${lastDay}T00:00:00Z`);
  return `Last day ${(lastDay.slice(0, 4) === today.slice(0, 4) ? DAY_MONTH : DAY_MONTH_YEAR).format(d)}`;
}

/** The blocks-on-someone-not-planned refusal of Publish / Schedule (409, code NOT_PLANNED), or null for any other error. */
export function notPlannedRefusalOf(e: unknown): NotPlanned | null {
  if (!(e instanceof ApiError) || e.status !== 409 || (e.code !== NOT_PLANNED_CODE && e.body?.code !== NOT_PLANNED_CODE)) return null;
  const count = Number(e.body?.count);
  const people = Array.isArray(e.body?.people) ? (e.body!.people as NotPlanned['people']) : [];
  return count > 0 && people.length ? { count, people } : null;
}

/** The Planner's staff at this branch: active, planned (or a placeholder) and working here — the one copy for every list. */
export function plannedTeachers<T extends Pick<Teacher, 'id' | 'isActive' | 'branchIds'>>(all: T[], isPlanned: (id: string) => boolean, branchId: string | null): T[] {
  return all.filter(t => t.isActive && isPlanned(t.id) && (!branchId || (t.branchIds ?? []).includes(branchId)));
}

const WEEKDAY_DAY_MONTH = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
/** Details → Teachers and the chip's hover line: "Last day: Wed 31 Dec" ("Last day: today" on the day). */
export function lastDayLine(lastDay: string, today: string): string {
  if (lastDay === today) return 'Last day: today';
  const d = new Date(`${lastDay}T00:00:00Z`);
  const year = lastDay.slice(0, 4) === today.slice(0, 4) ? '' : ` ${lastDay.slice(0, 4)}`;
  return `Last day: ${WEEKDAY_DAY_MONTH.format(d).replace(',', '')}${year}`;
}
