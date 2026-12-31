// The centre's calendar is Malaysia's (UTC+8, no daylight saving): a "day" — today, the day something happened — is the
// Malaysian one, never the browser's or UTC's. The one frontend copy (the backend's is staffAccess.service malaysiaDate).
// Never turn a server time into a day with iso.slice(0, 10) — that's the UTC day, a day early before 8 AM.

const MALAYSIA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** The Malaysian calendar day of an instant, 'YYYY-MM-DD'. */
export const malaysiaDay = (at: Date): string => new Date(at.getTime() + MALAYSIA_OFFSET_MS).toISOString().slice(0, 10);

/** Is a typed 'YYYY-MM-DD' a real calendar day? It must round-trip, so '2027-02-31' and '2026-13-01' aren't. The one
 *  frontend copy (the backend's is utils/dateKey isRealDay). */
export const isRealDay = (d: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};

/** Today in Malaysia, 'YYYY-MM-DD'. */
export const todayInMalaysia = (): string => malaysiaDay(new Date());

/** The Malaysian clock time of an instant: hour 0–23 and minute. */
export const malaysiaClock = (at: Date): { hour: number; minute: number } => {
  const local = new Date(at.getTime() + MALAYSIA_OFFSET_MS);
  return { hour: local.getUTCHours(), minute: local.getUTCMinutes() };
};

/** A 'YYYY-MM' Malaysian month's name and the next one's: '2026-12' → ['December', 'January'] (e.g. the month a limit
 *  counts by, and when it starts again). */
export function monthNames(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number);
  const name = (i: number) => new Date(Date.UTC(y, i, 1)).toLocaleString('en-MY', { month: 'long', timeZone: 'UTC' });
  return [name(m - 1), name(m)];
}

const LONG_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const LONG_DAY_YEAR = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** A Malaysian 'YYYY-MM-DD' in a sentence: "3 January", or "3 January 2027" outside today's year. */
export function longDayText(day: string, today: string): string {
  return (day.slice(0, 4) === today.slice(0, 4) ? LONG_DAY : LONG_DAY_YEAR).format(new Date(`${day}T00:00:00Z`));
}

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const SHORT_DAY_YEAR = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** A Malaysian 'YYYY-MM-DD' in a short line: "3 Aug", or "3 Aug 2025" outside the year of `yearOf` (a day or semester). */
export function shortDayText(day: string, yearOf: string): string {
  return (day.slice(0, 4) === yearOf.slice(0, 4) ? SHORT_DAY : SHORT_DAY_YEAR).format(new Date(`${day}T00:00:00Z`));
}
