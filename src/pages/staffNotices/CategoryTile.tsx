import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { noticeIcon } from './noticeIcons.js';

// A notice category's look (design: "A category's look"): a rounded square in a light wash of its colour, the icon in a
// darker tone of it — readable on every hue (the raw colour isn't, for amber or lime). Always next to the category's
// name, never pill-shaped (so a red "Health & safety" never reads as a red status).

/** The tile's background and icon colours for a category colour. */
export const categoryTone = (color: string) => ({
  bg: `color-mix(in srgb, ${color} 14%, white)`,
  fg: `color-mix(in srgb, ${color} 70%, #0f172a)`,
});

/** Sizes: 36 on a board row, 28 on the notice card, 24 in a form field / table / settings row, 20 in the filter pill. */
export default function CategoryTile({ color, icon, size = 24 }: { color: string; icon: string; size?: 20 | 24 | 28 | 36 }) {
  const tone = categoryTone(color);
  const glyph = { 20: 11, 24: 12, 28: 13, 36: 15 }[size];
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: Math.round(size * 0.28), flexShrink: 0, display: 'inline-flex', alignItems: 'center',
      justifyContent: 'center', background: tone.bg, color: tone.fg, fontSize: glyph,
    }}>
      <FontAwesomeIcon icon={noticeIcon(icon)} />
    </span>
  );
}
