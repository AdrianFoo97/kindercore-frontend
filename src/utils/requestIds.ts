import { ApiError } from '../api/client.js';
import { readSignedInUser } from './signedInUser.js';

// One confirm counts once (ADR 0047). A redeem or a grant sends an id the screen made, and the server writes at most one
// row with it. The id is kept — per signed-in account and per thing sent (a reward, or the person receiving points) — until
// the server says it was used, so a confirm after a lost answer sends the same one and can't spend or give twice.
// Kept in sessionStorage, so it survives going to check and a reload; in memory when that's blocked.

const memory = new Map<string, string>();
const PREFIX = 'kc-request:';

function session(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}

/** A version-4 UUID, lower case. Not crypto.randomUUID: a plain http:// address (a phone on the dev app) doesn't have it. */
export function newRequestId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const keyOf = (purpose: string) => `${PREFIX}${readSignedInUser()?.id ?? 'anon'}:${purpose}`;

/** The id for this send: the one kept from a try that wasn't confirmed, else a new one. */
export function requestIdFor(purpose: string): string {
  const key = keyOf(purpose);
  const store = session();
  let kept: string | null = null;
  try { kept = store?.getItem(key) ?? null; } catch { /* blocked: memory only */ }
  const id = kept ?? memory.get(key) ?? newRequestId();
  memory.set(key, id);
  try { store?.setItem(key, id); } catch { /* blocked: memory only */ }
  return id;
}

/** The server used it (a reply, ALREADY_SENT or REQUEST_ID_USED): the next confirm is a new send. */
export function forgetRequestId(purpose: string): void {
  const key = keyOf(purpose);
  memory.delete(key);
  try { session()?.removeItem(key); } catch { /* blocked */ }
}

/** Did this refusal use the id up? Any other failure keeps it, so the next confirm can't do it twice. */
export const usedUp = (e: unknown): boolean => e instanceof ApiError && (e.code === 'ALREADY_SENT' || e.code === 'REQUEST_ID_USED');

/** The id was someone else's (REQUEST_ID_USED): nothing happened, and the next press is a new send. */
export const idWasUsed = (e: unknown): boolean => e instanceof ApiError && e.code === 'REQUEST_ID_USED';

/** What the send is for — one id per reward redeemed, per person granted to, per person deducted from. */
export const purposeOf = {
  redeem: (teacherId: string, rewardId: string) => `redeem:${teacherId}:${rewardId}`,
  grant: (teacherId: string) => `grant:${teacherId}`,
  deduct: (teacherId: string) => `deduct:${teacherId}`,
};
