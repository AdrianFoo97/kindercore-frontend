import type { WaitingPointsRequest } from '../../../api/points.js';
import { shortDay } from '../../../utils/lastDay.js';
import { malaysiaDay } from '../../../utils/malaysiaDate.js';
import { monthNames } from '../../rewards/requestForm.js';
import { firstNameOf } from './pointsHrUi.js';

// A colleague's points request, as its decider reads it (ADR 0045 piece 6; UI-CONVENTIONS §5 "Staff points gets two
// views"): the facts in the Review pop-up and the words for a request changed meanwhile. Plain facts, never a warning.

/** 1 → "first", then "2nd", "3rd", "4th" … "11th", "21st", "22nd" … "31st". */
export function ordinalWord(n: number): string {
  if (n <= 1) return 'first';
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}

/**
 * "Mei’s 4th nomination of Aisyah under this rule in December." — the month it was sent, never "this month" (BR-PTS-226).
 * For yourself (ADR 0055): "Aisyah’s 2nd self-nomination under this rule in December."
 */
export function howOftenText(r: Pick<WaitingPointsRequest, 'requesterName' | 'colleague' | 'ordinal' | 'sentMonth' | 'self'>): string {
  const month = monthNames(r.sentMonth)[0];
  const nth = ordinalWord(r.ordinal);
  if (r.self) return `${firstNameOf(r.colleague.name)}’s ${nth} self-nomination under this rule in ${month}.`;
  return `${firstNameOf(r.requesterName)}’s ${nth} nomination of ${firstNameOf(r.colleague.name)} under this rule in ${month}.`;
}

/** "2 others nominated the same." / "1 other …" / "None". */
export const alsoWaitingText = (n: number): string =>
  n <= 0 ? 'None' : `${n} ${n === 1 ? 'other' : 'others'} nominated the same.`;

/**
 * The same for a self-nomination: "1 other waiting for Aisyah under this rule." / "None". The server doesn't say how many
 * of those are self-nominations, so the spec's "…, 1 of them self-nominated" isn't drawn.
 */
export const selfWaitingText = (n: number, name: string): string =>
  n <= 0 ? 'None' : `${n} ${n === 1 ? 'other' : 'others'} waiting for ${firstNameOf(name)} under this rule.`;

/** For yourself, in place of Approved this year (BR-PTS-251): "Points under this rule 2 times in December." / "None in December". */
export function givenThisMonthText(r: Pick<WaitingPointsRequest, 'givenThisMonth' | 'sentMonth'>): string {
  const n = r.givenThisMonth ?? 0;
  const month = monthNames(r.sentMonth)[0];
  if (n <= 0) return `None in ${month}`;
  return `Points under this rule ${n === 1 ? 'once' : `${n} times`} in ${month}.`;
}

/** "Mei for Aisyah: 2 · Aisyah for Mei: 1", or "None between them" (none at all for a self-nomination, which has no counts). */
export function approvedText(r: Pick<WaitingPointsRequest, 'requesterName' | 'colleague' | 'approvedThisYear'>): string {
  if (!r.approvedThisYear) return 'None between them';
  const { toThem, fromThem } = r.approvedThisYear;
  if (toThem + fromThem === 0) return 'None between them';
  const asker = firstNameOf(r.requesterName);
  const them = firstNameOf(r.colleague.name);
  return `${asker} for ${them}: ${toThem} · ${them} for ${asker}: ${fromThem}`;
}

/** Why it can't be approved now, in the pop-up: the rule was switched off or deleted (BR-PTS-177). Decline still works. */
export function ruleOffText(rule: WaitingPointsRequest['rule']): string | null {
  if (rule === null) return 'This earning rule was deleted, so it can’t be approved.';
  return rule.active ? null : 'This earning rule is inactive, so it can’t be approved.';
}

/** The same, short, under the rule in the list. */
export function ruleOffShort(rule: WaitingPointsRequest['rule']): string | null {
  if (rule === null) return 'Rule deleted. Only Decline is possible.';
  return rule.active ? null : 'Rule inactive. Only Decline is possible.';
}

/** The day it was asked, as the list shows it: Malaysian. */
export const requestDay = (createdAt: string): string => malaysiaDay(new Date(createdAt));

/** Someone else decided it first (409 ALREADY_DECIDED): who and when, or what ended it. */
export function alreadyDecidedText(
  d: { status?: string; decidedByName?: string | null; endedAt?: string | null },
  r: Pick<WaitingPointsRequest, 'requesterName' | 'colleague'>,
  today: string,
): string {
  const when = d.endedAt ? ` on ${shortDay(malaysiaDay(new Date(d.endedAt)), today)}` : '';
  const by = d.decidedByName ? firstNameOf(d.decidedByName) : 'Someone';
  switch (d.status) {
    case 'APPROVED': return `${by} already approved this${when}.`;
    case 'DECLINED': return `${by} already declined this${when}.`;
    case 'WITHDRAWN': return `${firstNameOf(r.requesterName)} withdrew this nomination.`;
    case 'CLOSED': return `${firstNameOf(r.colleague.name)} has left, so this closed.`;
    default: return 'This nomination is no longer waiting.';
  }
}

/**
 * The approver's reminder (BR-PTS-181, 235): with files, it covers what they show too — "If the words or photos show an
 * incident, …". `filesNoun` is the files still there ('' for none).
 */
export const incidentReminderText = (filesNoun: string): string => filesNoun
  ? `If the words or ${filesNoun} show an incident, check that it’s in the Incident Log.`
  : 'If this describes an incident, check that it’s in the Incident Log.';

/** Who sent it, as the list and the pop-up show it: "Mei", or "Self-nominated" for a nomination for yourself (BR-PTS-251). */
export const nominatedBy = (r: Pick<WaitingPointsRequest, 'requesterName' | 'self'>): string =>
  (r.self ? 'Self-nominated' : firstNameOf(r.requesterName));

/**
 * What the notice adds after "Aisyah gets 20 points": with files and a core value (so a moment the person can open them
 * from, BR-PTS-241), that they can see them; without a core value there's no moment, so nobody sees them.
 */
export function approveNoticeTail(asker: string, filesNoun: string, makesMoment: boolean): string {
  return filesNoun && makesMoment
    ? `, is told ${asker} nominated them, and can see the ${filesNoun}.`
    : ` and is told ${asker} nominated them.`;
}
