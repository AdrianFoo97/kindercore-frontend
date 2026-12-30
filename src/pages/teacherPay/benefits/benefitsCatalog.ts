import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faAward, faBriefcaseMedical, faBusinessTime, faChalkboardUser, faChartLine, faHandshake, faLeaf,
  faMugSaucer, faUsers, faUtensils,
} from '@fortawesome/free-solid-svg-icons';
import { formatService } from '../../../utils/serviceYears.js';
import { perPeriod, senText } from '../../medicalClaims/claimWords.js';

/** "RM 500" — whole ringgit on the card (the user, 2026-12-24); sen only when there are any ("RM 500.50"). */
const wholeRm = (sen: number): string => (sen % 100 === 0 ? rmText(sen / 100) : senText(sen));
import type { MedicalBenefit } from './useMedicalBenefit.js';

// Benefits & Perks — every benefit, what it's worth, and what unlocks it.
// The one copy: the teacher's Benefits page and the admin compensation page
// both read this, so they can't disagree about who gets what.

/** A benefit's own extra gates, beyond its tier's appraisal threshold. */
const LOYALTY_MIN_YEARS = 1;
const SHAREHOLDING_MIN_YEARS = 3;
const PARTNERSHIP_MIN_YEARS = 5;
const OWNERSHIP_MIN_SCORE = 85;

export interface BenefitRules {
  /** Appraisal score that unlocks Standard benefits (inclusive). */
  minimumAppraisalForEligibility: number;
  /** Appraisal score that unlocks High-Performer benefits (inclusive). */
  highPerformerAppraisalThreshold: number;
  loyaltyIncentiveRate: number;
  loyaltyIncentiveCap: number;
}

export interface BenefitRequirement {
  label: string;
  /** Undefined = a process step (an interview), not something tracked here. */
  met?: boolean;
  /** Can be done when claiming (e.g. a medical certificate) — not a gate. */
  optional?: boolean;
  /** 0–100 towards it, and the "2 yr / 3 yr" text — for long-term gates. */
  progress?: number;
  current?: string;
}

/** available = yours now; in-progress = tier unlocked but this one's own gate isn't met yet; locked = tier not unlocked. */
export type BenefitStatus = 'available' | 'in-progress' | 'locked';

export interface BenefitItem {
  key: string;
  icon: IconDefinition;
  title: string;
  /** What it's worth, in one line ("RM 50 / quarter"). */
  value: string;
  description: string;
  /** This benefit's own extra condition, in a few words — shown on the row. */
  extraGate?: string;
  requirements: BenefitRequirement[];
  note?: string;
  status: BenefitStatus;
  /** The value couldn't load: the row offers Try again (`retrying` while it runs). */
  onRetry?: () => void;
  retrying?: boolean;
  /** The value is a state (loading, not set up, failed), not a figure: shown muted. */
  valueMuted?: boolean;
}

export interface BenefitTier {
  key: 'standard' | 'high';
  title: string;
  threshold: number;
  unlocked: boolean;
  items: BenefitItem[];
}

const rmText = (n: number) => `RM ${n.toLocaleString('en-MY')}`;
const pct = (n: number, of: number) => Math.min(100, Math.max(0, (n / of) * 100));

/** Yours now first, then the ones still waiting on their own gate, then locked (user, 2026-12-24: "sort by eligibility"). */
const STATUS_ORDER: Record<BenefitStatus, number> = { available: 0, 'in-progress': 1, locked: 2 };
/** A tier's items by eligibility, keeping the catalogue's order within each group (a stable sort). */
const byEligibility = (items: BenefitItem[]): BenefitItem[] => [...items].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);

function itemStatus(tierUnlocked: boolean, ownGateMet = true): BenefitStatus {
  if (!tierUnlocked) return 'locked';
  return ownGateMet ? 'available' : 'in-progress';
}

/**
 * The Medical benefit's value — never an old figure or a guess while it loads or fails. On the person's own page it's
 * what's left of their limit this period ("RM 380 left of RM 500 this quarter"); on the admin view the school's limit.
 */
function medicalValue(m: MedicalBenefit): string {
  // A no-break space holds the line while the first 250 ms stay blank.
  if (m.state === 'loading') return m.slow ? 'Loading…' : '\u00a0';
  if (m.state === 'failed') return 'Couldn’t load the amount.';
  if (!m.limit) return 'Not set up yet';
  if (m.limit.amountSen === 0) return 'Not covered';
  if (m.mine) {
    const unit = PERIOD_WORD[m.mine.period];
    return m.mine.leftSen === 0 ? `None left this ${unit}` : `${wholeRm(m.mine.leftSen)} left of ${wholeRm(m.mine.limitSen)} this ${unit}`;
  }
  return `Up to ${wholeRm(m.limit.amountSen)} ${perPeriod(m.limit.period)}`;
}

const PERIOD_WORD = { MONTH: 'month', QUARTER: 'quarter', YEAR: 'year' } as const;

/** The day after a period ends, e.g. "1 January" — when the limit renews. */
function renewsOn(to: string): string {
  const d = new Date(`${to}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString('en-MY', { day: 'numeric', month: 'long' });
}

/** The person's own usage as a bar: "Used this quarter — RM 120 · 24%". */
function medicalUsage(m: MedicalBenefit): BenefitRequirement[] {
  if (m.state !== 'ready' || !m.mine || m.mine.limitSen === 0) return [];
  const used = Math.min(100, Math.round((m.mine.usedSen / m.mine.limitSen) * 100));
  return [{ label: `Used this ${PERIOD_WORD[m.mine.period]}`, progress: used, current: `${wholeRm(m.mine.usedSen)} · ${used}%` }];
}

/** Both tiers, with each benefit's status for this teacher. `medical`: the school's limit, for the Medical benefit. */
export function benefitTiers({ score, yearsOfService, rules, medical }: {
  score: number; yearsOfService: number; rules: BenefitRules; medical: MedicalBenefit;
}): BenefitTier[] {
  const standardOn = score >= rules.minimumAppraisalForEligibility;
  const highOn = score >= rules.highPerformerAppraisalThreshold;
  const loyal = yearsOfService >= LOYALTY_MIN_YEARS;
  const yearGate = (title: string): BenefitRequirement => ({ label: title, met: loyal });
  const ownership = (years: number): BenefitRequirement[] => [
    { label: `At least ${years} years of service`, met: yearsOfService >= years, progress: pct(yearsOfService, years), current: `${formatService(yearsOfService)} / ${years} yr` },
    { label: `Average appraisal ${OWNERSHIP_MIN_SCORE} or above over your service`, met: score >= OWNERSHIP_MIN_SCORE, progress: pct(score, OWNERSHIP_MIN_SCORE), current: `${score} / ${OWNERSHIP_MIN_SCORE}` },
  ];

  const standard: BenefitItem[] = [
    {
      key: 'medical', icon: faBriefcaseMedical, title: 'Medical benefit',
      value: medicalValue(medical),
      description: 'Clinic and doctor’s bills, paid back by the school. Hand your receipt to HR.',
      requirements: medicalUsage(medical),
      // Own page: when the limit renews. Admin view: the figure is the school's, not this person's.
      ...(medical.state === 'ready' && medical.limit
        ? (medical.mine ? { note: `Your limit renews on ${renewsOn(medical.mine.to)}.` } : { note: 'The school’s limit.' })
        : { valueMuted: true }),
      // Never locked by the appraisal score: claims don't depend on one (ADR 0063).
      status: 'available',
      ...(medical.state === 'failed' ? { onRetry: medical.retry, retrying: medical.retrying } : {}),
    },
    {
      key: 'loyalty', icon: faAward, title: 'Loyalty incentive',
      value: `+${Math.round(rules.loyaltyIncentiveRate * 100)}% of basic salary / year, up to ${rmText(rules.loyaltyIncentiveCap)}`,
      description: 'A reward for staying with the school. It grows each year, up to the cap.',
      extraGate: `After ${LOYALTY_MIN_YEARS} year of service`,
      requirements: [yearGate(`At least ${LOYALTY_MIN_YEARS} full year of service`)],
      // Each full year of service earns it once more, so say how many so far (user, 2026-12-30).
      note: `Your service: ${formatService(yearsOfService)}${loyal ? ` · Earned ${timesWord(Math.floor(yearsOfService))} so far` : ''}`,
      status: itemStatus(standardOn, loyal),
    },
    {
      key: 'snacks', icon: faMugSaucer, title: 'Snacks & tea',
      value: 'Every month',
      description: 'Snacks and tea in the staff lounge, to recharge during breaks.',
      requirements: [], note: 'Nothing to claim — it’s in the staff lounge.',
      status: itemStatus(standardOn),
    },
    {
      key: 'team-building', icon: faUsers, title: 'Annual team building',
      value: 'Yearly company event',
      description: 'A yearly event to work together and recharge with colleagues away from the classroom.',
      extraGate: `After ${LOYALTY_MIN_YEARS} year of service`,
      requirements: [yearGate(`At least ${LOYALTY_MIN_YEARS} full year of service`)],
      note: 'Fully paid by the school.',
      status: itemStatus(standardOn, loyal),
    },
    {
      key: 'annual-dinner', icon: faUtensils, title: 'Annual dinner',
      value: 'Year-end celebration',
      description: 'A year-end dinner to celebrate the year together.',
      extraGate: `After ${LOYALTY_MIN_YEARS} year of service`,
      requirements: [yearGate(`At least ${LOYALTY_MIN_YEARS} full year of service`)],
      note: 'Theme and dress code are announced before the event.',
      status: itemStatus(standardOn, loyal),
    },
    {
      key: 'training', icon: faChalkboardUser, title: 'Internal training',
      value: 'All year',
      description: 'Training run by the school to build your skills and prepare you for promotion.',
      requirements: [], note: 'Sign up with HR any time.',
      status: itemStatus(standardOn),
    },
  ];

  const high: BenefitItem[] = [
    {
      key: 'flexible-hours', icon: faBusinessTime, title: 'Semi-flexible hours',
      value: 'Adjust your schedule',
      description: 'Shift your hours to fit personal or study needs.',
      requirements: [
        { label: 'Your daily duties are still done' },
        { label: 'Your supervisor approves the change' },
        { label: 'Classes and the school keep running normally' },
      ],
      status: itemStatus(highOn),
    },
    {
      key: 'extra-leave', icon: faLeaf, title: 'Extra annual leave',
      value: '1 day per weekend training',
      description: 'Extra leave for approved weekend training — e.g. 2 weekend trainings = 2 leave days.',
      requirements: [{ label: 'Approved by your supervisor first' }, { label: 'Taken during school holidays' }],
      status: itemStatus(highOn),
    },
    {
      key: 'shareholding', icon: faChartLine, title: 'Teacher shareholding',
      value: 'Shares, dividends and a say',
      description: 'Become a co-owner of the school: a share of it, dividends, and a voice in big decisions.',
      extraGate: `After ${SHAREHOLDING_MIN_YEARS} years · score ${OWNERSHIP_MIN_SCORE}+`,
      requirements: [...ownership(SHAREHOLDING_MIN_YEARS), { label: 'An alignment interview' }],
      status: itemStatus(highOn, yearsOfService >= SHAREHOLDING_MIN_YEARS && score >= OWNERSHIP_MIN_SCORE),
    },
    {
      key: 'partnership', icon: faHandshake, title: 'Kindergarten partnership',
      value: 'Co-own a new branch',
      description: 'Co-own and lead a new branch, with part of the capital, ownership and ongoing support from the school.',
      extraGate: `After ${PARTNERSHIP_MIN_YEARS} years · score ${OWNERSHIP_MIN_SCORE}+`,
      requirements: [...ownership(PARTNERSHIP_MIN_YEARS), { label: 'A leadership and partnership interview' }],
      status: itemStatus(highOn, yearsOfService >= PARTNERSHIP_MIN_YEARS && score >= OWNERSHIP_MIN_SCORE),
    },
  ];

  return [
    { key: 'standard', title: 'Standard benefits', threshold: rules.minimumAppraisalForEligibility, unlocked: standardOn, items: byEligibility(standard) },
    { key: 'high', title: 'High-performer benefits', threshold: rules.highPerformerAppraisalThreshold, unlocked: highOn, items: byEligibility(high) },
  ];
}

/** The one-line answer at the top: where you stand and what's next. */
export function standingLine(score: number, rules: BenefitRules): string {
  if (score >= rules.highPerformerAppraisalThreshold) return 'You have every benefit tier. Keep your score to keep them.';
  if (score >= rules.minimumAppraisalForEligibility) {
    const gap = rules.highPerformerAppraisalThreshold - score;
    return `Standard benefits are yours. ${gap} more point${gap === 1 ? '' : 's'} unlocks high-performer benefits.`;
  }
  const gap = rules.minimumAppraisalForEligibility - score;
  return `${gap} more point${gap === 1 ? '' : 's'} unlocks standard benefits.`;
}

/** "once", "twice", "3 times". */
function timesWord(n: number): string {
  return n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
}
