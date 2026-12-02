import type { QueryClient } from '@tanstack/react-query';
import { APP_REQUEST_HEADERS, ApiError, apiFetch, fetchPrivateFile, fileStem } from './client.js';
import type { NoticeCategoryTag } from './staffNoticeCategories.js';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

// Staff noticeboard — mirrors kindercore-backend's staffNotices*.controller.ts (requirement staff-noticeboard.md,
// ADR 0018). Every staff member reads the board; those with "Post staff notices" (HR) write and manage.

/** The function that lets someone post and manage notices (HR); admins always may. */
export const POST_NOTICES_VIEW = 'HR_NOTICES_POST';
/** Settings → HRMS → Employee Relations → Staff notices: a new notice's default Show until, in days. */
export const SHOW_DAYS_SETTING = 'staff_notice_show_days';
export const SHOW_DAYS_DEFAULT = 30;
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
/** School news — shown as the built-in New students category (BR-NB-50). */
export interface BoardNews { type: 'SCHOOL_NEWS'; id: string; title: string; body: string; at: string; pinned: false; waiting: false; seen: boolean; category: NoticeCategoryTag }
/** A school event, as itself, in the built-in Events category (BR-EV-22): what staff were told and its status. */
export interface BoardEvent {
  type: 'EVENT'; id: string; title: string; at: string; pinned: false; waiting: false; seen: boolean; category: NoticeCategoryTag;
  status: 'CONFIRMED' | 'POSTPONED' | 'CANCELLED'; phase: 'UPCOMING' | 'ON' | 'POSTPONED' | 'CANCELLED' | 'PAST';
  firstDay: string; lastDay: string; startMinute: number | null; endMinute: number | null; place: string | null;
  changed: boolean; changedFrom: { firstDay: string; lastDay: string; startMinute: number | null; endMinute: number | null; place: string | null } | null;
  reason: string | null;
}
export type BoardItem = BoardNotice | BoardNews | BoardEvent;

export interface PastNotice {
  type: 'NOTICE'; id: string; title: string; preview: string; at: string;
  showUntil: string | null; asksConfirm: boolean; seen: boolean; confirmed: boolean; attachmentCount: number; category: NoticeCategoryTag;
}
/** A past or cancelled event in Past notices — `endedOn` is the day it left the board. */
export type PastEvent = BoardEvent & { endedOn: string };
export type PastItem = PastNotice | PastEvent;

export interface Notice {
  id: string;
  status: 'DRAFT' | 'POSTED' | 'WITHDRAWN';
  title: string;
  body: string;
  attachments: NoticeAttachment[];
  postedAt: string | null;
  editedAt: string | null;
  showUntil: string | null;
  current: boolean;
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
  showUntil: string | null; current: boolean; postedAt: string | null; postedByName: string | null;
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
  categoryId: string;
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

/**
 * Sends the form with its files as multipart (a `data` JSON field plus `attachments`). XHR, not fetch, so the form can
 * show upload progress (`onProgress` gets 0–1). Errors carry the server's reply (the 409 body) like apiFetch's.
 */
function sendForm<T>(method: 'POST' | 'PATCH', path: string, data: unknown, files: File[], onProgress?: (fraction: number) => void): Promise<T> {
  const form = new FormData();
  form.append('data', JSON.stringify(data));
  files.forEach(f => form.append('attachments', f));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${BASE_URL}${path}`);
    xhr.withCredentials = true;
    Object.entries(APP_REQUEST_HEADERS).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      let body: any = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* 204 or not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      // 413 comes from a proxy in front of the server, before our own size check.
      else reject(new ApiError(xhr.status === 413 ? 'That file is too large to upload.' : body?.message ?? 'Couldn’t save the notice.', xhr.status, body?.code, body ?? undefined));
    };
    xhr.onerror = () => reject(new ApiError('Unable to connect to server.', 0, 'NETWORK_ERROR'));
    xhr.send(form);
  });
}

export const createNotice = (input: NoticeInput, action: 'draft' | 'post', files: File[], onProgress?: (f: number) => void) =>
  sendForm<{ id: string }>('POST', '/api/staff-notices', { ...input, action }, files, onProgress);

export const editNotice = (id: string, input: NoticeInput, o: { version: number; keepAttachmentIds: string[]; reconfirm: boolean }, files: File[], onProgress?: (f: number) => void) =>
  sendForm<void>('PATCH', `/api/staff-notices/${encodeURIComponent(id)}`, { ...input, ...o }, files, onProgress);

/** One attachment as a Blob — asked for without its extension (a CDN answers .jpg/.png/.pdf addresses itself). */
export function fetchNoticeAttachment(noticeId: string, fileId: string): Promise<Blob> {
  const stem = fileStem(fileId);
  return fetchPrivateFile(`${BASE_URL}${at(noticeId, `attachments/${encodeURIComponent(stem)}`)}`, 'Couldn’t load this file.');
}
