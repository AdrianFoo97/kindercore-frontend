import { apiFetch } from './client.js';
import type { SentFile } from './pointsRequestFiles.js';
import type { ShownCoreValue } from '../types/index.js';

// My strengths (FB-116; ADR 0052): what others recognise a person for, counted from the points given to them.
// Never points, who granted, or what anyone wrote (BR-PTS-193).

export type StrengthLevel = 'Starter' | 'Role Model' | 'Champion';

export interface Strength {
  id: string;
  name: string;
  /** Its icon key (ADR 0056); `iconFor` draws it, a heart when unknown. */
  icon: string;
  /** Times recognised for it. */
  count: number;
  level: StrengthLevel | null;
  /** The next level and how many more times to reach it; null at Champion. */
  next: { level: StrengthLevel; more: number } | null;
  /** No longer one of the company's core values. */
  removed: boolean;
}

export interface Strengths {
  /** Whose strengths: the name they go by in the app, else their full name. */
  name: string | null;
  coreValuesSetUp: boolean;
  /** The value they're known for: recognised most, at Starter or above, still a core value. */
  top: Strength | null;
  values: Strength[];
  /** The levels and where each starts (the server's STRENGTH_LEVELS is the one copy). */
  levels: { name: StrengthLevel; from: number }[];
}

export interface StrengthMoment {
  id: string;
  /** Malaysian 'YYYY-MM-DD'. */
  date: string;
  /** When it was granted, ISO UTC; shown as Malaysian time (`momentTime`). */
  at: string;
  /** The earning rule's name. */
  rule: string;
  values: ShownCoreValue[];
  suggestedByName: string | null;
  /** It came from the person's own nomination (ADR 0055; moments count them, BR-PTS-254). */
  selfRequested?: boolean;
  /** The photos and videos from the request it came from (BR-PTS-241); a gone one keeps its place (BR-PTS-242). */
  files?: SentFile[];
  /** Whole-school HR and admins may take a file down (ADR 0054 C) — the server's answer. */
  canRemoveFiles?: boolean;
}

/** Both refresh with the person's points: invalidatePoints clears ['points-strengths', id]. */
export const strengthsKey = (teacherId: string) => ['points-strengths', teacherId] as const;
export const momentsKey = (teacherId: string) => ['points-strengths', teacherId, 'moments'] as const;

export const fetchStrengths = (teacherId: string) => apiFetch<Strengths>(`/api/teachers/${teacherId}/strengths`);
export const fetchStrengthMoments = (teacherId: string) => apiFetch<StrengthMoment[]>(`/api/teachers/${teacherId}/strengths/moments`);

/** "1 time", "12 times". */
export const timesLabel = (n: number) => `${n.toLocaleString('en-MY')} ${n === 1 ? 'time' : 'times'}`;

/** "Levels: Starter at 3 times · Role Model at 8 · Champion at 15." — a fixed key, never how many more to the next. */
export function levelsLine(levels: readonly { name: string; from: number }[]): string {
  if (!levels.length) return '';
  // Each part keeps its words together (non-breaking spaces), so a narrow screen breaks only between parts.
  const keep = (t: string) => t.replace(/ /g, '\u00a0');
  const [first, ...rest] = levels;
  return `Levels: ${[keep(`${first.name} at ${timesLabel(first.from)}`), ...rest.map(l => keep(`${l.name} at ${l.from}`))].join(' · ')}.`;
}

/**
 * Who nominated it: "Nominated by Mei"; their own nomination "Your nomination" to the owner, "Self-nominated" to anyone
 * viewing (BR-PTS-254); null for a direct grant.
 */
export function momentWho(m: Pick<StrengthMoment, 'suggestedByName' | 'selfRequested'>, isOwner: boolean): string | null {
  if (m.selfRequested) return isOwner ? 'Your nomination' : 'Self-nominated';
  return m.suggestedByName ? `Nominated by ${m.suggestedByName}` : null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MALAYSIA_TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kuala_Lumpur', hour: 'numeric', minute: '2-digit' });

/**
 * A moment's day: "21 Dec", and "21 Dec 2025" when it isn't this Malaysian year and `withYear` (My strengths, the staff
 * record; never the Moments page, whose month heading has the year). "21 Dec" stays together, so it breaks before the year.
 */
export function momentDay(date: string, withYear: boolean, today: string): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  const day = `${d}\u00a0${MONTHS[m - 1]}`;
  return withYear && y !== Number(today.slice(0, 4)) ? `${day} ${y}` : day;
}

/** "3:45 PM", Malaysia time, from the grant's `at`; null when the reply has no time. */
export function momentTime(at: string | null | undefined): string | null {
  if (!at) return null;
  const when = new Date(at);
  return Number.isNaN(when.getTime()) ? null : MALAYSIA_TIME.format(when);
}

/** "21 Dec, 3:45 PM" (or the day alone with no time) — the staff record's Date cell, the thumbnail's label and caption. */
export function momentWhen(m: Pick<StrengthMoment, 'date' | 'at'>, today: string, withYear = true): string {
  const time = momentTime(m.at);
  return time ? `${momentDay(m.date, withYear, today)}, ${time}` : momentDay(m.date, withYear, today);
}

/** "Kindness, Teamwork · 21 Dec · Nominated by Mei" — the staff record's phone rows. */
export function momentLine(m: StrengthMoment, day: string, isOwner = false): string {
  return [m.values.map(v => v.name).join(', '), day, momentWho(m, isOwner)].filter(Boolean).join(' · ');
}

/** Moments shown on My strengths before "See all". */
export const MOMENTS_PREVIEW = 5;

/** "Starter", "Champion", "Role Model · No longer a core value", "" below Starter. Never how many more to the next level
 *  (user, 2026-12-23: "i don't think it's needed"). */
export function strengthLine(s: Strength): string {
  return [s.level, s.removed ? 'No longer a core value' : null].filter(Boolean).join(' · ');
}

/** "December" this year, "December 2025" before. `thisYear` is the Malaysian year, passed in (never the browser's clock). */
export function monthLabel(iso: string, thisYear: number): string {
  const [y, m] = iso.slice(0, 7).split('-').map(Number);
  const name = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-MY', { month: 'long', timeZone: 'UTC' });
  return y === thisYear ? name : `${name} ${y}`;
}

/** Consecutive moments of the same month, in order. */
export function byMonth(moments: readonly StrengthMoment[]): { month: string; items: StrengthMoment[] }[] {
  const groups: { month: string; items: StrengthMoment[] }[] = [];
  for (const m of moments) {
    const month = m.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(m);
    else groups.push({ month, items: [m] });
  }
  return groups;
}
