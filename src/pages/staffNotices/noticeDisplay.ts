// Staff noticeboard — what the screens say and check, with no React (unit-tested). The form's rules mirror the server's
// (kindercore-backend staffNotices.logic.ts noticeTextProblem / showUntilProblem / audienceShapeProblem) — change both
// together. Days are the Malaysian calendar day.

import type { AttachmentRules } from '../../components/common/AttachmentPicker.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import {
  MAX_NOTICE_FILE_MB, MAX_NOTICE_FILES, NOTICE_TEXT_MAX, NOTICE_TITLE_MAX, type BoardItem, type NoticeAudience, type NoticeInput,
} from '../../api/staffNotices.js';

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

/** The board in groups (BR-NB-11): waiting for my confirmation, pinned, then the rest — headed only when needed. */
export function boardGroups(items: BoardItem[]): { key: 'confirm' | 'pinned' | 'latest'; label: string; items: BoardItem[] }[] {
  const confirm = items.filter(i => i.waiting);
  const pinned = items.filter(i => !i.waiting && i.pinned);
  const latest = items.filter(i => !i.waiting && !i.pinned);
  const groups = [
    { key: 'confirm' as const, label: 'To confirm', items: confirm },
    { key: 'pinned' as const, label: 'Pinned', items: pinned },
    { key: 'latest' as const, label: confirm.length || pinned.length ? 'Latest' : '', items: latest },
  ];
  return groups.filter(g => g.items.length);
}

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

/** Why "Show new notices for" can't be saved, or null — whole days 1–365, never clamped (server: showDaysProblem). */
export function showDaysProblem(text: string): string | null {
  if (text.trim() === '') return 'Enter a number of days.';
  const n = Number(text);
  if (!Number.isFinite(n)) return 'Enter a number of days.';
  if (!Number.isInteger(n)) return 'Use a whole number of days.';
  return n < SHOW_DAYS_MIN || n > SHOW_DAYS_MAX ? `Use ${SHOW_DAYS_MIN} to ${SHOW_DAYS_MAX} days.` : null;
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
  problem: files => noticeFilesProblem(files, keeping),
  hint: `Up to ${MAX_NOTICE_FILES} photos or PDFs, ${MAX_NOTICE_FILE_MB} MB each.`,
});
