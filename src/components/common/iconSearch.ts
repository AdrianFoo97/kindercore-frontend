import type { IconChoice } from './IconChoices.js';

// The searchable icon picker's rules, without React (UI-CONVENTIONS §5 "Core value icons" → Picker): which icons a search
// keeps, and how the arrow keys move through rows that each group starts afresh.

/** Lower case, accents dropped, punctuation and "&" as spaces, split into words. */
export function searchWords(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/**
 * The icons a search keeps, in set order: every typed word must start a word of the icon's label, its search words or its
 * group ("art" finds Palette, never Heart). Nothing typed keeps them all.
 */
export function matchIcons<T extends IconChoice>(options: readonly T[], query: string): T[] {
  const typed = searchWords(query);
  if (typed.length === 0) return [...options];
  return options.filter(o => {
    const own = searchWords(`${o.label} ${o.words ?? ''} ${o.group ?? ''}`);
    return typed.every(t => own.some(w => w.startsWith(t)));
  });
}

/** What the grid shows: one section per group (headed), or one unheaded section of search results. */
export interface IconSection<T extends IconChoice> { group: string | null; items: T[] }

export function iconSections<T extends IconChoice>(options: readonly T[], query: string): IconSection<T>[] {
  if (searchWords(query).length > 0) return [{ group: null, items: matchIcons(options, query) }];
  const sections: IconSection<T>[] = [];
  for (const o of options) {
    const last = sections[sections.length - 1];
    const group = o.group ?? null;
    if (last && last.group === group) last.items.push(o);
    else sections.push({ group, items: [o] });
  }
  return sections;
}

/** The keys row by row as drawn: each section starts a new row of up to `perRow`. */
export function iconRows(sections: IconSection<IconChoice>[], perRow: number): string[][] {
  const rows: string[][] = [];
  for (const { items } of sections) {
    for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow).map(o => o.key));
  }
  return rows;
}

/**
 * ↑ / ↓ from `key`: the same column in the row above or below; a shorter row gives its last tile. Null when there's no row
 * that way (↑ from the top row goes to the search box).
 */
export function rowStep(rows: string[][], key: string, dir: -1 | 1): string | null {
  const r = rows.findIndex(row => row.includes(key));
  if (r < 0) return null;
  const next = rows[r + dir];
  if (!next) return null;
  return next[Math.min(rows[r].indexOf(key), next.length - 1)];
}

/** "8 icons" / "1 icon": what the hidden count reads out while searching. */
export const iconCountText = (n: number): string => `${n} ${n === 1 ? 'icon' : 'icons'}`;
