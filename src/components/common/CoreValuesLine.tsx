import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart } from '@fortawesome/free-solid-svg-icons';
import { joinNames } from '../../utils/coreValues.js';
import { SR_ONLY } from '../../utils/srOnly.js';

/** The core values something was linked to, every name in full (one can be 191 characters). None: nothing, and no gap. */
export default function CoreValuesLine({ names, size = 13 }: { names: string[]; size?: 12 | 13 }) {
  if (names.length === 0) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4, fontSize: size, fontWeight: 400, lineHeight: 1.4, color: '#475569' }}>
      <FontAwesomeIcon icon={faHeart} aria-hidden style={{ fontSize: 11, color: '#64748b', flexShrink: 0 }} />
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><span style={SR_ONLY}>Core values: </span>{joinNames(names)}</span>
    </div>
  );
}
