import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { STAFF, STAFF_CARD, STAFF_RADIUS } from './staffTheme.js';

// A staff page's list (Around school): one white card, its rows split by a hairline that starts past the lead (16 + 44
// + 12 = 72, as Our culture's mission rows). Each row: a 44 lead, then the title, meta lines, status and anything else.

const LEAD = 44;
const ROW_PAD = 16;
const LEAD_GAP = 12;
const RULE_INSET = ROW_PAD + LEAD + LEAD_GAP;

const ROW: CSSProperties = { display: 'flex', alignItems: 'flex-start', gap: LEAD_GAP, padding: ROW_PAD, minHeight: 72, boxSizing: 'border-box' };

/** A row's title: 16/700 plum. */
export const STAFF_ROW_TITLE: CSSProperties = { margin: 0, fontSize: 16, fontWeight: 700, color: STAFF.plum, lineHeight: 1.3, overflowWrap: 'anywhere' };
/** A row's meta line, under the title: 13/500 dusk. */
export const STAFF_ROW_META: CSSProperties = { margin: '2px 0 0', fontSize: 13, fontWeight: 500, color: STAFF.dusk, lineHeight: 1.35 };

export function StaffRowList({ label, children }: { label?: string; children: ReactNode }) {
  return <ul aria-label={label} style={{ ...STAFF_CARD, listStyle: 'none', margin: 0, padding: 0 }}>{children}</ul>;
}

/**
 * One row. `divided`: every row but the first (its hairline). `trail`: at the right — a chevron when `to` makes the
 * whole row a link (then it centres), or an absolutely placed ⋯ menu (the row is its positioning box).
 */
export function StaffRow({ divided, lead, trail, to, children }: {
  divided: boolean; lead: ReactNode; trail?: ReactNode; to?: string; children: ReactNode;
}) {
  const body = (
    <>
      {/* Level with the title, even in a centred (link) row. */}
      <div style={{ width: LEAD, height: LEAD, flexShrink: 0, alignSelf: 'flex-start' }}>{lead}</div>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      {trail}
    </>
  );
  return (
    <li style={{ position: 'relative' }}>
      {divided && <span aria-hidden style={{ position: 'absolute', top: 0, left: RULE_INSET, right: 0, height: 1, background: STAFF.hairline }} />}
      {to ? (
        <Link to={to} className="kc-press-row kc-hover-tint kc-focus-in" style={{ ...ROW, alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
          {body}
        </Link>
      ) : <div style={ROW}>{body}</div>}
    </li>
  );
}

/** A row's lead: a 44 pastel circle with an 18 glyph. */
export function StaffLeadCircle({ icon, bg, fg }: { icon: IconDefinition; bg: string; fg: string }) {
  return (
    <span aria-hidden style={{
      width: LEAD, height: LEAD, borderRadius: STAFF_RADIUS.pill, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: bg, color: fg, fontSize: 18,
    }}><FontAwesomeIcon icon={icon} /></span>
  );
}

/** A note on a row (the office's, a supervisor's, a reason): a soft lilac block. `lines`: cut to that many lines. */
export function StaffNote({ icon, lines, children }: { icon?: IconDefinition; lines?: number; children: ReactNode }) {
  // Cut inside the padding: on the padded block itself, the next line would show in its bottom padding.
  const clamp: CSSProperties = lines ? { display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : {};
  return (
    <div style={{
      marginTop: 12, padding: '8px 12px', borderRadius: STAFF_RADIUS.block, background: STAFF.lilacSoft,
      fontSize: 14, fontWeight: 400, color: STAFF.ink, lineHeight: 1.45, overflowWrap: 'anywhere',
    }}>
      <div style={clamp}>
        {icon && <FontAwesomeIcon icon={icon} aria-hidden style={{ fontSize: 12, marginRight: 6, color: STAFF.dusk }} />}
        {children}
      </div>
    </div>
  );
}
