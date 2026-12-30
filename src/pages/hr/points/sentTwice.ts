import { ApiError } from '../../../api/client.js';

// One confirm counts once (ADR 0047): what Grant points and Deduct points say when the server answers that an earlier send
// with the same id already went through. The words are the screen's, never the server's message (UI-CONVENTIONS §5 Staff
// points, "Sent twice"). An earlier grant or deduction is named by the sign of what was saved, not by the pop-up that's open.

export type Earlier = { amount: number; label: string } | { removed: true };

/** The earlier send an ALREADY_SENT refusal names; null for any other answer. */
export function earlierOf(e: unknown): Earlier | null {
  if (!(e instanceof ApiError) || e.code !== 'ALREADY_SENT') return null;
  const b = e.body ?? {};
  if (b.removed) return { removed: true };
  return { amount: Number(b.amount), label: String(b.label ?? '') };
}

export { idWasUsed } from '../../../utils/requestIds.js';

const pts = (n: number) => Math.abs(n).toLocaleString('en-MY');

/** What Grant points says about `who`'s earlier send. */
export function earlierGrantLine(who: string, earlier: Earlier): string {
  if ('removed' in earlier) return `What you sent ${who} earlier went through and was later removed, so nothing was given now. To grant this, choose ${who} again.`;
  // Grant and Deduct keep separate ids, so a grant's id only ever names an earlier grant.
  return `Your earlier grant to ${who} went through — ${pts(earlier.amount)} happiness points for “${earlier.label}” — so nothing more was given. To grant this too, choose ${who} again.`;
}

/** What Deduct points says about `who`'s earlier send. */
export function earlierDeductLine(who: string, earlier: Earlier): string {
  if ('removed' in earlier) return `What you sent ${who} earlier went through and was later removed, so nothing was taken now. To deduct this, press Deduct again.`;
  return `Your earlier deduction from ${who} went through — ${pts(earlier.amount)} happiness points for “${earlier.label}” — so nothing more was taken. To take this too, press Deduct again.`;
}
