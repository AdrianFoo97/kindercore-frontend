import { apiFetch } from './client.js';

// Staff app → Timetable → personal tasks (personal-tasks.md, ADR 0033): a staff member's own plans on a weekday and a time,
// every week, inside their working hours. Only they change them; the people above them in the reporting line can read them.
// Never part of the school timetable.

export interface PersonalTask {
  id: string;
  title: string;
  /** 0 = Monday … 4 = Friday. */
  dayOfWeek: number;
  startMinute: number;
  durationMinutes: number;
}

export interface PersonalTasks {
  /** Someone above them in the reporting line can see their tasks (the form says so, BR-PTASK-22). */
  managersCanSee: boolean;
  tasks: PersonalTask[];
}

/** What the form sends: the full values. */
export type PersonalTaskFields = Omit<PersonalTask, 'id'>;

export const personalTasksKey = (teacherId: string) => ['personal-tasks', teacherId];

const base = (teacherId: string) => `/api/teachers/${encodeURIComponent(teacherId)}/personal-tasks`;

export const fetchPersonalTasks = (teacherId: string) => apiFetch<PersonalTasks>(base(teacherId));

export const addPersonalTask = (teacherId: string, fields: PersonalTaskFields) =>
  apiFetch<void>(base(teacherId), { method: 'POST', body: JSON.stringify(fields) });

export const changePersonalTask = (teacherId: string, taskId: string, fields: PersonalTaskFields) =>
  apiFetch<void>(`${base(teacherId)}/${encodeURIComponent(taskId)}`, { method: 'PATCH', body: JSON.stringify(fields) });

export const deletePersonalTask = (teacherId: string, taskId: string) =>
  apiFetch<void>(`${base(teacherId)}/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
