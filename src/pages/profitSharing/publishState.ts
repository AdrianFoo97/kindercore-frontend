import type { PublishFigures, PublishMonth } from '../../api/profitSharePublish.js';
import type { PoolEligibility } from '../../api/finance.js';

// Profit sharing and the annual bonus — what each month shows, on the Analysis pages (Finance) and on staff's Pay →
// Pools. One month of one kind at a time (ADR 0090). Pure, so it's unit-tested.

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Analysis → Profit Sharing / Annual Bonus: a month's state, and what the person may do with it. */
export type PublishRowState = 'published' | 'ready' | 'not-finished';

export function publishRowState(m: PublishMonth): PublishRowState {
  if (m.published) return 'published';
  return m.finished ? 'ready' : 'not-finished';
}

const sen = (n: number) => Math.round(n * 100);

/** Two outcomes differ: the target, or the amount to the sen. */
export const outcomesDiffer = (a: PublishFigures, b: PublishFigures): boolean => a.hit !== b.hit || sen(a.amount) !== sen(b.amount);

/** A month's suggestion now: its live target and amount. */
export const liveSuggestion = (m: PublishMonth): PublishFigures => ({ hit: m.liveHit, amount: m.liveAmount });

/**
 * The figures moved after it was published (e.g. costs corrected): today's suggestion against the suggestion when it was
 * published — never against the published amounts, which may differ on purpose (ADR 0069).
 */
export function changedSincePublished(m: PublishMonth): boolean {
  return !!m.published && outcomesDiffer(liveSuggestion(m), m.published.suggested);
}

/** The amount to suggest when Finance picks "Hit target": the live one on a month that hit, else the server's if-hit. */
export const hitAmount = (m: PublishMonth): number => (m.liveHit ? m.liveAmount : m.suggestedIfHit.amount);

/** The longest reason, publish or take back (the server's MAX_REASON). */
export const MAX_PUBLISH_REASON = 500;

/** The most a month can publish (RM) — the server's MAX_PUBLISH_AMOUNT, same words when refused. */
export const MAX_PUBLISH_AMOUNT = 1_000_000;

/** RM typed into a box: a number with up to two decimals, 0 or more. */
const AMOUNT = /^\d+(\.\d{1,2})?$/;

/** What's wrong with a typed amount, or null. Kept as typed: never rounded or cut. */
export function amountProblem(text: string, which: 'pool' | 'bonus'): string | null {
  const t = text.trim();
  if (!t) return which === 'pool' ? 'Enter the team pool.' : 'Enter the annual bonus.';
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
 *  "in Q3 2026", "this year", "in 2025". `past`: a period that isn't this one reads "You were eligible in 2026" (ADR 0092). */
export function eligibilityLine(eligibility: PoolEligibility, pool: 'teamPool' | 'annualBonus', when = pool === 'teamPool' ? 'this quarter' : 'this year', past = false): string {
  if (eligibility === 'excluded') return pool === 'teamPool' ? 'Not part of profit sharing' : 'Not part of the annual bonus';
  if (eligibility === 'eligible') return past ? `You were eligible ${when}` : `You’re eligible ${when}`;
  return `Not eligible ${when}`;
}

const STAFF_MONTH_WORDS: Record<StaffMonthState, string> = {
  hit: 'hit target', missed: 'missed target', 'not-published': 'not published', upcoming: 'upcoming',
};

/** A pool's month track in words, for a screen reader: "October hit target, November not published, December upcoming". */
export function poolTrackLabel(months: { monthIdx: number; hit: boolean; published?: boolean }[], year: number, today: Date): string {
  return months.map(m => `${MONTH_NAMES[m.monthIdx]} ${STAFF_MONTH_WORDS[staffMonthState(m, year, today)]}`).join(', ');
}
