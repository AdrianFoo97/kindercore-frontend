import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faArrowTrendUp } from '@fortawesome/free-solid-svg-icons';

// My Pay's link card into "Ways your earnings can grow" (MoneyQuests, /my-compensation/earn-more): a plain nav card under
// the pay breakdown, not the content inline. It used to live on the Pay Breakdown page, which My Pay now shows in place
// (user, 2026-12-30: "in my pay then no need show this, directly show the breakdown").

const C = { card: '#ffffff', textStrong: '#334155', muted: '#64748b', primary: '#5a67d8', primaryBorder: '#c7d2fe' };

// Self-contained card, no eyebrow/title floating above it — "Ways your
// earnings can grow" is the card's own heading, not a separate section
// label repeating the same idea twice.
export function GrowMyPayLink({ teacherId, marginTop = 0 }: { teacherId: string; marginTop?: number }) {
  return (
    <Link
      to={`/teachers/${teacherId}/my-compensation/earn-more`}
      style={{
        display: 'block',
        marginTop,
        textDecoration: 'none', color: 'inherit',
        background: `linear-gradient(135deg, ${C.primary}0f, ${C.primary}03), ${C.card}`,
        border: `1px solid ${C.primaryBorder}`, borderRadius: 16,
        padding: 16, boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{
          width: 44, height: 44, borderRadius: 13, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: '#fff', color: C.primary, fontSize: 18,
          border: `1px solid ${C.primaryBorder}`,
        }}>
          <FontAwesomeIcon icon={faArrowTrendUp} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: C.textStrong, letterSpacing: '-0.01em' }}>
            Ways your earnings can grow
          </div>
          <div style={{ marginTop: 2, fontSize: 13, fontWeight: 600, color: C.muted }}>
            Promotion, qualifications & commission
          </div>
        </div>
        <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 13, color: C.primary, flexShrink: 0 }} />
      </div>
    </Link>
  );
}
