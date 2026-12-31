import type { QueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch, fetchPrivateFile, fileStem, sendForm } from './client.js';
import type { NoticeCategoryTag } from './staffNoticeCategories.js';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

// Staff noticeboard — mirrors kindercore-backend's staffNotices*.controller.ts (requirement staff-noticeboard.md,
// ADR 0018). Every staff member reads the board; those with "Post staff notices" (HR) write and manage.

/** The function that lets someone post and manage notices (HR); admins always may. */
export const POST_NOTICES_VIEW = 'HR_NOTICES_POST';
/** Settings → Staff notices "Keep in Latest for": days an item stays in Latest before Past notices; a new notice's Show until starts from it. */
export const SHOW_DAYS_SETTING = 'staff_notice_show_days';
export const SHOW_DAYS_DEFAULT = 7;
export const NOTICE_TITLE_MAX = 120;
export const NOTICE_TEXT_MAX = 5000;
export const MAX_NOTICE_FILES = 5;
export const MAX_NOTICE_FILE_MB = 10;

export interface NoticeAudience { everyone: boolean; branchIds: string[]; departmentIds: string[] }
export interface NoticeAttachment { id: string; kind: 'image' | 'pdf'; mime: string; size: number; name: string }
export interface NoticeCounts { total: number; seen: number; confirmed: number }

export interface BoardNotice {
  type: 'NOTICE';
  id: string;
  title: string;
  preview: string;
  at: string;
  /** Posters only — staff aren't told who posted it. */
  postedByName?: string | null;
  editedAt: string | null;
  showUntil: string | null;
  /** The day what it announces takes effect (BR-NB-143) — shown only; null = none. */
  effectiveFrom: string | null;
  pinned: boolean;
  asksConfirm: boolean;
  seen: boolean;
  confirmed: boolean;
  waiting: boolean;
  attachmentCount: number;
  /** Posters only. */
  counts: NoticeCounts | null;
  category: NoticeCategoryTag;
}
/**
 * School news — the New students kind (BR-NB-50). `pinned` while it's in the school's pin period (the New students group,
 * ADR 0075); after that it stays in Latest by its time.
 */
export interface BoardNews { type: 'SCHOOL_NEWS'; id: string; title: string; body: string; at: string; pinned: boolean; waiting: false; seen: boolean; category: NoticeCategoryTag }
/**
 * A school event, as itself, in the Events kind (BR-EV-22): what staff were told and its status. `pinned`: one of the 2
 * soonest Confirmed events this person is in (the Upcoming events group, ADR 0075; `upcomingRank` 0 or 1). `latest`: a
 * Latest row instead — every live event while Upcoming events is switched off (BR-NB-139).
 */
export interface BoardEvent {
  type: 'EVENT'; id: string; title: string; at: string; pinned: boolean; upcomingRank?: number | null; latest: boolean; waiting: false; seen: boolean; category: NoticeCategoryTag;
  status: 'CONFIRMED' | 'CANCELLED'; phase: 'UPCOMING' | 'ON' | 'CANCELLED' | 'PAST';
  firstDay: string; lastDay: string; startMinute: number | null; endMinute: number | null; place: string | null;
  changed: boolean; changedFrom: { firstDay: string; lastDay: string; startMinute: number | null; endMinute: number | null; place: string | null } | null;
  reason: string | null;
}
/**
 * A booked school visit (BR-NB-88..95; ADR 0060): only its Malaysian day and start time, and how many visits start then —
 * nothing about the family, and no category (its look is the row's own). Never pinned or waiting, and `seen` is always
 * true (never unread); `id` is only a list key.
 */
export interface BoardVisit {
  type: 'VISIT'; id: string; day: string; startMinute: number; count: number;
  pinned: false; waiting: false; seen: boolean;
  /** The School visits kind (ADR 0075); absent from an older server. */
  category?: NoticeCategoryTag;
}
/**
 * A month's team pool or annual bonus published (ADR 0075, 0090): "July’s team pool is published" / "See My Pay." — the
 * month only, never an amount. A team pool opens My Pay's pools on `quarter` ('YYYY-Qn'); an annual bonus opens the
 * Annual Bonus Pool on its `year` (ADR 0092). Never unread (the publish bell already told everyone).
 */
export type BoardPool = {
  id: string; title: string; body: string; at: string; year: number; month: number;
  category: NoticeCategoryTag; pinned: false; waiting: false; seen: boolean;
} & ({ type: 'TEAM_POOL'; quarter: string } | { type: 'ANNUAL_BONUS' });

/** Where a published-month row opens, from the board (`from=notices` keeps the Notices tab lit). */
export const boardPoolLink = (staffId: string, p: BoardPool): string => (p.type === 'TEAM_POOL'
  ? `/teachers/${staffId}/my-compensation/pools?quarter=${encodeURIComponent(p.quarter)}&from=notices`
  : `/teachers/${staffId}/my-compensation/annual-bonus?year=${p.year}&from=notices`);
export type BoardItem = BoardNotice | BoardNews | BoardEvent | BoardVisit | BoardPool;

/** In Past notices every item carries `endedOn` ('YYYY-MM-DD'): the day it left the board (newest first, at most 100). */
export interface PastNotice {
  type: 'NOTICE'; id: string; title: string; preview: string; at: string; endedOn: string;
  showUntil: string | null; asksConfirm: boolean; seen: boolean; confirmed: boolean; attachmentCount: number; category: NoticeCategoryTag;
}
/** A past or cancelled event in Past notices — `endedOn` is the day it left the board. */
export type PastEvent = BoardEvent & { endedOn: string };
/** Enrolment news and Team pool rows older than "Keep in Latest for" — the board's own shapes, shown read-only. */
export type PastItem = PastNotice | PastEvent | (BoardNews & { endedOn: string }) | (BoardPool & { endedOn: string });

export interface Notice {
  id: string;
  status: 'DRAFT' | 'POSTED' | 'WITHDRAWN';
  title: string;
  body: string;
  attachments: NoticeAttachment[];
  postedAt: string | null;
  editedAt: string | null;
  showUntil: string | null;
  /** The day what it announces takes effect (BR-NB-143) — shown only; null = none. */
  effectiveFrom: string | null;
  current: boolean;
  /** The Malaysian day it left Latest (Show until or the "Keep in Latest for" days, whichever came first); null while current. */
  endedOn: string | null;
  pinned: boolean;
  asksConfirm: boolean;
  seenAt: string | null;
  confirmedAt: string | null;
  /** The version shown — "I've read this" sends it back. */
  version: number;
  /** The caller may press "I've read this" now (posted, current, asking, in its audience, not yet confirmed). */
  canConfirm: boolean;
  category: NoticeCategoryTag;
  // Posters only:
  postedByName?: string | null;
  counts?: NoticeCounts;
  pinnedFlag?: boolean;
  audience?: NoticeAudience;
  updatedAt?: string;
  updatedByName?: string | null;
  withdrawnAt?: string | null;
  lastRemindedAt?: string | null;
  canRemind?: boolean;
}

export type ReadState = 'NOT_YET' | 'SEEN' | 'CONFIRMED';
export interface ReadList {
  asksConfirm: boolean;
  lastRemindedAt: string | null;
  canRemind: boolean;
  total: number;
  seen: number;
  confirmed: number;
  people: { id: string; name: string; positionName: string | null; branchIds: string[]; state: ReadState; seenAt: string | null; confirmedAt: string | null }[];
}

export interface NoticeHistory {
  events: { id: string; kind: string; byName: string | null; at: string; detail: Record<string, unknown> | null }[];
  noLongerInAudience: { name: string; seenAt: string; confirmedAt: string | null }[];
}

export interface ManagedNotice {
  id: string; status: Notice['status']; title: string; audience: NoticeAudience; pinned: boolean; asksConfirm: boolean;
  showUntil: string | null; effectiveFrom: string | null; current: boolean; postedAt: string | null; postedByName: string | null;
  updatedAt: string; updatedByName: string | null; withdrawnAt: string | null; counts: NoticeCounts; category: NoticeCategoryTag;
}
export interface NoticeDeletion {
  id: string; title: string; postedByName: string | null; postedAt: string | null; deletedByName: string; deletedAt: string;
  audienceCount: number; seenCount: number; confirmedCount: number; asksConfirm: boolean;
}

export interface NoticeInput {
  title: string;
  body: string;
  audience: NoticeAudience;
  pinned: boolean;
  asksConfirm: boolean;
  showUntil: string | null;
  /** The day what it announces takes effect (BR-NB-143) — shown only; null = none. */
  effectiveFrom: string | null;
}

// ── React Query keys: one prefix, so any write refreshes everything (invalidateStaffNotices). ──
export const STAFF_NOTICES_KEY = ['staff-notices'] as const;
export const noticeBoardKey = ['staff-notices', 'board'] as const;
export const noticeUnreadKey = ['staff-notices', 'unread'] as const;
export const pastNoticesKey = ['staff-notices', 'past'] as const;
export const manageNoticesKey = ['staff-notices', 'manage'] as const;
export const draftsKey = ['staff-notices', 'drafts'] as const;
export const noticeKey = (id: string) => ['staff-notices', 'detail', id] as const;
export const readListKey = (id: string) => ['staff-notices', 'read-list', id] as const;
export const noticeHistoryKey = (id: string) => ['staff-notices', 'history', id] as const;

export const invalidateStaffNotices = (qc: QueryClient) => qc.invalidateQueries({ queryKey: STAFF_NOTICES_KEY });

export const fetchBoard = () => apiFetch<BoardItem[]>('/api/staff-notices');
/** The tab badge; `drafts` only for those who may post. */
export const fetchUnread = () => apiFetch<{ unread: number; waiting: number; drafts?: number }>('/api/staff-notices/summary');
export interface DraftNotice { id: string; title: string; updatedAt: string; updatedByName: string | null }
export const fetchDrafts = () => apiFetch<DraftNotice[]>('/api/staff-notices/drafts');
export const fetchPastNotices = () => apiFetch<PastItem[]>('/api/staff-notices/past');
export const fetchNotice = (id: string) => apiFetch<Notice>(`/api/staff-notices/${encodeURIComponent(id)}`);
export const fetchManagedNotices = () => apiFetch<{ notices: ManagedNotice[]; deletions: NoticeDeletion[] }>('/api/staff-notices/manage');
export const fetchReadList = (id: string) => apiFetch<ReadList>(`/api/staff-notices/${encodeURIComponent(id)}/read-list`);
export const fetchNoticeHistory = (id: string) => apiFetch<NoticeHistory>(`/api/staff-notices/${encodeURIComponent(id)}/history`);

export function fetchAudienceCount(a: NoticeAudience) {
  const q = new URLSearchParams({ everyone: String(a.everyone), branchIds: JSON.stringify(a.branchIds), departmentIds: JSON.stringify(a.departmentIds) });
  return apiFetch<{ count: number }>(`/api/staff-notices/audience-count?${q}`);
}

const post = (path: string, body?: unknown) => apiFetch<void>(path, { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const at = (id: string, what: string) => `/api/staff-notices/${encodeURIComponent(id)}/${what}`;

export const markNoticeSeen = (id: string) => post(at(id, 'seen'));
export const confirmNotice = (id: string, version: number) => post(at(id, 'confirm'), { version });
export const markNewsSeen = (ids: string[]) => post('/api/school-news/seen', { ids });
export const postDraft = (id: string, version: number) => post(at(id, 'post'), { version });
export const pinNotice = (id: string, pinned: boolean) => post(at(id, 'pin'), { pinned });
export const withdrawNotice = (id: string) => post(at(id, 'withdraw'));
export const restoreNotice = (id: string) => post(at(id, 'restore'));
export const remindNotice = (id: string) => apiFetch<{ reminded: number }>(at(id, 'remind'), { method: 'POST' });
export const deleteNotice = (id: string) => apiFetch<void>(`/api/staff-notices/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** The 409 body: the notice as it is now, and who changed it when. */
export interface NoticeConflict { notice: Notice; updatedByName: string | null; updatedAt: string }
export const conflictOf = (e: unknown): NoticeConflict | null =>
  e instanceof ApiError && e.status === 409 && e.body?.notice ? (e.body as unknown as NoticeConflict) : null;

const SAVE_FAILED = 'Couldn’t save the notice.';

export const createNotice = (input: NoticeInput, action: 'draft' | 'post', files: File[], onProgress?: (f: number) => void) =>
  sendForm<{ id: string }>('POST', '/api/staff-notices', { ...input, action }, files, { field: 'attachments', fallback: SAVE_FAILED, onProgress });

export const editNotice = (id: string, input: NoticeInput, o: { version: number; keepAttachmentIds: string[]; reconfirm: boolean }, files: File[], onProgress?: (f: number) => void) =>
  sendForm<void>('PATCH', `/api/staff-notices/${encodeURIComponent(id)}`, { ...input, ...o }, files, { field: 'attachments', fallback: SAVE_FAILED, onProgress });

/** One attachment as a Blob — asked for without its extension (a CDN answers .jpg/.png/.pdf addresses itself). */
export function fetchNoticeAttachment(noticeId: string, fileId: string): Promise<Blob> {
  const stem = fileStem(fileId);
  return fetchPrivateFile(`${BASE_URL}${at(noticeId, `attachments/${encodeURIComponent(stem)}`)}`, 'Couldn’t load this file.');
}
