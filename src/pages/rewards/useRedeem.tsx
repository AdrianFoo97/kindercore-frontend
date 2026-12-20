import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { redeemReward, type PointsRewardItem, type RewardRedemption } from '../../api/points.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { RC, cantRedeem, fmtPts } from './rewardsUi.js';

// Redeeming a reward (FB-102; BR-PTS-203): the question, the request, and everything it changes drawn fresh — one copy
// for the catalogue's cards, which stay where they are, and the reward's own page, which opens the redeemed reward.

export function useRedeem({ teacherId, balance, rewards, open, stay = false }: {
  teacherId: string; balance: number;
  /** The catalogue as it is now: the question follows it, so nobody agrees to a price or a balance that has changed. */
  rewards: PointsRewardItem[] | undefined;
  /** Opens the redeemed reward; `here` is false when it's opened from the toast, perhaps on another page by then. */
  open: (created: RewardRedemption, here: boolean) => void;
  /** Stay on this page once it's redeemed, with "View" on the toast instead of opening it. */
  stay?: boolean;
}): {
  /** Ask before spending the points. The caller only asks for a reward that can be redeemed. */
  ask: (item: PointsRewardItem) => void;
  busy: boolean;
  /** Why the last try failed, and for which reward. */
  problem: { rewardId: string; text: string } | null;
  dialog: ReactNode;
} {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [asked, setAsked] = useState<{ id: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ rewardId: string; text: string } | null>(null);
  /** A request is on its way: a second confirm in the same moment must not spend twice. */
  const sending = useRef(false);

  // Focus goes back to the button that asked — once the question has closed and that button is on again.
  const asker = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (asked || busy) return;
    if (!asker.current) return;
    // The button is gone when the reward was taken off the list meanwhile: the page's heading instead.
    (asker.current.isConnected ? asker.current : document.querySelector<HTMLElement>('h1[tabindex="-1"]'))?.focus();
    asker.current = null;
  }, [asked, busy]);

  /** Still on this page? Someone who left while it was sending isn't pulled back. */
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['points-teacher', teacherId] });
    qc.invalidateQueries({ queryKey: ['points-rewards'] });
  };

  const redeem = async (rewardId: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const created = await redeemReward(teacherId, rewardId);
      refresh();
      qc.invalidateQueries({ queryKey: ['points-tx', teacherId] });
      qc.invalidateQueries({ queryKey: ['points-redemptions', teacherId] });
      if (stay || !here.current) {
        showToast('Reward redeemed', 'success', undefined, { label: 'View', onClick: () => open(created, false) });
      } else {
        showToast('Reward redeemed');
        open(created, true);
      }
    } catch (e) {
      // The balance or the stock may have changed since this page loaded — say what the server said, show it fresh.
      setProblem({ rewardId, text: e instanceof Error ? e.message : 'Couldn’t redeem this reward.' });
      refresh();
    } finally {
      sending.current = false;
      setAsked(null);
      setBusy(false);
    }
  };

  const item = asked && rewards?.find(r => r.id === asked.id && r.active);
  const reason = item ? cantRedeem(item, balance) : 'This reward was taken off the list.';
  return {
    ask: reward => {
      asker.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setProblem(null);
      setAsked({ id: reward.id, label: reward.label });
      // Nothing else fetches while the question is open, so it starts from today's price, stock and balance.
      refresh();
    },
    busy,
    problem,
    dialog: asked && (
      <ConfirmDialog
        title={`Redeem ${asked.label}?`}
        // While it's being sent the question stands: the refreshed balance already has the points taken off.
        message={item && (busy || !reason)
          ? `${fmtPts(item.cost)} pts will come off your balance, leaving ${fmtPts(Math.max(0, balance - item.cost))}.`
          : reason}
        confirmLabel="Redeem"
        accent={RC.accent}
        disabled={reason !== null}
        loading={busy}
        loadingLabel="Redeeming…"
        onConfirm={() => redeem(asked.id)}
        onCancel={() => { if (!busy) setAsked(null); }}
      />
    ),
  };
}
