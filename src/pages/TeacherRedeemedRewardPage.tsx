import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faCheck, faCopy } from '@fortawesome/free-solid-svg-icons';
import { useGoBack } from '../hooks/useGoBack.js';
import { fetchMyRewards, fetchTeacherPoints } from '../api/points.js';
import { STAFF_REWARD_STATUS, resolveRewardIcon } from '../constants/pointsMeta.js';
import { ON_RETURN } from '../api/refresh.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, ViewOnlyBand, StatusPill, card, primaryButton, fmtPts, fmtDay,
  useRewardsViewer, cancelledDay,
} from './rewards/rewardsUi.js';

// A redeemed reward (FB-102; UI-CONVENTIONS §5): where it's at, the voucher code to copy, and how to use it. The top
// bar's back chevron is the way out — no Done button.

export default function TeacherRedeemedRewardPage() {
  const { id = '', redemptionId } = useParams<{ id: string; redemptionId: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const goBack = useGoBack(link(`/teachers/${id}/rewards`));
  const mine = useQuery({ queryKey: ['points-redemptions', id], queryFn: () => fetchMyRewards(id), enabled: !!id, ...ON_RETURN });
  // Only for the name on the view-only band.
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });

  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  if (!mine.data) {
    return (
      <RewardsFrame title={isOwner ? 'My reward' : 'Reward'}>
        <LoadState loading={mine.isLoading} error={mine.isError} onRetry={() => mine.refetch()} what="this reward" />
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

  const status = STAFF_REWARD_STATUS[reward.status];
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
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: RC.text, lineHeight: 1.25 }}>{reward.label}</h1>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              <StatusPill {...status} />
              <span style={{ fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
                Redeemed {fmtDay(reward.redeemedDate)} · {fmtPts(reward.pointsSpent)} pts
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

        {!cancelled && reward.voucherCode && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${RC.hairline}` }}>
            <SectionLabel>Voucher code</SectionLabel>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '8px 8px 8px 16px', flexWrap: 'wrap',
              border: '1px dashed #c4b5fd', borderRadius: 12, background: RC.accentSoft,
            }}>
              <span style={{
                flex: 1, minWidth: 0, fontSize: 17, fontWeight: 800, color: RC.text, letterSpacing: '0.04em',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', wordBreak: 'break-all', userSelect: 'all',
              }}>
                {reward.voucherCode}
              </span>
              <button type="button" onClick={() => copyCode(reward.voucherCode!)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '0 16px', borderRadius: 10,
                  border: `1px solid ${RC.border}`, background: '#fff', color: RC.strong,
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
            <SectionLabel>{reward.status === 'delivered' ? 'How to use it' : 'What happens next'}</SectionLabel>
            <p style={{ margin: 0, fontSize: 15, color: RC.sub, lineHeight: 1.5, whiteSpace: 'pre-line' }}>{reward.instructions}</p>
          </div>
        )}

        <p style={{ margin: '16px 0 0', fontSize: 12, color: RC.muted }}>Reference {reward.redemptionCode}</p>
      </div>
    </RewardsFrame>
  );
}
