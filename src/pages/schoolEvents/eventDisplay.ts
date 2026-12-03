import type { EventInput, EventWhen } from '../../api/schoolEvents.js';

// School events — what the screens say (design spec, school-events.md BR-EV-5..7, 26, 27). Pure, unit-tested; every day is
// a Malaysian 'YYYY-MM-DD' the caller passes (todayInMalaysia), so nothing here reads the clock. The server checks every
// rule again (schoolEvents.logic.ts) — the form's words here match it.

export const EVENT_TITLE_MAX = 120;
export const EVENT_TEXT_MAX = 5000;
export const EVENT_PLACE_MAX = 120;
export const EVENT_REASON_MAX = 500;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const parts = (day: string) => { const d = new Date(`${day}T00:00:00Z`); return { dow: d.getUTCDay(), date: d.getUTCDate(), month: d.getUTCMonth(), year: d.getUTCFullYear() }; };

/** Whole calendar days from `from` to `to`. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** "9:00 AM" from minutes after midnight. */
export function timeLabel(minute: number): string {
  const h = Math.floor(minute / 60);
  return `${h % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "9:00 AM – 12:00 PM", "9:00 AM", or null with no times. */
export const timesLabel = (e: Pick<EventWhen, 'startMinute' | 'endMinute'>) =>
  e.startMinute === null ? null : e.endMinute === null ? timeLabel(e.startMinute) : `${timeLabel(e.startMinute)} – ${timeLabel(e.endMinute)}`;

/** "Sat 13 Dec" (the year only when it isn't `today`'s), "Thu 11 – Sat 13 Dec" for several days. */
export function shortDatesLabel(e: Pick<EventWhen, 'firstDay' | 'lastDay'>, today: string): string {
  const a = parts(e.firstDay);
  const b = parts(e.lastDay);
  const year = b.year !== parts(today).year ? ` ${b.year}` : '';
  const one = (p: typeof a, withMonth: boolean) => `${DAYS[p.dow].slice(0, 3)} ${p.date}${withMonth ? ` ${MONTHS[p.month].slice(0, 3)}` : ''}`;
  if (e.firstDay === e.lastDay) return `${one(a, true)}${year}`;
  return `${one(a, a.month !== b.month || a.year !== b.year)} – ${one(b, true)}${year}`;
}

/** "Saturday 13 December 2026" (the staff page and the manager's detail). */
export function longDayLabel(day: string): string {
  const p = parts(day);
  return `${DAYS[p.dow]} ${p.date} ${MONTHS[p.month]} ${p.year}`;
}

/** "Saturday 13 December 2026", or "Thursday 11 – Saturday 13 December 2026". */
export function longDatesLabel(e: Pick<EventWhen, 'firstDay' | 'lastDay'>): string {
  if (e.firstDay === e.lastDay) return longDayLabel(e.firstDay);
  const a = parts(e.firstDay);
  const b = parts(e.lastDay);
  const first = a.year !== b.year ? longDayLabel(e.firstDay) : a.month !== b.month ? `${DAYS[a.dow]} ${a.date} ${MONTHS[a.month]}` : `${DAYS[a.dow]} ${a.date}`;
  return `${first} – ${longDayLabel(e.lastDay)}`;
}

/**
 * The countdown (BR-EV-27; design spec E): "In 12 days", "Tomorrow", "Today" (a one-day event, or day 1), "On now · Day 2
 * of 3" on a later day of a several-day event. Null once it has ended.
 */
export function countdownLabel(e: Pick<EventWhen, 'firstDay' | 'lastDay'>, today: string): string | null {
  if (today > e.lastDay) return null;
  const toStart = daysBetween(today, e.firstDay);
  if (toStart > 1) return `In ${toStart} days`;
  if (toStart === 1) return 'Tomorrow';
  if (toStart === 0) return 'Today';
  return `On now · Day ${1 - toStart} of ${daysBetween(e.firstDay, e.lastDay) + 1}`;
}

/** "DEC" — the month on an event's date tile. */
export const monthAbbr = (day: string) => MONTHS[parts(day).month].slice(0, 3).toUpperCase();
/** 7 — the day on an event's date tile. */
export const dayOfMonth = (day: string) => parts(day).date;

/**
 * What follows the countdown on an event row (Home's Coming up and the board; BR-EV-22/27): "Sat, 9:00 AM", "3:00 PM" on
 * the day or the day before, "until Fri" for a several-day event starting today/tomorrow without times, "Sat – Mon", or
 * the weekday. Nothing on a later day of an event that's on now.
 */
export function countdownDetail(e: Pick<EventWhen, 'firstDay' | 'lastDay' | 'startMinute'>, countdown: string): string {
  if (countdown.startsWith('On now')) return '';
  const dow = (day: string) => DAYS[parts(day).dow].slice(0, 3);
  const several = e.firstDay !== e.lastDay;
  if (countdown === 'Today' || countdown === 'Tomorrow') return e.startMinute !== null ? timeLabel(e.startMinute) : several ? `until ${dow(e.lastDay)}` : '';
  if (several) return `${dow(e.firstDay)} – ${dow(e.lastDay)}`;
  return e.startMinute !== null ? `${dow(e.firstDay)}, ${timeLabel(e.startMinute)}` : DAYS[parts(e.firstDay).dow];
}

/** Is the countdown the event's own day(s) — shown in the accent colour? */
export const isEventDay = (e: Pick<EventWhen, 'firstDay' | 'lastDay'>, today: string) => e.firstDay <= today && today <= e.lastDay;

export type ProblemTone = 'missing' | 'wrong';
export interface FormProblem { tone: ProblemTone; text: string; field: 'title' | 'dates' | 'times' | 'place' | 'body' | 'audience' }

/**
 * Why Save stays off (design spec C; the server's eventInputProblem says the same). Grey = still missing, red = wrong.
 * What was typed is never changed. `started`: a Confirmed event on now — its first day is locked.
 */
export function eventFormProblem(f: EventInput, opts: { today: string; started: boolean; datesChanged: boolean; timesOn?: boolean }): FormProblem | null {
  // Same order as the server's eventInputProblem, so the first reason shown is the one it would give.
  const title = f.title.trim();
  if (!title) return { tone: 'missing', text: 'Add a name.', field: 'title' };
  if (title.length > EVENT_TITLE_MAX) return { tone: 'wrong', text: `Keep the name to ${EVENT_TITLE_MAX} characters (now ${title.length}).`, field: 'title' };
  if (!f.firstDay) return { tone: 'missing', text: 'Choose the date.', field: 'dates' };
  if (!f.lastDay) return { tone: 'missing', text: 'Choose the last day.', field: 'dates' };
  if (f.lastDay < f.firstDay) return { tone: 'wrong', text: 'The last day can’t be before the first.', field: 'dates' };
  // "Set times" switched on: a start time is needed (an end alone is wrong — below).
  if (opts.timesOn && f.startMinute === null && f.endMinute === null) return { tone: 'missing', text: 'Choose a start time.', field: 'times' };
  if (f.endMinute !== null && f.startMinute === null) return { tone: 'wrong', text: 'Add a start time, or clear the end time.', field: 'times' };
  if (f.startMinute !== null && f.endMinute !== null && f.endMinute <= f.startMinute) return { tone: 'wrong', text: 'The end time must be after the start.', field: 'times' };
  const place = f.place?.trim() ?? '';
  if (place.length > EVENT_PLACE_MAX) return { tone: 'wrong', text: `Keep the place to ${EVENT_PLACE_MAX} characters (now ${place.length}).`, field: 'place' };
  const body = f.body ?? '';
  if (body.length > EVENT_TEXT_MAX) return { tone: 'wrong', text: `Keep the details to ${EVENT_TEXT_MAX.toLocaleString('en-US')} characters (now ${body.length.toLocaleString('en-US')}).`, field: 'body' };
  if (!f.audience.everyone && !f.audience.branchIds.length && !f.audience.departmentIds.length) return { tone: 'missing', text: 'Choose a branch or a department.', field: 'audience' };
  if (opts.started && f.lastDay < opts.today) return { tone: 'wrong', text: 'The last day can’t be before today.', field: 'dates' };
  if (!opts.started && opts.datesChanged && f.firstDay < opts.today) return { tone: 'wrong', text: 'The date can’t be before today.', field: 'dates' };
  return null;
}

/** "7:30" ⇄ minutes after midnight, for <input type="time">. */
export const minuteOf = (hhmm: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
export const hhmmOf = (minute: number | null) => (minute === null ? '' : `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`);

/** The reminders still to come, for the Confirm dialog: "reminders 7 days and 1 day before", "a reminder the day before", or null. */
export function remindersLeftLabel(firstDay: string, today: string): string | null {
  const toStart = daysBetween(today, firstDay);
  if (toStart > 7) return 'reminders 7 days and 1 day before';
  if (toStart > 1) return 'a reminder the day before';
  return null;
}

/** A postpone reason's problem (optional, up to 500 once trimmed), or null — as the server's postponeReasonProblem. */
export function postponeReasonProblem(reason: string): { tone: ProblemTone; text: string } | null {
  const n = reason.trim().length;
  return n > EVENT_REASON_MAX ? { tone: 'wrong', text: `Keep the reason to ${EVENT_REASON_MAX} characters (now ${n}).` } : null;
}

/** A cancel reason's problem (required; staff see it), or null. */
export function cancelReasonProblem(reason: string): { tone: ProblemTone; text: string } | null {
  const r = reason.trim();
  if (!r) return { tone: 'missing', text: 'Add a reason.' };
  return r.length > EVENT_REASON_MAX ? { tone: 'wrong', text: `Keep the reason to ${EVENT_REASON_MAX} characters (now ${r.length}).` } : null;
}
