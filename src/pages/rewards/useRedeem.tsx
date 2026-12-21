import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { wasRefused } from '../../api/client.js';
import { redeemReward, type PointsRewardItem, type RewardRedemption } from '../../api/points.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { RC, cantRedeem, fmtPts } from './rewardsUi.js';

// Redeeming a reward (FB-102; BR-PTS-203): the question, the request, and everything it changes drawn fresh — one copy
// for the catalogue's cards, which stay where they are, and the reward's own page, which opens the redeemed reward.

const CHECK_FIRST = 'Check Waiting to receive on Rewards before you try again.';
/** The longest the question waits for the page behind it: on a lost connection the refresh may never finish. */
const REFRESH_WAIT_MS = 5000;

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
  /** The sentence they agreed to, held while it's sent and the page behind is brought up to date. */
  const [sent, setSent] = useState<string | null>(null);
  const busy = sent !== null;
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

  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['points-teacher', teacherId] }),
    qc.invalidateQueries({ queryKey: ['points-rewards'] }),
  ]);
  const refreshHistory = () => {
    qc.invalidateQueries({ queryKey: ['points-tx', teacherId] });
    qc.invalidateQueries({ queryKey: ['points-redemptions', teacherId] });
  };

  const sentence = (item: PointsRewardItem) =>
    `${fmtPts(item.cost)} pts will come off your balance, leaving ${fmtPts(Math.max(0, balance - item.cost))}.`;

  /** Says why, on the reward — or in a toast when there's nothing left here to say it on. */
  const explain = async (item: PointsRewardItem, e: unknown) => {
    const fresh = refresh();
    if (!wasRefused(e)) {
      // It may have gone through, and the refresh may fail too: don't wait for it.
      refreshHistory();
      if (here.current) setProblem({ rewardId: item.id, text: `We couldn’t confirm this. ${CHECK_FIRST}` });
      else showToast(`We couldn’t confirm ${item.label}. ${CHECK_FIRST}`, 'error');
      return;
    }
    // The question stays up until the page behind it is right: a new price moves the card, and a reward that's gone takes it away.
    if (here.current) await Promise.race([fresh, new Promise(done => setTimeout(done, REFRESH_WAIT_MS))]);
    if (here.current && e.status !== 404) setProblem({ rewardId: item.id, text: e.message });
    else showToast(`Couldn’t redeem ${item.label}. ${e.message}`, 'error');
  };

  const redeem = async (item: PointsRewardItem) => {
    if (sending.current) return;
    sending.current = true;
    setSent(sentence(item));
    try {
      const created = await redeemReward(teacherId, item.id, item.cost);
      void refresh();
      refreshHistory();
      if (stay || !here.current) {
        showToast('Reward redeemed', 'success', undefined, { label: 'View', onClick: () => open(created, false) });
      } else {
        showToast('Reward redeemed');
        open(created, true);
      }
    } catch (e) {
      await explain(item, e);
    } finally {
      sending.current = false;
      setAsked(null);
      setSent(null);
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
      void refresh();
    },
    busy,
    problem,
    dialog: asked && (
      <ConfirmDialog
        title={`Redeem ${asked.label}?`}
        message={sent ?? reason ?? (item && sentence(item))}
        confirmLabel="Redeem"
        accent={RC.accent}
        disabled={reason !== null}
        loading={busy}
        loadingLabel="Redeeming…"
        onConfirm={() => { if (item) void redeem(item); }}
        onCancel={() => { if (!busy) setAsked(null); }}
      />
    ),
  };
}
