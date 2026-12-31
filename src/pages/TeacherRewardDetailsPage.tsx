import type { CSSProperties } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGift } from '@fortawesome/free-solid-svg-icons';
import { useGoBack } from '../hooks/useGoBack.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { fetchTeacherPoints, fetchRewardCatalog } from '../api/points.js';
import { upToText } from '../api/rewardReceipts.js';
import { resolveRewardIcon } from '../constants/pointsMeta.js';
import { ON_RETURN } from '../api/refresh.js';
import { RedeemProblemLine, useRedeem } from './rewards/useRedeem.js';
import {
  RC, RewardsFrame, LoadState, ViewOnlyBand, VIEW_ONLY_BAND_ID, card, primaryButton, offStyle, cantRedeem, fmtPts, useRewardsViewer,
  onlyOwnerCan,
} from './rewards/rewardsUi.js';

// A reward (FB-102; UI-CONVENTIONS §5): what it is, what it costs, what's left after. Only the owner redeems; anyone
// else sees Redeem off, the band above saying why (BR-PTS-33, 34). The top bar's back chevron is
// the way out; after redeeming, the redeemed reward replaces this page so Back skips a page already used (BR-PTS-29).

const REASON_ID = 'rd-redeem-reason';

export default function TeacherRewardDetailsPage() {
  const { id = '', rewardId } = useParams<{ id: string; rewardId: string }>();
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const { isOwner, preview, link } = useRewardsViewer(id);
  // "Back to rewards" is the Rewards catalogue it was opened from (BR-PTS-133); a preview stays a preview.
  const goBack = useGoBack(link(`/teachers/${id}/rewards/catalog`));

  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id, ...ON_RETURN });
  const catalog = useQuery({ queryKey: ['points-rewards'], queryFn: fetchRewardCatalog, ...ON_RETURN });
  const load = useFailedLoad(points, catalog);
  const { ask, busy, problem, view, dialog } = useRedeem({
    teacherId: id, balance: points.data?.balance.current ?? 0, rewards: catalog.data,
    open: (created, here) => navigate(`/teachers/${id}/rewards/my/${created.id}`, { replace: here }),
  });
  const name = points.data?.name;

  if (!points.data || !catalog.data) {
    return (
      <RewardsFrame title="Reward">
        <LoadState loading={points.isLoading || catalog.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="this reward" />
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
            Back to rewards
          </button>
        </div>
        {/* Still being sent: the question stays until it can say why. */}
        {busy && dialog}
      </RewardsFrame>
    );
  }

  const balance = points.data.balance.current;
  const after = balance - item.cost;
  // A lasting reason (not the owner, sold out, too few points) keeps the button focusable with aria-disabled, so its
  // reason is reachable; native disabled is only for the moment a request is in flight.
  const reason = cantRedeem(item, balance);
  const canRedeem = isOwner && !reason;

  // The owner's reason Redeem is off, under it. A viewer's reason is the band above — not said twice.
  const redeemReason = isOwner ? reason : null;
  const redeemDescribedBy = !isOwner ? VIEW_ONLY_BAND_ID : redeemReason ? REASON_ID : undefined;

  // Phone: full width. Wider: its own width, left-aligned, 40 high (as the other staff primaries, StaffSendArea).
  const width: CSSProperties = isMobile ? {} : { width: 'auto', alignSelf: 'flex-start', minHeight: 40, padding: '0 24px' };
  // A receipt reward says the most it pays back, under its points.
  const upTo = upToText(item);
  const cost = (
    <span style={{ display: 'flex', flexDirection: 'column', alignItems: isMobile ? 'flex-start' : 'flex-end', gap: 2, flexShrink: 0 }}>
      <span style={{ fontSize: 22, fontWeight: 800, color: RC.body, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {fmtPts(item.cost)} <span style={{ fontSize: 13, fontWeight: 700, color: RC.muted }}>pts</span>
      </span>
      {upTo && <span style={{ fontSize: 13, color: RC.sub, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{upTo}</span>}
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
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: RC.heading, lineHeight: 1.25 }}>{item.label}</h1>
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
            ? <>You have {fmtPts(balance)} pts{!reason ? ` — ${fmtPts(after)} after this.` : '.'}</>
            : <>{name ? `${name} has` : 'They have'} {fmtPts(balance)} pts</>}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
          <button type="button" disabled={busy} aria-disabled={!canRedeem || undefined}
            aria-describedby={redeemDescribedBy} title={isOwner ? redeemReason ?? undefined : onlyOwnerCan(name)}
            onClick={() => { if (canRedeem) ask(item); }}
            style={{ ...primaryButton, scrollMargin: '120px 0', ...width, ...(canRedeem && !busy ? {} : offStyle) }}>
            <FontAwesomeIcon icon={faGift} /> Redeem
          </button>
          {redeemReason && (
            <p id={REASON_ID} style={{ margin: 0, fontSize: 13, color: RC.muted, ...(isMobile ? { textAlign: 'center' } : {}) }}>
              {redeemReason}
            </p>
          )}
          {problem && <RedeemProblemLine problem={problem} onView={view} center={isMobile} />}
        </div>
      </div>

      {dialog}
    </RewardsFrame>
  );
}
