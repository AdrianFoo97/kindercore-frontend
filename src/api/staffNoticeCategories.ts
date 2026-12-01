import type { QueryClient } from '@tanstack/react-query';
import { apiFetch } from './client.js';
import { invalidateStaffNotices } from './staffNotices.js';

// Notice categories (staff-noticeboard.md §14; ADR 0020) — mirrors kindercore-backend's staffNoticeCategories.controller.
// Everyone reads the list (the board's filter); those who may post keep it (Settings → Notice categories).

export type BuiltIn = 'DEFAULT' | 'SCHOOL_NEWS' | 'EVENTS';

/** What a notice carries of its category. */
export interface NoticeCategoryTag { id: string; name: string; icon: string; color: string }

export interface NoticeCategory extends NoticeCategoryTag {
  sortOrder: number;
  builtIn: BuiltIn | null;
  /** Posters only (null for New students). */
  noticeCount?: number | null;
  newNoticesAskConfirm?: boolean | null;
  newNoticesNoEnd?: boolean | null;
}

export interface NoticeCategoryInput { name: string; icon: string; color: string; newNoticesAskConfirm: boolean; newNoticesNoEnd: boolean }

/** Under the noticeboard's prefix, so any category write refreshes the board, past list, notices and the manage list. */
export const noticeCategoriesKey = ['staff-notices', 'categories'] as const;

export const fetchNoticeCategories = () => apiFetch<{ categories: NoticeCategory[]; icons?: string[] }>('/api/staff-notice-categories');
export const createNoticeCategory = (d: NoticeCategoryInput) =>
  apiFetch<{ id: string }>('/api/staff-notice-categories', { method: 'POST', body: JSON.stringify(d) });
export const updateNoticeCategory = (id: string, d: Partial<NoticeCategoryInput>) =>
  apiFetch<{ ok: true }>(`/api/staff-notice-categories/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(d) });
export const reorderNoticeCategories = (orderedIds: string[]) =>
  apiFetch<{ ok: true }>('/api/staff-notice-categories/reorder', { method: 'POST', body: JSON.stringify({ orderedIds }) });
export const deleteNoticeCategory = (id: string, moveTo?: string) =>
  apiFetch<{ moved: number }>(`/api/staff-notice-categories/${encodeURIComponent(id)}${moveTo ? `?moveTo=${encodeURIComponent(moveTo)}` : ''}`, { method: 'DELETE' });

export const invalidateNoticeCategories = (qc: QueryClient) => invalidateStaffNotices(qc);
