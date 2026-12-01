// An item's colour, chosen by the system (item-colours.md, BR-COLOUR-*): one no other item in its colour group has.
// First from a set of clearly different colours; when every one is taken, the hue furthest from all those in use.
// "Change colour" asks for another such colour — never the current one. Pure, unit-tested.

import { nameKey } from './nameKey.js';

/**
 * The palette for subjects and task categories (one colour group): the planner's colours without grey — grey on the
 * timetable means "not working" (BR-COLOUR-6).
 */
export const ITEM_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#22c55e', '#14b8a6', '#06b6d4',
  '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e',
];

/** A colour's place on the colour wheel (0–360°) — null for a grey, black or white (no hue to keep a distance from). */
const hueOf = (hex: string): number | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.1) return null;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
/** How far `hex` is from the nearest of `hues` on the colour wheel (360 with nothing to measure from). */
const distance = (hex: string, hues: number[]): number => {
  const h = hueOf(hex);
  if (h == null || !hues.length) return 360;
  return Math.min(...hues.map(u => Math.min(Math.abs(h - u), 360 - Math.abs(h - u))));
};
/** Change colour only offers colours at least this far (degrees) from every used one (BR-COLOUR-12). */
const MIN_APART = 30;
const hslHex = (h: number, s = 70, l = 45) => {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => { const k = (n + h / 30) % 12; const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
};

/**
 * A colour none of `taken` is (case doesn't matter), as far as possible from them on the colour wheel (BR-COLOUR-12):
 * the free palette colour farthest from every used one (a tie → palette order, so an empty group starts on red); when
 * the palette is used up, a made colour as far as possible from all of them. `pick` chooses among the free palette
 * colours instead (Change colour).
 */
export function freeColor(taken: string[], palette: string[] = ITEM_COLORS, pick?: (free: string[], hues: number[]) => string): string {
  const used = new Set(taken.map(c => c.toLowerCase()));
  const free = palette.filter(c => !used.has(c.toLowerCase()));
  const hues = taken.map(hueOf).filter((h): h is number => h != null);
  if (free.length) {
    if (pick) return pick(free, hues);
    return free.reduce((best, c) => (distance(c, hues) > distance(best, hues) ? c : best), free[0]);
  }
  let best = 0, bestGap = -1;
  for (let h = 0; h < 360; h += 5) {
    const gap = hues.length ? Math.min(...hues.map(u => Math.min(Math.abs(h - u), 360 - Math.abs(h - u)))) : 360;
    if (gap > bestGap) { bestGap = gap; best = h; }
  }
  return hslHex(best);
}

/**
 * "Change colour": another free colour, never the current one — at random among those at least 30° from every colour
 * the others use; if none is that far, the farthest free one (BR-COLOUR-12).
 */
export function changedColor(current: string, takenByOthers: string[], palette: string[] = ITEM_COLORS, random: () => number = Math.random): string {
  const othersHues = takenByOthers.map(hueOf).filter((h): h is number => h != null);
  return freeColor([...takenByOthers, current], palette, free => {
    const apart = free.filter(c => distance(c, othersHues) >= MIN_APART);
    if (apart.length) return apart[Math.floor(random() * apart.length)];
    return free.reduce((best, c) => (distance(c, othersHues) > distance(best, othersHues) ? c : best), free[0]);
  });
}

/** The other items that already have this colour (for "Malay has this colour too."). */
export function sharingColor(color: string, others: { name: string; color: string }[]): string[] {
  // Each name once (a subject at two branches is still one "Malay" — case and spaces don't count), keeping the first spelling.
  const byKey = new Map<string, string>();
  for (const o of others) {
    if (o.color.toLowerCase() !== color.toLowerCase()) continue;
    const key = nameKey(o.name);
    if (!byKey.has(key)) byKey.set(key, o.name);
  }
  return [...byKey.values()];
}

/** "Malay has this colour too." / "Malay and Duty have…" / "Malay, Duty and 2 more have…" — or null. */
export function sharedColorText(names: string[]): string | null {
  if (!names.length) return null;
  if (names.length === 1) return `${names[0]} has this colour too.`;
  if (names.length === 2) return `${names[0]} and ${names[1]} have this colour too.`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more have this colour too.`;
}
