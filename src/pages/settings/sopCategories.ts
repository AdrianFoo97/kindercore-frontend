// Settings → How-to guides → Categories: the page's words and rules (how-to-guides.md §6, ADR 0076; UI-CONVENTIONS §5
// "How-to guide categories — who can see each"). Pure, unit-tested.

import type { CategoryPosition, SopCategory } from '../../api/sop-categories.js';
import { nameKey } from '../../utils/nameKey.js';

/** The longest name the server keeps. */
export const MAX_GUIDE_CATEGORY_NAME = 100;
/** The most positions one category may list — the server's MAX_POSITIONS (sop-categories.controller); past it, "All positions". */
export const MAX_GUIDE_CATEGORY_POSITIONS = 50;

/** Why these picks can't be saved (null = fine). Checked in either mode: the picks are kept, and sent, while "All positions" is on. */
export function guideCategoryPositionsProblem(positionIds: string[]): string | null {
  return positionIds.length > MAX_GUIDE_CATEGORY_POSITIONS
    ? `Choose at most ${MAX_GUIDE_CATEGORY_POSITIONS} positions — the most one category can list.`
    : null;
}

/** Why this name can't be saved (null = fine). `blank` is the grey "still to fill in" kind; the rest are red. */
export function guideCategoryNameProblem(name: string, categories: Pick<SopCategory, 'id' | 'name'>[], selfId: string | null): { text: string; blank: boolean } | null {
  if (!name.trim()) return { text: 'Add a name.', blank: true };
  if (name.length > MAX_GUIDE_CATEGORY_NAME) return { text: `Keep the name to ${MAX_GUIDE_CATEGORY_NAME} characters.`, blank: false };
  const same = categories.find(c => c.id !== selfId && nameKey(c.name) === nameKey(name));
  return same ? { text: `There’s already a category called “${same.name}”.`, blank: false } : null;
}

/** "4 guides" / "1 guide" / "No guides". */
export const guideCountText = (n: number) => (n === 0 ? 'No guides' : n === 1 ? '1 guide' : `${n} guides`);

/** Names in words: "Junior EI" · "Junior EI and Senior EI" · "Junior EI, Senior EI and 3 more". */
export function namesLine(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

/**
 * Who sees the category, for its row: "All positions", the picked positions in the Settings → Positions order, or null
 * when nobody but guide managers does ("Hidden from staff"). Positions not loaded: their count.
 */
export function whoSeesText(c: Pick<SopCategory, 'allPositions' | 'positionIds'>, positions: CategoryPosition[] | undefined): string | null {
  if (c.allPositions) return 'All positions';
  const ids = c.positionIds ?? [];
  if (!ids.length) return null;
  if (!positions) return ids.length === 1 ? '1 position' : `${ids.length} positions`;
  const picked = positions.filter(p => ids.includes(p.positionId)).map(p => p.name);
  return picked.length ? namesLine(picked) : null;
}

/** How many guides are filed under each category. */
export function guideCounts(guides: { categories?: { id: string }[] }[]): Map<string, number> {
  const filed = new Map<string, number>();
  for (const g of guides) for (const id of new Set((g.categories ?? []).map(c => c.id))) filed.set(id, (filed.get(id) ?? 0) + 1);
  return filed;
}

/** How many guides have this category as their only one — deleting it leaves them with none, seen by every staff member. */
export function onlyCategoryCount(guides: { categories?: { id: string }[] }[], categoryId: string): number {
  return guides.filter(g => {
    const ids = new Set((g.categories ?? []).map(c => c.id));
    return ids.size === 1 && ids.has(categoryId);
  }).length;
}

/**
 * The delete dialog's line (BR-GUIDE-24, AC-GUIDE-22): "No guide is filed under it." / "3 guides lose this category. 2 of
 * them would have no category, so every staff member would see them." / "1 guide loses this category. It would have no
 * category, so every staff member would see it."
 */
export function deleteConsequence(filed: number, leftWithNone: number): string {
  if (!filed) return 'No guide is filed under it.';
  const lose = `${filed === 1 ? '1 guide loses' : `${filed} guides lose`} this category.`;
  if (!leftWithNone) return lose;
  if (filed === 1) return `${lose} It would have no category, so every staff member would see it.`;
  const them = leftWithNone === 1 ? '1 of them would have no category, so every staff member would see it.'
    : leftWithNone === filed ? `All ${filed} would have no category, so every staff member would see them.`
    : `${leftWithNone} of them would have no category, so every staff member would see them.`;
  return `${lose} ${them}`;
}
