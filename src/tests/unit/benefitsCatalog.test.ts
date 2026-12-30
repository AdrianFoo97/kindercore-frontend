import { describe, it, expect, vi } from 'vitest';
import { benefitTiers, standingLine, type BenefitItem } from '../../pages/teacherPay/benefits/benefitsCatalog';
import type { MedicalBenefit } from '../../pages/teacherPay/benefits/useMedicalBenefit';

// Benefits & Perks — which benefits a teacher has, from their appraisal score
// and years of service. The teacher app and the admin page read this one list.
// The Medical benefit shows the school's limit from Settings → Medical claims (medical-claims.md BR-MED-31, AC-MED-20;
// ADR 0063): never locked by the score, never an old figure, and a state (not a guess) while it loads or fails.

const rules = { minimumAppraisalForEligibility: 60, highPerformerAppraisalThreshold: 80, loyaltyIncentiveRate: 0.02, loyaltyIncentiveCap: 400 };
const QUARTERLY_200: MedicalBenefit = { state: 'ready', limit: { amountSen: 20000, period: 'QUARTER' } };
const statusOf = (score: number, years: number, medical: MedicalBenefit = QUARTERLY_200) => Object.fromEntries(
  benefitTiers({ score, yearsOfService: years, rules, medical }).flatMap(t => t.items.map(i => [i.key, i.status])),
);
const medicalRow = (medical: MedicalBenefit, score = 70): BenefitItem =>
  benefitTiers({ score, yearsOfService: 2, rules, medical })[0].items.find(i => i.key === 'medical')!;

describe('Benefits & Perks', () => {
  it('says how many times the Loyalty incentive has been earned so far — once, twice, 4 times — one per full year, and nothing before the first (user, 2026-12-30)', () => {
    const loyaltyNote = (years: number) => benefitTiers({ score: 70, yearsOfService: years, rules, medical: QUARTERLY_200 })
      .flatMap(t => t.items).find(i => i.key === 'loyalty')!.note;
    expect(loyaltyNote(0.5)).toBe('Your service: 6 mo');
    expect(loyaltyNote(1)).toBe('Your service: 1 yr · Earned once so far');
    expect(loyaltyNote(2.5)).toBe('Your service: 2 yr 6 mo · Earned twice so far');
    expect(loyaltyNote(4)).toBe('Your service: 4 yr · Earned 4 times so far');
  });

  it('keeps every benefit but Medical locked below the standard threshold', () => {
    const tiers = benefitTiers({ score: 52, yearsOfService: 4, rules, medical: QUARTERLY_200 });
    expect(tiers.map(t => t.unlocked)).toEqual([false, false]);
    const { medical, ...rest } = statusOf(52, 4);
    expect(medical).toBe('available');
    expect(new Set(Object.values(rest))).toEqual(new Set(['locked']));
  });

  it('opens standard benefits at the threshold; ones needing a year of service wait until then', () => {
    const s = statusOf(60, 0.5);
    expect(s.medical).toBe('available');
    expect(s.loyalty).toBe('in-progress');
    expect(statusOf(60, 1).loyalty).toBe('available');
    expect(s['flexible-hours']).toBe('locked');
  });

  it('opens high-performer benefits at their threshold; ownership programmes also need years and a score of 85', () => {
    expect(statusOf(80, 1)['flexible-hours']).toBe('available');
    expect(statusOf(80, 4).shareholding).toBe('in-progress'); // score under 85
    expect(statusOf(90, 4).shareholding).toBe('available');
    expect(statusOf(90, 4).partnership).toBe('in-progress'); // needs 5 years
  });

  // User, 2026-12-24: "sort by eligibility".
  it('lists each tier’s benefits by eligibility — those they have first, then in progress, then locked — keeping the catalogue’s order within each', () => {
    const order = (score: number, years: number) => benefitTiers({ score, yearsOfService: years, rules, medical: QUARTERLY_200 })
      .map(t => t.items.map(i => `${i.key}:${i.status}`));
    // At 60 with half a year: snacks and training are theirs, loyalty, team building and the dinner wait on a year of service.
    expect(order(60, 0.5)).toEqual([
      ['medical:available', 'snacks:available', 'training:available', 'loyalty:in-progress', 'team-building:in-progress', 'annual-dinner:in-progress'],
      ['flexible-hours:locked', 'extra-leave:locked', 'shareholding:locked', 'partnership:locked'],
    ]);
    // A year on, all six are theirs, back in the catalogue’s own order.
    expect(order(60, 1)[0]).toEqual(['medical:available', 'loyalty:available', 'snacks:available', 'team-building:available', 'annual-dinner:available', 'training:available']);
    // Below the threshold only Medical is theirs; the rest stay locked in catalogue order.
    expect(order(52, 4)[0]).toEqual(['medical:available', 'loyalty:locked', 'snacks:locked', 'team-building:locked', 'annual-dinner:locked', 'training:locked']);
  });

  it('says in one line where the teacher stands and what is next', () => {
    expect(standingLine(52, rules)).toBe('8 more points unlocks standard benefits.');
    expect(standingLine(79, rules)).toBe('Standard benefits are yours. 1 more point unlocks high-performer benefits.');
    expect(standingLine(85, rules)).toBe('You have every benefit tier. Keep your score to keep them.');
  });
});

describe('Benefits & Perks — the Medical benefit card shows the school’s limit (BR-MED-31; AC-MED-20)', () => {
  it('reads “Up to RM 200 a quarter” on the admin view, with “The school’s limit.” and no condition — never RM 50', () => {
    const row = medicalRow(QUARTERLY_200);
    expect(row.value).toBe('Up to RM 200 a quarter');
    expect(row.note).toBe('The school’s limit.');
    expect(row.valueMuted).toBeUndefined();
    expect(row.requirements).toEqual([]); // no “Active employment” or other condition: claims depend on none
    expect(JSON.stringify(row)).not.toMatch(/RM 50\b/);
  });

  it('follows the setting in whole ringgit — RM 1,000 a year, RM 150 a month — with sen only when there are any (RM 500.50)', () => {
    expect(medicalRow({ state: 'ready', limit: { amountSen: 100000, period: 'YEAR' } }).value).toBe('Up to RM 1,000 a year');
    expect(medicalRow({ state: 'ready', limit: { amountSen: 15000, period: 'MONTH' } }).value).toBe('Up to RM 150 a month');
    expect(medicalRow({ state: 'ready', limit: { amountSen: 50050, period: 'QUARTER' } }).value).toBe('Up to RM 500.50 a quarter');
  });

  it('is available whatever the appraisal score — never locked by it', () => {
    for (const score of [0, 52, 60, 95]) expect(medicalRow(QUARTERLY_200, score).status, String(score)).toBe('available');
  });

  it('says “Not covered” for a school limit of RM 0 — a real figure, so the note stays', () => {
    const row = medicalRow({ state: 'ready', limit: { amountSen: 0, period: 'YEAR' } });
    expect([row.value, row.note, row.valueMuted]).toEqual(['Not covered', 'The school’s limit.', undefined]);
  });

  it('says “Not set up yet”, muted and with no note, while no limit is saved — no amount', () => {
    const row = medicalRow({ state: 'ready', limit: null });
    expect([row.value, row.note, row.valueMuted]).toEqual(['Not set up yet', undefined, true]);
  });

  it('stays blank for the first 250 ms of loading, then says “Loading…” — muted, no note, never a figure', () => {
    const blank = medicalRow({ state: 'loading', slow: false });
    expect([blank.value, blank.note, blank.valueMuted]).toEqual(['\u00a0', undefined, true]);
    expect(medicalRow({ state: 'loading', slow: true }).value).toBe('Loading…');
  });

  it('says “Couldn’t load the amount.” with Try again when the read fails — and passes on that a retry is running', () => {
    const retry = vi.fn();
    const row = medicalRow({ state: 'failed', retry, retrying: false });
    expect([row.value, row.note, row.valueMuted, row.retrying]).toEqual(['Couldn’t load the amount.', undefined, true, false]);
    row.onRetry!();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(medicalRow({ state: 'failed', retry, retrying: true }).retrying).toBe(true);
    // A row that read fine offers no retry.
    expect(medicalRow(QUARTERLY_200).onRetry).toBeUndefined();
  });
});

describe('Benefits & Perks — the Medical benefit card on the person’s own page: what’s left and used (ADR 0065)', () => {
  const mine = (usedSen: number, limitSen = 50000, period: 'MONTH' | 'QUARTER' | 'YEAR' = 'QUARTER', to = '2026-12-31'): MedicalBenefit => ({
    state: 'ready', limit: { amountSen: limitSen, period },
    mine: { period, label: 'Q4 2026', from: '2026-10-01', to, limitSen, usedSen, leftSen: Math.max(0, limitSen - usedSen) },
  });

  it('reads “RM 380 left of RM 500 this quarter” with “Used this quarter” at 24% — “RM 120 · 24%”', () => {
    const row = medicalRow(mine(12000));
    expect(row.value).toBe('RM 380 left of RM 500 this quarter');
    expect(row.requirements).toEqual([{ label: 'Used this quarter', progress: 24, current: 'RM 120 · 24%' }]);
    expect(row.status).toBe('available');
  });

  it('says “None left this quarter” once it is all used, the bar full at 100%', () => {
    const row = medicalRow(mine(50000));
    expect(row.value).toBe('None left this quarter');
    expect(row.requirements[0]).toMatchObject({ progress: 100, current: 'RM 500 · 100%' });
  });

  it('says when the limit renews — “Your limit renews on 1 January.” — never “The school’s limit.”', () => {
    expect(medicalRow(mine(0, 50000, 'YEAR')).note).toBe('Your limit renews on 1 January.');
    expect(medicalRow(mine(0, 50000, 'MONTH', '2027-02-28')).note).toBe('Your limit renews on 1 March.');
  });

  it('names the period in its own words — “this month”, “this year” — and keeps sen only when there are any', () => {
    expect(medicalRow(mine(5000, 15000, 'MONTH')).value).toBe('RM 100 left of RM 150 this month');
    expect(medicalRow(mine(25, 100000, 'YEAR')).value).toBe('RM 999.75 left of RM 1,000 this year');
    expect(medicalRow(mine(5000, 15000, 'MONTH')).requirements[0].label).toBe('Used this month');
  });

  it('says “Not covered” for an own limit of RM 0, with no usage bar', () => {
    const row = medicalRow(mine(0, 0));
    expect([row.value, row.requirements]).toEqual(['Not covered', []]);
  });
});
