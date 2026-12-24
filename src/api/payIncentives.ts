import type { QueryClient } from '@tanstack/react-query';
import { apiFetch } from './client.js';

// Pay incentives HR sets up (backend payIncentives.*): the required training behind the per-semester allowance, and the
// qualification incentive tiers. Settings are HR's with "See pay & salaries"; a person's record is read by them (the
// Earn more cards) or HR, and changed only by HR on the staff record. Money is whole sen on the wire. A tier sets the
// person's "Qualification Allowance" (their pay): picking one, None, or a new tier amount in Settings changes it.

/** The server's limits (backend `services/payIncentives.logic.ts`), so a form is stopped before it's sent. */
export const PAY_INCENTIVE_LIMITS = { courseName: 120, tierName: 120, tierCondition: 120, courses: 100, tiers: 20 } as const;

export interface Course { id: string; name: string; mandatory: boolean; removed: boolean }
export interface RequiredTraining { allowanceSen: number; minOptional: number; courses: Course[] }
export interface Tier { id: string; name: string; condition: string; amountSen: number }
/** The allowance type a tier sets (backend payIncentives.service QUALIFICATION_ALLOWANCE). */
export const QUALIFICATION_ALLOWANCE = 'Qualification Allowance';
/** `2026-S1` = January–June, `2026-S2` = July–December. */
export type Semester = string;

export interface PersonIncentives {
  semester: Semester;
  semesters: Semester[];
  allowanceSen: number;
  minOptional: number;
  courses: Course[];
  completedCourseIds: string[];
  tiers: Tier[];
  tierId: string | null;
  /** Their Qualification Allowance now, in sen — null when they have none. */
  qualificationAllowanceSen: number | null;
}

export const incentiveSettingsKey = ['pay-incentives', 'settings'] as const;
export const personIncentivesKey = (teacherId: string, semester: Semester | null = null) =>
  ['pay-incentives', 'person', teacherId, semester ?? 'current'] as const;

/** After a change: every copy of the settings and of people's records (their cards read both). */
export const invalidateIncentives = (qc: QueryClient) => qc.invalidateQueries({ queryKey: ['pay-incentives'] });

/** After a tier change: everything that shows a Qualification Allowance or a pay total built from it. */
export const invalidateTierPay = (qc: QueryClient) => Promise.all(
  [['pay-incentives'], ['teacher-allowances'], ['teacher-salary'], ['salary-teachers'], ['payroll-by-month']]
    .map(queryKey => qc.invalidateQueries({ queryKey })),
);

/** `holders`: how many people hold each tier (by tier id). */
export const fetchIncentiveSettings = () => apiFetch<{ training: RequiredTraining; tiers: Tier[]; holders: Record<string, number> }>('/api/pay-incentives/settings');

export type CourseInput = { id?: string; name: string; mandatory: boolean };
export const saveRequiredTraining = (next: { allowanceSen: number; minOptional: number; courses: CourseInput[] }) =>
  apiFetch<{ training: RequiredTraining }>('/api/pay-incentives/settings/training', { method: 'PUT', body: JSON.stringify(next) });

export type TierInput = { id?: string; name: string; condition: string; amountSen: number };
export const saveTiers = (tiers: TierInput[]) =>
  apiFetch<{ tiers: Tier[] }>('/api/pay-incentives/settings/tiers', { method: 'PUT', body: JSON.stringify({ tiers }) });

export const fetchPersonIncentives = (teacherId: string, semester: Semester | null = null) =>
  apiFetch<PersonIncentives>(`/api/teachers/${encodeURIComponent(teacherId)}/pay-incentives${semester ? `?semester=${encodeURIComponent(semester)}` : ''}`);

export const saveCompletions = (teacherId: string, semester: Semester, courseIds: string[]) =>
  apiFetch<PersonIncentives>(`/api/teachers/${encodeURIComponent(teacherId)}/pay-incentives/training`, { method: 'PUT', body: JSON.stringify({ semester, courseIds }) });

export const saveTier = (teacherId: string, tierId: string | null) =>
  apiFetch<PersonIncentives>(`/api/teachers/${encodeURIComponent(teacherId)}/pay-incentives/tier`, { method: 'PUT', body: JSON.stringify({ tierId }) });
