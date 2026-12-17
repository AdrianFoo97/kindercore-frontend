import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import {
  LastDayPill, NO_GRANT_ACCESS, OWN_POINTS, firstNameOf, grantBlocker, leftReason, listNames, tooLongText,
} from '../../pages/hr/points/pointsHrUi.js';

// HR's points screens' shared words (FB-102 F1; points-rewards.md BR-PTS-98; AC-PTS-113, 119): why granting or deducting
// is off — your own, then they've left, then no "Grant points" — how a sentence names someone, a field past its limit,
// and the Last Working Day pill. Today is 18 December 2026 (a Malaysian date, as the screens pass it).

const TODAY = '2026-12-18';
const person = (over: Partial<Parameters<typeof grantBlocker>[0]> = {}) => ({ name: 'Amelia Tan', hasLeft: false, lastWorkingDay: null, ...over });

describe('HR’s points screens — naming someone in a sentence', () => {
  it('takes the first word of a name, ignoring spaces around it', () => {
    expect(firstNameOf('Aisyah binti Rahman')).toBe('Aisyah');
    expect(firstNameOf('  Mei   Ling ')).toBe('Mei');
    expect(firstNameOf('Siti')).toBe('Siti');
    expect(firstNameOf('')).toBe('');
  });

  it('lists names as “Aisyah”, “Aisyah and Siti”, “Aisyah, Siti and Hafiz”', () => {
    expect(listNames([])).toBe('');
    expect(listNames(['Aisyah'])).toBe('Aisyah');
    expect(listNames(['Aisyah', 'Siti'])).toBe('Aisyah and Siti');
    expect(listNames(['Aisyah', 'Siti', 'Hafiz'])).toBe('Aisyah, Siti and Hafiz');
  });
});

describe('HR’s points screens — why granting is off (AC-PTS-113, 119)', () => {
  it('says “Amelia left on 27 Nov, so Amelia’s points can’t change.” — with the year outside this one, and no day when none is saved', () => {
    expect(leftReason('Amelia Tan', '2026-11-27', TODAY)).toBe('Amelia left on 27 Nov, so Amelia’s points can’t change.');
    expect(leftReason('Amelia Tan', '2025-11-27', TODAY)).toBe('Amelia left on 27 Nov 2025, so Amelia’s points can’t change.');
    expect(leftReason('Amelia Tan', null, TODAY)).toBe('Amelia left, so Amelia’s points can’t change.');
  });

  it('gives the first reason that applies: your own points, then they’ve left, then no “Grant points” — and none when all is well', () => {
    // Your own, even if you've left and have no "Grant points".
    expect(grantBlocker(person({ own: true, hasLeft: true, lastWorkingDay: '2026-11-27' }), false, TODAY)).toBe(OWN_POINTS);
    // Left, even for a reader without "Grant points".
    expect(grantBlocker(person({ hasLeft: true, lastWorkingDay: '2026-11-27' }), false, TODAY)).toBe('Amelia left on 27 Nov, so Amelia’s points can’t change.');
    expect(grantBlocker(person(), false, TODAY)).toBe(NO_GRANT_ACCESS);
    expect(grantBlocker(person(), true, TODAY)).toBeNull();
    // A Last Working Day still ahead doesn't stop a grant.
    expect(grantBlocker(person({ lastWorkingDay: '2026-12-31' }), true, TODAY)).toBeNull();
  });

  it('words the reasons as the design gives them', () => {
    expect(OWN_POINTS).toBe('These are your points. Nobody grants, deducts or corrects their own.');
    expect(NO_GRANT_ACCESS).toBe('Granting points isn’t part of your access.');
  });
});

describe('HR’s points screens — a field past its limit', () => {
  it('is fine up to the limit, and one character over says “Use 191 characters or fewer.” (thousands with a comma)', () => {
    expect(tooLongText('x'.repeat(191), 191)).toBeNull();
    expect(tooLongText('', 191)).toBeNull();
    expect(tooLongText('x'.repeat(192), 191)).toBe('Use 191 characters or fewer.');
    expect(tooLongText('x'.repeat(2001), 2000)).toBe('Use 2,000 characters or fewer.');
  });
});

describe('HR’s points screens — the Last Working Day pill (AC-PTS-114)', () => {
  const pill = (p: { lastWorkingDay: string | null; hasLeft: boolean }) => render(<LastDayPill {...p} today={TODAY} />).container.textContent;

  it('shows “Last day 31 Dec” ahead, “Left 27 Nov” once passed, “Left” for a removed record with no day, and nothing for anyone else', () => {
    expect(pill({ lastWorkingDay: '2026-12-31', hasLeft: false })).toBe('Last day 31 Dec');
    expect(pill({ lastWorkingDay: TODAY, hasLeft: false })).toBe('Last day today');
    expect(pill({ lastWorkingDay: '2026-11-27', hasLeft: true })).toBe('Left 27 Nov');
    expect(pill({ lastWorkingDay: null, hasLeft: true })).toBe('Left');
    expect(pill({ lastWorkingDay: null, hasLeft: false })).toBe('');
  });
});
