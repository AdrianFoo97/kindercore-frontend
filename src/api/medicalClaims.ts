import type { QueryClient } from '@tanstack/react-query';
import { apiFetch, fetchPrivateFile, fileStem, sendForm } from './client.js';

// Medical claims (medical-claims.md; ADR 0059). HR (with "See pay & salaries") records, edits and pays claims through
// /api/medical-claims…; claims are for HR only, so the staff app reads none of them. A person's own limit is read here
// and saved with their staff record (ADR 0061). Money is whole sen on the wire, as the server keeps it; screens show it
// with formatMoney. Receipts are private: fetched with the sign-in, by id, without an extension.

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
const MB = 1024 * 1024;

/**
 * The server's limits (backend `services/medicalClaims.logic.ts`), mirrored so a form is refused before it's sent; a
 * parity test keeps the two in step.
 */
export const MEDICAL_CLAIM_LIMITS = {
  /** MAX_SEN — RM 99,999.99 */
  maxSen: 9_999_999,
  /** CLINIC_MAX */
  clinicMax: 120,
  /** NOTE_MAX */
  noteMax: 500,
  /** REFERENCE_MAX */
  referenceMax: 60,
  /** NOT_PAID_REASON_MAX */
  reasonMax: 500,
  /** MAX_RECEIPTS */
  maxReceipts: 3,
  /** MAX_RECEIPT_BYTES */
  receiptBytes: 10 * MB,
  /** RECEIPT_PHOTO_TYPES */
  photoTypes: ['image/jpeg', 'image/png', 'image/webp'] as readonly string[],
  /** RECEIPT_DOCUMENT_TYPES */
  documentTypes: ['application/pdf'] as readonly string[],
  /** Photos are shrunk to this long side, as JPEGs, before sending (the browser's own; HEIC becomes JPEG). */
  photoSide: 2048,
} as const;

export type Period = 'MONTH' | 'QUARTER' | 'YEAR';
export type ClaimStatus = 'TO_PAY' | 'PAID' | 'NOTHING_TO_PAY';
export type Approval = 'FULL' | 'LIMIT_REACHED';

export interface SchoolLimit { amountSen: number; period: Period }
export interface Receipt { id: string; kind: 'image' | 'pdf'; size: number; name: string }

export interface PeriodFigures { period: Period; key: string; label: string; limitSen: number; usedSen: number; leftSen: number }

/** A claim as HR sees it. */
export interface HrClaim {
  id: string; visitDate: string; clinic: string; amountSen: number; approvedSen: number; approval: Approval;
  status: ClaimStatus; paidOn: string | null; note: string; periodKey: string | null; periodLabel: string | null;
  receipts: Receipt[];
  teacherId: string; teacherName: string; paidReference: string | null; recordedByName: string; recordedAt: string; version: number;
}

/** The staff record's Edit (ADR 0061): the school's limit and this person's own (null = the school's applies). */
export interface OwnLimits { schoolLimit: SchoolLimit | null; ownLimitSen: number | null }

export interface PersonMedicalClaims {
  teacher: { id: string; name: string; joinDate: string; lastWorkingDay: string | null };
  schoolLimit: SchoolLimit | null;
  ownLimitSen: number | null;
  current: PeriodFigures | null;
  toPaySen: number;
  claims: HrClaim[];
}

export type ListStatus = ClaimStatus | 'ALL';
export interface ListFilters { status: ListStatus; period: string; branchId: string; teacherIds: string[] }

export interface MedicalClaimList {
  limitSet: boolean;
  applied: { status: ListStatus; period: string | null; branchId: string | null; teacherIds: string[] };
  periods: { key: string; label: string }[];
  totals: { claimedSen: number; approvedSen: number; toPaySen: number };
  claims: HrClaim[];
}

export interface ClaimStaffOption {
  id: string; name: string; branchIds: string[]; current: boolean; joinDate: string; lastWorkingDay: string | null;
  /** Has at least one claim — the list's Staff filter offers a leaver only then. */
  hasClaims: boolean;
}

export type ClaimRoom = { setUp: false } | { setUp: true; label: string; limitSen: number; usedSen: number; leftSen: number };

export interface HistoryLine {
  kind: 'RECORDED' | 'EDITED' | 'PAID' | 'NOT_PAID' | 'DELETED' | 'SCHOOL_LIMIT' | 'OWN_LIMIT';
  at: string; byName: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; reason: string | null;
}

// ── Query keys (ARCHITECTURE: React Query keys) ─────────────────────────────────────────────────────────────────────
/** Everything HR reads about claims shares this first word, so one invalidate refreshes the list, a record and the room. */
export const MEDICAL_HR = 'medical-claims-hr';
export const medicalSettingKey = ['medical-claims-setting'] as const;
/** The staff app's Medical benefit card: the school's limit only (ADR 0063). */
export const medicalBenefitKey = ['medical-benefit'] as const;
/** The person's own Medical benefit card: their limit, used and left (ADR 0065). */
export const myMedicalBenefitKey = (teacherId: string) => ['medical-benefit', 'mine', teacherId] as const;
export const medicalListKey = (f: ListFilters) => [MEDICAL_HR, 'list', f] as const;
export const medicalStaffOptionsKey = [MEDICAL_HR, 'staff'] as const;
export const medicalPersonKey = (teacherId: string) => [MEDICAL_HR, 'person', teacherId] as const;
export const medicalRoomKey = (teacherId: string, visitDate: string, claimId: string | null) => [MEDICAL_HR, 'room', teacherId, visitDate, claimId] as const;
export const medicalHistoryKey = (teacherId: string, claimId: string) => [MEDICAL_HR, 'history', teacherId, claimId] as const;
export const receiptKey = (claimId: string) => ['medical-claim-receipt', claimId] as const;

/** After any write: HR's lists, records and limits. */
export function invalidateMedical(qc: QueryClient): Promise<unknown> {
  return qc.invalidateQueries({ queryKey: [MEDICAL_HR] });
}

const enc = encodeURIComponent;
const person = (teacherId: string) => `/api/medical-claims/staff/${enc(teacherId)}`;

/** Any signed-in person: the school's limit and period, null when none is saved (ADR 0063). */
export const fetchMedicalBenefit = () => apiFetch<{ limit: SchoolLimit | null }>('/api/medical-claims/benefit');
/** The person's own limit (theirs if HR set one, else the school's), used and left this period; null = no limit set (ADR 0065). */
export interface MyMedicalBenefit { period: Period; label: string; from: string; to: string; limitSen: number; usedSen: number; leftSen: number }
export const fetchMyMedicalBenefit = (teacherId: string) =>
  apiFetch<{ benefit: MyMedicalBenefit | null }>(`/api/teachers/${enc(teacherId)}/medical-benefit`);
export const fetchMedicalSetting = () => apiFetch<{ limit: SchoolLimit | null; claimsRecorded: boolean }>('/api/medical-claims/settings');
export const saveMedicalSetting = (limit: SchoolLimit) =>
  apiFetch<{ limit: SchoolLimit }>('/api/medical-claims/settings', { method: 'PUT', body: JSON.stringify(limit) });

export function fetchMedicalClaims(f: ListFilters): Promise<MedicalClaimList> {
  const q = new URLSearchParams({ status: f.status });
  if (f.period) q.set('period', f.period);
  if (f.branchId) q.set('branchId', f.branchId);
  for (const id of f.teacherIds) q.append('teacherId', id);
  return apiFetch<MedicalClaimList>(`/api/medical-claims?${q}`);
}

export const fetchClaimStaffOptions = () => apiFetch<ClaimStaffOption[]>('/api/medical-claims/staff');
export const fetchPersonClaims = (teacherId: string) => apiFetch<PersonMedicalClaims>(person(teacherId));
export const fetchClaimRoom = (teacherId: string, visitDate: string, claimId: string | null) =>
  apiFetch<ClaimRoom>(`${person(teacherId)}/room?visitDate=${enc(visitDate)}${claimId ? `&claimId=${enc(claimId)}` : ''}`);
/** Changed through the staff record's PUT (`medicalOwnLimitSen`), never here. */
export const fetchOwnLimit = (teacherId: string) => apiFetch<OwnLimits>(`${person(teacherId)}/limit`);

export interface ClaimDraftBody { visitDate: string; clinic: string; amountSen: number; note: string }

/** A new key per Record claim pop-up (BR-MED-33): a retry of the same send finds the claim already saved, not a second one. */
export const newCreateKey = (): string => crypto.randomUUID();

/** Records a claim; with receipts, as one multipart send (all or nothing), reporting the upload's progress (0–1). */
export const recordClaim = (teacherId: string, body: ClaimDraftBody & { createKey: string }, files: File[], onProgress?: (f: number) => void) =>
  sendForm<HrClaim>('POST', `${person(teacherId)}/claims`, body, files, { field: 'files', fallback: 'Couldn’t record the claim.', onProgress });

export const editClaim = (teacherId: string, claimId: string, body: ClaimDraftBody & { version: number; keepFileIds: string[] }, files: File[], onProgress?: (f: number) => void) =>
  sendForm<HrClaim>('PATCH', `${person(teacherId)}/claims/${enc(claimId)}`, body, files, { field: 'files', fallback: 'Couldn’t save the claim.', onProgress });

/** `version`: the copy on screen — a claim changed meanwhile is refused (409), not deleted. */
export const deleteClaim = (teacherId: string, claimId: string, version: number) =>
  apiFetch<{ ok: true }>(`${person(teacherId)}/claims/${enc(claimId)}?version=${version}`, { method: 'DELETE' });

export const markClaimPaid = (teacherId: string, claimId: string, body: { paidOn: string; reference: string; version: number }) =>
  apiFetch<HrClaim>(`${person(teacherId)}/claims/${enc(claimId)}/paid`, { method: 'POST', body: JSON.stringify(body) });

export const markClaimNotPaid = (teacherId: string, claimId: string, body: { reason: string; version: number }) =>
  apiFetch<HrClaim>(`${person(teacherId)}/claims/${enc(claimId)}/not-paid`, { method: 'POST', body: JSON.stringify(body) });

export const fetchClaimHistory = (teacherId: string, claimId: string) =>
  apiFetch<HistoryLine[]>(`${person(teacherId)}/claims/${enc(claimId)}/history`);

/** A receipt as HR opens it. */
export const fetchHrReceipt = (teacherId: string, claimId: string, fileId: string) =>
  fetchPrivateFile(`${BASE_URL}${person(teacherId)}/claims/${enc(claimId)}/files/${enc(fileStem(fileId))}`, 'Couldn’t load this receipt.');
