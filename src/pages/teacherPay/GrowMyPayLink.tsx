import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faArrowTrendUp } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';

// My pay's link card into "Ways your earnings can grow" (MoneyQuests, /my-compensation/earn-more): a plain nav card under
// the pay breakdown, not the content inline (user, 2026-12-30: "in my pay then no need show this, directly show the
// breakdown"). The card's own title is its heading — no section label above it.

/** The staff rows' hover: a lilac tint, only where there is hover. */
const HOVER_CSS = `@media (hover: hover) { .kc-grow-link:hover { background: ${STAFF.lilacSoft} !important; } }`;

export function GrowMyPayLink({ teacherId }: { teacherId: string }) {
  return (
    <>
    <style>{HOVER_CSS}</style>
    <Link
      to={`/teachers/${teacherId}/my-compensation/earn-more`}
      className="kc-grow-link kc-press-row kc-focus-in"
      style={{
        display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24, padding: 16,
        background: STAFF.card, borderRadius: STAFF_RADIUS.banner, textDecoration: 'none', color: 'inherit',
      }}
    >
      <span aria-hidden style={{
        width: 44, height: 44, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center',
        justifyContent: 'center', background: STAFF.lilac, color: STAFF.violet, fontSize: 18,
      }}>
        <FontAwesomeIcon icon={faArrowTrendUp} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: STAFF.plum }}>Ways your earnings can grow</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 13, fontWeight: 600, color: STAFF.dusk }}>
          Promotion, qualifications & commission
        </span>
      </span>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron, flexShrink: 0 }} />
    </Link>
    </>
  );
}
