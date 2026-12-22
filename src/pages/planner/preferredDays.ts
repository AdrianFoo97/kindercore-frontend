import type { PlannerSubject } from '../../types/index.js';

// A subject's preferred days, per class (FB-121; BR-PLAN-78 to 89; ADR 0048; UI-CONVENTIONS §5 "Preferred days for a
// subject"): a wish Auto-plan tries first, never a rule. Class id → weekdays, 0 = Monday … 4 = Friday.

export type PreferredDays = Record<string, number[]>;

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** The days a preference can name: Monday to Friday. */
export const PREFERRED_DAYS = [0, 1, 2, 3, 4];

/** As saved: each class's days sorted, once each; classes with none dropped; nothing left → null. All five stay five. */
export function cleanPreferred(map: PreferredDays | null | undefined): PreferredDays | null {
  const out: PreferredDays = {};
  for (const [id, days] of Object.entries(map ?? {})) {
    const clean = [...new Set(days)].filter(d => PREFERRED_DAYS.includes(d)).sort((a, b) => a - b);
    if (clean.length) out[id] = clean;
  }
  return Object.keys(out).length ? out : null;
}

export const samePreferred = (a: PreferredDays | null | undefined, b: PreferredDays | null | undefined) =>
  JSON.stringify(cleanPreferred(a) ?? {}) === JSON.stringify(cleanPreferred(b) ?? {});

/** One class's day turned on or off. */
export function toggleDay(map: PreferredDays, classId: string, day: number): PreferredDays {
  const days = map[classId] ?? [];
  return { ...map, [classId]: days.includes(day) ? days.filter(d => d !== day) : [...days, day].sort((a, b) => a - b) };
}

/** The "All classes" row: a day is on when every class with lessons has it, mixed when only some do. */
export function allClassesState(map: PreferredDays, withLessons: string[], day: number): 'on' | 'off' | 'mixed' {
  const have = withLessons.filter(id => (map[id] ?? []).includes(day)).length;
  return have === 0 ? 'off' : have === withLessons.length ? 'on' : 'mixed';
}

/** Pressing a day on "All classes": off or mixed → every class with lessons gets it; on → every one loses it. */
export function toggleAllClasses(map: PreferredDays, withLessons: string[], day: number): PreferredDays {
  const turnOn = allClassesState(map, withLessons, day) !== 'on';
  const next = { ...map };
  for (const id of withLessons) {
    const days = next[id] ?? [];
    next[id] = turnOn ? [...new Set([...days, day])].sort((a, b) => a - b) : days.filter(d => d !== day);
  }
  return next;
}

/**
 * The preferred days a lesson is off, or null when it's on one (or its class has none, or all five). Locked lessons
 * too; tasks never. Never a rule: it draws a quiet marker only (BR-PLAN-86).
 */
export function missedPreferredDays(subject: Pick<PlannerSubject, 'classPreferredDays'> | undefined, classId: string | null, dayOfWeek: number): number[] | null {
  if (!subject || !classId) return null;
  const days = subject.classPreferredDays?.[classId] ?? [];
  if (days.length === 0 || days.length >= PREFERRED_DAYS.length) return null;
  return days.includes(dayOfWeek) ? null : days;
}

/** "Monday", "Monday and Thursday", "Monday, Tuesday and Friday". */
export function dayList(days: number[], names = DAY_NAMES, last = 'and'): string {
  const words = days.map(d => names[d] ?? '');
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}`;
}

/** The hover card's line: "N1’s preferred day for Music: Friday" / "… preferred days for Music: Monday and Thursday". */
export const preferredLine = (className: string, subjectName: string, days: number[]) =>
  `${className}’s preferred day${days.length === 1 ? '' : 's'} for ${subjectName}: ${dayList(days)}`;

/** On the Settings list's class chip: "Mon, Thu", or "Mon–Fri" for all five. */
export const daysShort = (days: number[]) =>
  days.length >= PREFERRED_DAYS.length ? 'Mon–Fri' : days.map(d => DAY_SHORT[d]).join(', ');
