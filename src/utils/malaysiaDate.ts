// The centre's calendar is Malaysia's (UTC+8, no daylight saving): a "day" — today, the day something happened — is the
// Malaysian one, never the browser's or UTC's. The one frontend copy (the backend's is staffAccess.service malaysiaDate).
// Never turn a server time into a day with iso.slice(0, 10) — that's the UTC day, a day early before 8 AM.

const MALAYSIA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** The Malaysian calendar day of an instant, 'YYYY-MM-DD'. */
export const malaysiaDay = (at: Date): string => new Date(at.getTime() + MALAYSIA_OFFSET_MS).toISOString().slice(0, 10);

/** Today in Malaysia, 'YYYY-MM-DD'. */
export const todayInMalaysia = (): string => malaysiaDay(new Date());

/** The Malaysian clock time of an instant: hour 0–23 and minute. */
export const malaysiaClock = (at: Date): { hour: number; minute: number } => {
  const local = new Date(at.getTime() + MALAYSIA_OFFSET_MS);
  return { hour: local.getUTCHours(), minute: local.getUTCMinutes() };
};
