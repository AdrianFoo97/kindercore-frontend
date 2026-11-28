// Operations Planner → a placeholder teacher's colour, chosen by the system:
// one no other teacher has. First from a set of clearly different colours;
// if every one is taken, the hue furthest from all those in use. Pure, unit-tested.

/** Clearly different colours, readable as a dot and a block tint. */
export const PLACEHOLDER_COLORS = ['#0ea5e9', '#f97316', '#a855f7', '#14b8a6', '#e11d48', '#84cc16', '#6366f1', '#d946ef', '#f59e0b', '#06b6d4', '#22c55e', '#ef4444'];

const hueOf = (hex: string): number | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const hslHex = (h: number, s = 70, l = 45) => {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => { const k = (n + h / 30) % 12; const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
};

/** A colour none of `taken` is. */
export function freeColor(taken: string[]): string {
  const used = new Set(taken.map(c => c.toLowerCase()));
  const free = PLACEHOLDER_COLORS.find(c => !used.has(c));
  if (free) return free;
  const hues = taken.map(hueOf).filter((h): h is number => h != null);
  let best = 0, bestGap = -1;
  for (let h = 0; h < 360; h += 5) {
    const gap = Math.min(...hues.map(u => Math.min(Math.abs(h - u), 360 - Math.abs(h - u))));
    if (gap > bestGap) { bestGap = gap; best = h; }
  }
  return hslHex(best);
}
