// Operations Planner → publishing dates and the draft limit. Pure, unit-tested.

/** Each branch keeps at most this many drafts (the server refuses more). */
export const MAX_DRAFTS = 10;

const pad = (n: number) => String(n).padStart(2, '0');
/** "YYYY-MM-DD" for a date input. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 1 January next year — the usual date for next year's timetable. */
export const firstOfNextYear = (now: Date = new Date()) => `${now.getFullYear() + 1}-01-01`;

/** The start of that day, local time (school days start at midnight here). */
export function startOfDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/** What's wrong with a publish date (kept as picked — never changed), or null. */
export function publishDateProblem(day: string, now: Date = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Pick a date.';
  return startOfDay(day) <= now ? 'Pick a day after today — or choose Now.' : null;
}

/** "Publishes on 1 Jan 2027" — the day on the Malaysian clock, whatever the device's time zone. */
export const publishesOn = (iso: string) => `Publishes on ${new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' })}`;

/** Why a new draft can't be started (the branch is at the limit), or null. */
export const draftLimitProblem = (drafts: number) => (drafts >= MAX_DRAFTS ? `This branch already has ${MAX_DRAFTS} drafts — delete one to start another.` : null);
