// Onboarding checklist items — a line of text, an optional description (shown
// on hover / tap), and, if the admin chose, a button with a link. The server checks the same rules
// (kindercore-backend/src/services/checklist.logic.ts); this copy lets the
// Settings editor explain a problem before saving.

import { isFullWebLink } from '../utils/externalLink.js';

export const MAX_TASK_LENGTH = 300;
export const MAX_LINK_LABEL_LENGTH = 40;
export const MAX_DESCRIPTION_LENGTH = 500;

/** The units a When counts in, and the highest number each takes (BR-ONB-50) — the server's WHEN_UNITS (checklist.logic.ts). */
export const WHEN_UNITS = { day: 365, week: 52, month: 12 } as const;
export type WhenUnit = keyof typeof WHEN_UNITS;

/**
 * When a staff onboarding step is due (FB-109, FB-141; ADR 0062), as stored: Before start, Day N (the number N), Week N
 * (`weekN`) or Month N (`monthN`). `'firstDay'` is an older Day 1, still read, never written. Any time = none.
 */
export type ChecklistWhen = 'beforeStart' | 'firstDay' | `week${number}` | `month${number}` | number;

/** A stored week or month (the server stores them without leading zeros). */
const STORED_WEEK_OR_MONTH = /^(week|month)([1-9]\d*)$/;

/** A stored When the editor can show, or undefined (Any time). The server reads the same (checklist.logic.ts parseWhen). */
export function validWhen(w: unknown): ChecklistWhen | undefined {
  if (w === 'beforeStart' || w === 'firstDay') return w;
  if (typeof w === 'number') return Number.isInteger(w) && w >= 1 && w <= WHEN_UNITS.day ? w : undefined;
  const match = typeof w === 'string' ? STORED_WEEK_OR_MONTH.exec(w) : null;
  return match && Number(match[2]) <= WHEN_UNITS[match[1] as WhenUnit] ? (w as ChecklistWhen) : undefined;
}

export interface ChecklistItem { task: string; description?: string; linkLabel?: string; linkUrl?: string; when?: ChecklistWhen }

const isAppPage = (u: string) => u.startsWith('/') && !u.startsWith('//');

/** Why a new or changed link can't be used — or null. A whole https web address or a page in this app ("/…"). */
export function checklistLinkProblem(url: string): string | null {
  const u = url.trim();
  if (!u) return 'Add the link the button opens.';
  if (isAppPage(u) || isFullWebLink(u)) return null;
  return 'Use a web address starting with https:// (or a page in the app starting with /).';
}

/** Whether a saved link is kept when a list is read: what the rule took before links had to be https (the server's linkKept). */
function linkKept(url: string): boolean {
  if (isAppPage(url)) return true;
  try { return ['http:', 'https:'].includes(new URL(url).protocol); } catch { return false; }
}

/** The links on a saved list: sent back unchanged they are kept, even an http one (the server's storedLinksOf). */
export function storedLinksOf(items: readonly ChecklistItem[]): Set<string> {
  return new Set(items.flatMap(i => (i.linkUrl ? [i.linkUrl] : [])));
}

/** Why one item can't be saved — or null. `stored`: the links already saved, which may stay as they are. */
export function checklistItemProblem(item: ChecklistItem, stored: ReadonlySet<string> = new Set()): string | null {
  const task = item.task.trim();
  if (!task) return 'Every item needs some text.';
  if (task.length > MAX_TASK_LENGTH) return `Keep each item under ${MAX_TASK_LENGTH} characters.`;
  if ((item.description ?? '').trim().length > MAX_DESCRIPTION_LENGTH) return `Keep the description under ${MAX_DESCRIPTION_LENGTH} characters.`;
  const label = (item.linkLabel ?? '').trim();
  const url = (item.linkUrl ?? '').trim();
  if (!label && !url) return null;
  if (!label) return 'Give the button a label.';
  if (label.length > MAX_LINK_LABEL_LENGTH) return `Keep the button label under ${MAX_LINK_LABEL_LENGTH} characters.`;
  return stored.has(url) && linkKept(url) ? null : checklistLinkProblem(url);
}

/** A checklist template from settings — old plain-text lists and lists with links alike. */
export function parseChecklistTemplate(raw: unknown): ChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r): ChecklistItem[] => {
    if (typeof r === 'string') return r.trim() ? [{ task: r.trim() }] : [];
    if (!r || typeof r !== 'object' || !('task' in r)) return [];
    const { task, description, linkLabel, linkUrl, when } = r as { task: unknown; description?: unknown; linkLabel?: unknown; linkUrl?: unknown; when?: unknown };
    const text = String(task ?? '').trim();
    if (!text) return [];
    const item: ChecklistItem = { task: text };
    const about = typeof description === 'string' ? description.trim() : '';
    if (about) item.description = about;
    const label = typeof linkLabel === 'string' ? linkLabel.trim() : '';
    const url = typeof linkUrl === 'string' ? linkUrl.trim() : '';
    // A saved http link is kept and drawn as before; only a new or changed link must be https (checklistItemProblem).
    if (label && url && linkKept(url)) { item.linkLabel = label; item.linkUrl = url; }
    const due = validWhen(when);
    if (due !== undefined) item.when = due;
    return [item];
  });
}

/** True for a web address (opens in a new tab); false for a page in this app. */
export function isExternalLink(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

/** One ticked step in someone's checklist. */
export interface ChecklistStep extends ChecklistItem { done: boolean }

const stepKey = (task: string) => task.trim().replace(/\s+/g, ' ').toLowerCase();
const sameStep = (a: ChecklistItem, b: ChecklistItem) =>
  a.task.trim() === b.task.trim() && (a.description ?? '') === (b.description ?? '')
  && (a.linkLabel ?? '') === (b.linkLabel ?? '') && (a.linkUrl ?? '') === (b.linkUrl ?? '');

/** True when someone's checklist has exactly the steps of the current template (ticks aside). */
export function matchesTemplate<T extends ChecklistItem>(steps: T[], template: ChecklistItem[]): boolean {
  return steps.length === template.length && steps.every((s, i) => sameStep(s, template[i]));
}

/**
 * Someone's checklist brought up to the current template: its steps, in its
 * order, keeping the tick on any step whose wording still matches. Also says
 * how many steps were added and removed.
 */
export function updateToTemplate(steps: ChecklistStep[], template: ChecklistItem[]): { steps: ChecklistStep[]; added: number; removed: number } {
  const unused = [...steps];
  let added = 0;
  const next = template.map(t => {
    const i = unused.findIndex(s => stepKey(s.task) === stepKey(t.task));
    if (i < 0) { added++; return { ...t, done: false }; }
    const [old] = unused.splice(i, 1);
    return { ...t, done: old.done };
  });
  return { steps: next, added, removed: unused.length };
}
