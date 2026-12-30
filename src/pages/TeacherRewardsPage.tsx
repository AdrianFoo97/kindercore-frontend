import { useParams, useSearchParams, Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faArrowRight, faAward, faBoxArchive, faClockRotateLeft, faGift, faHourglassHalf, faStar } from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherPoints, fetchMyRewards, type RewardRedemption } from '../api/points.js';
import { ON_RETURN } from '../api/refresh.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import RedemptionRow from './rewards/RedemptionRow.js';
import { oldViewPath } from './rewards/rewardsViewer.js';
import {
  RC, EmptyCard, RewardsFrame, LoadState, ViewOnlyBand, card, endedAt, primaryButton, sectionGap, fmtPts, isHeld, isWaiting, useRewardsViewer, whoDoes,
} from './rewards/rewardsUi.js';

// Rewards (FB-102; UI-CONVENTIONS §5; BR-PTS-132 to 137, 148 to 151): a hub — the balance card with "Browse rewards"
// (the catalogue), four shortcuts under it (Pending rewards with its count, Point history, Past rewards, How to earn),
// then Ready to use: the rewards they've received (any reward — a voucher, half-day leave… — not only vouchers) (layout from the user's mock-up, 2026-12-24). Each list
// is its own screen. Opened from Home's Rewards tile. Only the owner redeems; anyone else sees the same page with a band.

type PointsQuery = ReturnType<typeof useQuery<Awaited<ReturnType<typeof fetchTeacherPoints>>>>;
type RedemptionsQuery = ReturnType<typeof useQuery<RewardRedemption[]>>;
type LinkFn = (path: string) => string;

/** The shortcuts under the balance card, in order. */
const SPOKES: { path: string; label: string; icon: IconDefinition }[] = [
  { path: 'pending', label: 'Pending rewards', icon: faHourglassHalf },
  { path: 'history', label: 'Happiness point history', icon: faClockRotateLeft },
  { path: 'past', label: 'Past rewards', icon: faBoxArchive },
  { path: 'earn', label: 'How to earn', icon: faAward },
];

/** How many received rewards show before "See all" (BR-PTS-149). */
const RECEIVED_SHOWN = 5;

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
      <Balance teacherId={id} points={points} link={link} pending={redemptions.data?.filter(isWaiting).length ?? 0} />
      <MyRewards teacherId={id} q={redemptions} isOwner={isOwner} name={points.data?.name} link={link} isMobile={isMobile} />
    </RewardsFrame>
  );
}

/** The balance with "Browse rewards", then the shortcuts — always drawn, so the buttons never wait on the points (BR-PTS-134). */
function Balance({ teacherId, points, link, pending }: { teacherId: string; points: PointsQuery; link: LinkFn; pending: number }) {
  const b = points.data?.balance;
  const pointsLoad = useFailedLoad(points);
  return (
    <>
      <style>{`
        .rw-browse { transition: filter 100ms; -webkit-tap-highlight-color: transparent; }
        .rw-browse:active { filter: brightness(0.92); }
        @media (hover: hover) { .rw-browse:hover:not(:active) { filter: brightness(0.96); } }
        .rw-door { -webkit-tap-highlight-color: transparent; }
        .rw-door .rw-door-icon { transition: background 100ms; }
        .rw-door:active .rw-door-icon { background: #ddd6fe; }
        @media (hover: hover) { .rw-door:hover:not(:active) .rw-door-icon { background: #ddd6fe; } }
      `}</style>
      <section aria-label="Happiness points" style={{ ...card, marginBottom: 16, padding: 20, boxShadow: '0 1px 3px rgba(15,23,42,0.05)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          {/* The same height in every state, so the button doesn't move when the balance lands. */}
          <div style={{ flex: 1, minWidth: 0, minHeight: 92 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: RC.muted }}>Available happiness points</div>
            {b ? (
              <>
                <div style={{ marginTop: 4, fontSize: 40, lineHeight: '48px', fontWeight: 800, color: RC.heading, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
                  {fmtPts(b.current)} <span style={{ fontSize: 17, fontWeight: 700, color: RC.muted, letterSpacing: 0 }}>pts</span>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: '18px', color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
                  {b.earnedThisMonth > 0
                    ? <><strong style={{ color: RC.accent, fontWeight: 800 }}>+{fmtPts(b.earnedThisMonth)}</strong> this month</>
                    : 'None this month'} · {fmtPts(b.lifetimeEarned)} earned in total
                </p>
              </>
            ) : <div style={{ marginTop: 8 }}><LoadState bare loading={points.isLoading} error={pointsLoad.failed} busy={pointsLoad.retrying} onRetry={pointsLoad.retry} what="the happiness points" /></div>}
          </div>
          <GiftArt />
        </div>
        <Link to={link(`/teachers/${teacherId}/rewards/catalog`)} className="rw-browse" style={{ ...primaryButton, marginTop: 20, gap: 10 }}>
          Browse rewards <FontAwesomeIcon icon={faArrowRight} aria-hidden />
        </Link>
      </section>
      {/* On a white card like Home's tiles: on the lilac wash alone the soft tiles hardly showed (user, 2026-12-29). */}
      <nav aria-label="Rewards pages" style={{ ...sectionGap, ...card, padding: '14px 6px', boxShadow: '0 1px 3px rgba(15,23,42,0.05)' }}>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: `repeat(${SPOKES.length}, minmax(0, 1fr))`, gap: 4 }}>
          {SPOKES.map(s => (
            <li key={s.path}>
              <Link to={link(`/teachers/${teacherId}/rewards/${s.path}`)} className="rw-door"
                aria-label={s.path === 'pending' && pending > 0 ? `${s.label}, ${pending} waiting` : undefined} style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '4px 2px', minHeight: 44,
                fontSize: 13, fontWeight: 700, lineHeight: 1.3, color: RC.body, textDecoration: 'none', textAlign: 'center',
              }}>
                <span aria-hidden className="rw-door-icon" style={{
                  position: 'relative', width: 48, height: 48, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: '#ede9fe', color: RC.accent, fontSize: 20,
                }}>
                  <FontAwesomeIcon icon={s.icon} />
                  {s.path === 'pending' && pending > 0 && (
                    <span style={{
                      position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, padding: '0 6px', boxSizing: 'border-box', borderRadius: 999,
                      background: RC.accent, color: '#fff', border: '2px solid #fff', fontSize: 11, fontWeight: 800,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums',
                    }}>{pending}</span>
                  )}
                </span>
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

/** The balance card's picture: a gift in a soft violet tile with two sparkles. Decoration only. */
function GiftArt() {
  return (
    <span aria-hidden style={{ position: 'relative', flexShrink: 0, width: 84, height: 84 }}>
      <span style={{
        position: 'absolute', inset: 8, borderRadius: 22, background: 'linear-gradient(145deg, #f5f3ff, #ede9fe)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: RC.accent, fontSize: 34,
        boxShadow: '0 6px 14px rgba(124,58,237,0.14)',
      }}>
        <FontAwesomeIcon icon={faGift} />
      </span>
      <FontAwesomeIcon icon={faStar} style={{ position: 'absolute', top: 0, left: 0, fontSize: 12, color: '#a78bfa' }} />
      <FontAwesomeIcon icon={faStar} style={{ position: 'absolute', right: 0, bottom: 6, fontSize: 10, color: '#a78bfa' }} />
    </span>
  );
}

/** A section heading with an optional count chip: "Pending rewards  2". */
function Heading({ id, count, children }: { id: string; count?: number; children: string }) {
  return (
    <h2 id={id} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, fontSize: 20, fontWeight: 800, color: RC.heading, letterSpacing: '-0.01em' }}>
      {children}
      {count != null && (
        <span style={{ minWidth: 24, height: 24, padding: '0 8px', boxSizing: 'border-box', borderRadius: 999, background: '#ede9fe', color: RC.accent, fontSize: 13, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}>
          {count}
        </span>
      )}
    </h2>
  );
}

/**
 * Ready to use: the rewards they've received and can still use, newest first (the last few, then "See all" on Past
 * rewards; BR-PTS-149) — one asked to use stays, with its amber pill. Waiting ones are behind the Pending rewards
 * shortcut; cancelled, used and expired ones only on Past rewards (BR-PTS-150).
 * `name`: whose they are — not known until the points load.
 */
function MyRewards({ teacherId, q, isOwner, name, link, isMobile }: {
  teacherId: string; q: RedemptionsQuery; isOwner: boolean; name: string | null | undefined; link: LinkFn; isMobile: boolean;
}) {
  const load = useFailedLoad(q);
  if (!q.data) return <LoadState loading={q.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="your rewards" />;
  const received = q.data.filter(isHeld).sort((a, b) => endedAt(b).localeCompare(endedAt(a)));
  return (
    <section aria-labelledby="rw-received" style={sectionGap}>
      {/* The minus margins take back the link's touch height. */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, margin: isMobile ? '-8px 2px 4px' : '0 2px 8px' }}>
        <Heading id="rw-received" count={received.length > 0 ? received.length : undefined}>Ready to use</Heading>
        {received.length > RECEIVED_SHOWN && (
          <Link to={link(`/teachers/${teacherId}/rewards/past`)} aria-label="See all past rewards" style={{
            display: 'inline-flex', alignItems: 'center', minHeight: isMobile ? 44 : 28, padding: '0 8px', marginRight: -8, boxSizing: 'border-box',
            fontSize: 13, fontWeight: 700, color: RC.accent, textDecoration: 'none',
          }}>
            See all
          </Link>
        )}
      </div>
      {received.length === 0 ? (
        <EmptyCard line={`Rewards ${whoDoes(isOwner, name, 'redeem')} show here once received.`}>
          {!isOwner && name ? `${name} has nothing ready to use.` : 'Nothing ready to use.'}
        </EmptyCard>
      ) : (
        <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
          {received.slice(0, RECEIVED_SHOWN).map((r, i) => (
            <RedemptionRow key={r.id} to={link(`/teachers/${teacherId}/rewards/my/${r.id}`)} r={r} first={i === 0} isMobile={isMobile} showPill={r.status === 'use_requested'} />
          ))}
        </ul>
      )}
    </section>
  );
}
