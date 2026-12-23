import { apiFetch } from './client.js';
import { Teacher, Classroom, PlannerSubject, PlannerTask, ScheduleBlock } from '../types/index.js';

// ── Teachers ─────────────────────────────────────────────────────────────────

export function fetchTeachers() {
  return apiFetch<Teacher[]>('/api/planner/teachers');
}

export function createTeacher(data: {
  name: string; color: string;
  // No teaching set-up: a new teacher starts with any subject and class; planners set it in the Planner (ADR 0051).
  workStartMinute?: number; workEndMinute?: number; workDays?: number[];
  positionId?: string | null; level?: number | null;
  attendanceAllowance?: number | null; kpiAllowance?: number | null;
  isFixedSalary?: boolean; fixedSalaryAmount?: number | null;
}) {
  return apiFetch<Teacher>('/api/planner/teachers', { method: 'POST', body: JSON.stringify(data) });
}

export function updateTeacher(id: string, data: Partial<{
  branchIds: string[];
  name: string; color: string;
  allowedSubjectIds: string[] | null; allowedClassroomIds: string[] | null;
  workStartMinute: number | null; workEndMinute: number | null; workDays: number[] | null;
  lunchBreakMinutes: number | null;
  positionId: string | null; level: number | null;
  attendanceAllowance: number | null; kpiAllowance: number | null;
  isFixedSalary: boolean; fixedSalaryAmount: number | null;
  salaryType: string; hourlyRate: number | null;
  excludeFromProfitShare: boolean;
  excludeFromStaffCost: boolean;
  overrideProfitShareWeight: boolean; customProfitShareWeight: number | null;
  hasEpf: boolean; hasSocso: boolean; hasEis: boolean;
  isActive: boolean; resignedAt: string | null; createdAt: string | null;
  /** False while they're on HR → Onboarding (HR/admin views only). */
  onboardingCompleted?: boolean;
  phone: string | null; dob: string | null; employmentType: string | null;
  /** Who they report to — decides who may appraise them ("their own team"). HR only. */
  reportsToTeacherId: string | null;
}>) {
  return apiFetch<Teacher>(`/api/planner/teachers/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteTeacher(id: string) {
  return apiFetch<void>(`/api/planner/teachers/${id}`, { method: 'DELETE' });
}

// ── Classrooms ───────────────────────────────────────────────────────────────

export function fetchClassrooms() {
  return apiFetch<Classroom[]>('/api/planner/classrooms');
}

export function createClassroom(data: { name: string; branchId?: string | null; capacity?: number; startMinute?: number; endMinute?: number; daysOfWeek?: number[] }) {
  return apiFetch<Classroom>('/api/planner/classrooms', { method: 'POST', body: JSON.stringify(data) });
}

export function updateClassroom(id: string, data: Partial<{ name: string; capacity: number | null; startMinute: number | null; endMinute: number | null; daysOfWeek: number[] | null }>) {
  return apiFetch<Classroom>(`/api/planner/classrooms/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteClassroom(id: string) {
  return apiFetch<void>(`/api/planner/classrooms/${id}`, { method: 'DELETE' });
}

// ── Subjects ─────────────────────────────────────────────────────────────────

/** Copy one branch's classes and subjects (all, or just the picked ones) to another — adds only what's missing there. */
export function copyBranch(fromBranchId: string, toBranchId: string, pick: { classIds?: string[]; subjectIds?: string[] } = {}) {
  return apiFetch<{ addedClasses: number; addedSubjects: number; skippedClasses: number; skippedSubjects: number }>(
    '/api/planner/branches/copy', { method: 'POST', body: JSON.stringify({ fromBranchId, toBranchId, ...pick }) });
}

export function fetchSubjects() {
  return apiFetch<PlannerSubject[]>('/api/planner/subjects');
}

export function createSubject(data: { name: string; branchId?: string | null; color: string; lessonsPerWeek?: number; defaultDuration?: number; classLessons?: Record<string, number>; maxPerDay?: number | null; classPreferredDays?: Record<string, number[]> | null; allowedStartMinute?: number | null; allowedEndMinute?: number | null }) {
  return apiFetch<PlannerSubject>('/api/planner/subjects', { method: 'POST', body: JSON.stringify(data) });
}

export function updateSubject(id: string, data: Partial<{ name: string; color: string; lessonsPerWeek: number | null; defaultDuration: number | null; classLessons: Record<string, number> | null; maxPerDay: number | null; classPreferredDays: Record<string, number[]> | null; allowedStartMinute: number | null; allowedEndMinute: number | null }>) {
  return apiFetch<PlannerSubject>(`/api/planner/subjects/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

/** How many planned lessons of a subject a new allowed time would put outside it (ADR 0058): the working copy, published and scheduled. */
export interface PeriodCheck { count: number; workingCopy: number; published: number; scheduled: number }
export function checkSubjectPeriod(id: string, start: number | null, end: number | null) {
  return apiFetch<PeriodCheck>(`/api/planner/subjects/${id}/period-check`, { method: 'POST', body: JSON.stringify({ start, end }) });
}

export function deleteSubject(id: string) {
  return apiFetch<void>(`/api/planner/subjects/${id}`, { method: 'DELETE' });
}

// ── Tasks ────────────────────────────────────────────────────────────────────

export function fetchTasks() {
  return apiFetch<PlannerTask[]>('/api/planner/tasks');
}

/** A task's planning fields — how often, which days, for everyone or the branch, working time or not, Auto-planned or by hand. */
export type TaskPlanFields = { timesPerWeek?: number | null; timesPerDay?: number | null; daysOfWeek?: number[] | null; requiredForAll?: boolean; usesWorkTime?: boolean; autoPlanned?: boolean; icon?: string | null; timeWindows?: { start: number; end: number }[] | null; maxAtOnce?: number | null };

export function createTask(data: { name: string; categoryId: string; defaultDuration?: number } & TaskPlanFields) {
  return apiFetch<PlannerTask>('/api/planner/tasks', { method: 'POST', body: JSON.stringify(data) });
}

export function updateTask(id: string, data: Partial<{ name: string; categoryId: string; defaultDuration: number }> & TaskPlanFields) {
  return apiFetch<PlannerTask>(`/api/planner/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteTask(id: string) {
  return apiFetch<void>(`/api/planner/tasks/${id}`, { method: 'DELETE' });
}

// ── Schedule Blocks ──────────────────────────────────────────────────────────

export interface CreateBlockPayload {
  weekDate: string;
  dayOfWeek: number;
  startMinute: number;
  durationMinutes: number;
  teacherId?: string;
  subjectId?: string;
  taskId?: string;
  classroomId?: string;
  notes?: string;
  /** The branch it's planned for (the Planner's branch picker). */
  branchId?: string | null;
}

export interface UpdateBlockPayload {
  dayOfWeek?: number;
  startMinute?: number;
  durationMinutes?: number;
  teacherId?: string | null;
  subjectId?: string | null;
  taskId?: string | null;
  classroomId?: string | null;
  assignedTeacherIds?: string[] | null;
  notes?: string | null;
  isLocked?: boolean;
}

/** One branch's blocks of the week (every branch when none is given). */
export function fetchBlocks(weekDate: string, branchId?: string | null) {
  return apiFetch<ScheduleBlock[]>(`/api/planner/blocks?weekDate=${weekDate}${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ''}`);
}

export interface BlockData {
  dayOfWeek: number; startMinute: number; durationMinutes: number;
  teacherId: string | null; subjectId: string | null; taskId: string | null; classroomId: string | null;
  assignedTeacherIds: string[] | null; notes: string | null;
  isLocked?: boolean;
}

/** Put one branch's week back to exactly these blocks — undo / redo / clear all, in one request. */
export function replaceBlocks(weekDate: string, branchId: string, blocks: BlockData[]) {
  return apiFetch<{ blockCount: number }>('/api/planner/blocks/replace', { method: 'PUT', body: JSON.stringify({ weekDate, branchId, blocks }) });
}

/** Why a preferred day wasn't used (ADR 0048). */
export type MissCode = 'CLASS_DAY_OFF' | 'BRANCH_CLOSED' | 'SUBJECT_TIME' | 'TIME_TAKEN' | 'NO_TEACHER_WORKS' | 'NO_TEACHER_FREE' | 'FOR_OTHER_LESSONS';
/** A class and subject Auto-plan put off the class's preferred days (FB-121). */
export interface MissedPreference {
  classId: string; className: string; subjectId: string; subjectName: string;
  lessons: number; preferred: number[]; used: number[];
  reasons: { day: number; code: MissCode }[];
  /** Those lessons — "Show" selects them (an id may be gone after Undo or another run). */
  blockIds: string[];
  /** The subject's allowed time, when it has one — a SUBJECT_TIME reason names it (ADR 0058). */
  allowedTime?: { start: number; end: number };
}

export interface AutoPlanResult {
  /** Lessons and tasks together (older servers send only this). */
  added: number;
  /** Lessons only, and task blocks (e.g. lunch) — newer servers. */
  lessons?: number;
  tasks?: number;
  /** What didn't go on a class's preferred days. */
  missedPreferences?: MissedPreference[];
  /** Locked lessons that were missing a subject / teacher and got it. */
  completed?: number;
  /** How much of each class's week is planned now. */
  load: { classId: string; className: string; plannedMinutes: number; openMinutes: number; noSubjects: boolean }[];
  unplaced: { classId: string; className: string; subjectId: string; subjectName: string; missing: number; code?: 'NO_TEACHER_ALLOWED' | 'NO_FREE_TIME' | 'SUBJECT_TIME'; reason: string }[];
  /**
   * Teachers' days where not every lunch part could be placed (FB-126; ADR 0053): placed of parts, each `partMinutes`
   * long, and the first rule in the way. Absent from older servers. Rest-break warnings aren't here: the browser works
   * them out from the week (restBreak.ts).
   */
  lunchUnplaced?: LunchUnplaced[];
}
export interface LunchUnplaced { teacherId: string; teacherName: string; day: number; placed: number; parts: number; partMinutes: number; reason: string }

export interface BlockChanges { deletes: string[]; updates: { id: string; data: BlockData }[]; creates: BlockData[] }

/**
 * Several block changes in one checked step. `restore`: undo / redo, putting back a week that existed — its blocks count
 * as saved, so the lunch placement rules don't refuse them (ADR 0053). Returns the new blocks' ids, in order.
 */
export function applyBlockChanges(weekDate: string, branchId: string, changes: BlockChanges, opts: { restore?: boolean } = {}) {
  return apiFetch<{ createdIds: string[] }>('/api/planner/blocks/apply', { method: 'POST', body: JSON.stringify({ weekDate, branchId, ...changes, ...(opts.restore ? { restore: true } : {}) }) });
}

/** Two blocks change places — one step; the server refuses a swap that would double-book anyone. */
export function swapBlocks(aId: string, bId: string) {
  return apiFetch<{ ok: true }>('/api/planner/blocks/swap', { method: 'POST', body: JSON.stringify({ aId, bId }) });
}

/** Add the lessons this branch still needs (Settings → Subjects), each with an allowed, free teacher. */
export function autoPlan(weekDate: string, branchId: string) {
  return apiFetch<AutoPlanResult>('/api/planner/blocks/auto-plan', { method: 'POST', body: JSON.stringify({ weekDate, branchId }) });
}

export function createBlock(data: CreateBlockPayload) {
  return apiFetch<ScheduleBlock>('/api/planner/blocks', { method: 'POST', body: JSON.stringify(data) });
}

export function updateBlock(id: string, data: UpdateBlockPayload) {
  return apiFetch<ScheduleBlock>(`/api/planner/blocks/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteBlock(id: string) {
  return apiFetch<void>(`/api/planner/blocks/${id}`, { method: 'DELETE' });
}

export function duplicateBlock(data: { blockId: string; dayOfWeek?: number; startMinute?: number }) {
  return apiFetch<ScheduleBlock>('/api/planner/blocks/duplicate', { method: 'POST', body: JSON.stringify(data) });
}

export function copyWeek(data: { sourceWeekDate: string; targetWeekDate: string }) {
  return apiFetch<{ count: number }>('/api/planner/blocks/copy-week', { method: 'POST', body: JSON.stringify(data) });
}

export function checkConflicts(data: {
  teacherId: string;
  classroomId?: string;
  dayOfWeek: number;
  startMinute: number;
  durationMinutes: number;
  weekDate: string;
  excludeBlockId?: string;
}) {
  return apiFetch<{ conflicts: Array<{ type: string; description: string; blockId: string }> }>(
    '/api/planner/blocks/check-conflicts',
    { method: 'POST', body: JSON.stringify(data) },
  );
}

// ── Saved Timetables ────────────────────────────────────────────────────────

/** draft → (scheduled →) published → past. One published per branch. */
export type TimetableStatus = 'draft' | 'scheduled' | 'published' | 'past';
/** Where a task is planned (not counting the past) — the delete dialog's list (BR-PLAN-34). */
export interface PlannedPlace {
  branchId: string | null; branchName: string;
  kind: 'working' | 'published' | 'scheduled' | 'draft';
  timetableId: string | null; timetableName: string | null;
  /** When a scheduled one goes live (ISO). */
  publishAt: string | null;
  /** When it was last saved (ISO) — drafts list newest first. */
  savedAt: string | null;
  count: number;
}

export const fetchTaskPlannedWhere = (id: string) => apiFetch<{ taskName: string; places: PlannedPlace[]; usedInPast: boolean }>(`/api/planner/tasks/${id}/planned-where`);

/** Plan the timetable (BR-PLAN-47; ADR 0034): the function every planner screen and the API check. */
export const PLAN_TIMETABLE_VIEW = 'OPERATION_TIMETABLE_PLAN';

/** Who last published, scheduled or unpublished a timetable, and when (BR-PLAN-59). */
export interface TimetableLastAction { kind: 'PUBLISHED' | 'SCHEDULED' | 'UNPUBLISHED' | 'UNSCHEDULED'; byName: string; at: string }

export interface SavedTimetable {
  id: string;
  name: string;
  branchId?: string | null;
  /** At most one published per branch (Planner home). */
  status: TimetableStatus;
  publishedAt: string | null;
  /** When a scheduled one goes live by itself. */
  publishAt?: string | null;
  /** Null for one published before this was recorded — no name shown. */
  lastAction?: TimetableLastAction | null;
  blockCount: number;
  createdAt: string;
  updatedAt: string;
  /** The working copy is exactly this timetable right now (from the server — the copy is shared). Only when asked with the week. */
  matchesWorkingCopy?: boolean;
}

/** This branch's saved timetables — with `weekDate` (the working week), each says whether the working copy is exactly it. */
export function fetchSavedTimetables(branchId?: string | null, weekDate?: string) {
  const q = new URLSearchParams();
  if (branchId) q.set('branchId', branchId);
  if (weekDate) q.set('weekDate', weekDate);
  const qs = q.toString();
  return apiFetch<SavedTimetable[]>(`/api/planner/timetables${qs ? `?${qs}` : ''}`);
}

/** Save the branch's week — over `id` when given, else as a new draft. */
export function saveTimetable(data: { name: string; weekDate: string; branchId?: string | null; id?: string }) {
  return apiFetch<{ id: string; name: string; status: TimetableStatus; blockCount: number }>('/api/planner/timetables', {
    // keepalive: the body is tiny (the server copies the week itself), and the save made as the page closes must not be cancelled.
    method: 'POST', body: JSON.stringify(data), keepalive: true,
  });
}

/** What Load left out: tasks deleted since the timetable was saved (they can't come back — BR-PLAN-35). */
export interface LeftOut { name: string; count: number }
export interface LoadResult { message: string; blockCount: number; leftOut: LeftOut[]; notPlanned?: NotPlanned | null }

export function loadSavedTimetable(id: string, weekDate: string) {
  return apiFetch<LoadResult>(`/api/planner/timetables/${id}/load?weekDate=${weekDate}`, {
    method: 'POST',
  });
}

/** Make this the branch's published timetable (the one before goes back to draft). */
/** Publish now (no date), or schedule for `at` — the current one stays live until then. */
export function publishTimetable(id: string, at?: Date | null) {
  return apiFetch<{ id: string; status: TimetableStatus; publishAt: string | null }>(`/api/planner/timetables/${id}/publish`, { method: 'POST', body: JSON.stringify({ at: at ? at.toISOString() : null }) });
}

export function unpublishTimetable(id: string) {
  return apiFetch<{ id: string; status: TimetableStatus }>(`/api/planner/timetables/${id}/unpublish`, { method: 'POST' });
}

export function deleteSavedTimetable(id: string) {
  return apiFetch<{ message: string }>(`/api/planner/timetables/${id}`, { method: 'DELETE' });
}

// ── Placeholder teachers (planning ahead; never in HR or payroll) ──

export interface Placeholder {
  id: string; name: string; color: string; branchIds: string[];
  allowedSubjectIds: string[]; allowedClassroomIds: string[];
  workStartMinute: number; workEndMinute: number; workDays: number[];
  /** null = the default lunch break. */
  lunchBreakMinutes: number | null;
  /** Its lunch in 1, 2 or 3 equal parts (FB-126); null = one break. */
  lunchParts?: number | null;
}
export type PlaceholderInput = Omit<Placeholder, 'id'>;

export const fetchPlaceholders = () => apiFetch<Placeholder[]>('/api/planner/placeholders');
export const createPlaceholder = (d: PlaceholderInput) => apiFetch<Placeholder>('/api/planner/placeholders', { method: 'POST', body: JSON.stringify(d) });
export const updatePlaceholder = (id: string, d: PlaceholderInput) => apiFetch<Placeholder>(`/api/planner/placeholders/${id}`, { method: 'PUT', body: JSON.stringify(d) });
export const deletePlaceholder = (id: string) => apiFetch<{ message: string }>(`/api/planner/placeholders/${id}`, { method: 'DELETE' });
/** Hand every block of this placeholder (this branch's week) to a real teacher — refused (with why) if any would break a rule. */
export const replacePlaceholder = (id: string, teacherId: string, weekDate: string, branchId: string) =>
  apiFetch<{ replaced: number }>(`/api/planner/placeholders/${id}/replace`, { method: 'POST', body: JSON.stringify({ teacherId, weekDate, branchId }) });

// ── Who is planned (BR-PLAN-60–68; ADR 0041) ─────────────────────────────────

export type NotPlannedReason = 'left' | 'excluded' | 'removed';
/** Someone with blocks who isn't planned, and how many of the blocks are theirs. */
export interface NotPlannedPerson { id: string; name: string; reason: NotPlannedReason; count: number }
/** Blocks on people who aren't planned — on Load, and in a NOT_PLANNED refusal (publish, schedule). */
export interface NotPlanned { count: number; people: NotPlannedPerson[] }
export const NOT_PLANNED_CODE = 'NOT_PLANNED';

export interface PlannerStaff {
  plannedIds: string[];
  /** A planned person's Last Working Day (Malaysian YYYY-MM-DD), only while it's today or later. */
  lastDays: Record<string, string>;
  /** Why the people on working-copy blocks aren't planned. */
  notPlanned: { id: string; reason: NotPlannedReason }[];
}
export const fetchPlannerStaff = () => apiFetch<PlannerStaff>('/api/planner/staff');

/** The Planner's Staff to plan: one current staff member and their tick (the position's name only — never pay). */
export interface StaffToPlanPerson {
  id: string; name: string; positionName: string | null;
  /** Branch names, A–Z. */
  branches: string[];
  /** The same branches' ids — the list is kept to the editor's branch by id (FB-127). */
  branchIds: string[];
  planned: boolean;
  /** Their Last Working Day (Malaysian YYYY-MM-DD) while it's still ahead, else null. */
  lastDay: string | null;
}
export interface StaffToPlanView { people: StaffToPlanPerson[] }
/** Someone who left or was removed while the pop-up was open — their change wasn't saved, the rest was. */
export interface StaffToPlanSkipped { id: string; name: string; reason: 'left' | 'removed' }
export const fetchStaffToPlan = () => apiFetch<StaffToPlanView>('/api/planner/staff-to-plan');
export const saveStaffToPlan = (changes: { teacherId: string; planned: boolean }[]) =>
  apiFetch<StaffToPlanView & { skipped: StaffToPlanSkipped[] }>('/api/planner/staff-to-plan', { method: 'PUT', body: JSON.stringify({ changes }) });
