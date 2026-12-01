// Settings → Task categories: the page's rules (task-categories.md). The server checks the same (taskCategories.logic).
// Pure, unit-tested.

import type { TaskCategory } from '../../types/index.js';
import { nameKey } from '../../utils/nameKey.js';

/** Something with a colour in the subjects + task categories colour group (BR-COLOUR-4). */
export interface ColorItem { id: string; name: string; color: string }

/** The longest name the server keeps (its MAX_CATEGORY_NAME). */
export const MAX_CATEGORY_NAME = 60;

/** Why this name can't be saved (null = fine): blank, too long, or another category already has it. Never changes what was typed. */
export function categoryFormProblem(name: string, categories: Pick<TaskCategory, 'id' | 'name'>[], selfId: string | null): string | null {
  if (!name.trim()) return 'Give the category a name.';
  // The server counts what was sent (untrimmed) — so does this; what was typed is kept, never cut.
  if (name.length > MAX_CATEGORY_NAME) return `Keep the name to ${MAX_CATEGORY_NAME} characters.`;
  const same = categories.find(c => c.id !== selfId && nameKey(c.name) === nameKey(name));
  return same ? `There’s already a category called ${same.name}.` : null;
}

/** "3 tasks" / "1 task" / "No tasks". */
export const taskCountText = (n: number) => (n === 0 ? 'No tasks' : n === 1 ? '1 task' : `${n} tasks`);

/** The list after moving one item up or down (null when it can't move that way). */
export function moved<T extends { id: string }>(list: T[], id: string, by: -1 | 1): T[] | null {
  const i = list.findIndex(x => x.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return null;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** The list after dragging `id` onto `targetId`'s place (null when nothing moves). */
export function dropped<T extends { id: string }>(list: T[], id: string, targetId: string): T[] | null {
  const from = list.findIndex(x => x.id === id), to = list.findIndex(x => x.id === targetId);
  if (from < 0 || to < 0 || from === to) return null;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
