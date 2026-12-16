import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faChevronRight, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherPoints, fetchRewardCatalog, type PointsRewardItem } from '../api/points.js';
import { resolveRewardIcon } from '../constants/pointsMeta.js';
import { ON_RETURN } from '../api/refresh.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, EmptyCard, ViewOnlyBand, Tile, card, sectionGap, fmtPts, useRewardsViewer,
} from './rewards/rewardsUi.js';

// Redeem rewards (FB-102; UI-CONVENTIONS §5): what the balance covers now, then what to save up for — cheapest first
// in each. A row opens the reward, where the owner redeems. No chips, filters or per-row buttons.

export default function TeacherRedeemCatalogPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id, ...ON_RETURN });
  const catalog = useQuery({ queryKey: ['points-rewards'], queryFn: fetchRewardCatalog, ...ON_RETURN });

  const detail = (rewardId: string) => link(`/teachers/${id}/rewards/catalog/${rewardId}`);
  const ready = points.data && catalog.data;
  const balance = points.data?.balance.current ?? 0;
  const active = (catalog.data ?? []).filter(r => r.active).sort((a, b) => a.cost - b.cost);
  // Sold out goes last in its own group — it's neither redeemable now nor worth saving towards today.
  const inStock = active.filter(r => r.stock !== 'out');
  const canRedeem = inStock.filter(r => r.cost <= balance);
  const saveUp = inStock.filter(r => r.cost > balance);
  const soldOut = active.filter(r => r.stock === 'out');

  return (
    <RewardsFrame title="Redeem rewards">
      {!isOwner && <ViewOnlyBand name={points.data?.name} preview={preview} />}
      {!ready ? (
        <LoadState loading={points.isLoading || catalog.isLoading} error={points.isError || catalog.isError}
          onRetry={() => { points.refetch(); catalog.refetch(); }} what="the rewards" />
      ) : (
        <>
          <p style={{ margin: '-8px 2px 24px', fontSize: 15, color: RC.sub, fontVariantNumeric: 'tabular-nums' }}>
            {isOwner ? `${fmtPts(balance)} pts to spend` : `${points.data?.name ?? 'They'} ${points.data?.name ? 'has' : 'have'} ${fmtPts(balance)} pts`}
          </p>
          {active.length === 0 ? (
            <EmptyCard>No rewards yet.</EmptyCard>
          ) : (
            <>
              {canRedeem.length > 0 && <Group id="rc-now" title={`${isOwner ? 'You can' : 'Can'} redeem · ${canRedeem.length}`} to={detail} items={canRedeem} balance={balance} />}
              {saveUp.length > 0 && <Group id="rc-save" title={`Save up for · ${saveUp.length}`} to={detail} items={saveUp} balance={balance} />}
              {soldOut.length > 0 && <Group id="rc-out" title={`Sold out · ${soldOut.length}`} to={detail} items={soldOut} balance={balance} />}
            </>
          )}
        </>
      )}
    </RewardsFrame>
  );
}

function Group({ id, title, to, items, balance }: {
  id: string; title: string; to: (rewardId: string) => string; items: PointsRewardItem[]; balance: number;
}) {
  return (
    <section aria-labelledby={id} style={sectionGap}>
      <SectionLabel id={id}>{title}</SectionLabel>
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
    </section>
  );
}

/**
 * Under the name: sold out first (nothing else matters then); otherwise how far off, with "Only a few left" beside it
 * when stock is low — the progress is the most useful line, so low stock never replaces it; then HR's detail line.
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
    const pct = Math.min(100, Math.round((balance / item.cost) * 100));
    // Low stock goes on its own second line — never a separator that a narrow screen leaves hanging.
    return (
      <>
        <span style={{ ...line, gap: 8, fontVariantNumeric: 'tabular-nums' }}>
          <span aria-hidden style={{ width: 56, height: 6, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden', flexShrink: 0 }}>
            <span style={{ display: 'block', width: `${pct}%`, height: '100%', background: RC.accent }} />
          </span>
          {fmtPts(item.cost - balance)} more to go
        </span>
        {fewLeft && <span style={line}>{fewLeft}</span>}
      </>
    );
  }
  if (fewLeft) return <span style={line}>{fewLeft}</span>;
  return item.sub ? <span style={{ ...line, display: 'block' }}>{item.sub}</span> : null;
}
