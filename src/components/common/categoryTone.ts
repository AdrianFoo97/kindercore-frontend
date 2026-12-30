import { STAFF } from './staffTheme.js';

// A category's colours wherever it shows as a tile or a chip (notice categories, guide categories): a light wash of
// its colour, the glyph and chip text a deeper tone of it. The raw colour isn't readable on its wash for amber, lime,
// green, cyan, teal, orange or fuchsia; mixed half with plum every palette colour reaches at least 5.13:1 on its 14 %
// wash — enough for 12 px text.

/** The background, glyph / text and tint colours for a category colour. */
export const categoryTone = (color: string) => ({
  bg: `color-mix(in srgb, ${color} 14%, white)`,
  fg: `color-mix(in srgb, ${color} 50%, ${STAFF.plum})`,
  /** School news only: the tile's deeper wash. */
  strongBg: `color-mix(in srgb, ${color} 24%, white)`,
  /** A block tinted in the category's colour, with `tintBorder`: behind a school-news post, a quest's "Why this matters". */
  tint: `color-mix(in srgb, ${color} 8%, white)`,
  tintBorder: `color-mix(in srgb, ${color} 30%, white)`,
});

/** A tile's or chip's fill and glyph / text colour, as a style. */
export const categoryToneStyle = (color: string): { background: string; color: string } => {
  const tone = categoryTone(color);
  return { background: tone.bg, color: tone.fg };
};
