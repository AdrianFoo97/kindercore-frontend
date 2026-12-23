// Staff noticeboard — what the screens say and check, with no React (unit-tested). The form's rules mirror the server's
// (kindercore-backend staffNotices.logic.ts noticeTextProblem / showUntilProblem / audienceShapeProblem) — change both
// together. Days are the Malaysian calendar day.

import type { AttachmentRules } from '../../components/common/AttachmentPicker.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import {
  MAX_NOTICE_FILE_MB, MAX_NOTICE_FILES, NOTICE_TEXT_MAX, NOTICE_TITLE_MAX, type BoardItem, type NoticeAudience, type NoticeInput,
} from '../../api/staffNotices.js';
import type { NoticeCategory } from '../../api/staffNoticeCategories.js';

const MY_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** "Show new notices for" — whole days in this range (server: SHOW_DAYS_MIN / MAX). */
export const SHOW_DAYS_MIN = 1;
export const SHOW_DAYS_MAX = 365;
/** Character counters appear from here (the limits are NOTICE_TITLE_MAX / NOTICE_TEXT_MAX). */
export const TITLE_COUNTER_FROM = 100;
export const TEXT_COUNTER_FROM = 4500;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export { malaysiaDay };

/** A new notice's Show until: today (Malaysia) plus the school's default days. */
export function defaultShowUntil(now: Date, days: number): string {
  return new Date(Date.parse(`${malaysiaDay(now)}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** "31 Dec" this year, "31 Dec 2025" otherwise — for a 'YYYY-MM-DD'. */
export function dateLabel(day: string, now = new Date()): string {
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${String(y) === malaysiaDay(now).slice(0, 4) ? '' : ` ${y}`}`;
}

/** The Malaysian day of a server time, as "2 Dec" — never the UTC day (a day early before 8 AM). */
export const dayLabel = (iso: string, now = new Date()) => dateLabel(malaysiaDay(new Date(iso)), now);

/** When something happened: "Today" / "Yesterday" / "2 Dec" / "2 Dec 2025". */
export function whenLabel(iso: string, now = new Date()): string {
  const day = malaysiaDay(new Date(iso));
  const today = malaysiaDay(now);
  if (day === today) return 'Today';
  if (day === malaysiaDay(new Date(now.getTime() - DAY_MS))) return 'Yesterday';
  return dateLabel(day, now);
}

/** "2 Dec, 10:32 AM" (Malaysia time). */
export function dateTimeLabel(iso: string, now = new Date()): string {
  const local = new Date(new Date(iso).getTime() + MY_OFFSET_MS);
  const h = local.getUTCHours();
  const time = `${h % 12 || 12}:${String(local.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  return `${dateLabel(local.toISOString().slice(0, 10), now)}, ${time}`;
}

/** In the Latest group — the feed that's paged (BR-NB-63): not waiting, not pinned, not a booked school visit. */
export const inLatest = (i: BoardItem): boolean => !i.waiting && !i.pinned && i.type !== 'VISIT';

/**
 * The board in groups (BR-NB-11): waiting for my confirmation, pinned, booked school visits (soonest first, as the server
 * sends them — design: "School visits"), then the rest — Latest headed only when another group is there.
 */
export function boardGroups(items: BoardItem[]): { key: 'confirm' | 'pinned' | 'visits' | 'latest'; label: string; items: BoardItem[] }[] {
  const confirm = items.filter(i => i.waiting);
  const pinned = items.filter(i => !i.waiting && i.pinned);
  const visits = items.filter(i => i.type === 'VISIT');
  const latest = items.filter(inLatest);
  const groups = [
    { key: 'confirm' as const, label: 'To confirm', items: confirm },
    { key: 'pinned' as const, label: 'Pinned', items: pinned },
    { key: 'visits' as const, label: 'School visits', items: visits },
    { key: 'latest' as const, label: confirm.length || pinned.length || visits.length ? 'Latest' : '', items: latest },
  ];
  return groups.filter(g => g.items.length);
}

/** A visit row's title: "School visit", or "2 school visits" when two start at the same time. */
export const visitTitle = (count: number): string => (count > 1 ? `${count} school visits` : 'School visit');

/** Why the form can't be posted / saved yet — the first reason, word for word as the server says it — or null. */
/** A reason the form can't be sent: something still `missing` (said in grey) or `wrong` as it stands (said in red). */
export interface FormProblem { text: string; tone: 'missing' | 'wrong' }

/**
 * Why the form can't be posted / saved yet — the first reason, word for word as the server says it — or null.
 * `checkDate`: the server checks Show until on posting and whenever it changed (a typo fix on a past notice keeps it).
 */
export function formProblem(f: NoticeInput, o: { forPosting: boolean; audienceCount: number | null; today: string; checkDate: boolean }): FormProblem | null {
  const missing = (text: string): FormProblem => ({ text, tone: 'missing' });
  const wrong = (text: string): FormProblem => ({ text, tone: 'wrong' });
  const title = f.title.trim();
  if (!title) return missing('Add a title.');
  if (title.length > NOTICE_TITLE_MAX) return wrong(`Keep the title to ${NOTICE_TITLE_MAX} characters (now ${title.length}).`);
  if (o.forPosting && !f.body.trim()) return missing('Add the text.');
  if (f.body.length > NOTICE_TEXT_MAX) return wrong(`Keep the text to ${NOTICE_TEXT_MAX.toLocaleString('en-GB')} characters (now ${f.body.length.toLocaleString('en-GB')}).`);
  if (o.forPosting && !f.audience.everyone && !f.audience.branchIds.length && !f.audience.departmentIds.length) return missing('Choose a branch or a department.');
  if (o.forPosting && o.audienceCount === 0) return wrong('No staff match this audience.');
  if (o.checkDate && f.showUntil && f.showUntil < o.today) return wrong('Show until can’t be before today.');
  return null;
}

/** "1 confirmation" / "9 confirmations". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Why a number-of-days field can't be saved, or null — whole days from `min` to `max`, never clamped (server: wholeDaysProblem). */
export function daysProblem(text: string, min: number, max: number): string | null {
  if (text.trim() === '') return 'Enter a number of days.';
  // Digits only (a minus sign allowed, so "-5" gets the range reason) — Number() would also take "0x5" or "1e1".
  if (!/^\s*-?\d+\s*$/.test(text)) return 'Use a whole number of days.';
  const n = Number(text);
  return n < min || n > max ? `Use ${min} to ${max} days.` : null;
}

/** Why "Show new notices for" can't be saved, or null — whole days 1–365. */
export const showDaysProblem = (text: string): string | null => daysProblem(text, SHOW_DAYS_MIN, SHOW_DAYS_MAX);

/** A character counter shows only near the limit: "112 / 120". */
export const counterLabel = (length: number, max: number, from: number) => (length >= from ? `${length.toLocaleString('en-GB')} / ${max.toLocaleString('en-GB')}` : null);

/** "Everyone" / "Branch A, Branch B" / "Academic at Branch A" — names looked up, unknown ids left out. */
export function audienceLabel(a: NoticeAudience, branchName: (id: string) => string | undefined, deptName: (id: string) => string | undefined): string {
  if (a.everyone) return 'Everyone';
  const list = (names: string[]) => (names.length <= 2 ? names.join(', ') : `${names[0]} and ${names.length - 1} others`);
  const branches = a.branchIds.map(branchName).filter((n): n is string => !!n);
  const depts = a.departmentIds.map(deptName).filter((n): n is string => !!n);
  if (!branches.length && !depts.length) return 'No staff match';
  if (!depts.length) return list(branches);
  if (!branches.length) return list(depts);
  return `${list(depts)} at ${list(branches)}`;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const PDF = 'application/pdf';

/** Why these files can't go on the notice, or null (BR-NB-8). `keeping` = attachments already on it. */
export function noticeFilesProblem(files: { type: string; size: number }[], keeping = 0): string | null {
  if (files.length + keeping > MAX_NOTICE_FILES) return `${MAX_NOTICE_FILES} files at most.`;
  for (const f of files) {
    if (!IMAGE_TYPES.includes(f.type) && f.type !== PDF) return 'Only photos and PDFs can be attached.';
    if (f.size > MAX_NOTICE_FILE_MB * 1024 * 1024) return `That file is over ${MAX_NOTICE_FILE_MB} MB.`;
  }
  return null;
}

export const noticeAttachmentRules = (keeping: number): AttachmentRules => ({
  max: MAX_NOTICE_FILES - keeping,
  accept: [...IMAGE_TYPES, PDF].join(','),
  problemOf: (file, kept) => noticeFilesProblem([...kept, file], keeping),
});

/** "New Policy & procedure notices ask staff to confirm and have no end date." — only when the category sets something (BR-NB-51). */
export function startsWithLabel(c: Pick<NoticeCategory, 'name' | 'newNoticesAskConfirm' | 'newNoticesNoEnd'> | undefined): string | null {
  if (!c) return null;
  const parts = [c.newNoticesAskConfirm && 'ask staff to confirm', c.newNoticesNoEnd && 'have no end date'].filter(Boolean);
  return parts.length ? `New ${c.name} notices ${parts.join(' and ')}.` : null;
}

/**
 * The board with a category chosen (BR-NB-57/58): only what's in it, in the same order (the groups re-form from it), and
 * how many waiting for this person's confirmation are left out. No category = everything, nothing left out. Booked school
 * visits show only on the unfiltered board (design: "School visits").
 */
export function filterBoard(items: BoardItem[], categoryId: string | null): { shown: BoardItem[]; hiddenWaiting: number } {
  if (!categoryId) return { shown: items, hiddenWaiting: 0 };
  const shown = items.filter(i => i.type !== 'VISIT' && i.category.id === categoryId);
  return { shown, hiddenWaiting: items.filter(i => i.waiting && i.category.id !== categoryId).length };
}

/** How many Latest rows the board shows at first, and how many more each time the bottom is reached (BR-NB-63/64). */
export const BOARD_STEP = 15;

/**
 * What the board draws (BR-NB-63): all of To confirm, Pinned and School visits, and the first `latestCount` of Latest —
 * in board order. `latestTotal` is how many Latest rows there are, shown or not. Give it the filtered board (the limit
 * counts after it).
 */
export function visibleBoard(items: BoardItem[], latestCount: number): { visible: BoardItem[]; latestTotal: number } {
  const latest = items.filter(inLatest);
  const drawn = new Set(latest.slice(0, latestCount));
  return { visible: items.filter(i => !inLatest(i) || drawn.has(i)), latestTotal: latest.length };
}

/**
 * After the Latest rows changed (a refresh): the count that keeps the last row drawn before still drawn — never a drawn
 * row pulled off the screen when rows arrive above it (BR-NB-64). Only call it when the rows changed, never on a reset of
 * the count (a new filter or a fresh entry), and with `lastDrawn` cleared then.
 */
export function countKeeping(latestIds: string[], lastDrawn: string | null, count: number): number {
  const at = lastDrawn ? latestIds.indexOf(lastDrawn) : -1;
  return Math.max(count, at + 1);
}

/** The Latest count that reaches the row with this id — whole steps, at least one — or one step if it isn't in Latest. */
export function countToReach(items: BoardItem[], id: string, step = BOARD_STEP): number {
  const at = items.filter(inLatest).findIndex(i => i.id === id);
  return at < 0 ? step : Math.max(step, Math.ceil((at + 1) / step) * step);
}

/** "2 notices are waiting for your confirmation in other categories." */
export const hiddenWaitingLabel = (n: number): string => (n === 1
  ? '1 notice is waiting for your confirmation in another category.'
  : `${n} notices are waiting for your confirmation in other categories.`);

/** The filtered board with nothing in it (BR-NB-61): "No notices in Events." — school news says what it is about. */
export const emptyCategoryLabel = (c: Pick<NoticeCategory, 'name' | 'builtIn'>, newsDays: number): string =>
  (c.builtIn === 'SCHOOL_NEWS' ? (newsDays === 1 ? 'No new students in the last day.' : `No new students in the last ${newsDays} days.`) : c.builtIn === 'EVENTS' ? `No events or notices in ${c.name}.` : `No notices in ${c.name}.`);

/**
 * Did an edit change only the notice's category (BR-NB-54)? Then it's an edit that never asks staff again — so the form
 * offers no "ask everyone again" choice. Mirrors the server's changesOnlyCategory (staffNotices.logic.ts): audience ids
 * compared as sets, the title trimmed. `filesChanged`: attachments added or removed.
 */
export function changesOnlyCategory(before: NoticeInput, after: NoticeInput, filesChanged: boolean): boolean {
  const sameIds = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  const sameAudience = (a: NoticeAudience, b: NoticeAudience) => a.everyone === b.everyone
    && (a.everyone || (sameIds(a.branchIds, b.branchIds) && sameIds(a.departmentIds, b.departmentIds)));
  return before.categoryId !== after.categoryId && !filesChanged
    && before.title.trim() === after.title.trim() && before.body === after.body && before.pinned === after.pinned
    && before.asksConfirm === after.asksConfirm && before.showUntil === after.showUntil && sameAudience(before.audience, after.audience);
}

type HistoryDetail = Record<string, unknown> | null;

/** One history line: "Edited by Admin — category changed from General to Events" (BR-NB-54); other edits add it after their own words. */
export function historySentence(kind: string, by: string, d: HistoryDetail): string {
  const from = typeof d?.categoryFrom === 'string' ? d.categoryFrom : null;
  const to = typeof d?.categoryTo === 'string' ? d.categoryTo : null;
  const change = from && to ? `category changed from ${from} to ${to}` : null;
  if (kind === 'EDITED' && change) return `Edited by ${by} — ${change}`;
  const base = historyBase(kind, by, d);
  return change ? `${base}; ${change}` : base;
}

function historyBase(kind: string, by: string, d: HistoryDetail): string {
  switch (kind) {
    case 'POSTED': return `Posted by ${by}`;
    case 'EDITED': return `Edited by ${by}`;
    case 'ASKED_AGAIN': return `Edited by ${by} — asked everyone to confirm again`;
    case 'CONFIRM_OFF': return `Confirmation switched off by ${by} — ${Number(d?.confirmationsKept ?? 0)} confirmations kept`;
    case 'PINNED': return `Pinned by ${by}`;
    case 'UNPINNED': return `Unpinned by ${by}`;
    case 'REMINDED': return `${by} reminded ${Number(d?.count ?? 0)} staff`;
    case 'WITHDRAWN': return `Withdrawn by ${by}`;
    case 'RESTORED': return `Put back by ${by}`;
    default: return `${kind} by ${by}`;
  }
}

/** HRMS list, filtered to a category with nothing in this view: "No current notices in Events." */
export const emptyViewInCategory = (view: 'current' | 'drafts' | 'past' | 'withdrawn', category: string): string =>
  `No ${{ current: 'current notices', drafts: 'drafts', past: 'past notices', withdrawn: 'withdrawn notices' }[view]} in ${category}.`;

/**
 * An enrolment post's month total, split out so it can be emphasised (BR-NB-87): "…That's [2 new enrolments] in
 * December so far!" or "…Our [first new enrolment] in December!". Null for any other text (older posts have none).
 */
export function splitMonthTotal(body: string): { before: string; total: string; after: string } | null {
  const m = /^([\s\S]*(?:That[’']s |Our ))(\d+ new enrolments?|first new enrolment)( in [A-Z][a-z]+(?: so far)?!)$/.exec(body);
  return m ? { before: m[1], total: m[2], after: m[3] } : null;
}
