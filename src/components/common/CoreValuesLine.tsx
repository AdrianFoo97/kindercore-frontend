import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart } from '@fortawesome/free-solid-svg-icons';
import { SR_ONLY } from '../../utils/srOnly.js';

/** The core values something was linked to, every name in full (one can be 191 characters). None: nothing, and no gap. */
export default function CoreValuesLine({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4, fontSize: 13, lineHeight: 1.4, color: '#475569' }}>
      <FontAwesomeIcon icon={faHeart} aria-hidden style={{ fontSize: 11, color: '#64748b', flexShrink: 0 }} />
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><span style={SR_ONLY}>Core values: </span>{names.join('\u00A0· ')}</span>
    </div>
  );
}
