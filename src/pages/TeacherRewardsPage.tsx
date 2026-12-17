import { useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import {
  fetchTeacherPoints, fetchTransactions, fetchMyRewards, fetchRewardCatalog,
  type PointTransaction, type RewardRedemption,
} from '../api/points.js';
import { LEDGER_KIND_WORD, STAFF_REWARD_STATUS, resolveRewardIcon } from '../constants/pointsMeta.js';
import { ON_RETURN } from '../api/refresh.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import SegmentedControl from '../components/common/SegmentedControl.js';
import LoadMoreSentinel from '../components/common/LoadMoreSentinel.js';
import RewardCatalogList from './rewards/RewardCatalogList.js';
import { parseView, type RewardsView } from './rewards/rewardsViewer.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, EmptyCard, ViewOnlyBand, card, sectionGap, textButton,
  fmtPts, fmtDay, useRewardsViewer, Tile, StatusPill, cancelledDay, deliveredDay, endedAt, isInProgress,
} from './rewards/rewardsUi.js';

// Rewards (FB-102; UI-CONVENTIONS §5; BR-PTS-62 to 71): balance → In progress → All rewards | Past rewards | Point
// history. Opened from Home's Rewards tile and the bell's points notices. Only the owner redeems; anyone else sees the
// same page with a band.

const VIEWS: { key: RewardsView; label: string }[] = [
  { key: 'all', label: 'All rewards' },
  { key: 'past', label: 'Past rewards' },
  { key: 'history', label: 'Point history' },
];

/** Long lists show this many, then this many more as you scroll. */
const PAGE = 20;

type PointsQuery = ReturnType<typeof useQuery<Awaited<ReturnType<typeof fetchTeacherPoints>>>>;
type RedemptionsQuery = ReturnType<typeof useQuery<RewardRedemption[]>>;
type LinkFn = (path: string) => string;

export default function TeacherRewardsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const [params, setParams] = useSearchParams();
  const view = parseView(params.get('view'));
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id, ...ON_RETURN });
  // One query feeds In progress and Past rewards.
  const redemptions = useQuery({ queryKey: ['points-redemptions', id], queryFn: () => fetchMyRewards(id), enabled: !!id, ...ON_RETURN });
  const name = points.data?.name;

  // A switch replaces the address, never adds a step: Back still leaves Rewards, and Back from a reward comes back to
  // the same view. Other params (preview=1) stay.
  const choose = (next: RewardsView) => setParams(prev => {
    const p = new URLSearchParams(prev);
    if (next === 'all') p.delete('view'); else p.set('view', next);
    return p;
  }, { replace: true });

  // Drawn once the redemptions have answered (or failed), so the control doesn't jump down when In progress lands.
  const settled = !!redemptions.data || redemptions.isError;
  return (
    <RewardsFrame title="Rewards">
      {!isOwner && <ViewOnlyBand name={name} preview={preview} />}
      <Balance teacherId={id} points={points} link={link} />
      <InProgress teacherId={id} q={redemptions} link={link} showError={view !== 'past'} isMobile={isMobile} />
      <div style={{ marginBottom: 16, width: isMobile ? '100%' : 360 }}>
        {settled
          ? <SegmentedControl<RewardsView> ariaLabel="Rewards view" accent={RC.accent} value={view} onChange={choose} segments={VIEWS} />
          : <div aria-hidden style={{ height: isMobile ? 48 : 40 }} />}
      </div>
      <div role="tabpanel" aria-label={VIEWS.find(v => v.key === view)!.label}>
        {view === 'all' && <AllRewards teacherId={id} points={points} isOwner={isOwner} link={link} />}
        {view === 'past' && <PastRewards teacherId={id} q={redemptions} name={isOwner ? null : name} link={link} isMobile={isMobile} />}
        {view === 'history' && <PointHistory teacherId={id} name={isOwner ? null : name} />}
      </div>
    </RewardsFrame>
  );
}

function Balance({ teacherId, points, link }: { teacherId: string; points: PointsQuery; link: LinkFn }) {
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
      {/* The figure leads; How to earn sits beside it, and drops under it rather than shrinking the figure. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ fontSize: 36, fontWeight: 800, color: RC.text, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
          {fmtPts(current)} <span style={{ fontSize: 17, fontWeight: 700, color: RC.muted }}>pts</span>
        </div>
        <HowToEarn teacherId={teacherId} link={link} />
      </div>
      <p style={{ margin: '4px 0 0', fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
        {earnedThisMonth > 0 ? `+${fmtPts(earnedThisMonth)} this month` : 'None this month'} · {fmtPts(lifetimeEarned)} earned in total
      </p>
    </section>
  );
}

function HowToEarn({ teacherId, link }: { teacherId: string; link: LinkFn }) {
  return (
    <Link to={link(`/teachers/${teacherId}/rewards/earn`)}
      style={{ ...textButton, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}>
      How to earn <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 11 }} />
    </Link>
  );
}

/** Every reward still on its way, newest first; not shown at all when there are none (BR-PTS-64). */
function InProgress({ teacherId, q, link, showError, isMobile }: {
  teacherId: string; q: RedemptionsQuery; link: LinkFn; showError: boolean; isMobile: boolean;
}) {
  if (!q.data) {
    // Nothing drawn while loading; a failure shows here, unless Past rewards (which shows it) is chosen.
    if (!q.isError || !showError) return null;
    return (
      <div style={sectionGap}>
        <LoadState loading={false} error onRetry={() => q.refetch()} what="rewards in progress" />
      </div>
    );
  }
  const open = q.data.filter(isInProgress)
    .sort((a, b) => b.redeemedDate.localeCompare(a.redeemedDate) || b.createdAt.localeCompare(a.createdAt));
  if (open.length === 0) return null;
  return (
    <section aria-labelledby="rw-open" style={sectionGap}>
      <SectionLabel id="rw-open">In progress · {open.length}</SectionLabel>
      <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
        {open.map((r, i) => <RedemptionRow key={r.id} to={link(`/teachers/${teacherId}/rewards/my/${r.id}`)} r={r} first={i === 0} isMobile={isMobile} />)}
      </ul>
    </section>
  );
}

function AllRewards({ teacherId, points, isOwner, link }: { teacherId: string; points: PointsQuery; isOwner: boolean; link: LinkFn }) {
  const catalog = useQuery({ queryKey: ['points-rewards'], queryFn: fetchRewardCatalog, ...ON_RETURN });
  // Grouping needs the balance as well as the catalogue.
  if (!catalog.data || !points.data) {
    return (
      <LoadState loading={catalog.isLoading || points.isLoading} error={catalog.isError || points.isError}
        onRetry={() => { catalog.refetch(); points.refetch(); }} what="the rewards" />
    );
  }
  return (
    <RewardCatalogList rewards={catalog.data} balance={points.data.balance.current} isOwner={isOwner}
      to={rewardId => link(`/teachers/${teacherId}/rewards/catalog/${rewardId}`)} />
  );
}

/** Received and cancelled, newest first by the day it ended (BR-PTS-66, 75). */
function PastRewards({ teacherId, q, name, link, isMobile }: {
  teacherId: string; q: RedemptionsQuery; name: string | null | undefined; link: LinkFn; isMobile: boolean;
}) {
  const [count, setCount] = useState(PAGE);
  if (!q.data) return <LoadState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what="past rewards" />;
  const past = q.data.filter(r => !isInProgress(r)).sort((a, b) => endedAt(b).localeCompare(endedAt(a)));
  if (past.length === 0) {
    return (
      <EmptyCard line={name ? `Rewards ${name} has received show here.` : 'Rewards you’ve received show here.'}>
        {name ? `${name} has no past rewards yet.` : 'No past rewards yet.'}
      </EmptyCard>
    );
  }
  const shown = past.slice(0, count);
  return (
    <>
      <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
        {shown.map((r, i) => <RedemptionRow key={r.id} to={link(`/teachers/${teacherId}/rewards/my/${r.id}`)} r={r} first={i === 0} isMobile={isMobile} />)}
      </ul>
      {past.length > count && <LoadMoreSentinel key={count} onReach={() => setCount(c => c + PAGE)} />}
    </>
  );
}

function RedemptionRow({ to, r, first, isMobile }: { to: string; r: RewardRedemption; first: boolean; isMobile: boolean }) {
  const pill = <StatusPill {...STAFF_REWARD_STATUS[r.status]} />;
  // Cancelled: muted, and the day it was cancelled with the points that came back (never green — BR-PTS-9).
  const cancelled = r.status === 'cancelled';
  const when = cancelled
    ? `${fmtDay(cancelledDay(r))} · ${fmtPts(r.pointsSpent)} pts back`
    : `${fmtDay(r.status === 'delivered' ? deliveredDay(r) : r.redeemedDate)} · ${fmtPts(r.pointsSpent)} pts`;
  return (
    <li style={{ borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <Link to={to}
        style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', textDecoration: 'none', color: 'inherit' }}>
        <Tile icon={resolveRewardIcon(r.icon)} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: cancelled ? RC.muted : RC.text }}>{r.label}</span>
          {/* Phone: the pill on line 2 so it never squeezes the name; the date wraps under it if it must. */}
          <span style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4, marginTop: 2,
            fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums',
          }}>
            {isMobile && pill}
            <span>{when}</span>
          </span>
        </span>
        {!isMobile && pill}
        <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: RC.muted }} />
      </Link>
    </li>
  );
}

/** The whole ledger, newest first; fetched the first time the view is opened, then kept. */
function PointHistory({ teacherId, name }: { teacherId: string; name: string | null | undefined }) {
  const [count, setCount] = useState(PAGE);
  const q = useQuery({ queryKey: ['points-tx', teacherId], queryFn: () => fetchTransactions(teacherId), enabled: !!teacherId, ...ON_RETURN });
  if (!q.data) return <LoadState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what="the points history" />;
  if (q.data.length === 0) {
    // How to earn is already in the balance card right above — not said twice.
    return (
      <EmptyCard line={name ? `Points ${name} earns show here.` : 'Points you earn show here.'}>
        {name ? `${name} has no points yet.` : 'No points yet.'}
      </EmptyCard>
    );
  }
  const shown = q.data.slice(0, count);
  return (
    <>
      <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
        {shown.map((t, i) => <ActivityRow key={t.id} t={t} first={i === 0} />)}
      </ul>
      {q.data.length > count && <LoadMoreSentinel key={count} onReach={() => setCount(c => c + PAGE)} />}
    </>
  );
}

function ActivityRow({ t, first }: { t: PointTransaction; first: boolean }) {
  const word = LEDGER_KIND_WORD[t.kind];
  const plus = t.delta > 0;
  // Green only for points earned — a cancelled reward's points back is neutral (BR-PTS-9).
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: RC.text }}>{word ? `${word}: ${t.label}` : t.label}</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{fmtDay(t.date)}</span>
      </span>
      <span style={{ fontSize: 15, fontWeight: 800, color: t.kind === 'earned' ? RC.green : RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {plus ? '+' : '−'}{fmtPts(Math.abs(t.delta))}
      </span>
    </li>
  );
}
