import { describe, it, expect } from 'vitest';
import {
  CANCEL_REASON_HINT, OWN_REWARD, OWN_REWARD_LINE, alreadyDoneLine, leaverCounts, leaverSentences, parseView, personWord,
} from '../../pages/hr/rewards/rewardsHrUi.js';

// HR's Rewards to deliver (FB-102 F2 §6; points-rewards.md BR-PTS-37, 106 to 109; AC-PTS-124 to 127): the view in the
// address, the leavers banner, the line shown when someone else got there first, and how a sentence names the person.

const fmt = (iso: string) => `day(${iso})`;

describe('Rewards to deliver — the view in the address (AC-PTS-124)', () => {
  it('opens Delivered or Cancelled when the address says so, and To deliver for anything else', () => {
    expect(parseView('delivered')).toBe('delivered');
    expect(parseView('cancelled')).toBe('cancelled');
    expect(parseView('use')).toBe('use'); // Asked to use (1.268.0)
    for (const other of [null, '', 'open', 'Delivered', 'pending', 'all', 'Use', 'used', 'use_requested']) expect(parseView(other), String(other)).toBe('open');
  });
});

describe('Rewards to deliver — the leavers banner (AC-PTS-127)', () => {
  it('counts a reward for someone with a Last Working Day ahead as leaving, and one for someone who has left — a removed record with no day too — as left', () => {
    expect(leaverCounts([
      { lastWorkingDay: '2026-12-31', hasLeft: false },
      { lastWorkingDay: '2027-01-15', hasLeft: false },
      { lastWorkingDay: '2026-11-30', hasLeft: true },
      { lastWorkingDay: null, hasLeft: true },
      { lastWorkingDay: null, hasLeft: false },
    ])).toEqual({ leaving: 2, left: 2 });
    expect(leaverCounts([])).toEqual({ leaving: 0, left: 0 });
  });

  it('reads “2 rewards are for staff who are leaving…” and “1 reward is for someone who has left…”, each with its bold part', () => {
    expect(leaverSentences({ leaving: 2, left: 1 })).toEqual([
      { bold: '2 rewards', rest: ' are for staff who are leaving. Deliver them before their last day.' },
      { bold: '1 reward', rest: ' is for someone who has left. Deliver it or cancel it.' },
    ]);
  });

  it('words one leaving and several left the other way round', () => {
    expect(leaverSentences({ leaving: 1, left: 3 })).toEqual([
      { bold: '1 reward', rest: ' is for someone who is leaving. Deliver it before their last day.' },
      { bold: '3 rewards', rest: ' are for staff who have left. Deliver or cancel them.' },
    ]);
  });

  it('shows only the sentence that applies, and no banner at all with none', () => {
    expect(leaverSentences({ leaving: 0, left: 2 }).map(s => s.bold)).toEqual(['2 rewards']);
    expect(leaverSentences({ leaving: 1, left: 0 }).map(s => s.bold)).toEqual(['1 reward']);
    expect(leaverSentences({ leaving: 0, left: 0 })).toEqual([]);
  });
});

describe('Rewards to deliver — someone else got there first (AC-PTS-125)', () => {
  it('says “Nur already delivered this on ⟨day⟩.” from the server’s refusal', () => {
    expect(alreadyDoneLine({ message: 'This reward was already delivered.', deliveredByName: 'Nur', deliveredAt: '2026-12-03T02:00:00Z' }, fmt))
      .toBe('Nur already delivered this on day(2026-12-03T02:00:00Z).');
  });

  it('says “Nur cancelled this on ⟨day⟩.” for one cancelled first', () => {
    expect(alreadyDoneLine({ cancelledByName: 'Nur', cancelledAt: '2026-12-03T02:00:00Z' }, fmt)).toBe('Nur cancelled this on day(2026-12-03T02:00:00Z).');
  });

  it('says “Someone” when the name wasn’t kept, and leaves the day out when there is none', () => {
    expect(alreadyDoneLine({ deliveredByName: null, deliveredAt: '2026-12-03T02:00:00Z' }, fmt)).toBe('Someone already delivered this on day(2026-12-03T02:00:00Z).');
    expect(alreadyDoneLine({ cancelledByName: 'Nur', cancelledAt: null }, fmt)).toBe('Nur cancelled this.');
  });

  it('gives no line for any other refusal, or none at all', () => {
    expect(alreadyDoneLine(undefined, fmt)).toBeNull();
    expect(alreadyDoneLine({}, fmt)).toBeNull();
    expect(alreadyDoneLine({ message: 'This reward is already pending.' }, fmt)).toBeNull();
  });
});

describe('Rewards to deliver — naming the person (AC-PTS-125, 126)', () => {
  it('names them by first name, and “the staff member” when the record has no name', () => {
    expect(personWord('Mei Ling Tan')).toEqual({ who: 'Mei', Who: 'Mei', whose: 'Mei’s' });
    expect(personWord(null)).toEqual({ who: 'the staff member', Who: 'The staff member', whose: 'the staff member’s' });
    expect(personWord('')).toEqual({ who: 'the staff member', Who: 'The staff member', whose: 'the staff member’s' });
  });

  it('words the cancel hint and one’s own reward as the design gives them', () => {
    expect(CANCEL_REASON_HINT('Mei')).toBe('Mei is told this reason.');
    expect(OWN_REWARD).toBe('You can’t deliver or cancel your own reward.');
    expect(OWN_REWARD_LINE).toBe('Your own reward. Someone else in HR delivers or cancels it.');
  });
});
