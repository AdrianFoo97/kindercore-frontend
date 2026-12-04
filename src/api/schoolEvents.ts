import type { QueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from './client.js';
import type { NoticeCategoryTag } from './staffNoticeCategories.js';
import { STAFF_NOTICES_KEY } from './staffNotices.js';

// School events (school-events.md; ADR 0022). Managers (OPERATION_EVENTS_MANAGE) plan, confirm, change, cancel
// and delete; staff see Home's Coming up and the events meant for them (on the Notices board, P5).

/** "Plan school events" — Event Planning, add, edit, confirm, cancel, delete (ADR 0026). Includes tracking. */
export const PLAN_EVENTS_VIEW = 'OPERATION_EVENTS_MANAGE';
/** "Track upcoming school events" — Upcoming Events, an event's page, its stage, notes and history. */
export const TRACK_EVENTS_VIEW = 'OPERATION_EVENTS_TRACK';

/** Planning (managers only) → Confirmed → Completed (worked out), or Cancelled (school-events.md §15.1). */
export type EventStatus = 'PLANNING' | 'CONFIRMED' | 'CANCELLED';
export type EventPhase = 'PLANNING' | 'UPCOMING' | 'ON' | 'CANCELLED' | 'PAST';
export interface EventAudience { everyone: boolean; branchIds: string[]; departmentIds: string[] }
/** When and where — days 'YYYY-MM-DD', minutes after midnight (Malaysia). */
export interface EventWhen { firstDay: string; lastDay: string; startMinute: number | null; endMinute: number | null; place: string | null }
export interface EventClash { id: string; title: string; status: EventStatus; firstDay: string; lastDay: string }

/**
 * When, as the managers' screens get it (ADR 0024): a Planning event may hold only a `month` ('YYYY-MM') —
 * then it has no days and no times. Dated events have `month: null`.
 */
export type ManagedWhen = Omit<EventWhen, 'firstDay' | 'lastDay'> & { firstDay: string | null; lastDay: string | null; month: string | null };
/** A dated when (month-only events give null) — what the day labels take. */
export const datedWhen = <T extends ManagedWhen>(w: T): (T & { firstDay: string; lastDay: string }) | null =>
  (w.firstDay && w.lastDay ? (w as T & { firstDay: string; lastDay: string }) : null);

export interface ManagedEventRow extends ManagedWhen {
  id: string; status: EventStatus; phase: EventPhase; title: string; audience: EventAudience; audienceCount: number;
  announced: ManagedWhen | null; clashes: EventClash[];
  /** "Not confirmed in time" — Planning and its month or date has passed (BR-EV-38). */
  overdue: boolean;
  /** The month the year view files it under ('YYYY-MM', its first day's month). */
  filedMonth: string;
  /** Its stage's name ("Completed" once past, null when cancelled) and where it is in the list (live events only). */
  stage: string | null; stagePosition: { at: number; of: number } | null; stageId: string | null;
  inCharge: { id: string; name: string; left: boolean } | null;
}

export interface ManagedEvent extends ManagedWhen {
  id: string; status: EventStatus; phase: EventPhase; title: string; body: string; audience: EventAudience; audienceCount: number;
  clashes: EventClash[]; inCharge: { id: string; name: string; left: boolean } | null; reason: string | null;
  changedFrom: ManagedWhen | null; announced: ManagedWhen | null; confirmedAt: string | null; cancelledAt: string | null;
  updatedAt: string; updatedByName: string | null; version: number; firstDayLocked: boolean; category: NoticeCategoryTag | null;
  canEdit: boolean; canConfirm: boolean; canCancel: boolean; canDelete: boolean;
  stage: string | null; stageId: string | null; overdue: boolean;
}

/** What a staff member sees (only what they were told). */
export interface StaffEvent extends EventWhen {
  id: string; status: EventStatus; phase: EventPhase; title: string; body: string; changedFrom: EventWhen | null;
  reason: string | null; inChargeName: string | null; category: NoticeCategoryTag | null; seen: boolean; version: number;
}

/** The form: either dates (`month: null`) or a month ('YYYY-MM', Planning only — days then ''). */
export interface EventInput extends EventWhen {
  title: string; body: string | null; audience: EventAudience; inChargeTeacherId: string | null; month: string | null;
}

export interface EventHistoryEntry { id: string; kind: string; byName: string | null; at: string; detail: Record<string, unknown> | null }
export interface ComingUpItem { id: string; title: string; firstDay: string; lastDay: string; startMinute: number | null; changed: boolean }

export interface EventConflict { message: string; event: ManagedEvent; updatedByName: string | null; updatedAt: string }

// ── React Query keys: one prefix; writes also refresh the Notices board (it carries events — P5). ──
export const SCHOOL_EVENTS_KEY = ['school-events'] as const;
export type ManagedView = { view: 'upcoming' } | { view: 'past' } | { view: 'year'; year: number };
export const managedEventsKey = (v: ManagedView) => ['school-events', 'manage', v.view, v.view === 'year' ? v.year : null] as const;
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

export const fetchManagedEvents = (v: ManagedView) =>
  apiFetch<{ events: ManagedEventRow[] }>(`/api/school-events?view=${v.view}${v.view === 'year' ? `&year=${v.year}` : ''}`);
export const fetchManagedEvent = (id: string) => apiFetch<ManagedEvent>(at(id));
/** The staff view — also for a manager opening it in their own staff app. */
export const fetchStaffEvent = (id: string) => apiFetch<StaffEvent>(`${at(id)}?view=staff`);
export const staffEventKey = (id: string) => ['school-events', 'staff', id] as const;
export const fetchEventHistory = (id: string) => apiFetch<{ events: EventHistoryEntry[] }>(`${at(id)}/history`);
export const inChargeOptionsKey = ['school-events', 'in-charge'] as const;
export const fetchInChargeOptions = () => apiFetch<{ staff: { id: string; name: string; positionName: string | null }[] }>('/api/school-events/staff');
export const fetchComingUp = () => apiFetch<{ eventsCategoryId: string | null; items: ComingUpItem[] }>('/api/school-events/coming-up');

/** The live form check: the audience's staff count now, and the clashes for these dates (none for a month, or no date yet). */
export function fetchEventCheck(q: { firstDay: string; lastDay: string; month?: string | null; audience: EventAudience; excludeId?: string }) {
  const p = new URLSearchParams({
    ...(q.month ? { month: q.month } : { firstDay: q.firstDay, lastDay: q.lastDay }), everyone: String(q.audience.everyone),
    branchIds: q.audience.branchIds.join(','), departmentIds: q.audience.departmentIds.join(','),
  });
  if (q.excludeId) p.set('excludeId', q.excludeId);
  return apiFetch<{ audienceCount: number; clashes: EventClash[] }>(`/api/school-events/check?${p}`);
}

/** What the server takes: a month, or the two days — never both. */
const bodyOf = (i: EventInput) => (i.month ? { ...i, firstDay: null, lastDay: null } : { ...i, month: null });
export const createEvent = (input: EventInput) => apiFetch<{ id: string }>('/api/school-events', json('POST', bodyOf(input)));
export const editEvent = (id: string, input: EventInput, version: number) => apiFetch<void>(at(id), json('PATCH', { ...bodyOf(input), version }));
/** Save the fields and confirm in one go — the Confirm pop-up (BR-EV-58): one write, one bell each. */
export const confirmEventWith = (id: string, input: EventInput, version: number) => apiFetch<void>(`${at(id)}/confirm`, json('POST', { ...bodyOf(input), version }));
export const cancelEvent = (id: string, reason: string) => apiFetch<void>(`${at(id)}/cancel`, json('POST', { reason }));
export const deleteEvent = (id: string) => apiFetch<void>(at(id), { method: 'DELETE' });
export const markEventSeen = (id: string, version: number) => apiFetch<void>(`${at(id)}/seen`, json('POST', { version }));

/** A 409 from Edit / Confirm: the event as it is now and who changed it. */
export const eventConflictOf = (e: unknown): EventConflict | null =>
  e instanceof ApiError && e.status === 409 && e.body?.event ? (e.body as unknown as EventConflict) : null;

// ── Year planning (school-events.md §15): stages. ──

/** The school's stage list (Settings → Event stages), in order, each with how many live events are on it. */
/** `eventCount`: planners only — it counts Planning events, which a tracker never sees (BR-EV-52). */
export interface EventStageOption { id: string; name: string; sortOrder: number; eventCount?: number }
export const eventStagesKey = ['school-events', 'stages'] as const;
export const fetchEventStages = () => apiFetch<{ stages: EventStageOption[] }>('/api/school-event-stages');
// Settings → Event stages (BR-EV-39): planners keep the list. A delete moves its live events to `moveTo` in the same step.
const STAGES = '/api/school-event-stages';
export const createEventStage = (name: string) => apiFetch<{ id: string }>(STAGES, json('POST', { name }));
export const renameEventStage = (id: string, name: string) => apiFetch<{ ok: true }>(`${STAGES}/${encodeURIComponent(id)}`, json('PUT', { name }));
export const reorderEventStages = (orderedIds: string[]) => apiFetch<{ ok: true }>(`${STAGES}/reorder`, json('POST', { orderedIds }));
export const deleteEventStage = (id: string, moveTo?: string) =>
  apiFetch<{ moved: number }>(`${STAGES}/${encodeURIComponent(id)}${moveTo ? `?moveTo=${encodeURIComponent(moveTo)}` : ''}`, { method: 'DELETE' });
/** Settings switch "The person in charge may move the stage" (BR-EV-41) — on unless stored false. */
export const IN_CHARGE_MOVES_STAGE_SETTING = 'school_events_in_charge_moves_stage';
export const inChargeMovesStage = (stored: unknown) => stored !== false && stored !== 'false';
/** Move an event to another stage (BR-EV-41) — quiet: no bell, no Changed mark. */
export const moveEventStage = (id: string, stageId: string) => apiFetch<void>(`${at(id)}/stage`, json('POST', { stageId }));
