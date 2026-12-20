import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faBan, faCircleCheck, faCircleExclamation, faHourglassHalf } from '@fortawesome/free-solid-svg-icons';
import { fetchAllRewards, type ManagedRewardItem } from '../../../api/points.js';
import type { RowMenuEntry } from '../../../components/common/RowMenu.js';
import { resolveRewardIcon, STOCK_LABEL } from '../../../constants/pointsMeta.js';
import { formatMoney } from '../../../utils/money.js';
import { byLowestCost } from '../../../utils/pointsOrder.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import SettingsNote from '../SettingsNote.js';
import PointsItemList, { type ChangeItem } from './PointsItemList.js';
import { UsageCell, usageFacts } from './UsageCell.js';
import { C, RM_VALUES_PATH, editItemPath, itemsQuery, stillToDeliver, tagPill } from './pointsSettings.js';

const costOf = (r: ManagedRewardItem) => `${r.cost.toLocaleString('en-MY')} pts`;

/** Settings → Rewards: what staff can redeem, its cost, its RM value (HR's only, BR-PTS-26) and how often — on or off (BR-PTS-207). */
export default function RewardsSettingsPage() {
  const query = useQuery({ ...itemsQuery('reward'), queryFn: fetchAllRewards });
  return (
    <PointsItemList<ManagedRewardItem> kind="reward" query={query} staffOrder={byLowestCost}
      note={<NoRmValueNote rewards={query.data ?? []} />} allOffNote="Every reward is off, so the staff catalogue is empty."
      icon={r => resolveRewardIcon(r.icon)} description={r => r.sub}
      columns={[
        { label: 'Stock', width: 120, cell: r => <Stock stock={r.stock} /> },
        { label: 'Cost', width: 96, right: true, cell: r => <span style={{ fontWeight: 600, color: C.text }}>{costOf(r)}</span> },
        { label: 'RM value', width: 112, right: true, cell: r => (r.rmValue ? formatMoney(Number(r.rmValue)) : <NotSet reward={r} />) },
        { label: 'Redeemed in 12 months', width: 176, cell: r => <UsageCell kind="reward" usage={r.usage} /> },
      ]}
      facts={r => [
        costOf(r), r.rmValue ? formatMoney(Number(r.rmValue)) : <NoValue>No RM value</NoValue>, ...usageFacts('reward', r.usage),
        ...(r.stock === 'in' ? [] : [STOCK_LABEL[r.stock]]),
      ]}
      waiting={r => (r.waiting ? stillToDeliver(r.waiting) : null)}
      menuItems={stockItems} />
  );
}

const STOCK_MENU: { stock: ManagedRewardItem['stock']; icon: IconDefinition; words: string }[] = [
  { stock: 'in', icon: faCircleCheck, words: 'in stock' },
  { stock: 'limited', icon: faHourglassHalf, words: 'limited' },
  { stock: 'out', icon: faBan, words: 'out of stock' },
];
const stockItems = (reward: ManagedRewardItem, change: ChangeItem, busy: boolean): RowMenuEntry[] => STOCK_MENU.map(({ stock, icon, words }) => ({
  icon, label: `Mark as ${words}`, disabledReason: busy ? 'Saving…' : reward.stock === stock ? `Already ${words}.` : null,
  onClick: () => change(reward, { stock }, { done: 'Stock updated', failed: 'Couldn’t update the stock.' }),
}));

function Stock({ stock }: { stock: ManagedRewardItem['stock'] }) {
  const text = STOCK_LABEL[stock];
  if (stock === 'in') return <>{text}</>;
  return <span style={stock === 'limited' ? tagPill(C.amber, C.amberSoft) : tagPill(C.body, C.greySoft)}>{text}</span>;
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
  const fix = (to: string, words: string) => <Link to={to} style={{ fontWeight: 600, color: '#92400e', textDecoration: 'underline' }}>{words}</Link>;
  return (
    <SettingsNote tone="warning">
      {missing.length > 1
        ? <><strong>{missing.length} rewards</strong> have no RM value. Their redemptions are recorded without one. {fix(RM_VALUES_PATH, 'Set values')}</>
        : <><strong>{missing[0].label}</strong> has no RM value. Its redemptions are recorded without one. {fix(editItemPath('reward', missing[0].id), 'Set value')}</>}
    </SettingsNote>
  );
}
