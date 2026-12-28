import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faCircleInfo, faCrown } from '@fortawesome/free-solid-svg-icons';
import { fetchStandings, fetchTeacherPoints, type BoardPeriod, type BoardRow, type Standings } from '../api/points.js';
import { CALM } from '../api/refresh.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import SegmentedControl from '../components/common/SegmentedControl.js';
import StaffAvatar from '../components/common/StaffAvatar.js';
import { scrollParent } from '../utils/scrollParent.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, ViewOnlyBand, card, sectionGap, fmtPts, useRewardsViewer,
} from './rewards/rewardsUi.js';

// The Leaderboard (FB-102; points-rewards.md; UI-CONVENTIONS §5): this Malaysian month's or all-time top 4 by points
// granted — the first three on a podium — the person's own place, and this month's biggest climbers and team total. It
// never shames: the server sends only the top 4 with points, rises, and the person's own row (BR-PTS-42 to 47).
// Points only — no money (BR-PTS-21).

/** Medal discs and rings for ranks 1–3: the number always shows, so the rank is never colour alone. */
/** The crown over 1st: the gold medal's colour, so the two read as one. */
const CROWN = '#f5b301';
const MEDAL: Record<number, { bg: string; border: string; text: string }> = {
  1: { bg: '#fef3c7', border: '#fcd34d', text: '#92400e' },
  2: { bg: '#f1f5f9', border: '#cbd5e1', text: '#334155' },
  3: { bg: '#ffedd5', border: '#fdba74', text: '#9a3412' },
};
/** Secondary text on the owner's violet tint: RC.muted is under 4.5:1 there. */
const MUTED_ON_TINT = '#475569';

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
  const { state } = useLocation() as { state: { focusNow?: number } | null };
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
  // Only for a viewer: whose board this is.
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const name = points.data?.name ?? null;

  return (
    <RewardsFrame title="Leaderboard" fullWash>
      {!isOwner && (
        <ViewOnlyBand name={name} preview={preview}
          text={`${preview ? 'Preview of' : 'Viewing'} the Leaderboard as ${name ? `${name} sees` : 'they see'} it.`} />
      )}
      <div ref={top} style={{ ...sectionGap, ...(isMobile ? {} : { width: 280 }) }}>
        <SegmentedControl<BoardPeriod> ariaLabel="Period" accent={RC.accent} value={period} onChange={setPeriod}
          segments={[{ key: 'current', label: 'This month' }, { key: 'all', label: 'All time' }]} />
      </div>
      {!board.data ? (
        <LoadState loading={board.isLoading} error={board.isError} onRetry={() => board.refetch()} what="the leaderboard" />
      ) : (
        <div aria-busy={board.isPlaceholderData || undefined}>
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

  return (
    <>
      {nobody ? (
        <div style={{ ...card, padding: 20, fontSize: 15, color: RC.muted, ...sectionGap }}>
          {current ? 'No points granted yet this month.' : 'No points granted yet.'}
        </div>
      ) : (
        <section aria-labelledby="lb-top" style={sectionGap}>
          <SectionLabel id="lb-top">Top 4</SectionLabel>
          <div style={{ ...card, overflow: 'hidden' }}>
            <Podium rows={podium} isOwner={isOwner} shared={shared} current={current} isMobile={isMobile} />
            {rest.length > 0 && (
              <ul style={{ listStyle: 'none', margin: 0, padding: '0 16px' }}>
                {rest.map(r => (
                  // The owner's own row: a tint across the card (BR-PTS-44); a viewer sees no "You". The divider sits
                  // inside the row, so it stays inset like the others.
                  <li key={r.teacherId} style={r.isMe && isOwner ? { margin: '0 -16px', padding: '0 16px', background: RC.accentSoft } : undefined}>
                    <Row r={r} you={r.isMe && isOwner} shared={shared(r.rank)} current={current} divider />
                  </li>
                ))}
              </ul>
            )}
            {/* The owner in 2nd–4th: what it takes to climb, at the foot of the Top 4 (user, 2026-12-28). */}
            {isOwner && data.toNext && data.rows.some(r => r.isMe) && <MoveUp toNext={data.toNext} inset />}
          </div>
        </section>
      )}

      <Place data={data} isOwner={isOwner} name={name} current={current} nobody={nobody} />

      {/* This month only: All time has nothing to climb from, so the section isn't there at all (not "nobody rose"). */}
      {current && !nobody && data.climbers.length > 0 && (
        <section aria-labelledby="lb-climb" style={sectionGap}>
          <SectionLabel id="lb-climb">Biggest climber</SectionLabel>
          <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
            {data.climbers.map((c, i) => (
              <li key={c.teacherId} style={{
                display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0',
                borderTop: i === 0 ? 'none' : `1px solid ${RC.hairline}`,
              }}>
                <StaffAvatar teacherId={c.teacherId} name={c.displayName} color={c.color} photo={c.photo} size={32} />
                <span style={{ flex: 1, minWidth: 0 }}><Names display={c.displayName} real={c.realName} you={isOwner && c.teacherId === id} /></span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: RC.green, whiteSpace: 'nowrap' }}>
                  <FontAwesomeIcon icon={faArrowUp} style={{ fontSize: 11 }} /> Up {c.movement} {c.movement === 1 ? 'place' : 'places'}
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
function Podium({ rows, isOwner, shared, current, isMobile }: {
  rows: BoardRow[]; isOwner: boolean; shared: (rank: number) => boolean; current: boolean; isMobile: boolean;
}) {
  const SLOT = [2, 1, 3]; // grid column for the 1st, 2nd and 3rd row
  return (
    <ol style={{
      listStyle: 'none', margin: 0, display: 'grid', alignItems: 'start',
      ...(isMobile
        ? { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, padding: '20px 12px 16px' }
        : { gridTemplateColumns: 'repeat(3, minmax(0, 160px))', justifyContent: 'center', gap: 16, padding: '24px 16px 16px' }),
    }}>
      {rows.map((r, i) => {
        const you = r.isMe && isOwner;
        const bg = you ? RC.accentSoft : '#fff';
        const big = r.rank === 1;
        const medal = MEDAL[r.rank];
        return (
          <li key={r.teacherId} style={{
            gridRow: 1, gridColumn: SLOT[i], display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
            padding: '12px 4px', borderRadius: 12, background: bg, minWidth: 0,
          }}>
            <span style={srOnly}>{`${shared(r.rank) ? 'Joint ' : ''}${ordinal(r.rank)}`}</span>
            <span aria-hidden style={{ position: 'relative', marginTop: big ? 18 : 34, marginBottom: 14 + 8 }}>
              {big && (
                <FontAwesomeIcon icon={faCrown} style={{
                  position: 'absolute', left: '50%', top: -22, transform: 'translateX(-50%)', fontSize: 20, color: CROWN,
                }} />
              )}
              <StaffAvatar teacherId={r.teacherId} name={r.displayName} color={r.color} photo={r.photo} size={big ? 64 : 48} initialLift={medal ? 8 : undefined}
                ring={medal ? `0 0 0 2px ${bg}, 0 0 0 4px ${medal.border}` : undefined} />
              {medal && (
                <span style={{
                  position: 'absolute', left: '50%', bottom: -14, transform: 'translateX(-50%)',
                  width: 28, height: 28, boxSizing: 'border-box', borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: medal.bg, border: `1px solid ${medal.border}`, boxShadow: `0 0 0 2px ${bg}`,
                  color: medal.text, fontSize: 13, fontWeight: 800,
                }}>{r.rank}</span>
              )}
            </span>
            <Names display={r.displayName} real={r.realName} tinted={you} podium />
            {you && <span style={{ marginTop: 2, fontSize: 13, fontWeight: 700, color: RC.accent }}>You</span>}
            <span style={{ marginTop: 4, fontSize: 15, fontWeight: 800, color: RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {fmtPts(r.pts)} pts
            </span>
            {current && <Movement r={r} tinted={you} centred />}
          </li>
        );
      })}
    </ol>
  );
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
    <section aria-label="Team total" style={{ ...card, padding: 20, ...sectionGap }}>
      <div style={{ fontSize: 28, fontWeight: 800, color: RC.text, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
        {fmtPts(data.team.totalPts)} pts
      </div>
      <p style={{ margin: '4px 0 0', fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>{sub}</p>
    </section>
  );
}

/** "12 more pts to move up to 3rd" — "1 more pt" for one (user, 2026-12-28). Under the owner's place, and at the foot of the
 *  Top 4 when they're 2nd–4th (BR-PTS-280). */
function MoveUp({ toNext, inset }: { toNext: { pts: number; rank: number }; inset?: boolean }) {
  return (
    <div style={{ borderTop: `1px solid ${RC.hairline}`, padding: inset ? '12px 16px' : '12px 0', fontSize: 13, color: RC.muted }}>
      <strong style={{ color: '#6d28d9', fontWeight: 800 }}>{fmtPts(toNext.pts)} more {toNext.pts === 1 ? 'pt' : 'pts'}</strong> to move up to {ordinal(toNext.rank)}
    </div>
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
        <strong style={{ color: RC.strong }}>{isOwner ? 'You’re not on the Leaderboard.' : `${who} ${name ? 'isn’t' : 'aren’t'} on the Leaderboard.`}</strong>
        {' '}HR chooses who’s on it.{isOwner && ' Your points and rewards work as usual.'}
      </Info>
    );
  } else if (nobody || (isOwner && !data.me)) {
    return null; // nobody has points (the card above says so), or the owner is already in the top 4
  } else if (!row || row.rank === 0) {
    const none = current ? 'no points yet this month' : 'no points yet';
    body = <span style={{ fontSize: 15, color: RC.muted }}>{isOwner ? `${none[0].toUpperCase()}${none.slice(1)}.` : `${who} ${name ? 'has' : 'have'} ${none}.`}</span>;
  } else {
    body = (
      <>
        <Row r={row} you={isOwner} tinted={false} shared={false} current={current} />
        {data.toNext && <MoveUp toNext={data.toNext} />}
      </>
    );
  }
  return (
    <section aria-labelledby="lb-place" style={sectionGap}>
      <SectionLabel id="lb-place">
        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      </SectionLabel>
      <div style={{ ...card, padding: row && row.rank > 0 && data.onBoard ? '0 16px' : 20 }}>{body}</div>
    </section>
  );
}

/** `tinted`: on the owner's violet row in the top 4, where secondary text needs the darker grey. */
function Row({ r, you, tinted = you, shared, current, divider = false }: {
  r: BoardRow; you: boolean; tinted?: boolean; shared: boolean; current: boolean; divider?: boolean;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', ...(divider ? { borderTop: `1px solid ${RC.hairline}` } : {}) }}>
      <Rank rank={r.rank} shared={shared} />
      <StaffAvatar teacherId={r.teacherId} name={r.displayName} color={r.color} photo={r.photo} size={32} />
      <span style={{ flex: 1, minWidth: 0 }}>
        {/* A rise or drop sits beside the name (user's mock-up, 2026-12-27); "New this month" is too long for that, so it
            keeps its own line under the name. */}
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ minWidth: 0 }}><Names display={r.displayName} real={r.realName} tinted={tinted} you={you} /></span>
          {current && !r.isNew && <span style={{ flexShrink: 0 }}><Movement r={r} tinted={tinted} inline /></span>}
        </span>
        {current && r.isNew && <Movement r={r} tinted={tinted} />}
      </span>
      <span style={{ fontSize: 15, fontWeight: 800, color: RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {fmtPts(r.pts)} pts
      </span>
    </div>
  );
}

/**
 * The name they set on My Profile, and their real name smaller below it — just the one when they're the same
 * (BR-PTS-49). On the podium the display name may take two lines; elsewhere each is one line with "…".
 */
function Names({ display, real, tinted = false, you = false, podium = false }: {
  display: string; real: string; tinted?: boolean; you?: boolean; podium?: boolean;
}) {
  const same = display.trim().toLowerCase() === real.trim().toLowerCase();
  const oneLine: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
  const main: CSSProperties = podium
    ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }
    : { ...oneLine, flex: '0 1 auto' }; // takes only its width, so "You" sits right after it
  return (
    <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, maxWidth: '100%' }}>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0, justifyContent: podium ? 'center' : undefined }}>
        <span style={{ ...main, fontSize: 15, fontWeight: 700, color: RC.text, lineHeight: 1.3 }}>{display}</span>
        {you && <span style={{ fontSize: 13, fontWeight: 700, color: RC.accent }}>You</span>}
      </span>
      {!same && (
        <span style={{ ...oneLine, marginTop: 2, fontSize: 13, fontWeight: 600, color: tinted ? MUTED_ON_TINT : RC.muted }}>{real}</span>
      )}
    </span>
  );
}

function Rank({ rank, shared }: { rank: number; shared: boolean }) {
  const medal = MEDAL[rank];
  const spoken = `${shared ? 'Joint ' : ''}${ordinal(rank)}`;
  return (
    <span style={{ width: 28, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
      <span aria-hidden style={medal ? {
        width: 28, height: 28, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: medal.bg, border: `1px solid ${medal.border}`, color: medal.text, fontSize: 13, fontWeight: 800,
      } : { fontSize: 15, fontWeight: 700, color: RC.sub, fontVariantNumeric: 'tabular-nums' }}>
        {rank}
      </span>
      <span style={srOnly}>{spoken}</span>
    </span>
  );
}

/** This month only: a rise, "New", or the person's own drop — the server sends no one else's drop (BR-PTS-45). */
function Movement({ r, tinted = false, centred = false, inline = false }: { r: BoardRow; tinted?: boolean; centred?: boolean; inline?: boolean }) {
  const muted = tinted ? MUTED_ON_TINT : RC.muted;
  const line = { display: 'flex', alignItems: 'center', justifyContent: centred ? 'center' : undefined, flexWrap: 'wrap', gap: 6, marginTop: inline ? 0 : 2, fontSize: 13, fontWeight: 700 } as const;
  if (r.isNew) return <span style={{ ...line, color: muted }}>New this month</span>;
  if (r.movement === null) return null;
  const up = r.movement > 0;
  const n = Math.abs(r.movement);
  return (
    <span style={{ ...line, color: up ? RC.green : muted }}>
      {/* "↑ 4" (user's mock-up, 2026-12-27); a screen reader hears "Up 4 places since the month before". */}
      <FontAwesomeIcon icon={up ? faArrowUp : faArrowDown} style={{ fontSize: 11 }} aria-hidden /><span style={srOnly}>{up ? 'Up' : 'Down'} </span>{n}
      <span style={srOnly}>{n === 1 ? ' place' : ' places'} since the month before</span>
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
