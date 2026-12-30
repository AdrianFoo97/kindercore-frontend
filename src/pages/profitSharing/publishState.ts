import type { PublicationMonth, PublishSuggestion } from '../../api/profitSharePublish.js';
import type { PoolEligibility } from '../../api/finance.js';

// Profit sharing — what each month shows, on the Analysis page (Finance) and
// on staff's Pay → Pools. Pure, so it's unit-tested.

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Analysis → Profit Sharing: a month's state, and what the person may do with it. */
export type PublishRowState = 'published' | 'ready' | 'not-finished';

export function publishRowState(m: PublicationMonth): PublishRowState {
  if (m.published) return 'published';
  return m.finished ? 'ready' : 'not-finished';
}

const sen = (n: number) => Math.round(n * 100);

/** Two outcomes differ: the target, or either amount to the sen. */
export const outcomesDiffer = (a: PublishSuggestion, b: PublishSuggestion): boolean =>
  a.hit !== b.hit || sen(a.pool) !== sen(b.pool) || sen(a.bonus) !== sen(b.bonus);

/** A month's suggestion now: its live target and amounts. */
export const liveSuggestion = (m: PublicationMonth): PublishSuggestion => ({ hit: m.liveHit, pool: m.livePool, bonus: m.liveBonus });

/**
 * The figures moved after it was published (e.g. costs corrected): today's suggestion against the suggestion when it was
 * published — never against the published amounts, which may differ on purpose (ADR 0069).
 */
export function changedSincePublished(m: PublicationMonth): boolean {
  return !!m.published && outcomesDiffer(liveSuggestion(m), m.published.suggested);
}

/** The amounts to suggest when Finance picks "Hit target": the live ones on a month that hit, else the server's if-hit. */
export const hitAmounts = (m: PublicationMonth): { pool: number; bonus: number } =>
  m.liveHit ? { pool: m.livePool, bonus: m.liveBonus } : m.suggestedIfHit;

/** The longest reason, publish or take back (the server's MAX_REASON). */
export const MAX_PUBLISH_REASON = 500;

/** The most a month can publish into either pool (RM) — the server's MAX_PUBLISH_AMOUNT, same words when refused. */
export const MAX_PUBLISH_AMOUNT = 1_000_000;

/** RM typed into a box: a number with up to two decimals, 0 or more. */
const AMOUNT = /^\d+(\.\d{1,2})?$/;

/** What's wrong with a typed amount, or null. Kept as typed: never rounded or cut. */
export function amountProblem(text: string, which: 'pool' | 'bonus'): string | null {
  const t = text.trim();
  if (!t) return which === 'pool' ? 'Enter the team pool.' : 'Enter the annual-bonus contribution.';
  if (!AMOUNT.test(t)) return 'Enter an amount like 1500.00.';
  return Number(t) > MAX_PUBLISH_AMOUNT ? 'Up to RM 1,000,000.00.' : null;
}

/** A typed amount as RM — only once amountProblem says it's fine. */
export const typedAmount = (text: string): number => Number(text.trim());

/** A reason over the limit (flagged, never cut), or null. */
export function reasonLengthProblem(reason: string): string | null {
  const length = reason.trim().length;
  return length > MAX_PUBLISH_REASON ? `Keep the reason to ${MAX_PUBLISH_REASON} characters (${length} now).` : null;
}

/** What's wrong with the reason a publish that differs from the suggestion must give, or null. */
export const reasonProblem = (reason: string): string | null =>
  reason.trim() ? reasonLengthProblem(reason) : 'Give a reason for the change.';

/** Staff's Pay → Pools: a month is shown only once published; until then it's not published (once it has begun — the
 *  month we're in included) or upcoming. One rule for the bars and their screen-reader label. */
export type StaffMonthState = 'hit' | 'missed' | 'not-published' | 'upcoming';

export function staffMonthState(m: { monthIdx: number; hit: boolean; published?: boolean }, year: number, today: Date): StaffMonthState {
  if (m.published) return m.hit ? 'hit' : 'missed';
  const begun = year < today.getFullYear() || (year === today.getFullYear() && m.monthIdx <= today.getMonth());
  return begun ? 'not-published' : 'upcoming';
}

/** A month chip's word on both pool pages while it shows no result — one copy, so the pages can't drift. */
export const STAFF_MONTH_CHIP_WORD: Record<Exclude<StaffMonthState, 'hit' | 'missed'>, string> = {
  'not-published': 'Waiting', upcoming: 'Upcoming',
};

/** The pool pages' one line on whether this person is in the split (never their share or weight). `when`: "this quarter",
 *  "in Q3 2026", "this year", "in 2025". */
export function eligibilityLine(eligibility: PoolEligibility, pool: 'teamPool' | 'annualBonus', when = pool === 'teamPool' ? 'this quarter' : 'this year'): string {
  if (eligibility === 'excluded') return pool === 'teamPool' ? 'Not part of profit sharing' : 'Not part of the annual bonus';
  return eligibility === 'eligible' ? `You’re eligible ${when}` : `Not eligible ${when}`;
}

const STAFF_MONTH_WORDS: Record<StaffMonthState, string> = {
  hit: 'hit target', missed: 'missed target', 'not-published': 'not published', upcoming: 'upcoming',
};

/** A pool's month track in words, for a screen reader: "October hit target, November not published, December upcoming". */
export function poolTrackLabel(months: { monthIdx: number; hit: boolean; published?: boolean }[], year: number, today: Date): string {
  return months.map(m => `${MONTH_NAMES[m.monthIdx]} ${STAFF_MONTH_WORDS[staffMonthState(m, year, today)]}`).join(', ');
}
