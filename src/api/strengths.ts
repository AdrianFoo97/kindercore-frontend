import { apiFetch } from './client.js';
import type { SentFile } from './pointsRequestFiles.js';
import type { ShownValue } from './points.js';

// My strengths (FB-116; ADR 0052): what others recognise a person for, counted from the points given to them.
// Never points or who granted (BR-PTS-193); what the nominator wrote only in a moment's own read (ADR 0080).

export type StrengthLevel = 'Starter' | 'Role Model' | 'Champion';

export interface Strength {
  id: string;
  name: string;
  /** Its Chinese name, when it has one (BR-PTS-282); missing = none. */
  nameZh?: string | null;
  /** Its icon key (ADR 0056); `iconFor` draws it, a heart when unknown. */
  icon: string;
  /** Its index in Settings → Company's core values, for its tile colours (valueColours); null once removed. */
  place?: number | null;
  /** Times recognised for it; 0 is "Not yet" (BR-PTS-374). */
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
  values: ShownValue[];
  suggestedByName: string | null;
  /** It came from the person's own nomination (ADR 0055; moments count them, BR-PTS-254). */
  selfRequested?: boolean;
  /** An approved nomination made it (ADR 0080). */
  nominated: boolean;
  /** Its files, gone ones too, so the row's count matches the viewer's "1 of 3"; the files come with the sheet. */
  fileCount: number;
  /** Every file is a PDF. */
  onlyPdf: boolean;
  /** It opens its sheet — the server's answer, every nominated moment (BR-PTS-354); never a direct grant. */
  canOpen: boolean;
}

/** A moment's sheet (ADR 0080): what the nominator wrote, when this reader may read it, and the files. */
export interface OpenedStrengthMoment {
  id: string;
  rule: string;
  date: string;
  suggestedByName: string | null;
  selfRequested: boolean;
  /** Null: none written, sent before the receiver could read it, or not for this reader — the sheet then says nothing of it. */
  note: string | null;
  /** The photos, videos and PDFs (BR-PTS-241); a gone one keeps its place (BR-PTS-242). */
  files: SentFile[];
  /** Whole-school HR and admins may take a file down (ADR 0054 C) — the server's answer. */
  canRemoveFiles: boolean;
}

/** Both refresh with the person's points: invalidatePoints clears ['points-strengths', id]. */
export const strengthsKey = (teacherId: string) => ['points-strengths', teacherId] as const;
export const momentsKey = (teacherId: string) => ['points-strengths', teacherId, 'moments'] as const;
/** Under momentsKey on purpose: refreshing the list (a take-down, new points) refreshes an open sheet too. */
export const momentKey = (teacherId: string, momentId: string) => ['points-strengths', teacherId, 'moments', momentId] as const;

export const fetchStrengths = (teacherId: string) => apiFetch<Strengths>(`/api/teachers/${teacherId}/strengths`);
export const fetchStrengthMoments = (teacherId: string) => apiFetch<StrengthMoment[]>(`/api/teachers/${teacherId}/strengths/moments`);
export const fetchStrengthMoment = (teacherId: string, momentId: string) =>
  apiFetch<OpenedStrengthMoment>(`/api/teachers/${encodeURIComponent(teacherId)}/strengths/moments/${encodeURIComponent(momentId)}`);

/** "1 time", "12 times". */
export const timesLabel = (n: number) => `${n.toLocaleString('en-MY')} ${n === 1 ? 'time' : 'times'}`;

/** A value not yet recognised: never "0 times" (BR-PTS-374). */
export const NOT_YET = 'Not yet';
/** Under a value the school has since removed (BR-PTS-190, 376). */
export const NO_LONGER_A_VALUE = 'No longer a core value';
/** With no core values set up — the same words for the person and anyone viewing (BR-PTS-375, 377). */
export const NO_CORE_VALUES = 'Your school hasn’t added its core values.';

/**
 * Who nominated it: "Nominated by Mei", or "Nominated by a colleague" when no name was kept (BR-PTS-358); their own
 * nomination "Your nomination" to the owner, "Self-nominated" to anyone viewing (BR-PTS-254); null for a direct grant.
 */
export function momentWho(m: Pick<StrengthMoment, 'suggestedByName' | 'selfRequested' | 'nominated'>, isOwner: boolean): string | null {
  if (m.selfRequested) return isOwner ? 'Your nomination' : 'Self-nominated';
  if (!m.nominated) return null;
  return m.suggestedByName ? `Nominated by ${m.suggestedByName}` : 'Nominated by a colleague';
}

/**
 * A moment's files in words, from the list's count alone: "1 document" / "2 documents" when every one is a PDF, else
 * "1 file" / "3 files" (the list doesn't say which are photos); null with none.
 */
export function momentFilesWords(m: Pick<StrengthMoment, 'fileCount' | 'onlyPdf'>): string | null {
  if (m.fileCount <= 0) return null;
  const [one, many] = m.onlyPdf ? ['document', 'documents'] : ['file', 'files'];
  return `${m.fileCount} ${m.fileCount === 1 ? one : many}`;
}

/** The open button's name: "Helped a colleague, 21 Dec, nominated by Mei, 2 files" (no files: without the last part). */
export function momentOpenLabel(m: StrengthMoment, day: string, isOwner: boolean): string {
  const who = momentWho(m, isOwner);
  return [m.rule, day, who && who.charAt(0).toLowerCase() + who.slice(1), momentFilesWords(m)].filter(Boolean).join(', ');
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
export const MOMENTS_PREVIEW = 10;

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
