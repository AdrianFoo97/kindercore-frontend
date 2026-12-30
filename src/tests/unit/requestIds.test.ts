import { describe, it, expect, beforeEach } from 'vitest';
import { ApiError } from '../../api/client.js';
import { forgetRequestId, idWasUsed, newRequestId, purposeOf, requestIdFor, usedUp } from '../../utils/requestIds.js';
import { earlierDeductLine, earlierGrantLine, earlierOf } from '../../pages/hr/points/sentTwice.js';

// One confirm counts once (ADR 0047): a redeem or a grant sends an id the screen made, kept per signed-in account and per
// thing sent until the server says it was used — so a confirm after a lost answer sends the same id and can't spend or
// give twice. And what Grant points / Deduct points say when the server answers that an earlier send went through.

const signIn = (id: string) => localStorage.setItem('user', JSON.stringify({ id, email: `${id}@kindertech.test`, name: id, role: 'USER' }));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  signIn('u-lee');
  forgetRequestId(purposeOf.grant('t-mia'));
});

describe('Request ids — one confirm counts once', () => {
  it('makes a lower-case version-4 UUID the server accepts, a new one each time', () => {
    const ids = new Set(Array.from({ length: 50 }, newRequestId));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(UUID);
  });

  it('keeps the same id for the same send until the server says it was used, then makes a new one', () => {
    const first = requestIdFor(purposeOf.grant('t-mia'));
    expect(requestIdFor(purposeOf.grant('t-mia'))).toBe(first);
    forgetRequestId(purposeOf.grant('t-mia'));
    expect(requestIdFor(purposeOf.grant('t-mia'))).not.toBe(first);
  });

  it('keeps one id per thing sent — each person granted to or deducted from, each reward redeemed — and per signed-in account', () => {
    const ids = [purposeOf.grant('t-mia'), purposeOf.grant('t-ben'), purposeOf.deduct('t-mia'), purposeOf.redeem('t-mia', 'r-1'), purposeOf.redeem('t-mia', 'r-2')].map(requestIdFor);
    expect(new Set(ids).size).toBe(5);
    signIn('u-hope');
    expect(requestIdFor(purposeOf.grant('t-mia'))).not.toBe(ids[0]);
    signIn('u-lee');
    expect(requestIdFor(purposeOf.grant('t-mia'))).toBe(ids[0]);
  });

  it('survives a reload: the id is kept in the tab’s session', () => {
    const id = requestIdFor(purposeOf.redeem('t-mia', 'r-1'));
    expect(Object.values({ ...sessionStorage })).toContain(id);
  });

  it('uses the id up only on a reply that says it was used; any other failure keeps it for the next confirm', () => {
    expect(usedUp(new ApiError('x', 409, 'ALREADY_SENT'))).toBe(true);
    expect(usedUp(new ApiError('x', 409, 'REQUEST_ID_USED'))).toBe(true);
    for (const other of [new ApiError('x', 409, 'PRICE_CHANGED'), new ApiError('x', 500), new Error('offline'), null]) expect(usedUp(other)).toBe(false);
    expect(idWasUsed(new ApiError('x', 409, 'REQUEST_ID_USED'))).toBe(true);
    expect(idWasUsed(new ApiError('x', 409, 'ALREADY_SENT'))).toBe(false);
  });
});

describe('Sent twice — what Grant points and Deduct points say', () => {
  it('reads the earlier send from an ALREADY_SENT answer, and nothing from any other', () => {
    expect(earlierOf(new ApiError('Already sent', 409, 'ALREADY_SENT', { amount: 20, label: 'Helped a colleague' }))).toEqual({ amount: 20, label: 'Helped a colleague' });
    expect(earlierOf(new ApiError('Already sent', 409, 'ALREADY_SENT', { removed: true }))).toEqual({ removed: true });
    expect(earlierOf(new ApiError('x', 409, 'REQUEST_ID_USED'))).toBeNull();
    expect(earlierOf(new Error('x'))).toBeNull();
  });

  it('says the earlier grant went through, with its points and reason, or that it was later removed', () => {
    expect(earlierGrantLine('Mia', { amount: 1500, label: 'Helped a colleague' }))
      .toBe('Your earlier grant to Mia went through — 1,500 happiness points for “Helped a colleague” — so nothing more was given. To grant this too, choose Mia again.');
    expect(earlierGrantLine('Mia', { removed: true }))
      .toBe('What you sent Mia earlier went through and was later removed, so nothing was given now. To grant this, choose Mia again.');
  });

  it('says the earlier deduction went through, its points without a minus sign, or that it was later removed', () => {
    expect(earlierDeductLine('Mia', { amount: -20, label: 'Late' }))
      .toBe('Your earlier deduction from Mia went through — 20 happiness points for “Late” — so nothing more was taken. To take this too, press Deduct again.');
    expect(earlierDeductLine('Mia', { removed: true }))
      .toBe('What you sent Mia earlier went through and was later removed, so nothing was taken now. To deduct this, press Deduct again.');
  });
});
