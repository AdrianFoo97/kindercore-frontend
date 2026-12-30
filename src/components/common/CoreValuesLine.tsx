import { Fragment } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { iconFor } from '../../constants/coreValueIcons.js';
import type { ShownValue } from '../../api/points.js';
import { joinNames } from '../../utils/coreValues.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { STAFF } from './staffTheme.js';

// The core values something was linked to, every name in full (one can be 191 characters). None: nothing, and no gap.
// UI-CONVENTIONS §5 "The values line" and "Core value icons" (ADR 0056). The staff app shows English only until it has a
// language switch (BR-PTS-282): every Chinese name on a staff screen goes through chineseName, which says none while
// STAFF_SHOWS_CHINESE is off. When it's on: inline after the name here, under the name where a value has its own line.

/** Off until the staff app gets a language switch (backlog); the Chinese stays saved in Settings → Company. */
const STAFF_SHOWS_CHINESE = false;

type LineSize = 12 | 13;
const ZH_COLOR = '#64748b';

/** A value's Chinese name for a staff screen, or null when it has none (blank or missing) or the staff app shows English only. */
export const chineseName = (v: { nameZh?: string | null }): string | null =>
  (STAFF_SHOWS_CHINESE && v.nameZh?.trim()) || null;

/**
 * The Chinese name under a value's own line (Known for, Also recognised, How to earn's value cards): smaller and muted.
 * Nothing when it has none.
 */
export function CoreValueZh({ value, size = 13, style }: { value: { nameZh?: string | null }; size?: 12 | 13; style?: React.CSSProperties }) {
  const zh = chineseName(value);
  if (!zh) return null;
  return <span lang="zh" style={{ display: 'block', marginTop: 2, fontSize: size, fontWeight: 400, color: ZH_COLOR, lineHeight: 1.4, overflowWrap: 'anywhere', ...style }}>{zh}</span>;
}
const line = (size: LineSize): React.CSSProperties => ({ marginTop: 4, fontSize: size, fontWeight: 400, lineHeight: 1.4, color: STAFF.dusk });

/**
 * Each value with its own icon, 12 apart and no " · " (the icons separate them). A value wraps as a unit; only a name longer
 * than the line wraps inside itself. Where staff see values: How to earn, Point history, Nominate, the moments.
 */
export default function CoreValuesLine({ values, size = 13 }: { values: ShownValue[]; size?: LineSize }) {
  if (values.length === 0) return null;
  return (
    <div style={{ ...line(size), display: 'flex', flexWrap: 'wrap', columnGap: 12 }}>
      <span style={SR_ONLY}>Core values: </span>
      {values.map((v, i) => (
        <Fragment key={`${i}-${v.name}`}>
          {i > 0 && <span style={SR_ONLY}>, </span>}
          <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4, minWidth: 0, maxWidth: '100%' }}>
            <FontAwesomeIcon icon={iconFor(v.icon)} aria-hidden style={{ fontSize: 11, color: STAFF.dusk, flexShrink: 0 }} />
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              {v.name}
              {chineseName(v) && <> <span lang="zh" style={{ color: ZH_COLOR }}>{chineseName(v)}</span></>}
            </span>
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
