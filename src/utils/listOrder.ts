// Reordering a school-kept list in the browser (task categories, notice categories…) — drag, or arrows. Pure.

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
