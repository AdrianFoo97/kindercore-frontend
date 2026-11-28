import { apiFetch } from './client.js';

// Staff app → the published timetable (read-only): your own, a class's, and
// your team's (the people below you in the reporting line).

export interface MyTimetableBlock {
  dayOfWeek: number; startMinute: number; durationMinutes: number;
  kind: 'lesson' | 'task';
  title: string; color: string; icon: string | null;
  className: string | null; branchName: string;
}

export interface MyTimetable {
  teacherName: string;
  blocks: MyTimetableBlock[];
  /** The branches they work at that have a published timetable. */
  branches: { name: string; timetable: string; publishedAt: string | null }[];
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
  apiFetch<{ className: string; branchName: string; blocks: ClassTimetableBlock[] }>(`/api/timetable/classes/${encodeURIComponent(classId)}`);
