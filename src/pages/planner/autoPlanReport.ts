import type { AutoPlanResult, MissCode, MissedPreference } from '../../api/planner.js';
import { dayList } from './preferredDays.js';
import { clock } from './timeline.js';

// What Auto-plan says after a run (FB-121 piece 2; BR-PLAN-84; ADR 0048; UI-CONVENTIONS §5 "Preferred days for a
// subject", piece 2). The server sends codes; the words are here. Pure, unit-tested.

const DAY_PLURAL = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const lessons = (n: number) => `${n} lesson${n === 1 ? '' : 's'}`;

/** Something to report — anything unplaced, a preference missed or a lunch part not placed. Nothing → the toast as before. */
export const hasReport = (r: AutoPlanResult) => r.unplaced.length > 0 || (r.missedPreferences?.length ?? 0) > 0 || (r.lunchUnplaced?.length ?? 0) > 0;

/** Lunch parts Auto-plan couldn't place (FB-126; ADR 0053). */
export const lunchUnplacedCount = (r: AutoPlanResult) => (r.lunchUnplaced ?? []).reduce((n, u) => n + Math.max(0, u.parts - u.placed), 0);

/** "1 of 2 lunch parts placed." — or "Lunch not placed." when none was (as the chip and lane say). */
export const lunchPlacedSentence = (placed: number, parts: number) =>
  placed === 0 ? 'Lunch not placed.' : `${placed} of ${parts} lunch part${parts === 1 ? '' : 's'} placed.`;

export const unplacedCount = (r: AutoPlanResult) => r.unplaced.reduce((n, u) => n + u.missing, 0);
export const missedCount = (r: AutoPlanResult) => (r.missedPreferences ?? []).reduce((n, m) => n + m.lessons, 0);

/** Lessons placed; an older server counts its tasks (e.g. lunch) in `added` too. */
export const lessonsPlaced = (r: AutoPlanResult) => r.lessons ?? r.added;

/** "Planned 42 lessons and filled in 3 locked." · "Nothing planned". */
function plannedText(r: AutoPlanResult) {
  if (!lessonsPlaced(r) && !r.completed) return 'Nothing planned';
  const planned = `Planned ${lessons(lessonsPlaced(r))}`;
  return r.completed ? `${planned} and filled in ${r.completed} locked` : planned;
}

/**
 * The banner: "Planned 42 lessons. 2 couldn’t be placed, and 3 aren’t on their preferred day." Then the lunch counts
 * (FB-126): "… 3 lunch parts couldn’t be placed, and 1 day has more than 5 hours without a break." `restDays` is worked
 * out in the browser from the week as it is now (ADR 0053).
 */
export function bannerText(r: AutoPlanResult, restDays = 0): string {
  const u = unplacedCount(r), m = missedCount(r), l = lunchUnplacedCount(r);
  const parts = [
    u && `${u} couldn’t be placed`,
    m && `${m} ${m === 1 ? 'isn’t on its' : 'aren’t on their'} preferred day`,
    l && `${l} lunch part${l === 1 ? '' : 's'} couldn’t be placed`,
    restDays && `${restDays} ${restDays === 1 ? 'day has' : 'days have'} more than 5 hours without a break`,
  ].filter(Boolean) as string[];
  const tail = parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}` : parts[0];
  return tail ? `${plannedText(r)}. ${tail}.` : `${plannedText(r)}.`;
}

/** Class order (as the server sends it), then subject A–Z. */
export const byClassThenSubject = <T extends { className: string; subjectName: string }>(rows: T[]) =>
  [...rows].sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.subjectName.localeCompare(b.subjectName));

/** "1 lesson on Wednesday, not Friday." · "2 lessons on Tuesday and Wednesday, not Monday or Thursday." */
export function missedSentence(m: MissedPreference): string {
  const notDays = m.reasons.length ? m.reasons.map(r => r.day) : m.preferred;
  return `${lessons(m.lessons)} on ${dayList(m.used)}, not ${dayList(notDays, undefined, 'or')}.`;
}

/** Why, one sentence per reason (days with the same reason joined). */
export function missedWhy(m: MissedPreference): string[] {
  const byCode = new Map<MissCode, number[]>();
  for (const r of m.reasons) byCode.set(r.code, [...(byCode.get(r.code) ?? []), r.day]);
  return [...byCode].map(([code, days]) => {
    const on = dayList(days), onEvery = dayList(days, DAY_PLURAL, 'or');
    switch (code) {
      case 'CLASS_DAY_OFF': return `${m.className} doesn’t run on ${onEvery}.`;
      case 'BRANCH_CLOSED': return `The branch is closed on ${onEvery}.`;
      case 'TIME_TAKEN': return `${m.className}’s ${on} ${days.length === 1 ? 'is' : 'are'} already taken by other lessons or tasks.`;
      // The class's time inside the subject's allowed time is taken (ADR 0058): "N1’s Friday 8 AM–10 AM is already taken."
      case 'SUBJECT_TIME': return m.allowedTime
        ? `${m.className}’s ${on} ${clock(m.allowedTime.start)}–${clock(m.allowedTime.end)} ${days.length === 1 ? 'is' : 'are'} already taken.`
        : `${m.className}’s ${on} ${days.length === 1 ? 'is' : 'are'} already taken by other lessons or tasks.`;
      case 'NO_TEACHER_WORKS': return `No teacher who may teach ${m.subjectName} works on ${onEvery}.`;
      case 'NO_TEACHER_FREE': return `No teacher who may teach ${m.subjectName} is free then on ${dayList(days, undefined, 'or')}.`;
      case 'FOR_OTHER_LESSONS': return `Using ${on} would have left other lessons unplaced.`;
      default: return '';
    }
  }).filter(Boolean);
}

/** "1 lesson not placed." */
export const unplacedSentence = (missing: number) => `${lessons(missing)} not placed.`;
