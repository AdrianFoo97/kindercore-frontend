import { apiFetch } from './client.js';

// Seniority wages (staff-records.md §14.6, §15): a person's dated increments and when the next is due. Basic pay never
// changes — each increment raises their seniority wages from its date.

export interface SeniorityIncrementRow { id: string; amount: number; effectiveDate: string; note: string | null; createdAt: string; createdByName: string | null }
export interface IncrementSetting { basis: 'confirmation' | 'join'; offsetMonths: number }
export type NextDue = { kind: 'DUE'; day: string } | { kind: 'NO_SETTING' } | { kind: 'NO_CONFIRMATION' } | { kind: 'LEFT' };
export interface SeniorityView { perHour: boolean; rateNow: number; monthlyNow: number; increments: SeniorityIncrementRow[]; setting: IncrementSetting | null; nextDue: NextDue }

export const SENIORITY_BASIS_SETTING = 'seniority_increment_basis';
export const SENIORITY_OFFSET_SETTING = 'seniority_increment_offset_months';

export const seniorityKey = (teacherId: string) => ['seniority', teacherId] as const;
export const fetchSeniority = (teacherId: string) => apiFetch<SeniorityView>(`/api/salary/teachers/${encodeURIComponent(teacherId)}/seniority`);
export const addSeniority = (teacherId: string, body: { amount: number; effectiveDate: string; note: string | null }) =>
  apiFetch<{ id: string }>(`/api/salary/teachers/${encodeURIComponent(teacherId)}/seniority`, { method: 'POST', body: JSON.stringify(body) });
export const updateSeniority = (id: string, body: { amount: number; effectiveDate: string; note: string | null }) =>
  apiFetch<void>(`/api/salary/seniority/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) });
export const deleteSeniority = (id: string) => apiFetch<void>(`/api/salary/seniority/${encodeURIComponent(id)}`, { method: 'DELETE' });
