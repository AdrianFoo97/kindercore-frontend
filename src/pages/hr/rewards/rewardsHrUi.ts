import type { HrRedemption, HrRedemptionView } from '../../../api/points.js';

// HR's Rewards to deliver (FB-102 F2 §6): the view in the address, how long a reward has waited, the leavers banner,
// and the copy that waits on an open question. Pure, so it's tested apart from the screen.

/** `?view=use|delivered|cancelled`; anything else (or nothing) is To deliver. */
export function parseView(param: string | null): HrRedemptionView {
  return param === 'use' || param === 'delivered' || param === 'cancelled' ? param : 'open';
}

/**
 * The banner over the views: rewards still to deliver for staff who are leaving (a Last Working Day ahead) and for staff
 * who have left. Each is null at 0.
 */
export function leaverCounts(open: Pick<HrRedemption, 'lastWorkingDay' | 'hasLeft'>[]): { leaving: number; left: number } {
  let leaving = 0;
  let left = 0;
  for (const r of open) {
    if (r.hasLeft) left += 1;
    else if (r.lastWorkingDay) leaving += 1;
  }
  return { leaving, left };
}

/** The banner's sentences, each with its bold part first. */
export function leaverSentences({ leaving, left }: { leaving: number; left: number }): { bold: string; rest: string }[] {
  const out: { bold: string; rest: string }[] = [];
  if (leaving === 1) out.push({ bold: '1 reward', rest: ' is for someone who is leaving. Deliver it before their last day.' });
  else if (leaving > 1) out.push({ bold: `${leaving} rewards`, rest: ' are for staff who are leaving. Deliver them before their last day.' });
  if (left === 1) out.push({ bold: '1 reward', rest: ' is for someone who has left. Deliver it or cancel it.' });
  else if (left > 1) out.push({ bold: `${left} rewards`, rest: ' are for staff who have left. Deliver or cancel them.' });
  return out;
}

/**
 * Who reads HR's reason for cancelling — open question Q18. This wording is true whichever way it's answered; swap it
 * once it is ("Only Mei and HR see this." for (b)).
 */
export const CANCEL_REASON_HINT = (firstName: string): string => `${firstName} is told this reason.`;

export const OWN_REWARD = 'You can’t deliver or cancel your own reward.';
/** How a sentence names the person: their first name, or "the staff member" when the record has no name. */
export const personWord = (teacherName: string | null): { who: string; Who: string; whose: string } => {
  if (!teacherName) return { who: 'the staff member', Who: 'The staff member', whose: 'the staff member’s' };
  const first = teacherName.trim().split(/\s+/)[0] || teacherName;
  return { who: first, Who: first, whose: `${first}’s` };
};

export const OWN_REWARD_LINE = 'Your own reward. Someone else in HR delivers or cancels it.';
/** Nobody approves or declines their own ask to use a reward. */
export const OWN_USE = 'You can’t approve or decline your own reward.';

/** The one line shown when someone got there first (a 409 with who and when): "Nur already delivered this on 3 Dec." */
export function alreadyDoneLine(body: Record<string, unknown> | undefined, fmt: (iso: string) => string): string | null {
  if (!body) return null;
  const by = typeof body.deliveredByName === 'string' ? body.deliveredByName : typeof body.cancelledByName === 'string' ? body.cancelledByName : null;
  const at = typeof body.deliveredAt === 'string' ? body.deliveredAt : typeof body.cancelledAt === 'string' ? body.cancelledAt : null;
  const verb = 'deliveredAt' in body ? 'already delivered' : 'cancelledAt' in body ? 'cancelled' : null;
  if (!verb) return null;
  return `${by ?? 'Someone'} ${verb} this${at ? ` on ${fmt(at)}` : ''}.`;
}
