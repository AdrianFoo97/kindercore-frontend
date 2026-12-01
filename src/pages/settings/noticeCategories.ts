// Settings → Notice categories: the page's rules (staff-noticeboard.md §14). The server checks the same
// (kindercore-backend staffNoticeCategories.logic). Pure, unit-tested.

import type { NoticeCategory } from '../../api/staffNoticeCategories.js';
import { nameKey } from '../../utils/nameKey.js';

/** The longest name (server: NOTICE_CATEGORY_NAME_MAX) — fits beside the date on a phone (BR-NB-45). */
export const NOTICE_CATEGORY_NAME_MAX = 30;

/**
 * Why this name can't be saved, or null — blank, over 30 (trimmed), or another category has it, New students included
 * (capitals and spaces at either end don't count). Never changes what was typed.
 */
export function noticeCategoryNameProblem(name: string, categories: Pick<NoticeCategory, 'id' | 'name'>[], selfId: string | null): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Give the category a name.';
  if (trimmed.length > NOTICE_CATEGORY_NAME_MAX) return `Keep the name to ${NOTICE_CATEGORY_NAME_MAX} characters (now ${trimmed.length}).`;
  const same = categories.find(c => c.id !== selfId && nameKey(c.name) === nameKey(name));
  return same ? `There’s already a category called “${same.name}”.` : null;
}

/** "12 notices" / "1 notice" / "No notices". */
export const noticeCountText = (n: number) => (n === 0 ? 'No notices' : n === 1 ? '1 notice' : `${n} notices`);

/** A new category's icon: the first in the picker no other category has (so the form doesn't open on "General has this icon too"). */
export function firstFreeIcon(icons: string[], categories: Pick<NoticeCategory, 'icon'>[]): string {
  const taken = new Set(categories.map(c => c.icon));
  return icons.find(i => !taken.has(i)) ?? icons[0] ?? 'faBullhorn';
}
