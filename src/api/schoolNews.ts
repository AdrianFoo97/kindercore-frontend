import { apiFetch } from './client.js';
import type { NoticeCategoryTag } from './staffNoticeCategories.js';

/**
 * A post on everyone's Home (first kind: a new child enrols — class and start date only), with the New students
 * category's look (null only if that built-in category is missing).
 */
export interface SchoolNewsPost { id: string; kind: 'ENROLMENT'; title: string; body: string; postedAt: string; category: NoticeCategoryTag | null }

export const SCHOOL_NEWS_KEY = ['school-news'];
/** Settings → Students → School news: posting new enrolments on or off (on unless switched off). */
export const ENROLMENT_NEWS_SETTING = 'school_news_enrolments';
export const enrolmentNewsOn = (value: unknown): boolean => value !== false && value !== 'false';
/** Settings → Students → School news: "Show school news for" — whole days (server: NEWS_SHOW_DAYS_*; BR-NB-77). */
export const NEWS_SHOW_DAYS_SETTING = 'school_news_show_days';
export const NEWS_SHOW_DAYS_DEFAULT = 4;
export const NEWS_SHOW_DAYS_MIN = 1;
export const NEWS_SHOW_DAYS_MAX = 30;

export function fetchSchoolNews() {
  return apiFetch<SchoolNewsPost[]>('/api/school-news');
}

export function hideSchoolNews(id: string) {
  return apiFetch<{ ok: true }>(`/api/school-news/${encodeURIComponent(id)}/hide`, { method: 'POST' });
}
