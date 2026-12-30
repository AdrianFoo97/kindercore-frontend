import { describe, it, expect } from 'vitest';
import { categoryTone } from '../../components/common/categoryTone.js';
import { ITEM_COLORS } from '../../utils/freeColor.js';
import { CATEGORY_COLOR_PALETTE } from '../../api/sop-categories.js';
import { ClassChip } from '../../pages/timetable/DayCard.js';

// A category's tile everywhere (notices, guides, school news): its icon in a darker tone of the category colour on a
// 14 % wash of it. Every colour a category can be given must keep that icon readable — at least 4.5 : 1 (WCAG AA), the
// bar every staff-app text pair meets. The browser's `color-mix(in srgb, …)` is worked out here the same way: each
// channel mixed in proportion. The Timetable's class chip (ClassChip) is held to the same bar on the wash it draws itself,
// for every colour a subject (and so a lesson) can have.

const WHITE = '#ffffff';
const rgbOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
/** What the browser draws for `color-mix(in srgb, <a> <p>%, <b>)`. */
function resolve(css: string): string {
  const m = /^color-mix\(in srgb, (#[0-9a-fA-F]{6}) (\d+(?:\.\d+)?)%, (#[0-9a-fA-F]{6}|white)\)$/.exec(css.trim());
  if (!m) throw new Error(`Not a two-colour srgb mix: ${css}`);
  const [a, b, p] = [rgbOf(m[1]), rgbOf(m[3] === 'white' ? WHITE : m[3]), Number(m[2]) / 100];
  return toHex(a.map((c, i) => c * p + b[i] * (1 - p)));
}
const luminance = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map(c => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (x: string, y: string) => { const [a, b] = [luminance(x), luminance(y)].sort((m, n) => n - m); return (a + 0.05) / (b + 0.05); };
/** A colour as written in a style: a mix worked out, a plain hex as it is. */
const drawn = (css: string) => css.startsWith('color-mix(') ? resolve(css) : css.toLowerCase();

describe('Category tiles — the icon stays readable on its wash', () => {
  it('gives the icon at least 4.5 : 1 on its 14 % wash for every colour a category can have', () => {
    const colours = [...new Set([...ITEM_COLORS, ...CATEGORY_COLOR_PALETTE].map(c => c.toLowerCase()))];
    expect(colours.length).toBeGreaterThan(8);
    const tooLow = colours
      .map(c => { const t = categoryTone(c); return { colour: c, ratio: Number(contrast(resolve(t.fg), resolve(t.bg)).toFixed(2)) }; })
      .filter(r => r.ratio < 4.5);
    expect(tooLow).toEqual([]);
  });
});

describe('Timetable class chip — the class name stays readable on its wash', () => {
  it('gives a lesson’s class chip at least 4.5 : 1 on the wash it is drawn on, for every colour a subject can have', () => {
    const colours = [...new Set(ITEM_COLORS.map(c => c.toLowerCase()))];
    expect(colours.length).toBeGreaterThan(8);
    const tooLow = colours
      .map(c => {
        // The chip as the phone and a computer's grid draw it: its own background and text colour.
        const { style } = (ClassChip({ name: 'N1', color: c }) as { props: { style: { background: string; color: string } } }).props;
        return { colour: c, ratio: Number(contrast(drawn(style.color), drawn(style.background)).toFixed(2)) };
      })
      .filter(r => r.ratio < 4.5);
    expect(tooLow).toEqual([]);
  });
});
