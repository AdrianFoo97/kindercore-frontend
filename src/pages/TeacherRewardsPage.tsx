import { useParams, useSearchParams, Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faAward, faBoxArchive, faClockRotateLeft, faGift } from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherPoints, fetchMyRewards, type RewardRedemption } from '../api/points.js';
import { ON_RETURN } from '../api/refresh.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import RedemptionRow from './rewards/RedemptionRow.js';
import { oldViewPath } from './rewards/rewardsViewer.js';
import {
  RC, EmptyCard, RewardsFrame, SectionLabel, LoadState, ViewOnlyBand, card, endedAt, sectionGap, fmtPts, isWaiting, useRewardsViewer, whoDoes,
} from './rewards/rewardsUi.js';

// Rewards (FB-102; UI-CONVENTIONS §5; BR-PTS-132 to 137, 148 to 151): a hub — the balance with its ways out (Catalogue,
// Past rewards, Point history, How to earn), then what they're waiting to receive and what they received last. Each list
// is its own screen. Opened from Home's Rewards tile. Only the owner redeems; anyone else sees the same page with a band.

type PointsQuery = ReturnType<typeof useQuery<Awaited<ReturnType<typeof fetchTeacherPoints>>>>;
type RedemptionsQuery = ReturnType<typeof useQuery<RewardRedemption[]>>;
type LinkFn = (path: string) => string;

/** The balance card's buttons, in order. */
const SPOKES: { path: string; label: string; icon: IconDefinition }[] = [
  { path: 'catalog', label: 'Catalogue', icon: faGift },
  { path: 'past', label: 'Past rewards', icon: faBoxArchive },
  { path: 'history', label: 'Point history', icon: faClockRotateLeft },
  { path: 'earn', label: 'How to earn', icon: faAward },
];

/** How many received rewards show before "See all" (BR-PTS-149). */
const RECEIVED_SHOWN = 3;

export default function TeacherRewardsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const [params] = useSearchParams();
  // An old link to a former tab (notifications already sent carry ?view=history) opens that screen (BR-PTS-136) —
  // without fetching the hub's data first.
  const old = oldViewPath(params.get('view'));
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !old, ...ON_RETURN });
  const redemptions = useQuery({ queryKey: ['points-redemptions', id], queryFn: () => fetchMyRewards(id), enabled: !!id && !old, ...ON_RETURN });

  if (old) return <Navigate replace to={link(`/teachers/${id}/rewards/${old}`)} />;

  return (
    <RewardsFrame title="Rewards">
      {!isOwner && <ViewOnlyBand name={points.data?.name} preview={preview} />}
      <Balance teacherId={id} points={points} link={link} />
      <MyRewards teacherId={id} q={redemptions} isOwner={isOwner} name={points.data?.name} link={link} isMobile={isMobile} />
    </RewardsFrame>
  );
}

/** The balance, and under it the ways out — always drawn, so the buttons never wait on the points (BR-PTS-134). */
function Balance({ teacherId, points, link }: { teacherId: string; points: PointsQuery; link: LinkFn }) {
  const b = points.data?.balance;
  return (
    <section aria-label="Points" style={{ ...card, ...sectionGap, overflow: 'hidden' }}>
      <div style={{ padding: '20px 20px 16px' }}>
        {/* The same 66 px in every state, so the buttons don't move when the balance lands. */}
        <div style={{ minHeight: 66, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {b ? (
            <>
              <div style={{ fontSize: 36, lineHeight: '44px', fontWeight: 800, color: RC.text, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                {fmtPts(b.current)} <span style={{ fontSize: 17, lineHeight: 1, fontWeight: 700, color: RC.muted }}>pts</span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: '18px', color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
                {b.earnedThisMonth > 0 ? `+${fmtPts(b.earnedThisMonth)} this month` : 'None this month'} · {fmtPts(b.lifetimeEarned)} earned in total
              </p>
            </>
          ) : <LoadState bare loading={points.isLoading} error={points.isError} onRetry={() => points.refetch()} what="the points" />}
        </div>
      </div>
      <nav aria-label="Rewards pages">
        <style>{`
          .rw-door { background: #fff; }
          .rw-door:active { background: #f1f5f9; }
          @media (hover: hover) { .rw-door:hover:not(:active) { background: #f8fafc; } }
          /* Inside the link: the card would cut it off. */
          .rw-door:focus-visible { outline-offset: -2px !important; }
        `}</style>
        {/* Two by two. The lines are the list's own colour showing through 1 px gaps, so they hold however it wraps: with
            very large text a link takes a whole row rather than cut its label short. */}
        <ul style={{ listStyle: 'none', margin: 0, padding: '1px 0 0', display: 'flex', flexWrap: 'wrap', gap: 1, background: RC.hairline }}>
          {SPOKES.map(s => (
            <li key={s.path} style={{ flex: '1 1 calc(50% - 1px)', minWidth: 'min-content' }}>
              <Link to={link(`/teachers/${teacherId}/rewards/${s.path}`)} className="rw-door" style={{
                display: 'flex', alignItems: 'center', gap: 8, minHeight: 56, height: '100%', boxSizing: 'border-box', padding: '8px 8px 8px 12px',
                fontSize: 13, fontWeight: 700, lineHeight: 1.3, color: RC.strong, textDecoration: 'none', whiteSpace: 'nowrap',
              }}>
                <span aria-hidden style={{
                  width: 32, height: 32, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: RC.accentSoft, color: RC.accent, fontSize: 14,
                }}>
                  <FontAwesomeIcon icon={s.icon} />
                </span>
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

/**
 * What they redeemed: every reward they're still waiting for, newest first, then the last few received (BR-PTS-64, 149).
 * Cancelled ones are only on Past rewards (BR-PTS-150). `name`: whose they are — not known until the points load.
 */
function MyRewards({ teacherId, q, isOwner, name, link, isMobile }: {
  teacherId: string; q: RedemptionsQuery; isOwner: boolean; name: string | null | undefined; link: LinkFn; isMobile: boolean;
}) {
  if (!q.data) return <LoadState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what="redeemed rewards" />;
  const waiting = q.data.filter(isWaiting)
    .sort((a, b) => b.redeemedDate.localeCompare(a.redeemedDate) || b.createdAt.localeCompare(a.createdAt));
  const received = q.data.filter(r => r.status === 'delivered').sort((a, b) => endedAt(b).localeCompare(endedAt(a)));

  if (waiting.length === 0 && received.length === 0) {
    const onlyCancelled = q.data.length > 0;
    return (
      <EmptyCard line={onlyCancelled ? 'Cancelled ones are in Past rewards.' : `Rewards ${whoDoes(isOwner, name, 'redeem')} show here.`}>
        {!isOwner && name ? `${name} has no rewards yet.` : 'No rewards yet.'}
      </EmptyCard>
    );
  }
  const rows = (list: RewardRedemption[], showPill: boolean) => (
    <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
      {list.map((r, i) => (
        <RedemptionRow key={r.id} to={link(`/teachers/${teacherId}/rewards/my/${r.id}`)} r={r} first={i === 0} isMobile={isMobile} showPill={showPill} />
      ))}
    </ul>
  );
  return (
    <>
      {waiting.length > 0 && (
        <section aria-labelledby="rw-waiting" style={sectionGap}>
          <SectionLabel id="rw-waiting">Waiting to receive{'\u00a0'}· {waiting.length}</SectionLabel>
          {rows(waiting, true)}
        </section>
      )}
      {received.length > 0 && (
        <section aria-labelledby="rw-received" style={sectionGap}>
          {/* The minus margins take back the link's touch height. On a phone the link ends where the card starts: the
              card would cover, and take the taps of, anything lower. */}
          <div style={{ display: 'flex', alignItems: isMobile ? 'flex-end' : 'center', justifyContent: 'space-between', gap: 8, margin: isMobile ? '-20px 2px 0' : '-6px 2px 2px' }}>
            <div style={{ paddingBottom: isMobile ? 8 : 0 }}><SectionLabel id="rw-received" flush>Received</SectionLabel></div>
            <Link to={link(`/teachers/${teacherId}/rewards/past`)} aria-label="See all past rewards" style={{
              display: 'inline-flex', alignItems: 'center', minHeight: isMobile ? 44 : 28, padding: isMobile ? '13px 8px 0' : '0 8px', marginRight: -8, boxSizing: 'border-box',
              fontSize: 13, fontWeight: 700, color: RC.accent, textDecoration: 'none',
            }}>
              See all
            </Link>
          </div>
          {rows(received.slice(0, RECEIVED_SHOWN), false)}
        </section>
      )}
    </>
  );
}
