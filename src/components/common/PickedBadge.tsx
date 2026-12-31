import type { CSSProperties } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';

/** The ✓ badge on a picked avatar (18) or tile (20): white check, 2 px white border. Placed by `style` (e.g. top / right). */
export function PickedBadge({ color, style, size = 20 }: { color: string; style: CSSProperties; size?: number }) {
  return (
    <span aria-hidden style={{
      position: 'absolute', width: size, height: size, borderRadius: 999, background: color, color: '#fff', border: '2px solid #fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size / 2, boxSizing: 'border-box', ...style,
    }}>
      <FontAwesomeIcon icon={faCheck} />
    </span>
  );
}
