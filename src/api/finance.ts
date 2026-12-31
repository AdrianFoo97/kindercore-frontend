import { apiFetch } from './client.js';

export interface FinanceMonth {
  month: string;
  revenue: number;
  staffCost: number;
  operatingCost: number;
  profit: number;
  margin: number;
  studentCount: number;
  teacherCount: number;
  isForecast: boolean;
  /** True when the month's operating cost is a projection (no saved entries). */
  operatingIsProjected: boolean;
  /** Recorded spend under categories/groups flagged out of the operating
   *  cost sum (e.g. HR Benefits) — doesn't count toward operatingCost/profit. */
  excludedOperatingCost: number;
  /** Salary + employer contributions for teachers flagged "exclude from
   *  staff cost" — doesn't count toward staffCost/profit. */
  excludedStaffCost: number;
}

export interface FinanceTotalsSplit {
  revenue: number;
  staffCost: number;
  operatingCost: number;
  profit: number;
  excludedOperatingCost: number;
  excludedStaffCost: number;
}

export interface FinanceSummary {
  year: number;
  currentMonthIdx: number;
  months: FinanceMonth[];
  totals: FinanceTotalsSplit & {
    actual: FinanceTotalsSplit;
    forecast: FinanceTotalsSplit;
  };
}

/** The school's finance summary — Finance / Analysis only (the server refuses everyone else). */
export function fetchFinanceSummary(year?: number) {
  return apiFetch<FinanceSummary>(`/api/finance/summary${year ? `?year=${year}` : ''}`);
}

// ── A teacher's own pools (Pay / Home pages) ─────────────────────────────────
// Worked out on the server: only hit / missed / upcoming per month, the pool
// so far and the teacher's own share — never the school's finance figures.

export interface PoolMonthStatus {
  monthIdx: number;
  hit: boolean;
  isForecast: boolean;
  /** Team pool only: false = Finance hasn't published this month yet, so it isn't shown or counted. */
  published?: boolean;
}
/**
 * Whether this person is in a pool's split — the server's answer, never their weight.
 * `excluded` = left out of profit sharing on their staff record; `notThisPeriod` = no weight in the period.
 */
export type PoolEligibility = 'eligible' | 'notThisPeriod' | 'excluded';

/** A TEAM pool — staff never get a personal share (it isn't final until payout). */
export interface PoolProgress {
  months: PoolMonthStatus[];
  poolAmount: number;
  hitsCount: number;
  elapsedCount: number;
  eligibility: PoolEligibility;
  /** The minimum average appraisal against this person's own average for the period (ADR 0066; display only). */
  appraisal?: PoolAppraisal;
}
export interface PoolAppraisal { min: number; average: number | null; met: boolean }
export interface TeacherPayPools {
  year: number;
  quarterIdx: number;
  /** This quarter's team profit-share pool. */
  teamPool: PoolProgress;
  /** This year's annual bonus pool. */
  annualBonus: PoolProgress;
  /** The quarters staff may pick, oldest first: the last four (ADR 0064), with an older quarter shown added first (ADR 0092).
   *  The last is always this Malaysian quarter. */
  quarters?: PoolQuarter[];
}
export interface PoolQuarter { year: number; quarterIdx: number }
/** What a pool page asks for: a quarter, or a year on its own (the Annual Bonus page; the server picks its quarter). */
export type PoolPeriod = PoolQuarter | { year: number; quarterIdx?: undefined };

/** With nothing picked, the server picks the latest of the last four with a published month (else this quarter). */
export function fetchTeacherPayPools(teacherId: string, pick?: PoolPeriod) {
  const q = !pick ? '' : pick.quarterIdx === undefined ? `?year=${pick.year}` : `?year=${pick.year}&quarter=${pick.quarterIdx}`;
  return apiFetch<TeacherPayPools>(`/api/teachers/${teacherId}/pay-pools${q}`);
}
