import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faChevronRight, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { PointsRewardItem } from '../../api/points.js';
import { resolveRewardIcon } from '../../constants/pointsMeta.js';
import { RC, SectionLabel, EmptyCard, Tile, card, sectionGap, fmtPts, morePts } from './rewardsUi.js';

// The catalogue on Rewards → All rewards (FB-102; UI-CONVENTIONS §5; BR-PTS-71): one list, cheapest first (user,
// 2026-12-18 — no "save up for" groups). A reward the balance doesn't cover says how many more points it needs; its
// page keeps Redeem off with the reason. A row opens the reward, where the owner redeems. No chips, filters or per-row
// buttons.

export default function RewardCatalogList({ rewards, balance, to, aside }: {
  rewards: PointsRewardItem[]; balance: number; to: (rewardId: string) => string;
  /** The right of the heading row ("You have 1,070 pts"). */
  aside?: ReactNode;
}) {
  const active = rewards.filter(r => r.active).sort((a, b) => a.cost - b.cost || a.label.localeCompare(b.label));
  if (active.length === 0) return <EmptyCard>No rewards to redeem yet.</EmptyCard>;
  return (
    <section aria-labelledby="rc-all" style={sectionGap}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, margin: '0 2px 8px' }}>
        <SectionLabel id="rc-all" flush>Rewards · {active.length}</SectionLabel>
        {aside}
      </div>
      <List to={to} items={active} balance={balance} />
    </section>
  );
}

function List({ to, items, balance }: { to: (rewardId: string) => string; items: PointsRewardItem[]; balance: number }) {
  return (
    <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
      {items.map((r, i) => (
        <li key={r.id} style={{ borderTop: i === 0 ? 'none' : `1px solid ${RC.hairline}` }}>
          <Link to={to(r.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', textDecoration: 'none', color: 'inherit' }}>
            <Tile icon={resolveRewardIcon(r.icon)} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: RC.text }}>{r.label}</span>
              <SubLine item={r} balance={balance} />
            </span>
            <span style={{ fontSize: 15, fontWeight: 800, color: RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {fmtPts(r.cost)} pts
            </span>
            <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: RC.muted }} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Under the name: sold out first (nothing else matters then); otherwise how many more points it needs, with "Only a few
 * left" on its own line when stock is low — what's missing is the most useful line, so low stock never replaces it;
 * then HR's detail line.
 */
function SubLine({ item, balance }: { item: PointsRewardItem; balance: number }) {
  const line: React.CSSProperties = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2, fontSize: 13, color: RC.muted };
  if (item.stock === 'out') {
    return <span style={line}><FontAwesomeIcon icon={faBan} style={{ fontSize: 11 }} /> Sold out</span>;
  }
  const fewLeft = item.stock === 'limited' && (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: RC.amber }}>
      <FontAwesomeIcon icon={faTriangleExclamation} style={{ fontSize: 11 }} /> Only a few left
    </span>
  );
  if (item.cost > balance) {
    // Low stock goes on its own second line — never a separator that a narrow screen leaves hanging.
    return (
      <>
        <span style={{ ...line, fontVariantNumeric: 'tabular-nums' }}>{morePts(item.cost - balance)} needed</span>
        {fewLeft && <span style={line}>{fewLeft}</span>}
      </>
    );
  }
  if (fewLeft) return <span style={line}>{fewLeft}</span>;
  return item.sub ? <span style={{ ...line, display: 'block' }}>{item.sub}</span> : null;
}
