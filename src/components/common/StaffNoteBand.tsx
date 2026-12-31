import { useEffect, useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo, type IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_RADIUS } from './staffTheme.js';

/**
 * A one-line note at the top of a staff form, about what is on screen (e.g. "This was changed since you left it…", or a
 * locked request). Lilac inside a white card or pop-up, white on a page's violet wash (`onPage`); never amber: nothing needs fixing. Not dismissable; no motion. A status region whose words go in
 * one frame after it mounts, so a screen reader announces them once without moving focus.
 */
export default function StaffNoteBand({ icon = faCircleInfo, onPage = false, children }: {
  icon?: IconDefinition;
  /** On a page form over the violet wash (white fill), not inside a white card or pop-up (lilac). */
  onPage?: boolean;
  children: ReactNode;
}) {
  const [said, setSaid] = useState(false);
  useEffect(() => { setSaid(true); }, []);
  return (
    <div role="status" style={{
      display: 'flex', alignItems: 'baseline', gap: 8, padding: '12px 16px', borderRadius: STAFF_RADIUS.block,
      background: onPage ? STAFF.card : STAFF.lilacSoft, color: STAFF.ink, fontSize: 14, lineHeight: 1.45,
    }}>
      <FontAwesomeIcon icon={icon} aria-hidden style={{ fontSize: 12, color: STAFF.dusk, flexShrink: 0 }} />
      <span>{said ? children : null}</span>
    </div>
  );
}
