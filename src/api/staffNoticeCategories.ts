import { apiFetch } from './client.js';

// Notice kinds (ADR 0075; staff-noticeboard.md) — a fixed list in the server's code, no longer kept by the school. What a
// board item carries of its kind, and the board filter's list: the kinds switched on in Settings → Staff notices, in
// fixed order, Announcement (every HR notice) first.

/** The kinds as the server names them (`category.id`). */
export type NoticeKindId = 'ANNOUNCEMENT' | 'NEW_STUDENTS' | 'EVENTS' | 'SCHOOL_VISITS' | 'TEAM_POOL' | 'ANNUAL_BONUS' | 'COMPETITIONS';

/** What an item carries of its kind: `id` is the kind id. */
export interface NoticeCategoryTag { id: string; name: string; icon: string; color: string }

/** Under the noticeboard's prefix, so a notice write or a Settings switch refreshes it with the board. */
export const noticeCategoriesKey = ['staff-notices', 'categories'] as const;

export const fetchNoticeCategories = () => apiFetch<{ categories: NoticeCategoryTag[] }>('/api/staff-notice-categories');
