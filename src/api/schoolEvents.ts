import type { QueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from './client.js';
import type { NoticeCategoryTag } from './staffNoticeCategories.js';
import { STAFF_NOTICES_KEY } from './staffNotices.js';

// School events (school-events.md; ADR 0022). Managers (OPERATION_EVENTS_MANAGE) plan, confirm, change, postpone, cancel
// and delete; staff see Home's Coming up and the events meant for them (on the Notices board, P5).

export const MANAGE_EVENTS_VIEW = 'OPERATION_EVENTS_MANAGE';

export type EventStatus = 'PLANNING' | 'CONFIRMED' | 'POSTPONED' | 'CANCELLED';
export type EventPhase = 'PLANNING' | 'UPCOMING' | 'ON' | 'POSTPONED' | 'CANCELLED' | 'PAST';
export interface EventAudience { everyone: boolean; branchIds: string[]; departmentIds: string[] }
/** When and where — days 'YYYY-MM-DD', minutes after midnight (Malaysia). */
export interface EventWhen { firstDay: string; lastDay: string; startMinute: number | null; endMinute: number | null; place: string | null }
export interface EventClash { id: string; title: string; status: EventStatus; firstDay: string; lastDay: string }

export interface ManagedEventRow extends EventWhen {
  id: string; status: EventStatus; phase: EventPhase; title: string; audience: EventAudience; audienceCount: number;
  announced: EventWhen | null; clashes: EventClash[];
}

export interface ManagedEvent extends EventWhen {
  id: string; status: EventStatus; phase: EventPhase; title: string; body: string; audience: EventAudience; audienceCount: number;
  clashes: EventClash[]; inCharge: { id: string; name: string; left: boolean } | null; reason: string | null;
  changedFrom: EventWhen | null; announced: EventWhen | null; confirmedAt: string | null; cancelledAt: string | null;
  updatedAt: string; updatedByName: string | null; version: number; firstDayLocked: boolean; category: NoticeCategoryTag | null;
  canEdit: boolean; canConfirm: boolean; canPostpone: boolean; canCancel: boolean; canDelete: boolean;
}

/** What a staff member sees (only what they were told). */
export interface StaffEvent extends EventWhen {
  id: string; status: EventStatus; phase: EventPhase; title: string; body: string; changedFrom: EventWhen | null;
  reason: string | null; inChargeName: string | null; category: NoticeCategoryTag | null; seen: boolean; version: number;
}

export interface EventInput extends EventWhen {
  title: string; body: string | null; audience: EventAudience; inChargeTeacherId: string | null;
}

export interface EventHistoryEntry { id: string; kind: string; byName: string | null; at: string; detail: Record<string, unknown> | null }
export interface ComingUpItem { id: string; title: string; firstDay: string; lastDay: string; startMinute: number | null; changed: boolean }

export interface EventConflict { message: string; event: ManagedEvent; updatedByName: string | null; updatedAt: string }

// ── React Query keys: one prefix; writes also refresh the Notices board (it carries events — P5). ──
export const SCHOOL_EVENTS_KEY = ['school-events'] as const;
export const managedEventsKey = (view: 'upcoming' | 'past') => ['school-events', 'manage', view] as const;
export const eventKey = (id: string) => ['school-events', 'detail', id] as const;
export const eventHistoryKey = (id: string) => ['school-events', 'history', id] as const;
export const eventCheckKey = (q: string) => ['school-events', 'check', q] as const;
export const comingUpKey = ['school-events', 'coming-up'] as const;

export const invalidateSchoolEvents = (qc: QueryClient) => Promise.all([
  qc.invalidateQueries({ queryKey: SCHOOL_EVENTS_KEY }), qc.invalidateQueries({ queryKey: STAFF_NOTICES_KEY }),
]);

const json = (method: string, body?: unknown): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});
const at = (id: string) => `/api/school-events/${encodeURIComponent(id)}`;

export const fetchManagedEvents = (view: 'upcoming' | 'past') => apiFetch<{ events: ManagedEventRow[] }>(`/api/school-events?view=${view}`);
export const fetchManagedEvent = (id: string) => apiFetch<ManagedEvent>(at(id));
/** The staff view — also for a manager opening it in their own staff app. */
export const fetchStaffEvent = (id: string) => apiFetch<StaffEvent>(`${at(id)}?view=staff`);
export const staffEventKey = (id: string) => ['school-events', 'staff', id] as const;
export const fetchEventHistory = (id: string) => apiFetch<{ events: EventHistoryEntry[] }>(`${at(id)}/history`);
export const inChargeOptionsKey = ['school-events', 'in-charge'] as const;
export const fetchInChargeOptions = () => apiFetch<{ staff: { id: string; name: string; positionName: string | null }[] }>('/api/school-events/staff');
export const fetchComingUp = () => apiFetch<{ eventsCategoryId: string | null; items: ComingUpItem[] }>('/api/school-events/coming-up');

/** The live form check: the audience's staff count now, and the clashes for these dates (none until a date is set). */
export function fetchEventCheck(q: { firstDay: string; lastDay: string; audience: EventAudience; excludeId?: string }) {
  const p = new URLSearchParams({
    firstDay: q.firstDay, lastDay: q.lastDay, everyone: String(q.audience.everyone),
    branchIds: q.audience.branchIds.join(','), departmentIds: q.audience.departmentIds.join(','),
  });
  if (q.excludeId) p.set('excludeId', q.excludeId);
  return apiFetch<{ audienceCount: number; clashes: EventClash[] }>(`/api/school-events/check?${p}`);
}

export const createEvent = (input: EventInput) => apiFetch<{ id: string }>('/api/school-events', json('POST', input));
export const editEvent = (id: string, input: EventInput, version: number) => apiFetch<void>(at(id), json('PATCH', { ...input, version }));
export const confirmEvent = (id: string, version: number) => apiFetch<void>(`${at(id)}/confirm`, json('POST', { version }));
export const postponeEvent = (id: string, reason: string | null) => apiFetch<void>(`${at(id)}/postpone`, json('POST', { reason }));
export const cancelEvent = (id: string, reason: string) => apiFetch<void>(`${at(id)}/cancel`, json('POST', { reason }));
export const deleteEvent = (id: string) => apiFetch<void>(at(id), { method: 'DELETE' });
export const markEventSeen = (id: string, version: number) => apiFetch<void>(`${at(id)}/seen`, json('POST', { version }));

/** A 409 from Edit / Confirm: the event as it is now and who changed it. */
export const eventConflictOf = (e: unknown): EventConflict | null =>
  e instanceof ApiError && e.status === 409 && e.body?.event ? (e.body as unknown as EventConflict) : null;
