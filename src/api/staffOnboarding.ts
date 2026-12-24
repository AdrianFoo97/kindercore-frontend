import { apiFetch } from './client.js';
import type { OnboardingTask } from '../types/index.js';
import type { ChecklistWhen, WhenUnit } from '../pages/checklistItems.js';

// Staff onboarding — two checklists per new joiner: HR's, ticked on HR's page for that person, and their own, ticked by
// them in the app's "My onboarding" (or by HR / their manager for them). Onboarding is completed only when both are done.

export interface StaffOnboardingEntry {
  id: string;
  name: string;
  color: string;
  phone: string | null;
  joinDate: string;
  positionName: string | null;
}

export const STAFF_ONBOARDING_SETTING = 'staff_onboarding_tasks';
export const STAFF_SELF_ONBOARDING_SETTING = 'staff_self_onboarding_tasks';

export const completeStaffOnboarding = (teacherId: string, force = false) =>
  apiFetch<{ ok: true }>(`/api/teachers/${teacherId}/onboarding/complete${force ? '?force=true' : ''}`, { method: 'POST' });

/** Put an existing staff member on onboarding (Staff page → ⋯ → Create Onboarding Tasks). */
export const startStaffOnboarding = (teacherId: string) =>
  apiFetch<{ hrTasks: number; ownTasks: number }>(`/api/teachers/${teacherId}/onboarding/start`, { method: 'POST' });

// ── Due times (FB-109; ADR 0043) ─────────────────────────────────────────────
// The server groups tasks by period with this person's dates; the screens only show them. A tick saves one task and
// is refused (409) when the steps changed since the page loaded (STEPS_CHANGED), once complete (COMPLETED) or once
// they've left (LEFT).

/** As stored (ADR 0062): Before start, Day N (the number), `weekN`, `monthN`; `'firstDay'` is an older Day 1. */
export type When = ChecklistWhen;
export type OnboardingList = 'hr' | 'own';
/** A group: the When's meaning — `'firstDay'` and Day 1 share `'day1'` ("First day"). */
export type GroupKey = 'any' | 'beforeStart' | `${WhenUnit}${number}`;
export type GroupState = 'overdue' | 'open' | 'any' | 'later' | 'done';
export type OnboardingStatus = 'onboarding' | 'completed' | 'left';

export interface DatedTask extends OnboardingTask {
  when?: When;
  list: OnboardingList;
  /** Its place in its own list — what a tick sends. */
  index: number;
  overdue: boolean;
}
export interface OnboardingGroup {
  key: GroupKey;
  state: GroupState;
  /** First day of the period (Malaysian YYYY-MM-DD); null for Before start and Any time. */
  start: string | null;
  /** Due by the end of this day; null for Any time. */
  due: string | null;
  tasks: DatedTask[];
}
/** The period they're in (BR-ONB-57): before day 1, on it, the week of onboarding, or after the last dated group. */
export type CurrentPeriod =
  | { kind: 'startsOn'; day: string }
  | { kind: 'firstDay' }
  | { kind: 'week'; n: number }
  | { kind: 'after'; key: GroupKey };
export interface OnboardingSummary {
  period: CurrentPeriod;
  nextDue: string | null;
  overdue: Record<OnboardingList, number>;
  done: Record<OnboardingList, number>;
  total: Record<OnboardingList, number>;
}
export interface StepsUpdate { added: number; removed: number; overdue: number }

export interface StaffOnboardingPageData {
  teacher: { id: string; name: string; positionName: string | null; phone: string | null };
  status: OnboardingStatus;
  today: string;
  dayOne: string;
  started: boolean;
  summary: OnboardingSummary;
  groups: OnboardingGroup[];
  stepsKey: Record<OnboardingList, string>;
  /** What "Update to latest steps" would change on each list; null when it already matches Settings. */
  update: Record<OnboardingList, StepsUpdate | null>;
}
export interface MyOnboardingPageData {
  name: string;
  status: OnboardingStatus;
  today: string;
  dayOne: string;
  started: boolean;
  groups: OnboardingGroup[];
  stepsKey: string;
}
/** HR's list row, with the period and overdue summary (BR-ONB-36 to 38). */
export interface StaffOnboardingRow extends StaffOnboardingEntry { dayOne: string; summary: OnboardingSummary }

export const staffOnboardingKeys = {
  list: ['staff-onboarding'] as const,
  person: (teacherId: string) => ['staff-onboarding', teacherId] as const,
  mine: (teacherId: string) => ['my-onboarding', teacherId] as const,
};

export const fetchStaffOnboardingRows = () => apiFetch<StaffOnboardingRow[]>('/api/staff-onboarding');
export const fetchStaffOnboardingPage = (teacherId: string) => apiFetch<StaffOnboardingPageData>(`/api/staff-onboarding/${teacherId}`);
export const fetchMyOnboardingPage = (teacherId: string) => apiFetch<MyOnboardingPageData>(`/api/teachers/${teacherId}/my-onboarding`);

export interface TickBody { index: number; done: boolean; stepsKey: string }
/** HR ticks one of HR's tasks. */
export const tickHrTask = (teacherId: string, body: TickBody) =>
  apiFetch<{ ok: true }>(`/api/teachers/${teacherId}/onboarding/tick`, { method: 'PUT', body: JSON.stringify(body) });
/** The joiner (or their manager / HR) ticks one of their own tasks. */
export const tickOwnTask = (teacherId: string, body: TickBody) =>
  apiFetch<{ ok: true }>(`/api/teachers/${teacherId}/my-onboarding/tick`, { method: 'PUT', body: JSON.stringify(body) });
export const markAllOnboardingDone = (teacherId: string, list: OnboardingList) =>
  apiFetch<{ ok: true }>(`/api/teachers/${teacherId}/onboarding/mark-all`, { method: 'POST', body: JSON.stringify({ list }) });
export const updateOnboardingSteps = (teacherId: string, lists: OnboardingList[]) =>
  apiFetch<{ ok: true }>(`/api/teachers/${teacherId}/onboarding/update-steps`, { method: 'POST', body: JSON.stringify({ lists }) });
