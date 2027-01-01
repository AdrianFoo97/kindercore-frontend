import type { QueryClient } from '@tanstack/react-query';
import { apiFetch, fetchPrivateFile, fileStem, sendForm } from './client.js';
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

/** After the list is saved: the list, and everyone's records and own training pages, whose courses and allowance read it. */
export const invalidateTrainingCourses = (qc: QueryClient) => Promise.all(
  [trainingCoursesKey, ['pay-incentives'], ['training-records'], ['external-training']].map(queryKey => qc.invalidateQueries({ queryKey: [...queryKey] })),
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
  /** Left out for the person themselves (who recorded it is not theirs to see). */
  recordedByName?: string;
  /** A proof's date attended (YYYY-MM-DD). */
  attendedOn: string | null;
  /** In a semester older than the ones that can be recorded: can't be unticked here. */
  tooOld: boolean;
}

/** A file of a proof (a photo or PDF), opened with the sign-in by its id. */
export interface ProofFile {
  id: string; kind: 'image' | 'pdf'; name: string;
  /** Bytes, for the viewer's PDF line. The staff's own reads leave it out. */
  size?: number;
}

/** A course's latest proof that counts for the semester on screen (its period), whatever became of it. */
export interface CourseProof {
  id: string; status: 'WAITING' | 'APPROVED' | 'REJECTED';
  /** ISO date-time. */
  sentAt: string;
  /** YYYY-MM-DD. */
  attendedOn: string;
  /** Why it was rejected. */
  reason: string | null;
  /** Left out for the person themselves; null when not decided. */
  decidedByName?: string | null;
  /** ISO date-time. Left out for the person themselves; null when not decided. */
  decidedAt?: string | null;
  files: ProofFile[];
}

/** A proof waiting for a decision (BR-TRN-16), whatever its semester. */
export interface WaitingProof {
  id: string; courseId: string; courseName: string; frequency: Frequency;
  /** The semester the proof counts for (of its date attended), e.g. "2026-S2". */
  semester: string;
  /** YYYY-MM-DD. */
  attendedOn: string;
  /** ISO date-time. */
  sentAt: string;
  note: string | null;
  files: ProofFile[];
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
  /** Its latest proof for the semester on screen, or null. */
  proof?: CourseProof | null;
}

export interface TrainingRecord {
  /** The person's first name, for the screen's words ("Reject Tina’s proof?"). The server always sends it. */
  firstName?: string;
  semester: Semester;
  /** The semesters that can be recorded: this one first, then the 5 before it. */
  semesters: Semester[];
  courses: RecordCourse[];
  doneCourseIds: string[];
  /** Every proof waiting for them, oldest first, whatever the semester. The server always sends it. */
  waiting?: WaitingProof[];
  /** Only with pay: the allowance a semester. */
  allowanceSen?: number;
  /** Only with pay: how many optional counted courses this person needs. */
  minOptional?: number;
}

/** `null` = this semester. */
export const trainingRecordKey = (teacherId: string, semester: Semester | null = null) =>
  ['training-records', teacherId, semester ?? 'current'] as const;

/** After ticks are saved or a proof decided: this person's record, their own training pages, and Grow my pay, which reads the same records. */
export const invalidateTrainingRecord = (qc: QueryClient, teacherId: string) => Promise.all(
  [['training-records', teacherId], ['external-training', teacherId], ['pay-incentives']].map(queryKey => qc.invalidateQueries({ queryKey })),
);

const recordsPath = (teacherId: string) => `/api/teachers/${encodeURIComponent(teacherId)}/training/records`;

export const fetchTrainingRecord = (teacherId: string, semester: Semester | null = null) =>
  apiFetch<TrainingRecord>(`${recordsPath(teacherId)}${semester ? `?semester=${encodeURIComponent(semester)}` : ''}`);

/** Saves the Done courses for a semester. `baseCourseIds` is what the page last read as Done for it: the server refuses
 *  (409) a save from a page someone else has changed since, so their change isn't undone unseen. */
export const saveTrainingRecord = (teacherId: string, semester: Semester, courseIds: string[], baseCourseIds: string[]) =>
  apiFetch<TrainingRecord>(recordsPath(teacherId), { method: 'PUT', body: JSON.stringify({ semester, courseIds, baseCourseIds }) });

// A person's proofs that they attended a course: decided by whoever records their training (never their own). The first
// decision wins: a later one is refused (409) with who decided first.

const proofPath = (teacherId: string, proofId: string) =>
  `/api/teachers/${encodeURIComponent(teacherId)}/training/proofs/${encodeURIComponent(proofId)}`;

export const approveProof = (teacherId: string, proofId: string) =>
  apiFetch<unknown>(`${proofPath(teacherId, proofId)}/approve`, { method: 'POST' });

/** The reason (1–500 characters) is shown to the person. */
export const rejectProof = (teacherId: string, proofId: string, reason: string) =>
  apiFetch<unknown>(`${proofPath(teacherId, proofId)}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

/** The address of a proof's file: by its id, without an extension (the CDN answers .jpg/.pdf addresses itself). */
export const proofFileUrl = (teacherId: string, proofId: string, fileId: string) =>
  `${BASE_URL}${proofPath(teacherId, proofId)}/files/${encodeURIComponent(fileStem(fileId))}`;

export const fetchProofFile = (teacherId: string, proofId: string, fileId: string) =>
  fetchPrivateFile(proofFileUrl(teacherId, proofId, fileId), 'Couldn’t load this file.');

export const proofFileKey = (proofId: string) => ['training-proof-file', proofId] as const;

// ── The staff's own pages (ADR 0095 §8): My training's card, the External training page, a course's page, Send proof ──
// Read only by the person (View Staff App passes, as them). Never a name, a pay field or `tooOld`: the screen draws what
// the server says (status, waitingFor, sendFor, countsForShown, today) and does no semester maths of its own.

/** Where a course stands for the semester shown. `NOT_DONE`: its period is over, or it is no longer on their list. */
export type StaffStatus = 'TO_DO' | 'WAITING' | 'NOT_APPROVED' | 'DONE' | 'NOT_DONE';

export interface StaffCourse {
  id: string; name: string; mandatory: boolean; frequency: Frequency;
  /** History: no longer on their list (removed, or not for their position now), Done or waiting for the semester. */
  removed: boolean;
  status: StaffStatus;
  /** Only when DONE: from a proof (`on` = attended) or a tick (`on` = the day it was recorded). Never who. */
  done: { source: 'TICK' | 'PROOF'; on: string } | null;
  /** Only when NOT_APPROVED. */
  reason: string | null;
  /** The semester of a waiting proof that counts for another period, else null. */
  waitingFor: Semester | null;
}

export interface TrainingCounts { total: number; done: number; waiting: number; toDo: number }

/** GET /api/teachers/:teacherId/training/external[?semester=] */
export interface StaffTraining {
  /** For the View Staff App band. */
  firstName: string;
  semester: Semester;
  /** The picker: this semester first, then the 5 before it. */
  semesters: Semester[];
  /** Live, then history. */
  courses: StaffCourse[];
  /** Live courses only, for the semester shown. */
  summary: { mandatory: TrainingCounts; optional: TrainingCounts };
}

export interface StaffProof {
  id: string; semester: Semester;
  /** YYYY-MM-DD. */
  attendedOn: string;
  /** ISO date-time. */
  sentAt: string;
  status: 'WAITING' | 'APPROVED' | 'REJECTED';
  note: string | null;
  /** Only when REJECTED. */
  reason: string | null;
  /** False: it counts for another period than the one shown. */
  countsForShown: boolean;
  files: { id: string; kind: 'image' | 'pdf'; name: string }[];
}

/** A period a proof may be sent for now, oldest first: its days, and whether one may still be sent. */
export interface SendForPeriod {
  semester: Semester;
  /** YYYY-MM-DD. */
  from: string;
  /** YYYY-MM-DD: the semester's last day, or today. */
  to: string;
  state: 'OPEN' | 'DONE' | 'WAITING';
  countsForShown: boolean;
}

/** GET /api/teachers/:teacherId/training/external/:courseId[?semester=] */
export interface StaffCoursePage {
  firstName: string;
  semester: Semester; semesters: Semester[];
  /** The server's today (Malaysia): Send proof's latest date. */
  today: string;
  /** False after their last working day. */
  canSend: boolean;
  course: StaffCourse;
  /** The period's last day ("By 30 Jun"); null for a once-only course. */
  periodEnd: string | null;
  /** Newest sent first: those counting for the semester shown, then a waiting one that doesn't. */
  proofs: StaffProof[];
  /** Null for a once-only course: any day up to today. `[]` for a history course. */
  sendFor: SendForPeriod[] | null;
}

/** `null` = this semester. */
export const externalTrainingKey = (teacherId: string, semester: Semester | null = null) =>
  ['external-training', teacherId, semester ?? 'current'] as const;

export const externalCourseKey = (teacherId: string, courseId: string, semester: Semester | null = null) =>
  ['external-training', teacherId, 'course', courseId, semester ?? 'current'] as const;

/** Everything of this person's own training pages, after a proof is sent or withdrawn. */
export const externalTrainingOf = (teacherId: string) => ['external-training', teacherId] as const;

/**
 * After the person sends or withdraws a proof: their own pages (`none` when the caller reads its own page itself), and
 * the staff record's read of them, whose waiting list it changes.
 */
export const invalidateOwnProofs = (qc: QueryClient, teacherId: string, ownPages: 'active' | 'none' = 'active') => Promise.all([
  qc.invalidateQueries({ queryKey: externalTrainingOf(teacherId), refetchType: ownPages }),
  qc.invalidateQueries({ queryKey: ['training-records', teacherId] }),
]);

const externalPath = (teacherId: string) => `/api/teachers/${encodeURIComponent(teacherId)}/training/external`;
const semesterQuery = (semester: Semester | null | undefined) => (semester ? `?semester=${encodeURIComponent(semester)}` : '');

export const fetchExternalTraining = (teacherId: string, semester: Semester | null = null) =>
  apiFetch<StaffTraining>(`${externalPath(teacherId)}${semesterQuery(semester)}`);

export const fetchExternalCourse = (teacherId: string, courseId: string, semester: Semester | null = null) =>
  apiFetch<StaffCoursePage>(`${externalPath(teacherId)}/${encodeURIComponent(courseId)}${semesterQuery(semester)}`);

export interface ProofInput { courseId: string; attendedOn: string; note?: string }

/** Sends a proof with its photos or PDFs as one multipart send (the `data` JSON plus `files`). */
export const sendTrainingProof = (teacherId: string, proof: ProofInput, files: File[]) =>
  sendForm<{ id: string }>('POST', `/api/teachers/${encodeURIComponent(teacherId)}/training/proofs`, proof, files,
    { field: 'files', fallback: 'Couldn’t send the proof.' });

/** Takes back a waiting proof (BR-TRN-19). One decided meanwhile is refused (409). */
export const withdrawTrainingProof = (teacherId: string, proofId: string) =>
  apiFetch<unknown>(proofPath(teacherId, proofId), { method: 'DELETE' });
