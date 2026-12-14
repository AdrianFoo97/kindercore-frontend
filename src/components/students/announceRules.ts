const DAY_MS = 24 * 60 * 60 * 1000;
/** Older first days aren't announced unless the admin ticks it (the backend's copy: schoolNews.logic NEWS_MAX_PAST_START_DAYS). */
const MAX_PAST_START_DAYS = 30;
/** A date field mid-typing (or a two-digit year) gives years like 0026 — not a real first day. */
const FIRST_REAL_DAY = '2000-01-01';

/** Why this first day can't be saved, or null. Blank is fine. */
export const firstDayProblem = (firstDay: string): string | null =>
  firstDay && firstDay < FIRST_REAL_DAY ? 'Check the year of the first day of school.' : null;

/** Whether a first day ('YYYY-MM-DD') is too long ago to be news. */
export const isOldStart = (firstDay: string, today: string): boolean =>
  firstDay >= FIRST_REAL_DAY && (Date.parse(today) - Date.parse(firstDay)) / DAY_MS > MAX_PAST_START_DAYS;
