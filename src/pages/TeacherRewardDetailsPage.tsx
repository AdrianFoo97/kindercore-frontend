import { useState, type CSSProperties } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGift } from '@fortawesome/free-solid-svg-icons';
import { useGoBack } from '../hooks/useGoBack.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { fetchTeacherPoints, fetchRewardCatalog, redeemReward as redeemRewardApi } from '../api/points.js';
import { resolveRewardIcon } from '../constants/pointsMeta.js';
import { ON_RETURN } from '../api/refresh.js';
import ConfirmDialog from '../components/common/ConfirmDialog.js';
import { useToast } from '../components/common/Toast.js';
import {
  RC, RewardsFrame, LoadState, ViewOnlyBand, VIEW_ONLY_BAND_ID, card, primaryButton, offStyle, fmtPts, useRewardsViewer,
  onlyOwnerCan,
} from './rewards/rewardsUi.js';

// A reward (FB-102; UI-CONVENTIONS §5): what it is, what it costs, what's left after. Only the owner redeems; anyone
// else sees Redeem off, the band above saying why (BR-PTS-33, 34). The top bar's back chevron is
// the way out; after redeeming, the redeemed reward replaces this page so Back skips a page already used (BR-PTS-29).

const REASON_ID = 'rd-redeem-reason';

export default function TeacherRewardDetailsPage() {
  const { id = '', rewardId } = useParams<{ id: string; rewardId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { isOwner, preview } = useRewardsViewer(id);
  const [searchParams] = useSearchParams();
  const fromRewards = searchParams.get('from') === 'rewards';
  const goBack = useGoBack(fromRewards ? `/teachers/${id}/rewards` : `/teachers/${id}/rewards/catalog`);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id, ...ON_RETURN });
  const catalog = useQuery({ queryKey: ['points-rewards'], queryFn: fetchRewardCatalog, ...ON_RETURN });
  const name = points.data?.name;

  if (!points.data || !catalog.data) {
    return (
      <RewardsFrame title="Reward">
        <LoadState loading={points.isLoading || catalog.isLoading} error={points.isError || catalog.isError}
          onRetry={() => { points.refetch(); catalog.refetch(); }} what="this reward" />
      </RewardsFrame>
    );
  }

  const item = catalog.data.find(r => r.id === rewardId && r.active);
  if (!item) {
    return (
      <RewardsFrame title="Reward not found">
        <div style={{ ...card, padding: 20 }}>
          <p style={{ margin: '0 0 16px', fontSize: 15, color: RC.sub }}>This reward may have been taken off the list.</p>
          <button type="button" onClick={goBack} style={primaryButton}>
            {fromRewards ? 'Back to rewards' : 'Back to catalog'}
          </button>
        </div>
      </RewardsFrame>
    );
  }

  const balance = points.data.balance.current;
  const after = balance - item.cost;
  const soldOut = item.stock === 'out';
  const affordable = balance >= item.cost;
  // A lasting reason (not the owner, sold out, too few points) keeps the button focusable with aria-disabled, so its
  // reason is reachable; native disabled is only for the moment a request is in flight.
  const canRedeem = isOwner && affordable && !soldOut;

  // The owner's reason Redeem is off, under it. A viewer's reason is the band above — not said twice.
  const redeemReason = !isOwner ? null
    : soldOut ? 'Sold out — check again later.'
    : !affordable ? `You need ${fmtPts(item.cost - balance)} more points.`
    : null;
  const redeemDescribedBy = !isOwner ? VIEW_ONLY_BAND_ID : redeemReason ? REASON_ID : undefined;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['points-teacher', id] });
    qc.invalidateQueries({ queryKey: ['points-rewards'] });
  };

  const redeem = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const created = await redeemRewardApi(id, item.id);
      setConfirmOpen(false);
      showToast('Reward redeemed');
      refresh();
      qc.invalidateQueries({ queryKey: ['points-tx', id] });
      qc.invalidateQueries({ queryKey: ['points-redemptions', id] });
      navigate(`/teachers/${id}/rewards/my/${created.id}`, { replace: true });
    } catch (e) {
      // The balance or the stock may have changed since this page loaded — say what the server said, show it fresh.
      setConfirmOpen(false);
      setProblem(e instanceof Error ? e.message : 'Couldn’t redeem this reward.');
      refresh();
    } finally {
      setBusy(false);
    }
  };

  // Phone: full width. Wider: 320, left-aligned (as the Rewards hub).
  const width: CSSProperties = isMobile ? {} : { width: 320 };
  const cost = (
    <span style={{ fontSize: 22, fontWeight: 800, color: RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {fmtPts(item.cost)} <span style={{ fontSize: 13, fontWeight: 700, color: RC.muted }}>pts</span>
    </span>
  );

  return (
    <RewardsFrame>
      {!isOwner && <ViewOnlyBand name={name} preview={preview} />}
      <div style={{ ...card, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <span aria-hidden style={{
            width: 44, height: 44, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: RC.accentSoft, color: RC.accent, fontSize: 18,
          }}>
            <FontAwesomeIcon icon={resolveRewardIcon(item.icon)} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: RC.text, lineHeight: 1.25 }}>{item.label}</h1>
            {item.sub && <p style={{ margin: '4px 0 0', fontSize: 15, color: RC.sub, lineHeight: 1.45 }}>{item.sub}</p>}
            {/* On a phone the cost goes under the name, so a long name isn't squeezed into a narrow column. */}
            {isMobile && <div style={{ marginTop: 8 }}>{cost}</div>}
          </div>
          {!isMobile && cost}
        </div>

        <p style={{
          margin: '16px 0 0', paddingTop: 16, borderTop: `1px solid ${RC.hairline}`,
          fontSize: 15, color: RC.sub, fontVariantNumeric: 'tabular-nums',
        }}>
          {isOwner
            ? <>You have {fmtPts(balance)} pts{affordable && !soldOut ? ` — ${fmtPts(after)} after this.` : '.'}</>
            : <>{name ? `${name} has` : 'They have'} {fmtPts(balance)} pts</>}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
          <button type="button" disabled={busy} aria-disabled={!canRedeem || undefined}
            aria-describedby={redeemDescribedBy} title={isOwner ? redeemReason ?? undefined : onlyOwnerCan(name)}
            onClick={() => { if (canRedeem) setConfirmOpen(true); }}
            style={{ ...primaryButton, ...width, ...(canRedeem && !busy ? {} : offStyle) }}>
            <FontAwesomeIcon icon={faGift} /> Redeem
          </button>
          {redeemReason && (
            <p id={REASON_ID} style={{ margin: 0, fontSize: 13, color: RC.muted, ...(isMobile ? { textAlign: 'center' } : {}) }}>
              {redeemReason}
            </p>
          )}
          {problem && <p role="alert" style={{ margin: 0, fontSize: 13, color: RC.red }}>{problem}</p>}
        </div>
      </div>

      {confirmOpen && (
        <ConfirmDialog
          title={`Redeem ${item.label}?`}
          message={`${fmtPts(item.cost)} pts will come off your balance, leaving ${fmtPts(after)}.`}
          confirmLabel="Redeem"
          accent={RC.accent}
          loading={busy}
          onConfirm={redeem}
          onCancel={() => { if (!busy) setConfirmOpen(false); }}
        />
      )}
    </RewardsFrame>
  );
}
