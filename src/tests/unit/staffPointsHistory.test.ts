import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import {
  CORRECT_NEEDS_GRANT, changeLines, correctBlocker, correctPointsProblem, isCorrectable, removeWouldGoNegative, rowWhat,
} from '../../pages/hr/points/staffPointsHistory.js';
import { ONLY_WHOLE_SCHOOL_CORRECTS, OWN_POINTS } from '../../pages/hr/points/pointsHrUi.js';
import type { PointChange, PointTransaction } from '../../api/points.js';

// HR's page of one person (FB-102 F1 §4–5; points-rewards.md BR-PTS-8, 36, 103, 104; AC-PTS-121 to 123): what a history
// row says, why Correct… / Remove… are off, what a correction may be, and how the Changes log words each entry.
// The clock is fixed at 18 December 2026 so the Changes log's days read without a year.

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-18T04:00:00Z')); });
afterAll(() => { vi.useRealTimers(); });

const KINDS: PointTransaction['kind'][] = ['earned', 'deducted', 'redeemed', 'refunded', 'lapsed'];
const LEFT = 'Amelia left on 27 Nov, so Amelia’s points can’t change.';
const HR_WITH_GRANT = { personReason: null, canCorrect: true, wholeSchool: true };

describe('A person’s points history — which rows can be corrected (BR-PTS-8)', () => {
  it('lets only a grant or a deduction be corrected or removed — never spent, returned or lapsed points', () => {
    expect(KINDS.filter(kind => isCorrectable({ kind }))).toEqual(['earned', 'deducted']);
  });

  it('words a grant as its reason, and leads any other row with its kind — a lapse is just “Points lapsed”', () => {
    expect(rowWhat({ kind: 'earned', label: 'Great parent feedback' })).toBe('Great parent feedback');
    expect(rowWhat({ kind: 'deducted', label: 'Late' })).toBe('Deduction: Late');
    expect(rowWhat({ kind: 'redeemed', label: 'Coffee voucher' })).toBe('Redeemed: Coffee voucher');
    expect(rowWhat({ kind: 'refunded', label: 'Coffee voucher' })).toBe('Redemption cancelled: Coffee voucher');
    expect(rowWhat({ kind: 'lapsed', label: 'anything' })).toBe('Points lapsed');
  });
});

describe('A person’s points history — why Correct… and Remove… are off (AC-PTS-119, 121)', () => {
  it('gives the person’s own reason first — their own points, or they’ve left — whatever the row and the reader’s access', () => {
    for (const kind of KINDS) {
      expect(correctBlocker({ kind }, { personReason: OWN_POINTS, canCorrect: false, wholeSchool: false }), kind).toBe(OWN_POINTS);
      expect(correctBlocker({ kind }, { personReason: LEFT, canCorrect: true, wholeSchool: true }), kind).toBe(LEFT);
    }
  });

  it('then the row’s kind: spent points point to Rewards to deliver, returned and lapsed points can’t change — even for a reader who couldn’t correct anyway', () => {
    const noAccess = { personReason: null, canCorrect: false, wholeSchool: false };
    for (const ctx of [HR_WITH_GRANT, noAccess]) {
      expect(correctBlocker({ kind: 'redeemed' }, ctx)).toBe('Points spent on a reward can’t be changed. To give them back, cancel the reward in Rewards to deliver, if it hasn’t been delivered yet.');
      expect(correctBlocker({ kind: 'refunded' }, ctx)).toBe('Points back from a cancelled reward can’t be changed.');
      expect(correctBlocker({ kind: 'lapsed' }, ctx)).toBe('Lapsed points can’t be changed.');
    }
  });

  it('then the reader’s access: a Team Lead is told to ask HR, whole-school HR without “Grant points” that it needs that too', () => {
    for (const kind of ['earned', 'deducted'] as const) {
      expect(correctBlocker({ kind }, { personReason: null, canCorrect: false, wholeSchool: false })).toBe(ONLY_WHOLE_SCHOOL_CORRECTS);
      expect(correctBlocker({ kind }, { personReason: null, canCorrect: false, wholeSchool: true })).toBe(CORRECT_NEEDS_GRANT);
    }
    expect(ONLY_WHOLE_SCHOOL_CORRECTS).toBe('Only whole-school HR corrects points. Ask HR.');
    expect(CORRECT_NEEDS_GRANT).toBe('Correcting points needs “Grant points” too.');
  });

  it('leaves Correct… and Remove… on for a grant or deduction when whole-school HR with “Grant points” reads someone else’s current points', () => {
    expect(correctBlocker({ kind: 'earned' }, HR_WITH_GRANT)).toBeNull();
    expect(correctBlocker({ kind: 'deducted' }, HR_WITH_GRANT)).toBeNull();
  });
});

describe('A person’s points history — what a correction may be (AC-PTS-122)', () => {
  const grant30 = { kind: 'earned', delta: 30 } as const;
  const deduct30 = { kind: 'deducted', delta: -30 } as const;

  it('takes a plain number of points for a grant or a deduction', () => {
    expect(correctPointsProblem('20', grant30, 100, 'Mei')).toBeNull();
    expect(correctPointsProblem(' 45 ', grant30, 100, 'Mei')).toBeNull();
    expect(correctPointsProblem('10', deduct30, 100, 'Mei')).toBeNull();
    expect(correctPointsProblem('130', deduct30, 100, 'Mei')).toBeNull();
  });

  it('refuses a minus sign — typed or the true minus — saying a grant stays a grant and a deduction stays a deduction', () => {
    for (const text of ['-5', '−5', ' -5']) {
      expect(correctPointsProblem(text, grant30, 100, 'Mei'), text).toBe('A grant stays a grant. Remove it and make a deduction instead.');
      expect(correctPointsProblem(text, deduct30, 100, 'Mei'), text).toBe('A deduction stays a deduction. Remove it and grant points instead.');
    }
  });

  it('asks for 1 to 10,000 whole points like any grant — nothing typed, a fraction, 0 or 10,001', () => {
    expect(correctPointsProblem('', grant30, 100, 'Mei')).toBe('Enter the points.');
    expect(correctPointsProblem('2.5', grant30, 100, 'Mei')).toBe('Use a whole number.');
    expect(correctPointsProblem('0', grant30, 100, 'Mei')).toBe('Use 1 to 10,000 points.');
    expect(correctPointsProblem('10001', deduct30, 100, 'Mei')).toBe('Use 1 to 10,000 points.');
  });

  it('refuses a 30-point grant corrected to 20 when the balance is 5 — “Mei has spent some of these points. Use 25 or more.” — and takes 25', () => {
    expect(correctPointsProblem('20', grant30, 5, 'Mei')).toBe('Mei has spent some of these points. Use 25 or more.');
    expect(correctPointsProblem('24', grant30, 5, 'Mei')).toBe('Mei has spent some of these points. Use 25 or more.');
    expect(correctPointsProblem('25', grant30, 5, 'Mei')).toBeNull();
    // A balance at or above the grant: any size of grant is fine.
    expect(correctPointsProblem('1', grant30, 30, 'Mei')).toBeNull();
  });

  it('refuses a deduction made bigger than the balance allows — “Deduct 35 or fewer.” — with the limit never above 10,000', () => {
    expect(correctPointsProblem('36', deduct30, 5, 'Mei')).toBe('That would take Mei below zero. Deduct 35 or fewer.');
    expect(correctPointsProblem('35', deduct30, 5, 'Mei')).toBeNull();
    expect(correctPointsProblem('2000', { kind: 'deducted', delta: -500 }, 1000, 'Mei')).toBe('That would take Mei below zero. Deduct 1,500 or fewer.');
    // Old + balance is 10,020, but no deduction moves more than 10,000.
    expect(correctPointsProblem('10000', deduct30, 9_990, 'Mei')).toBeNull();
    expect(correctPointsProblem('10001', deduct30, 9_990, 'Mei')).toBe('Use 1 to 10,000 points.');
  });
});

describe('A person’s points history — removing a grant (AC-PTS-122)', () => {
  it('can’t remove a grant bigger than the balance; a grant the balance covers, or any deduction, can be', () => {
    expect(removeWouldGoNegative({ kind: 'earned', delta: 30 }, 5)).toBe(true);
    expect(removeWouldGoNegative({ kind: 'earned', delta: 30 }, 29)).toBe(true);
    expect(removeWouldGoNegative({ kind: 'earned', delta: 30 }, 30)).toBe(false);
    expect(removeWouldGoNegative({ kind: 'deducted', delta: -30 }, 0)).toBe(false);
  });
});

describe('A person’s points history — the Changes log, in words (AC-PTS-123)', () => {
  const change = (over: Partial<PointChange>): PointChange => ({
    id: 'c1', action: 'corrected', oldDelta: 50, newDelta: null, oldLabel: 'Helped at sports day', newLabel: null,
    reason: 'Typed the wrong number', changedByName: 'Nur Aina', changedAt: '2026-11-13T17:00:00Z', ...over,
  });

  it('says who corrected it and on which Malaysian day — 1 am on 14 Nov there, still 13 Nov in UTC — and keeps the reason', () => {
    const lines = changeLines(change({ newDelta: 30 }));
    expect([lines.verb, lines.head, lines.reason]).toEqual(['Corrected', 'by Nur Aina on 14 Nov', 'Typed the wrong number']);
  });

  it('says just the day when the person who changed it had no name', () => {
    expect(changeLines(change({ newDelta: 30, changedByName: null })).head).toBe('on 14 Nov');
  });

  it('words corrected points as “Helped at sports day: 50 → 30 points”, and a deduction with its word — 1 point, not 1 points', () => {
    expect(changeLines(change({ newDelta: 30 })).facts).toEqual([{ label: 'Helped at sports day: ', from: '50', to: '30 points' }]);
    expect(changeLines(change({ oldDelta: -10, newDelta: -1, oldLabel: 'Late' })).facts).toEqual([{ label: 'Deduction: Late: ', from: '10', to: '1 point' }]);
    expect(changeLines(change({ oldDelta: 1500, newDelta: 2000 })).facts).toEqual([{ label: 'Helped at sports day: ', from: '1,500', to: '2,000 points' }]);
  });

  it('words a changed reason as “old” → “new”, and both on two lines when the points changed too, under the new reason', () => {
    expect(changeLines(change({ newLabel: 'Ran sports day' })).facts).toEqual([{ from: '“Helped at sports day”', to: '“Ran sports day”' }]);
    expect(changeLines(change({ newDelta: 30, newLabel: 'Ran sports day' })).facts).toEqual([
      { label: 'Ran sports day: ', from: '50', to: '30 points' },
      { from: '“Helped at sports day”', to: '“Ran sports day”' },
    ]);
  });

  it('says “Note changed” when neither the points nor the reason changed — only HR’s note did', () => {
    expect(changeLines(change({})).facts).toEqual([{ from: 'Note changed', to: null }]);
    expect(changeLines(change({ newDelta: 50, newLabel: 'Helped at sports day' })).facts).toEqual([{ from: 'Note changed', to: null }]);
  });

  it('words a removed grant as what it was and its points, and a removed deduction with its word', () => {
    const removed = changeLines(change({ action: 'removed', oldDelta: 1500 }));
    expect([removed.verb, removed.facts]).toEqual(['Removed', [{ from: 'Helped at sports day, 1,500 points', to: null }]]);
    expect(changeLines(change({ action: 'removed', oldDelta: -1, oldLabel: 'Late' })).facts).toEqual([{ from: 'Deduction: Late, 1 point', to: null }]);
  });
});
