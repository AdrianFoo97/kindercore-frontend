import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart } from '@fortawesome/free-solid-svg-icons';
import CategoryTile, { categoryTone } from './CategoryTile.js';

// School news's tile (UI-CONVENTIONS §5 "School news is a welcome"): the New students category tile, in its deeper wash,
// wearing a small heart badge — "a warm welcome". The heart is in the tile's own icon tone, never red (red is a problem).
// On an unread post the badge pops once (keyframes kc-welcome-pop in main.tsx's app-wide styles, where the reduced-motion
// rule also stills it).

/** Secondary text on a school-news tint: one step darker than the usual #64748b, so it keeps its contrast on the wash. */
export const ON_TINT = '#475569';

/** Size 36 on the board, 44 on Home (the badge 16 / 18). `pop`: animate the badge once (unread). */
export default function WelcomeTile({ color, icon, size, pop = false }: { color: string; icon: string; size: 36 | 44; pop?: boolean }) {
  const badge = size === 44 ? 18 : 16;
  return (
    <span aria-hidden style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      <CategoryTile color={color} icon={icon} size={size} strong />
      <span style={{
        position: 'absolute', top: -4, right: -4, width: badge, height: badge, borderRadius: '50%', background: '#ffffff',
        boxShadow: '0 1px 2px rgba(15,23,42,.12)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: categoryTone(color).fg, fontSize: 9, animation: pop ? 'kc-welcome-pop 400ms ease-out both' : undefined,
      }}>
        <FontAwesomeIcon icon={faHeart} />
      </span>
    </span>
  );
}
