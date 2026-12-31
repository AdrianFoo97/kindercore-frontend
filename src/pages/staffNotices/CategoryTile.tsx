import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { categoryTone } from '../../components/common/categoryTone.js';
import { noticeIcon } from './noticeIcons.js';

// A notice category's look (design: "A category's look"): a rounded square in a light wash of its colour, the icon in a
// darker tone of it — readable on every hue (the raw colour isn't, for amber or lime). Always next to the category's
// name, never pill-shaped (so a red "Health & safety" never reads as a red status).

/** The colours live in one module (shared with Guides); re-exported for the pages that import them from here. */
export { categoryTone };

/**
 * Sizes: 56 on a one-kind view's empty card, 44 on Home's school news and the staff Action required card, 40 on a staff board row, 36 on an admin board row,
 * 28 on the notice card and a one-kind view's line, 24 in a form field / table / settings row. `strong`: a deeper wash (school
 * news — "a welcome", which sits on a tint of its own colour). `round`: a circle (the staff app's tiles).
 */
export default function CategoryTile({ color, icon, size = 24, strong = false, round = false }: {
  color: string; icon: string; size?: 24 | 28 | 36 | 40 | 44 | 56; strong?: boolean; round?: boolean;
}) {
  const tone = categoryTone(color);
  const glyph = { 24: 12, 28: 13, 36: 15, 40: 17, 44: 18, 56: 22 }[size];
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: round ? 999 : Math.round(size * 0.28), flexShrink: 0, display: 'inline-flex', alignItems: 'center',
      justifyContent: 'center', background: strong ? tone.strongBg : tone.bg, color: tone.fg, fontSize: glyph,
    }}>
      <FontAwesomeIcon icon={noticeIcon(icon)} />
    </span>
  );
}
