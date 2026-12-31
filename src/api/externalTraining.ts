import type { QueryClient } from '@tanstack/react-query';
import { apiFetch } from './client.js';
import type { Semester } from './payIncentives.js';

// External training (backend externalTraining.*; external-training.md, ADR 0095): the one course list in Settings →
// Training & qualification. Read and saved whole at /api/training/courses. The courses need "Manage the training list";
// the allowance amount, the minimum and each course's "Counts toward the training allowance" tick need "See pay &
// salaries" — without it the server never sends them, and they must not be sent back.

/** How often a course is needed: each semester (Jan–Jun, Jul–Dec), each calendar year, or once while employed. */
export type Frequency = 'SEMESTER' | 'YEAR' | 'ONCE';
/** Every position, or the chosen ones. */
export type CoursePositions = 'ALL' | string[];

export interface TrainingCourse {
  id: string; name: string; mandatory: boolean; frequency: Frequency; positionIds: CoursePositions;
  /** Only sent to someone with pay. */
  countsToAllowance?: boolean;
}

/** Which parts of the list the caller may change. */
export interface TrainingListAccess { manageList: boolean; seePay: boolean }

export interface TrainingList {
  courses: TrainingCourse[];
  /** Only with pay. */
  allowanceSen?: number;
  /** Only with pay. */
  minOptional?: number;
  /** The positions a course can be for, names only (never the positions endpoint, which carries salaries). */
  positions: { id: string; name: string }[];
  access: TrainingListAccess;
}

export type TrainingCourseInput = Omit<TrainingCourse, 'id'> & { id?: string };
export interface TrainingListInput { courses: TrainingCourseInput[]; allowanceSen?: number; minOptional?: number }

export const trainingCoursesKey = ['training-courses'] as const;

/** After the list is saved: the list, and everyone's records, whose courses and allowance read it. */
export const invalidateTrainingCourses = (qc: QueryClient) => Promise.all(
  [trainingCoursesKey, ['pay-incentives'], ['training-records']].map(queryKey => qc.invalidateQueries({ queryKey: [...queryKey] })),
);

export const fetchTrainingCourses = () => apiFetch<TrainingList>('/api/training/courses');

export const saveTrainingCourses = (next: TrainingListInput) =>
  apiFetch<TrainingList>('/api/training/courses', { method: 'PUT', body: JSON.stringify(next) });

// A person's Done records (the staff record's Training section): read by them or whoever records their training, ticked
// only by the latter (never their own). The allowance parts come only with pay.

/** How a course's Done for the semester was recorded. */
export interface RecordDone {
  source: 'TICK' | 'PROOF';
  /** The semester the record is in (a yearly or once-only course's may be an earlier one). */
  semester: Semester;
  /** ISO date-time. */
  recordedAt: string;
  recordedByName: string;
  /** A proof's date attended (YYYY-MM-DD). */
  attendedOn: string | null;
  /** In a semester older than the ones that can be recorded: can't be unticked here. */
  tooOld: boolean;
}

/**
 * A course on someone's record: every listed course for their position, counted toward the allowance or not — then, as
 * history (`removed`), one removed from the list or no longer for their position that is Done for the semester.
 */
export interface RecordCourse {
  id: string; name: string; mandatory: boolean; frequency: Frequency;
  /** History: shown, never changed or saved. The server always sends it. */
  removed?: boolean;
  /** Only with pay. */
  countsToAllowance?: boolean;
  /** How it was recorded, or null when not Done. The server always sends it. */
  done?: RecordDone | null;
}

export interface TrainingRecord {
  semester: Semester;
  /** The semesters that can be recorded: this one first, then the 5 before it. */
  semesters: Semester[];
  courses: RecordCourse[];
  doneCourseIds: string[];
  /** Only with pay: the allowance a semester. */
  allowanceSen?: number;
  /** Only with pay: how many optional counted courses this person needs. */
  minOptional?: number;
}

/** `null` = this semester. */
export const trainingRecordKey = (teacherId: string, semester: Semester | null = null) =>
  ['training-records', teacherId, semester ?? 'current'] as const;

/** After ticks are saved: this person's record, and Grow my pay, which reads the same records. */
export const invalidateTrainingRecord = (qc: QueryClient, teacherId: string) => Promise.all(
  [['training-records', teacherId], ['pay-incentives']].map(queryKey => qc.invalidateQueries({ queryKey })),
);

const recordsPath = (teacherId: string) => `/api/teachers/${encodeURIComponent(teacherId)}/training/records`;

export const fetchTrainingRecord = (teacherId: string, semester: Semester | null = null) =>
  apiFetch<TrainingRecord>(`${recordsPath(teacherId)}${semester ? `?semester=${encodeURIComponent(semester)}` : ''}`);

/** Saves the Done courses for a semester. `baseCourseIds` is what the page last read as Done for it: the server refuses
 *  (409) a save from a page someone else has changed since, so their change isn't undone unseen. */
export const saveTrainingRecord = (teacherId: string, semester: Semester, courseIds: string[], baseCourseIds: string[]) =>
  apiFetch<TrainingRecord>(recordsPath(teacherId), { method: 'PUT', body: JSON.stringify({ semester, courseIds, baseCourseIds }) });
