// Staff noticeboard — what the screens say and check, with no React (unit-tested). The form's rules mirror the server's
// (kindercore-backend staffNotices.logic.ts noticeTextProblem / showUntilProblem / effectiveFromProblem / audienceShapeProblem) — change both
// together. Days are the Malaysian calendar day.

import type { AttachmentRules } from '../../components/common/AttachmentPicker.js';
import { isRealDay, malaysiaDay } from '../../utils/malaysiaDate.js';
import {
  MAX_NOTICE_FILE_MB, MAX_NOTICE_FILES, NOTICE_TEXT_MAX, NOTICE_TITLE_MAX, type BoardEvent, type BoardItem, type NoticeAudience, type NoticeInput,
} from '../../api/staffNotices.js';
import type { NoticeCategoryTag, NoticeKindId } from '../../api/staffNoticeCategories.js';

const MY_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** "Keep in Latest for" — whole days in this range (server: SHOW_DAYS_MIN / MAX). */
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

/** A notice's Effective from (BR-NB-145): "Effective 5 Jan", "Effective today" on the day — a past day reads the same way. */
export const effectiveLabel = (day: string, now = new Date()): string =>
  day === malaysiaDay(now) ? 'Effective today' : `Effective ${dateLabel(day, now)}`;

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

/**
 * In the Latest group — the feed that's paged (BR-NB-63): not waiting, not pinned, not a booked school visit, and an
 * event only when the server put it there (`latest`: Upcoming events switched off, BR-NB-139); otherwise events have
 * their own group (the user, 2026-12-30). What's older than "Keep in Latest for" the server sends to Past notices instead.
 */
export const inLatest = (i: BoardItem): boolean =>
  !i.waiting && !i.pinned && i.type !== 'VISIT' && (i.type !== 'EVENT' || i.latest === true);

/** A Confirmed event that hasn't ended (on now counts) — what "Upcoming events" is made of. */
export const isUpcomingEvent = (i: BoardItem): i is BoardEvent => i.type === 'EVENT' && i.status === 'CONFIRMED' && (i.phase === 'UPCOMING' || i.phase === 'ON');

/** Soonest first: by first day, then start time (an all-day event before a timed one). */
const bySoonest = (a: BoardEvent, b: BoardEvent) => a.firstDay.localeCompare(b.firstDay) || (a.startMinute ?? -1) - (b.startMinute ?? -1);

export type BoardGroupKey = 'confirm' | 'news' | 'pinned' | 'events' | 'visits' | 'latest';

/**
 * The board in groups (BR-NB-11; ADR 0075; the user, 2026-12-30): waiting for my confirmation, New students (enrolment
 * news in its pin period), HR's pinned notices, Upcoming events (the 2 soonest — the server's `pinned` flags), booked
 * school visits (soonest first, as the server sends them), then the rest — Latest headed only when another group is there.
 * `viewKind`: a one-kind view's kind — the line above already names it, so the news group is headed "Pinned" (design).
 */
export function boardGroups(items: BoardItem[], viewKind?: string | null): { key: BoardGroupKey; label: string; items: BoardItem[] }[] {
  const confirm = items.filter(i => i.waiting);
  const pinnedOf = (type: BoardItem['type']) => items.filter(i => !i.waiting && i.pinned && i.type === type);
  const events = (pinnedOf('EVENT') as BoardEvent[]).sort(bySoonest);
  const visits = items.filter(i => i.type === 'VISIT');
  const latest = items.filter(inLatest);
  const groups = [
    { key: 'confirm' as const, label: 'Action required', items: confirm },
    { key: 'news' as const, label: viewKind ? 'Pinned' : 'New students', items: pinnedOf('SCHOOL_NEWS') },
    { key: 'pinned' as const, label: 'Pinned', items: pinnedOf('NOTICE') },
    { key: 'events' as const, label: 'Upcoming events', items: events },
    { key: 'visits' as const, label: 'School visits', items: visits },
  ].filter(g => g.items.length);
  return [...groups, { key: 'latest' as const, label: groups.length ? 'Latest' : '', items: latest }].filter(g => g.items.length);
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
export function formProblem(f: NoticeInput, o: {
  forPosting: boolean; audienceCount: number | null; today: string; checkDate: boolean;
  /** The Effective from field holds something that isn’t a date yet (the browser’s own `validity.badInput`). */
  effectiveUnfinished?: boolean;
}): FormProblem | null {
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
  // Any real day, past included (BR-NB-144).
  if (o.effectiveUnfinished || (f.effectiveFrom && !isRealDay(f.effectiveFrom))) return wrong('Choose a valid Effective from date.');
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

/** The kind an item is filed under (`category.id`); a booked visit has none of its own — School visits. */
const kindOf = (i: BoardItem): string => (i.type === 'VISIT' ? i.category?.id ?? 'SCHOOL_VISITS' : i.category.id);

/** An event the Events view shows: upcoming, on now, or cancelled before it ended (a struck-out tile) — never a past one. */
const isLiveEvent = (i: BoardItem): i is BoardEvent => i.type === 'EVENT' && i.phase !== 'PAST';

/**
 * The board in a one-kind view (BR-NB-56 to 58): only that kind, in the same order (the groups re-form from it), and
 * how many waiting for this person's confirmation are left out. No kind = the whole board: everything but the events
 * that are neither pinned (the next 2) nor Latest rows (only with Upcoming events off, BR-NB-139), nothing left out.
 * In the Events view, every upcoming event and every cancelled one joins the Upcoming events group, not only the 2
 * soonest (design: "Upcoming events on the board").
 */
export function filterBoard(items: BoardItem[], kind: string | null): { shown: BoardItem[]; hiddenWaiting: number } {
  if (!kind) return { shown: items.filter(i => i.type !== 'EVENT' || i.pinned || i.latest), hiddenWaiting: 0 };
  const inKind = items.filter(i => kindOf(i) === kind);
  const shown = kind === 'EVENTS' ? inKind.filter(isLiveEvent).map(i => ({ ...i, pinned: true })) : inKind;
  return { shown, hiddenWaiting: items.filter(i => i.waiting && kindOf(i) !== kind).length };
}

/** How many Latest rows the board shows at first, and how many more each time the bottom is reached (BR-NB-63/64). */
export const BOARD_STEP = 15;

/** Past notices has its own size: 10 at first, 10 more each time its end is reached (BR-NB-69, user 2026-12-31). */
export const PAST_STEP = 10;

/**
 * What the board draws (BR-NB-63): all of Action required, Pinned and School visits, and the first `latestCount` of Latest —
 * in board order. `latestTotal` is how many Latest rows there are, shown or not. Give it the board as shown (the limit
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
 * the count (a new view or a fresh entry), and with `lastDrawn` cleared then.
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

/** "2 notices are waiting for your confirmation." — only Announcements ask, so another kind never holds one. */
export const hiddenWaitingLabel = (n: number): string => (n === 1
  ? '1 notice is waiting for your confirmation.'
  : `${n} notices are waiting for your confirmation.`);

/** The banner's way to them: "Show it" for 1, "Show them" for 2 or more. */
export const hiddenWaitingAction = (n: number): string => (n === 1 ? 'Show it' : 'Show them');

const EMPTY_KIND: Partial<Record<NoticeKindId, string>> = {
  ANNOUNCEMENT: 'No announcements.', EVENTS: 'No upcoming events.', SCHOOL_VISITS: 'No school visits booked.',
  NEW_STUDENTS: 'No new students yet.', TEAM_POOL: 'No team pool news.', ANNUAL_BONUS: 'No annual bonus news.',
};

/** A one-kind view with nothing in it (BR-NB-61): "No announcements." — a kind added later: "No notices in Competitions." */
export const emptyKindLabel = (c: NoticeCategoryTag): string => EMPTY_KIND[c.id as NoticeKindId] ?? `No notices in ${c.name}.`;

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


/**
 * An enrolment post's month total, split out so it can be emphasised (BR-NB-87): "…That's [2 new enrolments] in
 * December so far!" or "…Our [first new enrolment] in December!". Null for any other text (older posts have none).
 */
export function splitMonthTotal(body: string): { before: string; total: string; after: string } | null {
  const m = /^([\s\S]*(?:That[’']s |Our ))(\d+ new enrolments?|first new enrolment)( in [A-Z][a-z]+(?: so far)?!)$/.exec(body);
  return m ? { before: m[1], total: m[2], after: m[3] } : null;
}
