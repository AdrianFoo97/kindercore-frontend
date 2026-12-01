import { describe, it, expect } from 'vitest';
import { ITEM_COLORS, changedColor, freeColor, sharedColorText, sharingColor } from '../../utils/freeColor';

// Colours picked by the system (item-colours.md): a new subject / task category gets a colour no other item in its
// group has, kept as far round the colour wheel from the ones in use as possible; "Change colour" gives another such
// colour at random — never the one shown, never one too close to a colour in use; grey is never offered.

const RED = '#ef4444', ORANGE = '#f97316', AMBER = '#f59e0b', GREEN = '#22c55e', BLUE = '#3b82f6', ROSE = '#f43f5e', GREY = '#6b7280';

/** A colour's place on the colour wheel, and how strong it is (0 = grey). */
function hsl(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: (h * 60 + 360) % 360, chroma: d };
}
const apart = (a: string, b: string) => { const d = Math.abs(hsl(a).hue - hsl(b).hue); return Math.min(d, 360 - d); };
/** Every answer `changedColor` can give: the random pick run across its whole range. */
const everyChange = (current: string, others: string[]) => new Set(Array.from({ length: 200 }, (_, i) => changedColor(current, others, ITEM_COLORS, () => i / 200)));

describe('Item colours — a colour picked by the system', () => {
  it('offers no grey (on the timetable grey means “not working”) and starts an empty group on red, the palette’s first', () => {
    expect(ITEM_COLORS.every(c => hsl(c).chroma > 0.3)).toBe(true);
    expect(ITEM_COLORS).not.toContain(GREY);
    expect(freeColor([])).toBe(RED);
  });

  it('gives a new item the free colour farthest round the wheel from those in use: with only Duty’s orange taken, blue — not amber or red', () => {
    expect(freeColor([ORANGE])).toBe(BLUE);
    // …and never one in use, whatever the capitals
    expect(freeColor([RED.toUpperCase(), ORANGE, GREEN])).not.toMatch(new RegExp(`^(${RED}|${ORANGE}|${GREEN})$`, 'i'));
  });

  it('counts a grey kept from before as used but measures from nothing: with only grey in use, a new item still gets red', () => {
    expect(freeColor([GREY])).toBe(RED);
    expect(freeColor([GREY, ORANGE])).toBe(BLUE);
  });

  it('when every palette colour is used, makes a new colour — none in use, not grey, as far as possible from the rest', () => {
    const made = freeColor(ITEM_COLORS);
    expect(made).toMatch(/^#[0-9a-f]{6}$/);
    expect(ITEM_COLORS).not.toContain(made);
    expect(hsl(made).chroma).toBeGreaterThan(0.3);
    // Its distance from the nearest colour in use is (within its 5° steps) the most any place on the wheel has
    const gap = (hue: number) => Math.min(...ITEM_COLORS.map(c => { const d = Math.abs(hue - hsl(c).hue); return Math.min(d, 360 - d); }));
    const widest = Math.max(...Array.from({ length: 360 }, (_, h) => gap(h)));
    expect(gap(hsl(made).hue)).toBeGreaterThanOrEqual(widest - 4);
    expect(widest).toBeGreaterThan(20); // a real gap, so the check above means something
  });

  it('Change colour with red, orange and green in use and blue showing never gives amber or rose (too close), blue again, or a colour in use', () => {
    const given = everyChange(BLUE, [RED, ORANGE, GREEN]);
    for (const c of [AMBER, ROSE, BLUE, RED, ORANGE, GREEN]) expect(given.has(c), c).toBe(false);
    for (const c of given) for (const used of [RED, ORANGE, GREEN]) expect(apart(c, used), `${c} vs ${used}`).toBeGreaterThanOrEqual(30);
    expect(given.size).toBeGreaterThan(1); // it really is a random pick among several
  });

  it('Change colour, when no free colour is 30° clear of those in use, gives the free one farthest from them — still never the one shown', () => {
    // Free: rose (~9° from red) and amber (~13° from orange) — neither is 30° clear; amber is the farther
    const palette = [RED, ROSE, ORANGE, AMBER, BLUE];
    for (const r of [0, 0.5, 0.99]) expect(changedColor(BLUE, [RED, ORANGE], palette, () => r)).toBe(AMBER);
    // The colour shown is never given back, even when it's the only free one apart from those in use
    expect(changedColor(AMBER, [RED, ORANGE, ROSE, BLUE], palette, () => 0)).not.toBe(AMBER);
  });

  it('names the other items that already have this colour — a subject at two branches once — colours compared ignoring capitals', () => {
    const others = [{ name: 'Malay', color: '#22C55E' }, { name: 'Malay', color: GREEN }, { name: 'Duty', color: ORANGE }, { name: 'Art', color: '#22C55E' }];
    expect(sharingColor(GREEN, others)).toEqual(['Malay', 'Art']);
    expect(sharingColor(BLUE, others)).toEqual([]);
  });

  it('counts names that differ only in capitals or spaces as one, shown as the first one is spelt', () => {
    expect(sharingColor(GREEN, [{ name: 'Malay', color: GREEN }, { name: 'malay ', color: GREEN }])).toEqual(['Malay']);
    // Extra spaces inside the name don't make another one either
    expect(sharingColor(GREEN, [{ name: 'Gate  duty', color: GREEN }, { name: 'Gate duty', color: GREEN }])).toEqual(['Gate  duty']);
  });

  it('says quietly who shares the colour: one, two, or two and how many more — nothing when no one does', () => {
    expect(sharedColorText([])).toBeNull();
    expect(sharedColorText(['Malay'])).toBe('Malay has this colour too.');
    expect(sharedColorText(['Malay', 'Duty'])).toBe('Malay and Duty have this colour too.');
    expect(sharedColorText(['Malay', 'Duty', 'Art', 'Music'])).toBe('Malay, Duty and 2 more have this colour too.');
  });
});
