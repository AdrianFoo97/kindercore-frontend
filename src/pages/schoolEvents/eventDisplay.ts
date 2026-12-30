import type { EventInput, EventPhase, EventStatus, EventWhen } from '../../api/schoolEvents.js';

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
/** "Jan" — the month on the staff board's date tile. */
export const monthShort = (day: string) => MONTHS[parts(day).month].slice(0, 3);
export const monthAbbr = (day: string) => monthShort(day).toUpperCase();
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

/** "November", or "November 2027" when it isn't `today`'s year — a month-only event's when (BR-EV-34). */
export function monthLabel(month: string, today: string): string {
  const name = MONTHS[Number(month.slice(5, 7)) - 1];
  return month.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`;
}

/** A whole month 'YYYY-MM' — the form holds a half-chosen one ('2027-??') until both selects are set; only a whole one is sent. */
export const isWholeMonth = (month: string | null | undefined): month is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '');

/** "November 2027" — the month with its year, always (the event page's When). */
export const monthYearLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** Whole calendar months from `today`'s month to `month` ('YYYY-MM'). */
const monthsTo = (month: string, today: string) =>
  (Number(month.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(month.slice(5, 7)) - Number(today.slice(5, 7));

/** "This month", "Next month", "In 3 months". */
const monthsLabel = (n: number) => (n <= 0 ? 'This month' : n === 1 ? 'Next month' : `In ${n} months`);

/** Up to this many days away, the year view counts days; further, calendar months (design: year view countdown). */
export const PLAN_DAYS_MAX = 60;

/**
 * The managers' list countdown (BR-EV-44; design): "Not confirmed in time" (overdue), "Ended"
 * (past), nothing (cancelled); a month-only event in calendar months; a dated one as BR-EV-27 while within 60 days, then
 * in calendar months ("In 12 months", never "In 374 days").
 */
export function planCountdown(e: { status: EventStatus; phase: EventPhase; overdue: boolean; month: string | null; firstDay: string | null; lastDay: string | null }, today: string): string | null {
  if (e.status === 'CANCELLED') return null;
  if (e.overdue) return 'Not confirmed in time';
  if (e.phase === 'PAST') return 'Ended';
  if (e.month) return monthsLabel(monthsTo(e.month, today));
  if (!e.firstDay || !e.lastDay) return null;
  if (daysBetween(today, e.firstDay) > PLAN_DAYS_MAX) return monthsLabel(monthsTo(e.firstDay.slice(0, 7), today));
  const label = countdownLabel({ firstDay: e.firstDay, lastDay: e.lastDay }, today);
  return label?.startsWith('On now') ? 'On now' : label;
}

/** Is the countdown the event's own day(s) — shown in the accent colour? */
export const isEventDay = (e: Pick<EventWhen, 'firstDay' | 'lastDay'>, today: string) => e.firstDay <= today && today <= e.lastDay;

export type ProblemTone = 'missing' | 'wrong';
export interface FormProblem { tone: ProblemTone; text: string; field: 'title' | 'dates' | 'times' | 'place' | 'body' | 'audience' }

/**
 * Why Save stays off (design spec C; the server's eventInputProblem says the same). Grey = still missing, red = wrong.
 * What was typed is never changed. `started`: a Confirmed event on now — its first day is locked.
 */
export function eventFormProblem(f: EventInput, opts: { today: string; started: boolean; datesChanged: boolean; timesOn?: boolean; placeRequired?: boolean; confirming?: boolean }): FormProblem | null {
  // Same order as the server's eventInputProblem, so the first reason shown is the one it would give.
  const title = f.title.trim();
  if (!title) return { tone: 'missing', text: 'Add a name.', field: 'title' };
  if (title.length > EVENT_TITLE_MAX) return { tone: 'wrong', text: `Keep the name to ${EVENT_TITLE_MAX} characters (now ${title.length}).`, field: 'title' };
  if (f.month !== null) return monthFormProblem(f, opts);
  if (!f.firstDay) return { tone: 'missing', text: 'Choose the date.', field: 'dates' };
  if (!f.lastDay) return { tone: 'missing', text: 'Choose the last day.', field: 'dates' };
  if (f.lastDay < f.firstDay) return { tone: 'wrong', text: 'The last day can’t be before the first.', field: 'dates' };
  // "Set times" switched on: a start time is needed (an end alone is wrong — below).
  if (opts.timesOn && f.startMinute === null && f.endMinute === null) return { tone: 'missing', text: 'Choose a start time.', field: 'times' };
  if (f.endMinute !== null && f.startMinute === null) return { tone: 'wrong', text: 'Add a start time, or clear the end time.', field: 'times' };
  if (f.startMinute !== null && f.endMinute !== null && f.endMinute <= f.startMinute) return { tone: 'wrong', text: 'The end time must be after the start.', field: 'times' };
  const rest = restProblem(f, opts);
  if (rest) return rest;
  if (opts.started && f.lastDay < opts.today) return { tone: 'wrong', text: 'The last day can’t be before today.', field: 'dates' };
  if (!opts.started && opts.datesChanged && f.firstDay < opts.today) return { tone: 'wrong', text: 'The date can’t be before today.', field: 'dates' };
  return null;
}

/** A month-only event's problem (BR-EV-34, 7): a month, not before this month (when it changed); no times. */
function monthFormProblem(f: EventInput, opts: { today: string; datesChanged: boolean; placeRequired?: boolean; confirming?: boolean }): FormProblem | null {
  if (!isWholeMonth(f.month)) return { tone: 'missing', text: 'Choose the month.', field: 'dates' };
  const rest = restProblem(f, opts);
  if (rest) return rest;
  if (opts.datesChanged && f.month! < opts.today.slice(0, 7)) return { tone: 'wrong', text: `${monthLabel(f.month!, opts.today)} has passed. Pick this month or later.`, field: 'dates' };
  return null;
}

/** The place, the text and the audience — the same for a month or dates. A confirmed event keeps its place (BR-EV-11). */
function restProblem(f: EventInput, opts: { placeRequired?: boolean; confirming?: boolean }): FormProblem | null {
  const place = f.place?.trim() ?? '';
  if (place.length > EVENT_PLACE_MAX) return { tone: 'wrong', text: `Keep the place to ${EVENT_PLACE_MAX} characters (now ${place.length}).`, field: 'place' };
  // The server's words: "Add the place to confirm." while confirming; a confirmed event keeps the one it has.
  if (!place && opts.placeRequired) return { tone: 'missing', text: opts.confirming ? 'Add the place to confirm.' : 'A confirmed event needs a place.', field: 'place' };
  const body = f.body ?? '';
  if (body.length > EVENT_TEXT_MAX) return { tone: 'wrong', text: `Keep the details to ${EVENT_TEXT_MAX.toLocaleString('en-US')} characters (now ${body.length.toLocaleString('en-US')}).`, field: 'body' };
  if (!f.audience.everyone && !f.audience.branchIds.length && !f.audience.departmentIds.length) return { tone: 'missing', text: 'Choose a branch or a department.', field: 'audience' };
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

/** A cancel reason's problem (required; staff see it), or null. */
export function cancelReasonProblem(reason: string): { tone: ProblemTone; text: string } | null {
  const r = reason.trim();
  if (!r) return { tone: 'missing', text: 'Add a reason.' };
  return r.length > EVENT_REASON_MAX ? { tone: 'wrong', text: `Keep the reason to ${EVENT_REASON_MAX} characters (now ${r.length}).` } : null;
}
