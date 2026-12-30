import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import {
  LastDayPill, NO_GRANT_ACCESS, NO_ONE_IN_LINE, OWN_POINTS, SHORT_REFUSAL, firstNameOf, isPersonRefusal, leftReason, listNames,
  refusalText,
} from '../../pages/hr/points/pointsHrUi.js';
import { tooLongText } from '../../utils/tooLongText.js';

// HR's points screens' shared words (FB-102 F1; points-rewards.md BR-PTS-121 to 123; ADR 0042): the server's one reason a
// reader may not change someone's points (own, left, no "Grant points", nobody above them, not in your team) in words,
// how a sentence names someone, a field past its limit, and the Last Working Day pill. Today is 18 December 2026 (a
// Malaysian date, as the screens pass it).

const TODAY = '2026-12-18';
const AISYAH = { name: 'Aisyah binti Rahman', lastWorkingDay: null as string | null };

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

describe('HR’s points screens — why changing someone’s points is off (BR-PTS-121; AC-PTS-135, 138, 139)', () => {
  it('says “Amelia left on 27 Nov, so Amelia’s points can’t change.” — with the year outside this one, and no day when none is saved', () => {
    expect(leftReason('Amelia Tan', '2026-11-27', TODAY)).toBe('Amelia left on 27 Nov, so Amelia’s happiness points can’t change.');
    expect(leftReason('Amelia Tan', '2025-11-27', TODAY)).toBe('Amelia left on 27 Nov 2025, so Amelia’s happiness points can’t change.');
    expect(leftReason('Amelia Tan', null, TODAY)).toBe('Amelia left, so Amelia’s happiness points can’t change.');
  });

  it('words each of the server’s five reasons as the design gives them, by first name — and none when the reader may change the points', () => {
    expect(refusalText(null, AISYAH, TODAY)).toBeNull();
    expect(refusalText('own', AISYAH, TODAY)).toBe('These are your happiness points. Nobody grants, deducts or corrects their own.');
    expect(refusalText('left', { ...AISYAH, lastWorkingDay: '2026-11-27' }, TODAY)).toBe('Aisyah left on 27 Nov, so Aisyah’s happiness points can’t change.');
    expect(refusalText('noGrant', AISYAH, TODAY)).toBe('Granting happiness points isn’t part of your access.');
    expect(refusalText('noManager', AISYAH, TODAY)).toBe('Nobody is set above Aisyah, so only an admin can change Aisyah’s happiness points.');
    expect(refusalText('notInLine', AISYAH, TODAY)).toBe('Aisyah isn’t in your team. Only Aisyah’s managers or an admin can change Aisyah’s happiness points.');
  });

  it('counts only “your own” and “they’ve left” as reasons about the person — the rest are about the reader', () => {
    expect((['own', 'left', 'noGrant', 'noManager', 'notInLine', null] as const).filter(isPersonRefusal)).toEqual(['own', 'left']);
  });

  it('words the shared lines as the design gives them — your own, no “Grant points”, nobody in your team, and the Grant pop-up’s short reasons', () => {
    expect(OWN_POINTS).toBe('These are your happiness points. Nobody grants, deducts or corrects their own.');
    expect(NO_GRANT_ACCESS).toBe('Granting happiness points isn’t part of your access.');
    expect(NO_ONE_IN_LINE).toBe('Nobody is in your team, so there’s nobody you can grant happiness points to.');
    expect(SHORT_REFUSAL).toEqual({ notInLine: 'Not in your team', noManager: 'No manager set' });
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
