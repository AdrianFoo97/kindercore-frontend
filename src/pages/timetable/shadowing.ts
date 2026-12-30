// Shadowing (operations-planner.md §14; ADR 0079; UI-CONVENTIONS §5 "Shadowing"): the words and small rules the Timetable,
// the staff record and the Planner share. Pure, unit-tested. The server holds the real rules (shadowing.logic) and answers
// with its own words when it refuses.

import type { SearchOption } from '../../components/common/SearchSelect.js';
import { MAX_SHADOWED, type MyShadowing, type MyTimetableBlock, type ShadowLesson, type ShadowingRow } from '../../api/staffTimetable.js';
import type { GridItem } from './DayCard.js';
import { WEEK_DAYS, blocksOn } from './timetableView.js';

/** The picker's last line at the cap. */
export const MAX_SHADOWED_NOTE = `Up to ${MAX_SHADOWED} people`;

/** Whom `teacherId` shadows, from the setters' list (empty when none). */
export const shadowsOf = (rows: ShadowingRow[] | undefined, teacherId: string): string[] =>
  rows?.find(r => r.teacherId === teacherId)?.shadowed.map(s => s.teacherId) ?? [];

/** Who shadows `teacherId`, from the setters' list. */
export const shadowersOf = (rows: ShadowingRow[] | undefined, teacherId: string): string[] =>
  (rows ?? []).filter(r => r.shadowed.some(s => s.teacherId === teacherId)).map(r => r.teacherId);

/** The same people, in any order — a list that only changed order isn't a change. */
export const samePeople = (a: string[], b: string[]): boolean => a.length === b.length && a.every(x => b.includes(x));

/** "Mei" · "Mei and Siti" · "Mei, Siti and Aisyah" — every name, never "and 2 others". */
export function namesInWords(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The shadowed person's quiet line (BR-PLAN-140): "Shadowed by Mei and Siti" (no colon). Null with nobody. */
export const shadowedByLine = (names: string[]): string | null => (names.length ? `Shadowed by ${namesInWords(names)}` : null);

/** "Left 30 Nov" (the year only outside this one). */
function leftOn(lastDay: string, today: string): string {
  const d = new Date(`${lastDay.slice(0, 10)}T00:00:00Z`);
  const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
  return `Left ${dayMonth}${lastDay.slice(0, 4) === today.slice(0, 4) ? '' : ` ${lastDay.slice(0, 4)}`}`;
}

/** Someone the picker may list: their name, their position (the hint), and their Last Working Day if they've left. */
export interface ShadowCandidate { id: string; name: string; position?: string | null; leftOn?: string | null }

/**
 * The "Shadowing" picker's rows (BR-PLAN-134): current staff A to Z with their position as the hint, the person themselves
 * left out; leavers only on a search, disabled, "Left 30 Nov". `today` is the Malaysian date.
 */
export function shadowingOptions(people: ShadowCandidate[], selfId: string, today: string): SearchOption[] {
  return people.filter(p => p.id !== selfId).sort((a, b) => a.name.localeCompare(b.name)).map(p => (p.leftOn
    ? { value: p.id, label: p.name, hint: leftOn(p.leftOn, today), disabled: true, searchOnly: true }
    : { value: p.id, label: p.name, ...(p.position ? { hint: p.position } : {}) }));
}

/** The record saved and shadowing was refused (ADR 0079): said where the form puts its errors, naming what was kept. */
export const halfSavedText = (name: string, reason: string): string => `${name}’s details were saved. Shadowing wasn’t: ${reason}`;

/** A lesson you teach together: the same day, start, length, class and subject as one of yours. */
export const teachesWithYou = (lesson: ShadowLesson, mine: MyTimetableBlock[]): boolean =>
  mine.some(b => b.kind === 'lesson' && b.dayOfWeek === lesson.dayOfWeek && b.startMinute === lesson.startMinute
    && b.durationMinutes === lesson.durationMinutes && b.classId === lesson.classId && b.title === lesson.title);

/** One colleague you shadow, as the Timetable's read gives them. */
export type ShadowPerson = MyShadowing['people'][number];

/** The Timetable dropdown's value for a colleague you shadow (`?view=shadow&who=<id>` in the address). */
export const SHADOW_CHOICE = 'shadow:';

/** The quiet line above their day — the must-know reason there are no tasks: "You shadow Alicia · lessons only". */
export const shadowLine = (name: string): string => `You shadow ${name} · lessons only`;

/**
 * Their lessons that weekday, as the day draws them: in full colour like your own (nothing of yours sits beside them),
 * read-only, the branch when their lessons span more than one, "With you" on a lesson you teach together.
 */
export function shadowItems(person: ShadowPerson, day: number, mine: MyTimetableBlock[]): GridItem[] {
  const manyBranches = new Set(person.lessons.map(l => l.branchName)).size > 1;
  return blocksOn(person.lessons, day).map(l => {
    const where = manyBranches ? l.branchName : null;
    return {
      startMinute: l.startMinute, durationMinutes: l.durationMinutes, color: l.color, kind: 'lesson',
      label: [l.title, l.className].filter(Boolean).join(' · '), name: l.title, title: l.title, chip: l.className, where,
      sub: [l.className, where].filter(Boolean).join(' · ') || null, withYou: teachesWithYou(l, mine),
    };
  });
}

/** Their empty day — never why (leave and days off aren't known to this read). */
export const shadowEmpty = (person: ShadowPerson, day: number): string => (person.lessons.length
  ? `${person.name} has no lessons on ${WEEK_DAYS[day]}.`
  : `${person.name} has no published lessons yet.`);
