import type { QueryClient } from '@tanstack/react-query';
import { apiFetch } from './client.js';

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
  [trainingCoursesKey, ['pay-incentives']].map(queryKey => qc.invalidateQueries({ queryKey: [...queryKey] })),
);

export const fetchTrainingCourses = () => apiFetch<TrainingList>('/api/training/courses');

export const saveTrainingCourses = (next: TrainingListInput) =>
  apiFetch<TrainingList>('/api/training/courses', { method: 'PUT', body: JSON.stringify(next) });
