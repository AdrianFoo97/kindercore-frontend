import { LEDGER_KIND_WORD } from '../../../constants/pointsMeta.js';
import { POINTS_LIMITS, pointsProblem, type PointChange, type PointTransaction } from '../../../api/points.js';
import { fmtDay } from '../../rewards/rewardsUi.js';
import { malaysiaDay } from '../../../utils/malaysiaDate.js';
import { ONLY_WHOLE_SCHOOL_CORRECTS } from './pointsHrUi.js';

// HR's page of one person (FB-102 F1 §4–5): what a history row says, why it can't be corrected, what a correction may
// be, and how the Changes log words each entry. Pure, so the rules are tested apart from the screen.

/** Only a grant or a deduction is corrected or removed; spent, returned and lapsed points are not (BR-PTS-8). */
export const isCorrectable = (t: Pick<PointTransaction, 'kind'>): boolean => t.kind === 'earned' || t.kind === 'deducted';

/** A row's "What": a grant's reason as written; any other kind leads with its word ("Deduction: Late"). */
export function rowWhat(t: Pick<PointTransaction, 'kind' | 'label'>): string {
  const word = LEDGER_KIND_WORD[t.kind];
  if (t.kind === 'lapsed') return word ?? t.label;
  return word ? `${word}: ${t.label}` : t.label;
}

export const CORRECT_NEEDS_GRANT = 'Correcting points needs “Grant points” too.';
const KIND_REASON: Partial<Record<PointTransaction['kind'], string>> = {
  redeemed: 'Points spent on a reward can’t be changed. To give them back, cancel the reward in Rewards to deliver, if it hasn’t been delivered yet.',
  refunded: 'Points back from a cancelled reward can’t be changed.',
  lapsed: 'Lapsed points can’t be changed.',
};

/**
 * Why this row's Correct… / Remove… are off, or null when they're on — the person's own reason first (their own
 * points, or they've left), then the row's kind, then the reader's access.
 */
export function correctBlocker(t: Pick<PointTransaction, 'kind'>, ctx: { personReason: string | null; canCorrect: boolean; wholeSchool: boolean }): string | null {
  if (ctx.personReason) return ctx.personReason;
  const kind = KIND_REASON[t.kind];
  if (kind) return kind;
  if (!ctx.canCorrect) return ctx.wholeSchool ? CORRECT_NEEDS_GRANT : ONLY_WHOLE_SCHOOL_CORRECTS;
  return null;
}

/**
 * What's wrong with a corrected number of points, or null when it's fine. Always typed as a positive number; worked out
 * from the balance on screen (the server has the final word). A grant can't drop below what's been spent; a deduction
 * can't take the balance below zero.
 */
export function correctPointsProblem(text: string, row: { kind: 'earned' | 'deducted'; delta: number }, balance: number, who: string): string | null {
  const t = text.trim();
  if (t.startsWith('-') || t.startsWith('−')) {
    return row.kind === 'earned'
      ? 'A grant stays a grant. Remove it and make a deduction instead.'
      : 'A deduction stays a deduction. Remove it and grant points instead.';
  }
  const plain = pointsProblem(text, 1, POINTS_LIMITS.grantMax);
  if (plain) return plain;
  const n = Number(t);
  const old = Math.abs(row.delta);
  if (row.kind === 'earned') {
    const min = old - balance;
    if (n < min) return `${who} has spent some of these points. Use ${min.toLocaleString('en-MY')} or more.`;
  } else {
    const max = Math.min(old + balance, POINTS_LIMITS.grantMax);
    if (n > max) return `That would take ${who} below zero. Deduct ${max.toLocaleString('en-MY')} or fewer.`;
  }
  return null;
}

/** Removing a grant would take the balance below zero: it can't be removed. */
export const removeWouldGoNegative = (t: Pick<PointTransaction, 'kind' | 'delta'>, balance: number): boolean =>
  t.kind === 'earned' && t.delta > balance;

/** One entry of the Changes log, in words: "Corrected" + "by Nur on 14 Nov", what changed (one line per fact), and why. */
export function changeLines(c: PointChange): { verb: string; head: string; facts: { from: string; to: string | null; label?: string }[]; reason: string } {
  const verb = c.action === 'removed' ? 'Removed' : 'Corrected';
  const day = fmtDay(malaysiaDay(new Date(c.changedAt)));
  const head = c.changedByName ? `by ${c.changedByName} on ${day}` : `on ${day}`;
  const named = (label: string, delta: number) => (delta < 0 ? `Deduction: ${label}` : label);
  if (c.action === 'removed') {
    return { verb, head, facts: [{ from: `${named(c.oldLabel, c.oldDelta)}, ${pts(c.oldDelta)}`, to: null }], reason: c.reason };
  }
  const label = c.newLabel ?? c.oldLabel;
  const facts: { from: string; to: string | null; label?: string }[] = [];
  if (c.newDelta !== null && c.newDelta !== c.oldDelta) {
    facts.push({ label: `${named(label, c.newDelta)}: `, from: Math.abs(c.oldDelta).toLocaleString('en-MY'), to: pts(c.newDelta) });
  }
  if (c.newLabel !== null && c.newLabel !== c.oldLabel) facts.push({ from: `“${c.oldLabel}”`, to: `“${c.newLabel}”` });
  if (!facts.length) facts.push({ from: 'Note changed', to: null });
  return { verb, head, facts, reason: c.reason };
}

const pts = (delta: number) => {
  const n = Math.abs(delta);
  return `${n.toLocaleString('en-MY')} ${n === 1 ? 'point' : 'points'}`;
};
