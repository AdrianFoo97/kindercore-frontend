import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import { wasRefused } from '../../api/client.js';
import { forgetRequestId, idWasUsed, purposeOf, requestIdFor, usedUp } from '../../utils/requestIds.js';
import { redeemReward, type PointsRewardItem, type RewardRedemption } from '../../api/points.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { RC, cantRedeem, fmtPts } from './rewardsUi.js';

// Redeeming a reward (FB-102; BR-PTS-203): the question, the request, and everything it changes drawn fresh — one copy
// for the catalogue's cards, which stay where they are, and the reward's own page, which opens the redeemed reward.

const CHECK_FIRST = 'Check Pending rewards on Rewards before you try again.';

/**
 * What the last try says, on its reward: a red refusal, or — the server answering that an earlier redeem with the same id
 * went through (ADR 0047) — news, with that redemption to view.
 */
export interface RedeemProblem { rewardId: string; text: string; tone: 'error' | 'info'; redemption?: RewardRedemption }

/** The line under a reward's Redeem: red for a refusal; a quiet tick and "View" for one that already went through. */
export function RedeemProblemLine({ problem, onView, center = false }: { problem: RedeemProblem; onView: (r: RewardRedemption) => void; center?: boolean }) {
  const align = center ? { textAlign: 'center' as const } : {};
  if (problem.tone === 'error') return <p role="alert" style={{ margin: 0, fontSize: 13, lineHeight: 1.4, color: RC.red, ...align }}>{problem.text}</p>;
  const r = problem.redemption;
  return (
    <p role="status" style={{ margin: 0, fontSize: 13, lineHeight: 1.4, color: RC.sub, ...align }}>
      <FontAwesomeIcon icon={faCircleCheck} aria-hidden style={{ color: RC.green, marginRight: 6 }} />
      {problem.text}
      {r && <>{' '}<button type="button" onClick={() => onView(r)} style={{ position: 'relative', zIndex: 1, border: 'none', background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: RC.accent, cursor: 'pointer' }}>View</button></>}
    </p>
  );
}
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
  /** Why the last try failed, or that an earlier one went through — and for which reward. */
  problem: RedeemProblem | null;
  /** Open a redemption the line names, from this page. */
  view: (r: RewardRedemption) => void;
  dialog: ReactNode;
} {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [asked, setAsked] = useState<{ id: string; label: string } | null>(null);
  /** The sentence they agreed to, held while it's sent and the page behind is brought up to date. */
  const [sent, setSent] = useState<string | null>(null);
  const busy = sent !== null;
  const [problem, setProblem] = useState<RedeemProblem | null>(null);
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
    // The id was someone else's (ADR 0047): nothing happened. Redeem may be off now, so no "try again".
    if (idWasUsed(e)) {
      refreshHistory();
      if (here.current) setProblem({ rewardId: item.id, tone: 'error', text: 'That didn’t go through, and nothing was spent.' });
      else showToast(`Couldn’t redeem ${item.label}. Nothing was spent.`, 'error');
      return;
    }
    if (!wasRefused(e)) {
      // It may have gone through, and the refresh may fail too: don't wait for it.
      refreshHistory();
      if (here.current) setProblem({ rewardId: item.id, tone: 'error', text: `We couldn’t confirm this. ${CHECK_FIRST}` });
      else showToast(`We couldn’t confirm ${item.label}. ${CHECK_FIRST}`, 'error');
      return;
    }
    // The question stays up until the page behind it is right: a new price moves the card, and a reward that's gone takes it away.
    if (here.current) await Promise.race([fresh, new Promise(done => setTimeout(done, REFRESH_WAIT_MS))]);
    if (here.current && e.status !== 404) setProblem({ rewardId: item.id, tone: 'error', text: e.message });
    else showToast(`Couldn’t redeem ${item.label}. ${e.message}`, 'error');
  };

  const redeem = async (item: PointsRewardItem) => {
    if (sending.current) return;
    sending.current = true;
    setSent(sentence(item));
    // The same id until the server says it was used, so a confirm after a lost answer can't spend twice (ADR 0047).
    const purpose = purposeOf.redeem(teacherId, item.id);
    try {
      const created = await redeemReward(teacherId, item.id, item.cost, requestIdFor(purpose));
      forgetRequestId(purpose);
      void refresh();
      refreshHistory();
      if (created.repeated) {
        // An earlier redeem went through: say so here — no success toast, and the redemption isn't opened.
        const cancelled = created.status === 'cancelled';
        if (here.current) {
          setProblem({ rewardId: item.id, tone: 'info', redemption: created, text: cancelled
            ? 'Your earlier redeem went through and was later cancelled. Nothing more was spent.'
            : 'Your earlier redeem went through. Nothing more was spent.' });
        } else {
          showToast(cancelled ? `${item.label} was already redeemed, then cancelled. Nothing more was spent.` : `${item.label} was already redeemed. Nothing more was spent.`,
            'success', undefined, { label: 'View', onClick: () => open(created, false) });
        }
        return;
      }
      // Ready to use at once: received the moment it's redeemed (ADR 0073), so the toast says that.
      const done = created.status === 'delivered' ? 'Ready to use' : 'Reward redeemed';
      if (stay || !here.current) {
        showToast(done, 'success', undefined, { label: 'View', onClick: () => open(created, false) });
      } else {
        showToast(done);
        open(created, true);
      }
    } catch (e) {
      if (usedUp(e)) forgetRequestId(purpose);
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
    // A step they chose: Back comes back here.
    view: r => open(r, false),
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
