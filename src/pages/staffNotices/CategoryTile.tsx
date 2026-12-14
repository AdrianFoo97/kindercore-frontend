import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { noticeIcon } from './noticeIcons.js';

// A notice category's look (design: "A category's look"): a rounded square in a light wash of its colour, the icon in a
// darker tone of it — readable on every hue (the raw colour isn't, for amber or lime). Always next to the category's
// name, never pill-shaped (so a red "Health & safety" never reads as a red status).

/** The tile's background and icon colours for a category colour. */
export const categoryTone = (color: string) => ({
  bg: `color-mix(in srgb, ${color} 14%, white)`,
  fg: `color-mix(in srgb, ${color} 70%, #0f172a)`,
  /** School news only: the tile's deeper wash, and the tint behind the post. */
  strongBg: `color-mix(in srgb, ${color} 24%, white)`,
  tint: `color-mix(in srgb, ${color} 8%, white)`,
  tintBorder: `color-mix(in srgb, ${color} 30%, white)`,
});

/**
 * Sizes: 44 on Home's school news, 36 on a board row, 28 on the notice card, 24 in a form field / table / settings row, 20
 * in the filter pill. `strong`: a deeper wash (school news — "a welcome", which sits on a tint of its own colour).
 */
export default function CategoryTile({ color, icon, size = 24, strong = false }: { color: string; icon: string; size?: 20 | 24 | 28 | 36 | 44; strong?: boolean }) {
  const tone = categoryTone(color);
  const glyph = { 20: 11, 24: 12, 28: 13, 36: 15, 44: 18 }[size];
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: Math.round(size * 0.28), flexShrink: 0, display: 'inline-flex', alignItems: 'center',
      justifyContent: 'center', background: strong ? tone.strongBg : tone.bg, color: tone.fg, fontSize: glyph,
    }}>
      <FontAwesomeIcon icon={noticeIcon(icon)} />
    </span>
  );
}
