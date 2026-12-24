// A staff member's colour (the Planner's blocks, avatars): a new person gets the first preset nobody uses yet, and
// "Random colour" a fresh one nobody else has.

export const PRESET_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#6b7280', '#0ea5e9', '#14b8a6', '#a855f7'];

/** Tries before giving up on "unused" and taking any random colour. */
const RANDOM_TRIES = 50;

/** A random, fairly saturated colour (HSL: saturation 55–80 %, lightness 45–60 %) as #rrggbb. */
function randomHexColor(): string {
  const h = Math.floor(Math.random() * 360);
  const s = 55 + Math.floor(Math.random() * 25);
  const l = 45 + Math.floor(Math.random() * 15);
  const a = s * Math.min(l, 100 - l) / 10000;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function randomUnusedHexColor(usedColors: (string | null | undefined)[]): string {
  const used = new Set(usedColors.filter(Boolean).map(c => c!.toLowerCase()));
  for (let i = 0; i < RANDOM_TRIES; i++) {
    const c = randomHexColor();
    if (!used.has(c.toLowerCase())) return c;
  }
  return randomHexColor();
}

export function pickUnusedColor(usedColors: (string | null | undefined)[]): string {
  const used = new Set(usedColors.filter(Boolean).map(c => c!.toLowerCase()));
  return PRESET_COLORS.find(c => !used.has(c.toLowerCase())) ?? randomUnusedHexColor(usedColors);
}
