import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faCalendarXmark, faCheck, faCheckDouble, faCopy, faHourglassHalf } from '@fortawesome/free-solid-svg-icons';
import { useGoBack } from '../hooks/useGoBack.js';
import { wasRefused } from '../api/client.js';
import { fetchMyRewards, fetchTeacherPoints, switchesOf, withdrawRewardUse, type RewardRedemption } from '../api/points.js';
import { fetchReceiptFile, receiptFileKey, senText } from '../api/rewardReceipts.js';
import { resolveRewardIcon, staffRewardStatus } from '../constants/pointsMeta.js';
import PrivateAttachments from '../components/common/PrivateAttachments.js';
import { longDayText, todayInMalaysia } from '../utils/malaysiaDate.js';
import { ON_RETURN } from '../api/refresh.js';
import { useToast } from '../components/common/Toast.js';
import UseRewardSheet from './rewards/UseRewardSheet.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, ViewOnlyBand, VIEW_ONLY_BAND_ID, StatusPill, card, primaryButton, offStyle, textButton,
  fmtPts, fmtDay, useRewardsViewer, cancelledDay, usedDay, deliveredDay,
} from './rewards/rewardsUi.js';

// A redeemed reward (FB-102; UI-CONVENTIONS §5): where it's at, the voucher code to copy, and how to use it. Once
// received, its owner taps Use to ask HR (a day and a note, both optional; a receipt reward sends its receipt), and may
// withdraw the ask while it waits. A reward that needs no OK to use is simply theirs once received (ADR 0073). The top
// bar's back chevron is the way out — no Done button.

export default function TeacherRedeemedRewardPage() {
  const { id = '', redemptionId } = useParams<{ id: string; redemptionId: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const goBack = useGoBack(link(`/teachers/${id}/rewards`));
  const mine = useQuery({ queryKey: ['points-redemptions', id], queryFn: () => fetchMyRewards(id), enabled: !!id, ...ON_RETURN });
  const load = useFailedLoad(mine);
  // Only for the name on the view-only band.
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });

  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  if (!mine.data) {
    return (
      <RewardsFrame title={isOwner ? 'My reward' : 'Reward'}>
        <LoadState loading={mine.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="this reward" />
      </RewardsFrame>
    );
  }

  const reward = mine.data.find(r => r.id === redemptionId);
  if (!reward) {
    return (
      <RewardsFrame title="Reward not found">
        <div style={{ ...card, padding: 20 }}>
          <p style={{ margin: '0 0 16px', fontSize: 15, color: RC.sub }}>This reward may have been removed.</p>
          <button type="button" onClick={goBack} style={primaryButton}>Back to rewards</button>
        </div>
      </RewardsFrame>
    );
  }

  const status = staffRewardStatus(reward);
  // Cancelled: what happened and why, and the points that came back — never a voucher or next steps (BR-PTS-25, 68).
  const cancelled = reward.status === 'cancelled';
  const whose = isOwner ? 'your' : points.data?.name ? `${points.data.name}’s` : 'their';
  const copyCode = async (code: string) => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(code);
      setCopy('copied');
      timer.current = setTimeout(() => setCopy('idle'), 1500);
    } catch {
      setCopy('failed');
    }
  };

  return (
    <RewardsFrame>
      {!isOwner && <ViewOnlyBand name={points.data?.name} preview={preview} item />}
      <div style={{ ...card, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <span aria-hidden style={{
            width: 44, height: 44, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: RC.accentSoft, color: RC.accent, fontSize: 18,
          }}>
            <FontAwesomeIcon icon={resolveRewardIcon(reward.icon)} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: RC.heading, lineHeight: 1.25 }}>{reward.label}</h1>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              <StatusPill {...status} />
              <span style={{ fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
                {reward.status === 'delivered' || reward.status === 'use_requested' || reward.status === 'used' ? `Received ${fmtDay(deliveredDay(reward))}` : `Redeemed ${fmtDay(reward.redeemedDate)}`} · {fmtPts(reward.pointsSpent)} pts
              </span>
            </div>
          </div>
        </div>

        {cancelled && (
          <>
            <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: 12, background: '#fef2f2', color: '#991b1b', fontSize: 14, lineHeight: 1.5 }}>
              <FontAwesomeIcon icon={faBan} style={{ marginRight: 6, color: RC.red }} />
              <strong>{reward.cancelledAt ? `Cancelled on ${fmtDay(cancelledDay(reward))}.` : 'Cancelled.'}</strong>
              {reward.cancelReason ? ` ${reward.cancelReason}` : ''}
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
              {fmtPts(reward.pointsSpent)} pts went back to {whose} balance.
            </p>
          </>
        )}

        {!cancelled && (reward.status === 'delivered' || reward.status === 'use_requested' || reward.status === 'used') && (
          <UseSection teacherId={id} reward={reward} isOwner={isOwner} />
        )}

        {!cancelled && reward.voucherCode && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${RC.hairline}` }}>
            <SectionLabel>Voucher code</SectionLabel>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '8px 8px 8px 16px', flexWrap: 'wrap',
              border: '1px solid #ddd6fe', borderRadius: 12, background: RC.accentSoft,
            }}>
              <span style={{
                flex: 1, minWidth: 0, fontSize: 17, fontWeight: 800, color: RC.heading, letterSpacing: '0.04em',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', wordBreak: 'break-all', userSelect: 'all',
              }}>
                {reward.voucherCode}
              </span>
              <button type="button" onClick={() => copyCode(reward.voucherCode!)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '0 16px', borderRadius: 10,
                  border: `1px solid ${RC.border}`, background: '#fff', color: RC.body,
                  fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
                }}>
                <FontAwesomeIcon icon={copy === 'copied' ? faCheck : faCopy} /> {copy === 'copied' ? 'Copied' : 'Copy'}
              </button>
            </div>
            {copy === 'failed' && (
              <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: RC.muted }}>
                Couldn’t copy — press and hold the code to copy it.
              </p>
            )}
          </div>
        )}

        {!cancelled && reward.instructions && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${RC.hairline}` }}>
            {/* Before it arrives the note says what happens next; once received, how to use it. */}
            <SectionLabel>{reward.status === 'redeemed' || reward.status === 'pending' ? 'What happens next' : 'How to use it'}</SectionLabel>
            <p style={{ margin: 0, fontSize: 15, color: RC.sub, lineHeight: 1.5, whiteSpace: 'pre-line' }}>{reward.instructions}</p>
          </div>
        )}

        <p style={{ margin: '16px 0 0', fontSize: 12, color: RC.muted }}>Reference {reward.redemptionCode}</p>
      </div>
    </RewardsFrame>
  );
}

/** A coloured note with its icon (never colour alone). */
function Note({ tone, icon, children }: { tone: 'amber' | 'grey' | 'red'; icon: typeof faBan; children: React.ReactNode }) {
  const c = { amber: ['#fffbeb', '#92400e', '#b45309'], grey: ['#f1f5f9', '#334155', '#475569'], red: ['#fef2f2', '#991b1b', RC.red] }[tone];
  return (
    <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: 12, background: c[0], color: c[1], fontSize: 15, lineHeight: 1.5 }}>
      <FontAwesomeIcon icon={icon} style={{ marginRight: 6, color: c[2] }} />
      {children}
    </div>
  );
}

/**
 * Using a received reward: Use (the owner; anyone else sees it off, the band says why), the ask while it waits with
 * Withdraw, or how it ended — used, paid or expired. A declined ask shows HR's reason until the next one. A receipt reward
 * (ADR 0073) shows its receipt while it waits, then what's to be paid and when it was. Only the owner gets the amounts and
 * the files; anyone else sees the same notes without them.
 */
function UseSection({ teacherId, reward, isOwner }: { teacherId: string; reward: RewardRedemption; isOwner: boolean }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [asking, setAsking] = useState(false);
  const withdraw = useMutation({
    mutationFn: () => withdrawRewardUse(teacherId, reward.id),
    onSuccess: () => showToast(reward.receiptState === 'sent' ? 'Receipt withdrawn' : 'Ask withdrawn'),
    onError: (e: Error) => showToast(wasRefused(e) ? e.message : `Couldn’t withdraw it. ${e.message}`, 'error'),
    onSettled: () => qc.invalidateQueries({ queryKey: ['points-redemptions', teacherId] }),
  });
  const today = todayInMalaysia();
  const { receipt } = reward;
  const pay = receipt?.payableSen != null ? senText(receipt.payableSen) : null;

  if (reward.receiptState === 'paid') {
    return (
      <Note tone="grey" icon={faCheckDouble}>
        <strong>{pay && receipt?.paidOn ? `Paid · ${pay} on ${longDayText(receipt.paidOn, today)}.` : 'Paid.'}</strong>
      </Note>
    );
  }
  if (reward.receiptState === 'approved') {
    return <Note tone="amber" icon={faHourglassHalf}><strong>{pay ? `Approved · ${pay} to be paid.` : 'Approved · to be paid.'}</strong></Note>;
  }
  if (reward.status === 'used') {
    return <Note tone="grey" icon={faCheckDouble}><strong>Used on {fmtDay(usedDay(reward))}.</strong></Note>;
  }
  if (reward.expired && reward.expiresOn) {
    return <Note tone="grey" icon={faCalendarXmark}><strong>Expired on {fmtDay(reward.expiresOn)}.</strong></Note>;
  }
  // Needs no OK to use: received is the end of it — no Use, no last day (BR-PTS-330).
  if (reward.status === 'delivered' && !switchesOf(reward).needsUseApproval) {
    return <Note tone="grey" icon={faCheck}><strong>Received on {longDayText(deliveredDay(reward), today)}.</strong></Note>;
  }
  if (reward.status === 'use_requested') {
    const sent = reward.receiptState === 'sent';
    return (
      <>
        {/* The pill already says it's waiting: the note holds only what they sent or asked for. */}
        {(sent || reward.useOn || reward.useNote) && (
          <Note tone="amber" icon={faHourglassHalf}>
            {sent && <strong>{receipt ? `Receipt sent · ${senText(receipt.spentSen)} spent.` : 'Receipt sent.'}</strong>}
            {!sent && reward.useOn && <strong>For {fmtDay(reward.useOn)}.</strong>}
            {reward.useNote && <span style={{ display: sent || reward.useOn ? 'block' : 'inline', marginTop: 4, whiteSpace: 'pre-line' }}>{reward.useNote}</span>}
            {sent && !!receipt?.files.length && (
              <PrivateAttachments files={receipt.files} size={44} allowDownload={false} cacheKey={receiptFileKey(receipt.id)}
                load={fileId => fetchReceiptFile(teacherId, reward.id, receipt.id, fileId)} />
            )}
          </Note>
        )}
        {isOwner && (
          <button type="button" onClick={() => withdraw.mutate()} disabled={withdraw.isPending}
            style={{ ...textButton, marginTop: 8, ...(withdraw.isPending ? { color: RC.muted, cursor: 'default' } : {}) }}>
            {withdraw.isPending ? 'Withdrawing…' : 'Withdraw'}
          </button>
        )}
      </>
    );
  }
  const receiptDeclined = reward.receiptState === 'declined';
  return (
    <>
      {(reward.useDeclineReason || receiptDeclined) && (
        <Note tone="red" icon={faBan}>
          <strong>{receiptDeclined ? (isOwner ? 'Your receipt was declined.' : 'The receipt was declined.') : isOwner ? 'Your last ask was declined.' : 'The last ask was declined.'}</strong>
          {' '}{receipt?.declineReason ?? reward.useDeclineReason ?? ''}
        </Note>
      )}
      <div style={{ marginTop: 16 }}>
        <button type="button" onClick={() => setAsking(true)} disabled={!isOwner}
          aria-describedby={isOwner ? undefined : VIEW_ONLY_BAND_ID} style={{ ...primaryButton, ...(isOwner ? {} : offStyle) }}>
          Use
        </button>
        {reward.expiresOn && (
          <p style={{ margin: '8px 0 0', fontSize: 13, color: RC.muted, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
            Use by {fmtDay(reward.expiresOn)}
          </p>
        )}
      </div>
      {asking && <UseRewardSheet teacherId={teacherId} reward={reward} onClose={() => setAsking(false)} />}
    </>
  );
}
