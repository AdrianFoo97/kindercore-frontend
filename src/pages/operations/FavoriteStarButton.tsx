import type { CSSProperties } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar } from '@fortawesome/free-solid-svg-icons';

const ON = '#d97706';
const OFF = '#64748b'; // an icon button needs 3:1

/** Star / unstar a guide. Filled amber when it's a favourite; the label says which. */
export default function FavoriteStarButton({ title, on, onToggle, style, className, offColor = OFF }: {
  title: string; on: boolean; onToggle: (on: boolean) => void; style?: CSSProperties; className?: string;
  /** The unstarred glyph's colour (the staff app: its chevron grey). */
  offColor?: string;
}) {
  const label = on ? `Remove ${title} from favourites` : `Add ${title} to favourites`;
  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); onToggle(!on); }}
      aria-pressed={on}
      className={className}
      aria-label={label}
      title={on ? 'Remove from favourites' : 'Add to favourites'}
      style={{ ...style, color: on ? ON : offColor }}
    >
      <FontAwesomeIcon icon={faStar} />
    </button>
  );
}