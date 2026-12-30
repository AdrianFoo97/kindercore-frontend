import { apiFetch } from './client.js';
import type { BoardPhoto } from './points.js';

// Staff app → the published timetable (read-only): your own, a class's, and
// your team's (the people below you in the reporting line).

export interface MyTimetableBlock {
  dayOfWeek: number; startMinute: number; durationMinutes: number;
  kind: 'lesson' | 'task';
  title: string; color: string; icon: string | null;
  classId: string | null; className: string | null; branchName: string;
}

/** A branch's opening hours (minutes from midnight; null = not set). */
export interface OpenHours { openMinute: number | null; closeMinute: number | null }

/** When someone works (or a class runs): days 0 = Monday…, empty = every day; times null = not set. */
export interface WorkHours { startMinute: number | null; endMinute: number | null; days: number[] }

export interface MyTimetable {
  workHours: WorkHours;
  teacherName: string;
  blocks: MyTimetableBlock[];
  /** The branches they work at that have a published timetable. */
  branches: ({ name: string; timetable: string; publishedAt: string | null } & OpenHours)[];
}

export interface ClassTimetableBlock {
  dayOfWeek: number; startMinute: number; durationMinutes: number;
  subject: string; color: string;
  /** Empty = the teacher isn't confirmed yet. */
  teachers: string[];
}

export interface TimetableClass { id: string; name: string; branchName: string }

export const staffTimetableKey = (teacherId: string) => ['staff-timetable', teacherId];
export const timetableTeamKey = (teacherId: string) => ['staff-timetable-team', teacherId];
export const TIMETABLE_CLASSES_KEY = ['timetable-classes'];
export const classTimetableKey = (classId: string) => ['class-timetable', classId];

export const fetchStaffTimetable = (teacherId: string) => apiFetch<MyTimetable>(`/api/teachers/${encodeURIComponent(teacherId)}/timetable`);
export const fetchTimetableTeam = (teacherId: string) => apiFetch<{ id: string; name: string }[]>(`/api/teachers/${encodeURIComponent(teacherId)}/timetable/team`);
export const fetchTimetableClasses = () => apiFetch<TimetableClass[]>('/api/timetable/classes');
export const fetchClassTimetable = (classId: string) =>
  apiFetch<{ className: string; branchName: string; blocks: ClassTimetableBlock[]; workHours: WorkHours } & OpenHours>(`/api/timetable/classes/${encodeURIComponent(classId)}`);

// Shadowing (ADR 0079; operations-planner.md §14): the colleagues you shadow, each with their published lessons only, and
// who shadows you. Read by the person themselves only. Under ['staff-timetable'], so a new timetable, SHADOW_ADDED and a
// shadowing save refresh it with Mine.

/** One of a shadowed colleague's lessons — what a lesson says, nothing else of their day. */
export interface ShadowLesson {
  dayOfWeek: number; startMinute: number; durationMinutes: number;
  title: string; color: string; classId: string | null; className: string | null; branchName: string;
}

export interface MyShadowing {
  /** The colleagues you shadow, A to Z, each with their staff colour and photo link for you. */
  people: { teacherId: string; name: string; color: string; photo: BoardPhoto | null; lessons: ShadowLesson[] }[];
  /** Who shadows you, A to Z. */
  shadowedBy: { teacherId: string; name: string }[];
}

export const staffShadowingKey = (teacherId: string) => ['staff-timetable', teacherId, 'shadowing'];
export const fetchMyShadowing = (teacherId: string) =>
  apiFetch<MyShadowing>(`/api/teachers/${encodeURIComponent(teacherId)}/timetable/shadowing`);

/** Who shadows whom, for the setters (planners, whole-school HR, admins): ids only — the screens have every name. */
export interface ShadowingRow { teacherId: string; shadowed: { teacherId: string; addedByName: string | null; addedAt: string }[] }

/** One person may shadow at most this many colleagues (BR-PLAN-133) — the server's MAX_SHADOWED (shadowing.logic.ts); a parity test keeps them equal. */
export const MAX_SHADOWED = 3;

export const STAFF_SHADOWING_KEY = ['staff-shadowing'];
export const fetchStaffShadowing = () => apiFetch<ShadowingRow[]>('/api/staff-shadowing');
/** The final list of whom `teacherId` shadows. Refused with the reason (never trimmed). */
export const saveStaffShadowing = (teacherId: string, shadowedTeacherIds: string[]) =>
  apiFetch<void>(`/api/staff-shadowing/${encodeURIComponent(teacherId)}`, { method: 'PUT', body: JSON.stringify({ shadowedTeacherIds }) });
