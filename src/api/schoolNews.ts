import { apiFetch } from './client.js';
import type { NoticeCategoryTag } from './staffNoticeCategories.js';

/**
 * A post on everyone's Home (first kind: a new child enrols — class and start date only), with the New students
 * kind's look (null only from an older server).
 */
export interface SchoolNewsPost { id: string; kind: 'ENROLMENT'; title: string; body: string; postedAt: string; category: NoticeCategoryTag | null }

export const SCHOOL_NEWS_KEY = ['school-news'];
/** Settings → Staff notices → New enrolments: posting them on or off (on unless switched off; ADR 0075). */
export const ENROLMENT_NEWS_SETTING = 'school_news_enrolments';
export const enrolmentNewsOn = (value: unknown): boolean => value !== false && value !== 'false';
/**
 * Settings → Staff notices → New enrolments: "Pin for" — whole days a new post stays pinned at the top of the board
 * (then it stays in Latest; server: NEWS_SHOW_DAYS_*; BR-NB-77; ADR 0075).
 */
export const NEWS_SHOW_DAYS_SETTING = 'school_news_show_days';
export const NEWS_SHOW_DAYS_DEFAULT = 3;
export const NEWS_SHOW_DAYS_MIN = 1;
export const NEWS_SHOW_DAYS_MAX = 30;

export function fetchSchoolNews() {
  return apiFetch<SchoolNewsPost[]>('/api/school-news');
}

export function hideSchoolNews(id: string) {
  return apiFetch<{ ok: true }>(`/api/school-news/${encodeURIComponent(id)}/hide`, { method: 'POST' });
}
