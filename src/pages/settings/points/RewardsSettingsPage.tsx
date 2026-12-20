import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { fetchAllRewards, type ManagedRewardItem } from '../../../api/points.js';
import { resolveRewardIcon, STOCK_LABEL } from '../../../constants/pointsMeta.js';
import { formatMoney } from '../../../utils/money.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import SettingsNote from '../SettingsNote.js';
import PointsItemList from './PointsItemList.js';
import { C, editItemPath, tagPill } from './pointsSettings.js';
import { useDeletePointsItem } from './useDeletePointsItem.js';

const costOf = (r: ManagedRewardItem) => `${r.cost.toLocaleString('en-MY')} pts`;

/** Settings → Rewards: what staff can redeem, its cost and its RM value (HR's only, BR-PTS-26) — live or not (BR-PTS-140). */
export default function RewardsSettingsPage() {
  const query = useQuery({ queryKey: ['points-rewards', 'all'], queryFn: fetchAllRewards });
  const askDelete = useDeletePointsItem('reward');
  return (
    <PointsItemList<ManagedRewardItem> kind="reward" query={query} onDelete={askDelete} note={<NoRmValueNote rewards={query.data ?? []} />}
      icon={r => resolveRewardIcon(r.icon)} description={r => r.sub}
      columns={[
        { label: 'Stock', width: 130, cell: r => <Stock stock={r.stock} /> },
        { label: 'Cost', width: 120, right: true, cell: r => <span style={{ fontWeight: 600, color: C.text }}>{costOf(r)}</span> },
        { label: 'RM value', width: 130, right: true, cell: r => (r.rmValue ? formatMoney(Number(r.rmValue)) : <NotSet reward={r} />) },
      ]}
      facts={r => (
        <>
          {costOf(r)} · {r.rmValue ? formatMoney(Number(r.rmValue)) : <NoValue>No RM value</NoValue>}
          {r.stock !== 'in' && <> · {STOCK_LABEL[r.stock]}</>}
        </>
      )} />
  );
}

function Stock({ stock }: { stock: ManagedRewardItem['stock'] }) {
  const text = STOCK_LABEL[stock];
  if (stock === 'in') return <>{text}</>;
  return <span style={stock === 'limited' ? tagPill(C.amber, C.amberSoft) : tagPill(C.muted, C.greySoft)}>{text}</span>;
}

function NoValue({ children }: { children: ReactNode }) {
  return (
    <span style={{ color: C.amber, fontWeight: 600, whiteSpace: 'nowrap' }}>
      <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 12 }} /> {children}
    </span>
  );
}

/** "Not set", linking to the form where it's fixed. */
function NotSet({ reward }: { reward: ManagedRewardItem }) {
  return (
    <Link to={editItemPath('reward', reward.id)} onClick={e => e.stopPropagation()} title="No RM value yet. Edit the reward to add one."
      style={{ textDecoration: 'none' }}>
      <NoValue>Not set<span style={SR_ONLY}> — add an RM value for {reward.label}</span></NoValue>
    </Link>
  );
}

/** Rewards with no RM value yet (made before it was asked for): said above the list until HR sets the last one. */
function NoRmValueNote({ rewards }: { rewards: ManagedRewardItem[] }) {
  const missing = rewards.filter(r => !r.rmValue);
  if (missing.length === 0) return null;
  if (missing.length > 1) {
    return <SettingsNote tone="warning"><strong>{missing.length} rewards</strong> have no RM value. Their redemptions are recorded without one.</SettingsNote>;
  }
  return (
    <SettingsNote tone="warning">
      <strong>{missing[0].label}</strong> has no RM value. Its redemptions are recorded without one.{' '}
      <Link to={editItemPath('reward', missing[0].id)} style={{ fontWeight: 600, color: '#92400e', textDecoration: 'underline' }}>Set value</Link>
    </SettingsNote>
  );
}
