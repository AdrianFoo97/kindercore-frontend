import { Fragment } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { iconFor } from '../../constants/coreValueIcons.js';
import type { ShownCoreValue } from '../../types/index.js';
import { joinNames } from '../../utils/coreValues.js';
import { SR_ONLY } from '../../utils/srOnly.js';

// The core values something was linked to, every name in full (one can be 191 characters). None: nothing, and no gap.
// UI-CONVENTIONS §5 "The values line" and "Core value icons" (ADR 0056).

type LineSize = 12 | 13;
const line = (size: LineSize): React.CSSProperties => ({ marginTop: 4, fontSize: size, fontWeight: 400, lineHeight: 1.4, color: '#475569' });

/**
 * Each value with its own icon, 12 apart and no " · " (the icons separate them). A value wraps as a unit; only a name longer
 * than the line wraps inside itself. Where staff see values: How to earn, Point history, Nominate, the moments.
 */
export default function CoreValuesLine({ values, size = 13 }: { values: ShownCoreValue[]; size?: LineSize }) {
  if (values.length === 0) return null;
  return (
    <div style={{ ...line(size), display: 'flex', flexWrap: 'wrap', columnGap: 12 }}>
      <span style={SR_ONLY}>Core values: </span>
      {values.map((v, i) => (
        <Fragment key={`${i}-${v.name}`}>
          {i > 0 && <span style={SR_ONLY}>, </span>}
          <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4, minWidth: 0, maxWidth: '100%' }}>
            <FontAwesomeIcon icon={iconFor(v.icon)} aria-hidden style={{ fontSize: 11, color: '#64748b', flexShrink: 0 }} />
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{v.name}</span>
          </span>
        </Fragment>
      ))}
    </div>
  );
}

/** The names alone, joined " · ", no icon: the admin screens, Grant points and the nomination review (names only). */
export function CoreValueNames({ names, size = 13 }: { names: string[]; size?: LineSize }) {
  if (names.length === 0) return null;
  return (
    <div style={{ ...line(size), overflowWrap: 'anywhere' }}>
      <span style={SR_ONLY}>Core values: </span>{joinNames(names)}
    </div>
  );
}
