// Settings → Earning rules and Settings → Rewards (points-rewards.md §6.11; UI-CONVENTIONS §5): their addresses and
// the colours both pages and their forms use.

import { fetchAllEarningRules, fetchAllRewards, type ManagedEarningRule, type ManagedRewardItem } from '../../../api/points.js';

export type PointsItemKind = 'rule' | 'reward';
export type PointsItem = ManagedEarningRule | ManagedRewardItem;

/** Every rule or reward, on or off, as Settings lists them. There is no request for one item: this holds them all. */
export const itemsQuery = (kind: PointsItemKind) => ({
  queryKey: [kind === 'rule' ? 'points-rules' : 'points-rewards', 'all'],
  queryFn: (): Promise<PointsItem[]> => (kind === 'rule' ? fetchAllEarningRules() : fetchAllRewards()),
});

/** "12 times" / "1 time". */
export const times = (n: number): string => `${n.toLocaleString('en-MY')} ${n === 1 ? 'time' : 'times'}`;

/** The delete question: how often it was used, what stays, and — while it's on — the gentler way (BR-PTS-215). */
export function deleteConsequence(item: PointsItem): string {
  const reward = 'cost' in item;
  if (!item.usage) return reward ? 'Rewards already redeemed keep their name, cost and value.' : 'Happiness points already granted for it stay.';
  if (!item.usage.total) return reward ? 'Nobody has redeemed this.' : 'Nobody has been given happiness points for this.';
  const stays = reward
    ? `Redeemed ${times(item.usage.total)}. Those keep their name, cost and value${item.waiting ? `; ${item.waiting} still ${item.waiting === 1 ? 'needs' : 'need'} delivering` : ''}.`
    : `Given ${times(item.usage.total)}. Those happiness points stay, with this name.`;
  return item.active ? `${stays} To stop using it but keep its record here, switch it off instead.` : stays;
}

/** A reward switched off with some already redeemed: those are still owed (BR-PTS-211). */
export const stillToDeliver = (waiting: number): string => `${waiting} already redeemed still ${waiting === 1 ? 'needs' : 'need'} delivering.`;

export const LIST_PATH: Record<PointsItemKind, string> = { rule: '/settings/earning-rules', reward: '/settings/rewards' };
export const LIST_TITLE: Record<PointsItemKind, string> = { rule: 'Earning rules', reward: 'Rewards' };
export const RM_VALUES_PATH = '/settings/rewards/rm-values';
export const NOUN: Record<PointsItemKind, { one: string; many: string }> = {
  rule: { one: 'rule', many: 'earning rules' },
  reward: { one: 'reward', many: 'rewards' },
};
export const newItemPath = (kind: PointsItemKind): string => `${LIST_PATH[kind]}/new`;
export const editItemPath = (kind: PointsItemKind, id: string): string => `${LIST_PATH[kind]}/${encodeURIComponent(id)}/edit`;

/**
 * Set by the redirect from an old address. A redirect makes the page look like it has a screen behind it even when it was
 * opened directly, so a form that sees this goes to its list instead of back.
 */
export const FROM_OLD_ADDRESS = { fromOldAddress: true };
export const isFromOldAddress = (state: unknown): boolean => (state as typeof FROM_OLD_ADDRESS | null)?.fromOldAddress === true;

export const C = {
  text: '#0f172a', body: '#475569', muted: '#64748b', border: '#e2e8f0', line: '#eceef2', tint: '#f8fafc',
  accent: '#5a67d8', accentSoft: '#eef2ff', red: '#b91c1c', amber: '#b45309', amberSoft: '#fffbeb', greySoft: '#f1f5f9',
};

/** The one filled button on a page (Add, Save). */
export const filledBtn = (mobile: boolean, off = false): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: mobile ? 44 : 36, padding: '0 16px', flexShrink: 0,
  border: 'none', borderRadius: 8, background: off ? '#cbd5e1' : C.accent, color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
  textDecoration: 'none', cursor: off ? 'default' : 'pointer',
});

export const tagPill = (color: string, background: string): React.CSSProperties => ({
  display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, color, background, whiteSpace: 'nowrap',
});
