import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faBullseye, faCircleInfo, faCrown, faPeopleGroup, faStar, faTrophy } from '@fortawesome/free-solid-svg-icons';
import { fetchStandings, fetchTeacherPoints, type BoardPeriod, type BoardRow, type Standings } from '../api/points.js';
import { CALM } from '../api/refresh.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useDelayedFlag } from '../hooks/useDelayedFlag.js';
import SegmentedControl from '../components/common/SegmentedControl.js';
import StaffAvatar from '../components/common/StaffAvatar.js';
import { scrollParent } from '../utils/scrollParent.js';
import { teacherNavMatch } from '../components/common/TeacherMobileNav.js';
import { STAFF, STAFF_RADIUS } from '../components/common/staffTheme.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, EmptyCard, ViewOnlyBand, card, sectionGap, fmtPts, useRewardsViewer,
} from './rewards/rewardsUi.js';

// The Leaderboard (FB-102; points-rewards.md; UI-CONVENTIONS §5): this Malaysian month's or all-time top 4 by points
// granted — the first three on a podium — the person's own place, the biggest climber (this week on This month, this
// month on All time; ADR 0082) and this month's team total. It never shames: the server sends only the top 4 with
// points, rises, and the person's own row (BR-PTS-42 to 47).
// Points only — no money (BR-PTS-21).

/**
 * Rank discs for ranks 1–4 (UI-CONVENTIONS §5; user, 2026-12-30: "change it back to rounded circle"): a round disc in the
 * place's metal, no border (user: "remove the rounded circle border of the number"), and the number on it, dark on gold, silver and bronze, white on green, each
 * ≥ 4.5:1 on its fill, so the rank is never colour alone. `ring` is the avatar's ring.
 */
const MEDAL: Record<number, { ring: string; fill: string; number: string }> = {
  1: { ring: '#f5b301', fill: '#fbbf24', number: '#78350f' },
  2: { ring: '#94a3b8', fill: '#cbd5e1', number: '#1e293b' },
  3: { ring: '#c8784a', fill: '#f0b48a', number: '#7c2d12' },
  4: { ring: '#22c55e', fill: '#15803d', number: '#fff' },
};
/** Disc / number: 26 on the podium, 28 standing on its own (a row's rank slot, and in front of 4th's avatar). */
const DISC_NUMBER = { 28: 13, 26: 13 } as const;
type DiscSize = keyof typeof DISC_NUMBER;
/** The disc's centre on the middle of the avatar's ring at its bottom point, centred across (`ring`: 3, or 4 on 1st's thicker one). */
const onRingBottom = (ring: number): CSSProperties => ({
  position: 'absolute', left: '50%', top: `calc(100% + ${ring}px)`, transform: 'translate(-50%, -50%)', zIndex: 2,
});

/** 1st's crown and sparkles, and its static glow. */
const CROWN = '#f5b301';
const SPARKLE = '#fbbf24';
const GLOW = 'rgba(245,179,1,0.35)';
/** The ribbon tails, light to dark: gold, silver, bronze. */
const TAIL = {
  1: 'linear-gradient(180deg, #fcd34d, #d99a06)', 2: 'linear-gradient(180deg, #cbd5e1, #94a3b8)', 3: 'linear-gradient(180deg, #e8a072, #b8643a)',
} as const;
/** Secondary text on the owner's violet tint and on 4th's plaque: dusk is 6.9:1 on lilacSoft, 7.2:1 on the plaque. */
const MUTED_ON_TINT = STAFF.dusk;
/**
 * 4th's plaque (UI-CONVENTIONS §5 "4th — the plaque"; the v4 look): a soft lilac-grey fill, no border, its avatar ringed
 * in 4th's green. Violet is only the owner's: their lilac fill with a faint violet edge, "You" chip and move-up line
 * (whose bullseye shows wherever that line does).
 */
const PLAQUE = {
  fill: '#F7F5FC', ownerEdge: STAFF.track, moveUpBorder: '#E9E3FB',
} as const;
/** The biggest climber's rise, as a green pill (7.2:1). */
const RISE = { fill: '#DCFCE7', text: '#166534' } as const;

/** How long a period switch may take before the old board dims. */
const SWITCH_DIM_DELAY_MS = 250;

const monthName = (isoDay: string) => {
  const [y, m] = isoDay.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-MY', { month: 'long', timeZone: 'UTC' });
};
const monthBeforeName = (isoDay: string) => {
  const [y, m] = isoDay.split('-').map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toLocaleString('en-MY', { month: 'long', timeZone: 'UTC' });
};
const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${s}`;
};

export default function TeacherLeaderboardPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const { isOwner, preview } = useRewardsViewer(id);
  const [period, setPeriod] = useState<BoardPeriod>('current');
  // Tapping the Ranking tab while on it (TeacherMobileNav sends focusNow) starts again: This month, at the top (iOS).
  const { state, pathname, search } = useLocation() as { state: { focusNow?: number } | null; pathname: string; search: string };
  // The board the Ranking tab opens is "theirs" to whoever is looking: the tab lights and the top bar shows no back
  // chevron — by the same rule (teacherNavMatch), so it carries no "Viewing … as Amelia sees it" band either. That
  // covers someone with no staff app of their own (an admin): the tabs open the pages of the person in the address.
  const tabBoard = teacherNavMatch(pathname, search)?.activeSeg === 'leaderboard';
  const retap = state?.focusNow ?? null;
  const [lastTap, setLastTap] = useState(retap);
  if (lastTap !== retap) { setLastTap(retap); setPeriod('current'); } // React's "state from a changed prop" pattern
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (retap === null) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    scrollParent(top.current)?.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }, [retap]);
  // Switching period keeps the last board on screen until the new one arrives — no spinner flash. Every period word on
  // the board comes from the data it shows, never from the segment just tapped.
  const board = useQuery({
    queryKey: ['points-standings', id, period], queryFn: () => fetchStandings(id, period), enabled: !!id,
    placeholderData: keepPreviousData, ...CALM,
  });
  // This period's board couldn't load: an error (remembered by its time — a Retry turns a query with no data back to
  // pending with no error, which would hide "Trying again…" and bring back the dimmed old board), or the fetch is paused
  // offline. Then the line with Retry shows in place of the old board, never the old board dimmed for good.
  const ownBoard = !!board.data && !board.isPlaceholderData;
  const failed = !ownBoard && (board.errorUpdatedAt > 0 || board.fetchStatus === 'paused');
  // A switch that takes a moment dims the old board (no spinner, nothing moves); the new one arrives at full strength at once.
  const dim = useDelayedFlag(board.isPlaceholderData && !failed, SWITCH_DIM_DELAY_MS);
  // Only for a viewer: whose board this is.
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const name = points.data?.name ?? null;

  return (
    <RewardsFrame title="Leaderboard" fullWash>
      {!isOwner && !tabBoard && (
        <ViewOnlyBand name={name} preview={preview}
          text={`${preview ? 'Preview of' : 'Viewing'} the Leaderboard as ${name ? `${name} sees` : 'they see'} it.`} />
      )}
      <div ref={top} style={{ ...sectionGap, ...(isMobile ? {} : { width: 280 }) }}>
        <SegmentedControl<BoardPeriod> ariaLabel="Period" tone="staff" value={period} onChange={setPeriod}
          segments={[{ key: 'current', label: 'This month' }, { key: 'all', label: 'All time' }]} />
      </div>
      {!board.data || failed ? (
        <LoadState loading={board.isLoading} error={failed} onRetry={() => board.refetch()} busy={board.isFetching} what="the leaderboard" />
      ) : (
        <div aria-busy={board.isPlaceholderData || undefined} style={{
          opacity: dim ? 0.6 : 1, transition: dim ? 'opacity 150ms ease-out' : 'none',
        }}>
          <Board data={board.data} id={id} isOwner={isOwner} name={name} isMobile={isMobile} />
        </div>
      )}
    </RewardsFrame>
  );
}

function Board({ data, id, isOwner, name, isMobile }: { data: Standings; id: string; isOwner: boolean; name: string | null; isMobile: boolean }) {
  const current = data.period.kind === 'current';
  const shared = (rank: number) => data.rows.filter(r => r.rank === rank).length > 1;
  const nobody = data.rows.length === 0;
  const podium = data.rows.slice(0, 3);
  const rest = data.rows.slice(3);
  const plain = rest.filter(r => r.rank !== 4);
  const fourth = rest.filter(r => r.rank === 4);

  return (
    <>
      {nobody ? (
        <div style={sectionGap}>
          <EmptyCard icon={faTrophy}>{current ? 'No happiness points granted yet this month.' : 'No happiness points granted yet.'}</EmptyCard>
        </div>
      ) : (
        <section aria-labelledby="lb-top" style={sectionGap}>
          <SectionLabel id="lb-top">Top 4 performers</SectionLabel>
          {/* The page's hero: radius 28 (the podium carries it). The rows below sit 16 from its sides. */}
          <div style={{ ...card, borderRadius: STAFF_RADIUS.hero, padding: '16px 12px 12px', overflow: 'hidden' }}>
            <Podium rows={podium} isOwner={isOwner} shared={shared} isMobile={isMobile} />
            {rest.length > 0 && (
              <ul style={{ listStyle: 'none', margin: 0, padding: '0 4px' }}>
                {/* Plain rows first (a podium-rank tie, 1-2-3-3, keeps its disc), then every 4th on a plaque. */}
                {plain.map(r => (
                  // The owner's own row: a tint across the card (BR-PTS-44); a viewer sees no "You". The divider sits
                  // inside the row, so it stays inset like the others.
                  <li key={r.teacherId} style={r.isMe && isOwner ? { margin: '0 -16px', padding: '0 16px', background: RC.accentSoft } : undefined}>
                    <Row r={r} you={r.isMe && isOwner} shared={shared(r.rank)} divider />
                  </li>
                ))}
                {fourth.map(r => (
                  <Plaque key={r.teacherId} r={r} you={r.isMe && isOwner} shared={shared(4)}
                    toNext={r.isMe && isOwner ? data.toNext : null} />
                ))}
              </ul>
            )}
            {/* The owner in 2nd or 3rd: what it takes to climb, at the foot of the Top 4 (user, 2026-12-28); at 4th it
                sits inside their plaque. */}
            {isOwner && data.toNext && data.rows.some(r => r.isMe && r.rank !== 4) && <MoveUp toNext={data.toNext} inset />}
          </div>
        </section>
      )}

      <Place data={data} isOwner={isOwner} name={name} current={current} nobody={nobody} />

      {/* The biggest rise since last week (This month) or last month (All time) — ADR 0082; nobody rose, or nothing to
          compare with yet, and the section isn't there at all. */}
      {!nobody && data.climbers.length > 0 && (
        <section aria-labelledby="lb-climb" style={sectionGap}>
          <SectionLabel id="lb-climb">{data.climbWindow?.kind === 'week' ? 'Biggest climber this week' : 'Biggest climber this month'}</SectionLabel>
          <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
            {data.climbers.map((c, i) => (
              <li key={c.teacherId} style={{
                display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '12px 0', boxSizing: 'border-box',
                borderTop: i === 0 ? 'none' : `1px solid ${STAFF.hairline}`,
              }}>
                <StaffAvatar teacherId={c.teacherId} name={c.displayName} color={c.color} photo={c.photo} size={44} />
                <span style={{ flex: 1, minWidth: 0 }}><Names display={c.displayName} real={c.realName} you={isOwner && c.teacherId === id} /></span>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px', borderRadius: 999,
                  background: RISE.fill, color: RISE.text, fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap', flexShrink: 0,
                }}>
                  <FontAwesomeIcon icon={faArrowUp} style={{ fontSize: 11 }} aria-hidden /><span style={srOnly}>Up </span>{c.movement} {c.movement === 1 ? 'place' : 'places'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* This month only — an all-time total only grows and compares with nothing (user, 2026-12-18). */}
      {current && !nobody && <TeamCard data={data} />}
    </>
  );
}

/**
 * The first three, laid out 2-1-3 but read 1, 2, 3 (the DOM keeps rank order; the grid places them). Size follows the
 * rank, so a shared 1st is two big ones; an empty step stays empty.
 */
function Podium({ rows, isOwner, shared, isMobile }: {
  rows: BoardRow[]; isOwner: boolean; shared: (rank: number) => boolean; isMobile: boolean;
}) {
  const SLOT = [2, 1, 3]; // grid column for the 1st, 2nd and 3rd row
  // Four shared rows — picture, names, points, movement — that every column's own grid follows (subgrid), so the names,
  // the points and the movement sit on the same lines across the podium whatever wraps (user, 2026-12-30).
  return (
    <ol style={{
      listStyle: 'none', margin: 0, display: 'grid', gridTemplateRows: 'repeat(4, auto)', rowGap: 0,
      ...(isMobile
        ? { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', columnGap: 8, padding: '4px 0' }
        : { gridTemplateColumns: 'repeat(3, minmax(0, 160px))', justifyContent: 'center', columnGap: 16, padding: '8px 4px 4px' }),
    }}>
      {rows.map((r, i) => {
        const you = r.isMe && isOwner;
        const bg = you ? RC.accentSoft : '#fff';
        const big = r.rank === 1;
        const size = big ? 72 : 56;
        const medal = MEDAL[r.rank];
        return (
          <li key={r.teacherId} style={{
            gridRow: '1 / span 4', gridColumn: SLOT[i], display: 'grid', gridTemplateRows: 'subgrid', gridTemplateColumns: 'minmax(0, 1fr)',
            justifyItems: 'center', alignItems: 'start', textAlign: 'center', padding: '12px 4px', borderRadius: 12, background: bg, minWidth: 0,
          }}>
            <span style={srOnly}>{`${shared(r.rank) ? 'Joint ' : ''}${ordinal(r.rank)}`}</span>
            {/* The ornaments stack up by rank, so 2nd and 3rd differ by shape, not only colour: 3rd ribbon tails, 2nd tails
                and a laurel wreath, 1st both in gold plus the crown, sparkles and glow. They follow the rank, not the
                column; nothing moves. */}
            {/* Bottom-aligned in the picture row, so 1st's bigger avatar never pushes its name lower. */}
            {/* Its height is the avatar's (the rest is absolute), so the disc is placed from the avatar's own top. */}
            <span aria-hidden style={{ position: 'relative', alignSelf: 'end', marginTop: big ? 26 : 42, marginBottom: 26 }}>
              {r.rank === 1 && <>
                <FontAwesomeIcon icon={faCrown} style={{
                  position: 'absolute', left: '50%', top: -28, transform: 'translateX(-50%)', fontSize: 22, color: CROWN,
                }} />
                {[-21.5, 21.5].map(dx => (
                  <FontAwesomeIcon key={dx} icon={faStar} data-ornament="sparkle" style={{
                    position: 'absolute', left: `calc(50% + ${dx}px)`, top: -20, transform: 'translateX(-50%)', fontSize: 7, color: SPARKLE,
                  }} />
                ))}
              </>}
              {r.rank === 1 && <Laurel size={size} color={CROWN} short offset={1} />}
              {r.rank === 2 && <Laurel size={size} color={LAUREL} />}
              <StaffAvatar teacherId={r.teacherId} name={r.displayName} color={r.color} photo={r.photo} size={size} initialLift={medal ? 8 : undefined}
                ring={medal ? (big ? `0 0 0 2px ${bg}, 0 0 0 5px ${medal.ring}, 0 0 16px 4px ${GLOW}` : `0 0 0 2px ${bg}, 0 0 0 4px ${medal.ring}`) : undefined} />
              {medal && <RibbonTails fill={TAIL[r.rank as 1 | 2 | 3]} />}
              {medal && <RankDisc rank={r.rank} size={26} style={onRingBottom(big ? 4 : 3)} />}
            </span>
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0, maxWidth: '100%' }}>
              <Names display={r.displayName} real={r.realName} tinted={you} podium />
              {you && <span style={{ marginTop: 2, fontSize: 13, fontWeight: 700, color: STAFF.violetText }}>You</span>}
            </span>
            <span style={{ marginTop: 4, fontSize: 15, fontWeight: 800, color: RC.body, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {fmtPts(r.pts)} pts
            </span>
            <Movement r={r} tinted={you} centred />
          </li>
        );
      })}
    </ol>
  );
}

/** 2nd's laurel wreath: the nine leaves of the left branch, θ (degrees from 12 o'clock) / size / outer (+1) or inner (−1). */
const LEAVES: [number, number, 1 | -1][] = [
  [-194, 7, 1], [-182, 8, -1], [-170, 9, 1], [-156, 9, -1], [-144, 9, 1], [-130, 8, -1], [-118, 8, 1], [-104, 7, -1], [-94, 6, 1],
];
const LAUREL = '#94a3b8';

/** 1st's wreath leaves out its top leaf (θ −94): full at 72 px it is ~100 px wide, over a 360 px phone's column. */
const SHORT_LEAVES = LEAVES.filter(([deg]) => deg < -94);

/**
 * A CSS laurel round the lower half of the avatar — 2nd's silver, 1st's gold (Font Awesome's leaf reads as a flame this
 * small). Drawn before the avatar so it covers the inner leaves; the right branch is the left one mirrored. `offset`:
 * how much further out the leaves sit — 1 on 1st, so they clear its thicker 5 px ring.
 */
function Laurel({ size, color, short = false, offset = 0 }: { size: number; color: string; short?: boolean; offset?: number }) {
  const leaves = (short ? SHORT_LEAVES : LEAVES).map(([deg, px, o]) => {
    const t = (deg * Math.PI) / 180;
    const r = size / 2 + 7 + offset + 2.5 * o;
    return (
      <span key={deg} style={{
        position: 'absolute', width: px, height: px, background: color, borderRadius: '0 100%',
        left: size / 2 + Math.sin(t) * r - px / 2, top: size / 2 - Math.cos(t) * r - px / 2, transform: `rotate(${deg - 45 - 32 * o}deg)`,
      }} />
    );
  });
  return (
    <span data-ornament="laurel" style={{ position: 'absolute', inset: 0 }}>
      <span style={{ position: 'absolute', inset: 0 }}>{leaves}</span>
      <span style={{ position: 'absolute', inset: 0, transform: 'scaleX(-1)' }}>{leaves}</span>
    </span>
  );
}

/** Two ribbon tails under a medal-holder's avatar, V-notched, splayed apart; the rank disc sits over their tops. */
function RibbonTails({ fill }: { fill: string }) {
  return <>
    {[['-6px', 40], ['6px', -40]].map(([x, deg]) => (
      <span key={x} data-ornament="tail" style={{
        position: 'absolute', top: 'calc(100% - 2px)', left: '50%', width: 14, height: 20, marginLeft: -7, background: fill,
        clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)', transformOrigin: '50% 0', transform: `translateX(${x}) rotate(${deg}deg)`,
      }} />
    ))}
  </>;
}

function TeamCard({ data }: { data: Standings }) {
  // The server sends none on All time (BR-PTS-54).
  if (!data.team) return null;
  const diff: number | null = data.team.vsPrevious;
  const start = data.period.start;
  let sub: string;
  if (diff === null || !start) {
    sub = start ? `earned by the team in ${monthName(start)}` : 'earned by the team this month';
  } else {
    const before = monthBeforeName(start);
    const vs = diff > 0 ? `${fmtPts(diff)} more than ${before}` : diff < 0 ? `${fmtPts(-diff)} fewer than ${before}` : `Same as ${before}`;
    sub = `earned by the team in ${monthName(start)} · ${vs}`;
  }
  return (
    <section aria-label="Team total" style={{ ...card, display: 'flex', alignItems: 'center', gap: 16, padding: 20, ...sectionGap }}>
      <span aria-hidden style={{
        width: 48, height: 48, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: STAFF.lilac, color: STAFF.violet, fontSize: 22,
      }}>
        <FontAwesomeIcon icon={faPeopleGroup} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 28, fontWeight: 800, color: STAFF.plum, letterSpacing: '-0.02em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
          {fmtPts(data.team.totalPts)} pts
        </div>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums' }}>{sub}</p>
      </div>
    </section>
  );
}

/**
 * What it takes to climb — "12 pts to reach 3rd place", "1 pt" for one (user, 2026-12-28; BR-PTS-280): at the foot of the
 * Top 4 when the owner is 2nd or 3rd (`inset`), in the place card, or inside the owner's 4th plaque (`plaque`). The
 * bullseye sits in a lilac circle.
 */
function MoveUp({ toNext, inset, plaque }: { toNext: { pts: number; rank: number }; inset?: boolean; plaque?: boolean }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, borderTop: `1px solid ${plaque ? PLAQUE.moveUpBorder : STAFF.hairline}`,
      padding: plaque ? '10px 12px' : inset ? '12px 4px 0' : '12px 0 0', marginTop: plaque || inset ? 0 : 12,
      fontSize: 14, color: STAFF.ink,
    }}>
      <span aria-hidden style={{
        width: 28, height: 28, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: STAFF.lilac, color: STAFF.violet, fontSize: 14,
      }}>
        <FontAwesomeIcon icon={faBullseye} />
      </span>
      <span><strong style={{ color: STAFF.violetText, fontWeight: 800 }}>{fmtPts(toNext.pts)} {toNext.pts === 1 ? 'pt' : 'pts'}</strong> to reach {ordinal(toNext.rank)} place</span>
    </div>
  );
}

/**
 * A 4th on its plaque (user, 2026-12-30: "move the number to the front of the photo"): the green disc in front of its
 * green-ringed avatar, bolder name and points. The owner's is
 * lilac with a faint violet edge, a "You" chip and their move-up line inside it; anyone else's is lilac-grey with neither.
 */
function Plaque({ r, you, shared, toNext }: {
  r: BoardRow; you: boolean; shared: boolean; toNext: { pts: number; rank: number } | null;
}) {
  const bg = you ? STAFF.lilacSoft : PLAQUE.fill;
  return (
    // 8 above each (so joint 4ths sit 8 apart), 12 from the card's sides (the card's own padding below the last); its fill
    // does the grouping.
    <li data-part="plaque" style={{
      margin: '8px -4px 0', borderRadius: STAFF_RADIUS.banner, background: bg, overflow: 'hidden',
      ...(you ? { boxShadow: `inset 0 0 0 1px ${PLAQUE.ownerEdge}` } : null),
    }}>
      {/* No rank slot: the disc starts the row. Disc, photo and names all centre on the row's middle. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12 }}>
        <span style={srOnly}>{`${shared ? 'Joint ' : ''}${ordinal(r.rank)}`}</span>
        <RankDisc rank={r.rank} size={28} />
        <span aria-hidden style={{ display: 'flex', flexShrink: 0 }}>
          <StaffAvatar teacherId={r.teacherId} name={r.displayName} color={r.color} photo={r.photo} size={48} ring={`0 0 0 2px ${bg}, 0 0 0 4px ${MEDAL[4].ring}`} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <Names display={r.displayName} real={r.realName} tinted={you} you={you} plaque />
          {/* Its own line under the names: beside the name there's no room with the chip. */}
          <Movement r={r} tinted={you} />
        </span>
        <span style={{ fontSize: 17, fontWeight: 800, color: STAFF.plum, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {fmtPts(r.pts)} pts
        </span>
      </div>
      {toNext && <MoveUp toNext={toNext} plaque />}
    </li>
  );
}

/** The person's own place: the owner's only when it isn't in the top 4; a viewer's always (BR-PTS-44, 47). */
function Place({ data, isOwner, name, current, nobody }: {
  data: Standings; isOwner: boolean; name: string | null; current: boolean; nobody: boolean;
}) {
  const row = data.me ?? data.rows.find(r => r.isMe) ?? null;
  const who = name ?? 'They';
  const label = isOwner ? 'Your place' : name ? `${name}’s place` : 'Their place';

  let body: ReactNode;
  if (!data.onBoard) {
    body = (
      <Info>
        <strong style={{ color: RC.body }}>{isOwner ? 'You’re not on the Leaderboard.' : `${who} ${name ? 'isn’t' : 'aren’t'} on the Leaderboard.`}</strong>
        {' '}HR chooses who’s on it.{isOwner && ' Your happiness points and rewards work as usual.'}
      </Info>
    );
  } else if (nobody || (isOwner && !data.me)) {
    return null; // nobody has points (the card above says so), or the owner is already in the top 4
  } else if (!row || row.rank === 0) {
    const none = current ? 'no happiness points yet this month' : 'no happiness points yet';
    body = <span style={{ fontSize: 15, color: RC.muted }}>{isOwner ? `${none[0].toUpperCase()}${none.slice(1)}.` : `${who} ${name ? 'has' : 'have'} ${none}.`}</span>;
  } else {
    body = (
      <>
        <Row r={row} you={isOwner} tinted={false} shared={false} card />
        {data.toNext && <MoveUp toNext={data.toNext} />}
      </>
    );
  }
  return (
    <section aria-labelledby="lb-place" style={sectionGap}>
      <SectionLabel id="lb-place">
        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      </SectionLabel>
      <div style={{ ...card, padding: 16 }}>{body}</div>
    </section>
  );
}

/**
 * `tinted`: on the owner's violet row in the top 4, where secondary text needs the darker grey. `card`: the place card's
 * row, as 4th's plaque — photo 44, name 16 with the "You" chip, points 17 — its padding the card's.
 */
function Row({ r, you, tinted = you, shared, divider = false, card: inCard = false }: {
  r: BoardRow; you: boolean; tinted?: boolean; shared: boolean; divider?: boolean; card?: boolean;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, minHeight: inCard ? 44 : 56, padding: inCard ? 0 : '10px 0',
      ...(divider ? { borderTop: `1px solid ${STAFF.hairline}` } : {}),
    }}>
      <Rank rank={r.rank} shared={shared} />
      <StaffAvatar teacherId={r.teacherId} name={r.displayName} color={r.color} photo={r.photo} size={inCard ? 44 : 32} />
      <span style={{ flex: 1, minWidth: 0 }}>
        {/* A rise or drop sits beside the name (user's mock-up, 2026-12-27); "New this month" is too long for that, so it
            keeps its own line under the name. */}
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ minWidth: 0 }}><Names display={r.displayName} real={r.realName} tinted={tinted} you={you} plaque={inCard} /></span>
          {!r.isNew && <span style={{ flexShrink: 0 }}><Movement r={r} tinted={tinted} inline /></span>}
        </span>
        {r.isNew && <Movement r={r} tinted={tinted} />}
      </span>
      <span style={{ fontSize: inCard ? 17 : 15, fontWeight: 800, color: inCard ? STAFF.plum : RC.body, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {fmtPts(r.pts)} pts
      </span>
    </div>
  );
}

/**
 * The name they set on My Profile, and their real name smaller below it — just the one when they're the same
 * (BR-PTS-49). On the podium the display name may take two lines; elsewhere each is one line with "…". On the podium
 * the name is 800; on 4th's plaque and the place card (`plaque`) it is 16/800 and "You" is a chip.
 */
function Names({ display, real, tinted = false, you = false, podium = false, plaque = false }: {
  display: string; real: string; tinted?: boolean; you?: boolean; podium?: boolean; plaque?: boolean;
}) {
  const same = display.trim().toLowerCase() === real.trim().toLowerCase();
  const oneLine: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
  const main: CSSProperties = podium
    ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }
    : { ...oneLine, flex: '0 1 auto' }; // takes only its width, so "You" sits right after it
  return (
    <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, maxWidth: '100%' }}>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: plaque ? 6 : 8, minWidth: 0, justifyContent: podium ? 'center' : undefined }}>
        <span style={{ ...main, fontSize: plaque ? 16 : 15, fontWeight: plaque || podium ? 800 : 700, color: STAFF.plum, lineHeight: 1.3 }}>{display}</span>
        {you && (plaque
          ? <span style={{
            flexShrink: 0, alignSelf: 'center', display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px', borderRadius: 999,
            background: STAFF.lilac, fontSize: 11, fontWeight: 800, color: STAFF.violetText,
          }}>You</span>
          : <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.violetText }}>You</span>)}
      </span>
      {!same && (
        <span style={{ ...oneLine, marginTop: 2, fontSize: 13, fontWeight: plaque ? 400 : 600, color: tinted ? MUTED_ON_TINT : STAFF.dusk }}>{real}</span>
      )}
    </span>
  );
}

/** A row's rank slot, 28 wide in every row so they line up: the rank disc for 1st to 4th, else the plain number. */
function Rank({ rank, shared }: { rank: number; shared: boolean }) {
  const spoken = `${shared ? 'Joint ' : ''}${ordinal(rank)}`;
  return (
    <span style={{ width: 28, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
      {MEDAL[rank] ? <RankDisc rank={rank} size={28} /> : (
        <span aria-hidden style={{ fontSize: 15, fontWeight: 700, color: RC.sub, fontVariantNumeric: 'tabular-nums' }}>{rank}</span>
      )}
      <span style={srOnly}>{spoken}</span>
    </span>
  );
}

/**
 * The rank disc for ranks 1–4, the one look everywhere: a circle in the place's metal, the number on it.
 * Decoration: the row or podium column says the rank to a screen reader.
 */
function RankDisc({ rank, size, style }: { rank: number; size: DiscSize; style?: CSSProperties }) {
  const m = MEDAL[rank];
  return (
    <span aria-hidden data-part="medal" style={{
      width: size, height: size, boxSizing: 'border-box', borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: m.fill,
      fontSize: DISC_NUMBER[size], fontWeight: 800, lineHeight: 1, color: m.number, fontVariantNumeric: 'tabular-nums', ...style,
    }}>{rank}</span>
  );
}

/**
 * A rise, "New" (This month), or the person's own drop — the server sends no one else's drop (BR-PTS-45). Since last
 * week on This month, last month on All time (ADR 0082).
 */
function Movement({ r, tinted = false, centred = false, inline = false }: { r: BoardRow; tinted?: boolean; centred?: boolean; inline?: boolean }) {
  const muted = tinted ? MUTED_ON_TINT : RC.muted;
  const line = { display: 'flex', alignItems: 'center', justifyContent: centred ? 'center' : undefined, flexWrap: 'wrap', gap: 6, marginTop: inline ? 0 : 2, fontSize: 13, fontWeight: 700 } as const;
  if (r.isNew) return <span style={{ ...line, color: muted }}>New this month</span>;
  if (r.movement === null) return null;
  const up = r.movement > 0;
  const n = Math.abs(r.movement);
  return (
    <span style={{ ...line, color: up ? RC.green : muted }}>
      {/* "↑ 4" (user's mock-up, 2026-12-27); a screen reader hears "Up 4 places". */}
      <FontAwesomeIcon icon={up ? faArrowUp : faArrowDown} style={{ fontSize: 11 }} aria-hidden /><span style={srOnly}>{up ? 'Up' : 'Down'} </span>{n}
      <span style={srOnly}>{n === 1 ? ' place' : ' places'}</span>
    </span>
  );
}

function Info({ children }: { children: ReactNode }) {
  return (
    <p style={{ display: 'flex', alignItems: 'flex-start', gap: 8, margin: '0 2px', fontSize: 13, color: RC.muted, lineHeight: 1.45 }}>
      <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginTop: 3 }} />
      <span>{children}</span>
    </p>
  );
}

const srOnly = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0,0,0,0)', border: 0,
} as const;
