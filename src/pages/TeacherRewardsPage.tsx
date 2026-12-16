import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import {
  fetchTeacherPoints, fetchTransactions, fetchMyRewards, fetchRewardCatalog,
  type PointTransaction, type RewardRedemption,
} from '../api/points.js';
import { LEDGER_KIND_WORD, STAFF_REWARD_STATUS, resolveRewardIcon } from '../constants/pointsMeta.js';
import { ON_RETURN } from '../api/refresh.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, EmptyCard, ViewOnlyBand, card, sectionGap, textButton, primaryButton,
  fmtPts, fmtDay, useRewardsViewer, Tile, StatusPill,
} from './rewards/rewardsUi.js';

// Rewards (FB-102; UI-CONVENTIONS §5): balance → Saving for → My rewards → Activity. Opened from Home's Rewards tile
// and the bell's points notices. Only the owner redeems or sets a goal; anyone else sees the page with a band.

const RECENT_ACTIVITY_LIMIT = 5;

export default function TeacherRewardsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id, ...ON_RETURN });

  return (
    <RewardsFrame title="Rewards">
      {!isOwner && <ViewOnlyBand name={points.data?.name} preview={preview} />}
      <Balance teacherId={id} points={points} isOwner={isOwner} link={link} />
      <SavingFor teacherId={id} points={points.data} link={link} />
      <MyRewards teacherId={id} isOwner={isOwner} link={link} />
      <Activity teacherId={id} />
    </RewardsFrame>
  );
}

type PointsQuery = ReturnType<typeof useQuery<Awaited<ReturnType<typeof fetchTeacherPoints>>>>;
type LinkFn = (path: string) => string;

function Balance({ teacherId, points, isOwner, link }: { teacherId: string; points: PointsQuery; isOwner: boolean; link: LinkFn }) {
  const { isMobile } = useIsMobile();
  if (!points.data) {
    return (
      <div style={sectionGap}>
        <LoadState loading={points.isLoading} error={points.isError} onRetry={() => points.refetch()} what="the points" />
      </div>
    );
  }
  const { current, earnedThisMonth, lifetimeEarned } = points.data.balance;
  return (
    <section aria-label="Points balance" style={{ ...card, padding: 20, ...sectionGap }}>
      <div style={{ fontSize: 36, fontWeight: 800, color: RC.text, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
        {fmtPts(current)} <span style={{ fontSize: 17, fontWeight: 700, color: RC.muted }}>pts</span>
      </div>
      <p style={{ margin: '4px 0 16px', fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
        {earnedThisMonth > 0 ? `+${fmtPts(earnedThisMonth)} this month` : 'None this month'} · {fmtPts(lifetimeEarned)} earned in total
      </p>
      {/* Phone: full-width button, How to earn under it. Wider: a 320 button with How to earn beside it. */}
      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: isMobile ? 4 : 24 }}>
        {/* Browsing the catalogue is fine for anyone; redeeming there is the owner's. */}
        <Link to={link(`/teachers/${teacherId}/rewards/catalog`)} style={isMobile ? primaryButton : { ...primaryButton, width: 320 }}>
          {isOwner ? 'Redeem rewards' : 'See rewards'}
        </Link>
        <Link to={link(`/teachers/${teacherId}/rewards/earn`)}
          style={{ ...textButton, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, textDecoration: 'none' }}>
          How to earn <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 11 }} />
        </Link>
      </div>
    </section>
  );
}

function SavingFor({ teacherId, points, link }: { teacherId: string; points: PointsQuery['data']; link: LinkFn }) {
  const { data: catalog } = useQuery({ queryKey: ['points-rewards'], queryFn: fetchRewardCatalog });
  const goal = points?.goal;
  const item = goal ? catalog?.find(r => r.id === goal.rewardId && r.active) : undefined;
  if (!points || !item) return null;
  const current = points.balance.current;
  const reached = current >= item.cost;
  const pct = item.cost > 0 ? Math.min(100, Math.round((current / item.cost) * 100)) : 100;
  return (
    <section aria-labelledby="rw-goal" style={sectionGap}>
      <SectionLabel id="rw-goal">Saving for</SectionLabel>
      <Link to={link(`/teachers/${teacherId}/rewards/catalog/${item.id}?from=rewards`)}
        style={{ ...card, display: 'block', padding: 16, textDecoration: 'none', color: 'inherit' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Tile icon={resolveRewardIcon(item.icon)} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: RC.text }}>{item.label}</span>
          <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: RC.muted }} />
        </div>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={item.cost} aria-valuenow={Math.min(current, item.cost)}
          aria-label={`${fmtPts(Math.min(current, item.cost))} of ${fmtPts(item.cost)} points`}
          style={{ marginTop: 12, height: 8, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: reached ? RC.green : RC.accent }} />
        </div>
        <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
          {reached ? (
            <span style={{ color: RC.green, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <FontAwesomeIcon icon={faCircleCheck} /> Ready to redeem
            </span>
          ) : (
            <span>{fmtPts(item.cost - current)} more to go</span>
          )}
          <span>{fmtPts(Math.min(current, item.cost))} of {fmtPts(item.cost)} pts</span>
        </div>
      </Link>
    </section>
  );
}

function MyRewards({ teacherId, isOwner, link }: { teacherId: string; isOwner: boolean; link: LinkFn }) {
  const q = useQuery({ queryKey: ['points-redemptions', teacherId], queryFn: () => fetchMyRewards(teacherId), enabled: !!teacherId, ...ON_RETURN });
  return (
    <section aria-labelledby="rw-mine" style={sectionGap}>
      <SectionLabel id="rw-mine">{isOwner ? 'My rewards' : 'Rewards redeemed'}</SectionLabel>
      {!q.data ? (
        <LoadState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what="the rewards" />
      ) : q.data.length === 0 ? (
        <EmptyCard>No rewards yet.</EmptyCard>
      ) : (
        <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
          {q.data.map((r, i) => <RedemptionRow key={r.id} to={link(`/teachers/${teacherId}/rewards/my/${r.id}`)} r={r} first={i === 0} />)}
        </ul>
      )}
    </section>
  );
}

function RedemptionRow({ to, r, first }: { to: string; r: RewardRedemption; first: boolean }) {
  const status = STAFF_REWARD_STATUS[r.status];
  return (
    <li style={{ borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <Link to={to}
        style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', textDecoration: 'none', color: 'inherit' }}>
        <Tile icon={resolveRewardIcon(r.icon)} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: RC.text }}>{r.label}</span>
          <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
            {fmtDay(r.redeemedDate)} · {fmtPts(r.pointsSpent)} pts
          </span>
        </span>
        <StatusPill {...status} />
        <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: RC.muted }} />
      </Link>
    </li>
  );
}

function Activity({ teacherId }: { teacherId: string }) {
  const [showAll, setShowAll] = useState(false);
  const q = useQuery({ queryKey: ['points-tx', teacherId], queryFn: () => fetchTransactions(teacherId), enabled: !!teacherId, ...ON_RETURN });
  const rows = q.data ?? [];
  const shown = showAll ? rows : rows.slice(0, RECENT_ACTIVITY_LIMIT);
  return (
    <section aria-labelledby="rw-activity">
      <SectionLabel id="rw-activity">Activity</SectionLabel>
      {!q.data ? (
        <LoadState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what="the points history" />
      ) : rows.length === 0 ? (
        <EmptyCard>No points yet.</EmptyCard>
      ) : (
        <>
          <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
            {shown.map((t, i) => <ActivityRow key={t.id} t={t} first={i === 0} />)}
          </ul>
          {rows.length > RECENT_ACTIVITY_LIMIT && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}>
              <button type="button" onClick={() => setShowAll(v => !v)} aria-expanded={showAll} style={textButton}>
                {showAll ? 'Show fewer' : `Show all (${rows.length})`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ActivityRow({ t, first }: { t: PointTransaction; first: boolean }) {
  const word = LEDGER_KIND_WORD[t.kind];
  const plus = t.delta > 0;
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: RC.text }}>{word ? `${word}: ${t.label}` : t.label}</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{fmtDay(t.date)}</span>
      </span>
      <span style={{ fontSize: 15, fontWeight: 800, color: plus ? RC.green : RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {plus ? '+' : '−'}{fmtPts(Math.abs(t.delta))}
      </span>
    </li>
  );
}
