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

/** "Mei’s 4th request for Aisyah under this rule in December." — the month it was sent, never "this month" (BR-PTS-226). */
export function howOftenText(r: Pick<WaitingPointsRequest, 'requesterName' | 'colleague' | 'ordinal' | 'sentMonth'>): string {
  return `${firstNameOf(r.requesterName)}’s ${ordinalWord(r.ordinal)} request for ${firstNameOf(r.colleague.name)} under this rule in ${monthNames(r.sentMonth)[0]}.`;
}

/** "2 others asked for the same." / "1 other …" / "None". */
export const alsoWaitingText = (n: number): string =>
  n <= 0 ? 'None' : `${n} ${n === 1 ? 'other' : 'others'} asked for the same.`;

/** "Mei for Aisyah: 2 · Aisyah for Mei: 1", or "None between them". */
export function approvedText(r: Pick<WaitingPointsRequest, 'requesterName' | 'colleague' | 'approvedThisYear'>): string {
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
    case 'WITHDRAWN': return `${firstNameOf(r.requesterName)} withdrew this request.`;
    case 'CLOSED': return `${firstNameOf(r.colleague.name)} has left, so this closed.`;
    default: return 'This request is no longer waiting.';
  }
}
