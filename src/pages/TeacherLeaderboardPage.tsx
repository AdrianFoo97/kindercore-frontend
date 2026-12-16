import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { fetchStandings, fetchTeacherPoints, type BoardRow, type Standings } from '../api/points.js';
import { CALM } from '../api/refresh.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import SegmentedControl from '../components/common/SegmentedControl.js';
import { scrollParent } from '../utils/scrollParent.js';
import {
  RC, RewardsFrame, SectionLabel, LoadState, ViewOnlyBand, card, sectionGap, fmtPts, useRewardsViewer,
} from './rewards/rewardsUi.js';

// The Leaderboard (FB-102; points-rewards.md §6.5; UI-CONVENTIONS §5): this or last Malaysian month's top 5 by points
// granted, the person's own place, the biggest climbers and the team total. It never shames: the server sends only the
// top 5 with points, rises, and the person's own row (BR-PTS-42 to 47). Points only — no money (BR-PTS-21).

type Period = 'current' | 'previous';

const WHO_IS_ON = 'Staff in the first three steps of each career path. Management isn’t included.';

/** Medal discs for ranks 1–3: the number always shows, so the rank is never colour alone. */
const MEDAL: Record<number, { bg: string; border: string; text: string }> = {
  1: { bg: '#fef3c7', border: '#fcd34d', text: '#92400e' },
  2: { bg: '#f1f5f9', border: '#cbd5e1', text: '#334155' },
  3: { bg: '#ffedd5', border: '#fdba74', text: '#9a3412' },
};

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
  const [period, setPeriod] = useState<Period>('current');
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
  // Switching month keeps the last one on screen until the new one arrives — no spinner flash.
  const board = useQuery({
    queryKey: ['points-standings', id, period], queryFn: () => fetchStandings(id, period), enabled: !!id,
    placeholderData: keepPreviousData, ...CALM,
  });
  // Only for a viewer: whose board this is.
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const name = points.data?.name ?? null;

  return (
    <RewardsFrame title="Leaderboard">
      {!isOwner && (
        <ViewOnlyBand name={name} preview={preview}
          text={`${preview ? 'Preview of' : 'Viewing'} the Leaderboard as ${name ? `${name} sees` : 'they see'} it.`} />
      )}
      <div ref={top} style={{ ...sectionGap, ...(isMobile ? {} : { width: 280 }) }}>
        <SegmentedControl<Period> ariaLabel="Month" accent={RC.accent} value={period} onChange={setPeriod}
          segments={[{ key: 'current', label: 'This month' }, { key: 'previous', label: 'Last month' }]} />
      </div>
      {!board.data ? (
        <LoadState loading={board.isLoading} error={board.isError} onRetry={() => board.refetch()} what="the leaderboard" />
      ) : (
        <Board data={board.data} isOwner={isOwner} name={name} />
      )}
    </RewardsFrame>
  );
}

function Board({ data, isOwner, name }: { data: Standings; isOwner: boolean; name: string | null }) {
  const month = monthName(data.period.start);
  const current = data.period.kind === 'current';
  const shared = (rank: number) => data.rows.filter(r => r.rank === rank).length > 1;
  const nobody = data.rows.length === 0;

  return (
    <>
      {nobody ? (
        <div style={{ ...card, padding: 20, fontSize: 15, color: RC.muted, ...sectionGap }}>
          {current ? 'No points granted yet this month.' : `No points were granted in ${month}.`}
        </div>
      ) : (
        <>
          <TeamCard data={data} month={month} />
          <section aria-labelledby="lb-top" style={sectionGap}>
            <SectionLabel id="lb-top">Top 5</SectionLabel>
            <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
              {data.rows.map((r, i) => (
                <li key={r.teacherId} style={{
                  borderTop: i === 0 ? 'none' : `1px solid ${RC.hairline}`,
                  // The owner's own row: a tint across the card (BR-PTS-44); a viewer sees no "You".
                  ...(r.isMe && isOwner ? { margin: '0 -16px', padding: '0 16px', background: RC.accentSoft } : {}),
                }}>
                  <Row r={r} you={r.isMe && isOwner} shared={shared(r.rank)} month={month} current={current} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <Place data={data} isOwner={isOwner} name={name} month={month} current={current} nobody={nobody} />

      {!nobody && data.climbers.length > 0 && (
        <section aria-labelledby="lb-climb" style={sectionGap}>
          <SectionLabel id="lb-climb">Biggest climbers</SectionLabel>
          <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
            {data.climbers.map((c, i) => (
              <li key={c.teacherId} style={{
                display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0',
                borderTop: i === 0 ? 'none' : `1px solid ${RC.hairline}`,
              }}>
                <Avatar name={c.displayName} color={c.color} />
                <span style={nameStyle}>{c.displayName}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: RC.green, whiteSpace: 'nowrap' }}>
                  <FontAwesomeIcon icon={faArrowUp} style={{ fontSize: 11 }} /> Up {c.movement} {c.movement === 1 ? 'place' : 'places'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Who's on it — unless the place card above already says it (the viewer or owner isn't on the board). */}
      {data.onBoard && <Info>{WHO_IS_ON}</Info>}
    </>
  );
}

function TeamCard({ data, month }: { data: Standings; month: string }) {
  const before = monthBeforeName(data.period.start);
  const diff = data.team.vsPrevious;
  const vs = diff > 0 ? `${fmtPts(diff)} more than ${before}` : diff < 0 ? `${fmtPts(-diff)} fewer than ${before}` : `Same as ${before}`;
  return (
    <section aria-label="Team total" style={{ ...card, padding: 20, ...sectionGap }}>
      <div style={{ fontSize: 28, fontWeight: 800, color: RC.text, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
        {fmtPts(data.team.totalPts)} pts
      </div>
      <p style={{ margin: '4px 0 0', fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
        earned by the team in {month} · {vs}
      </p>
    </section>
  );
}

/** The person's own place: the owner's only when it isn't in the top 5; a viewer's always (BR-PTS-44, 47). */
function Place({ data, isOwner, name, month, current, nobody }: {
  data: Standings; isOwner: boolean; name: string | null; month: string; current: boolean; nobody: boolean;
}) {
  const row = data.me ?? data.rows.find(r => r.isMe) ?? null;
  const who = name ?? 'They';
  const label = isOwner ? 'Your place' : name ? `${name}’s place` : 'Their place';

  let body: ReactNode;
  if (!data.onBoard) {
    body = (
      <Info>
        <strong style={{ color: RC.strong }}>{isOwner ? 'You’re not on the Leaderboard.' : `${who} ${name ? 'isn’t' : 'aren’t'} on the Leaderboard.`}</strong>
        {' '}It’s for staff in the first three steps of each career path. Management isn’t included.
      </Info>
    );
  } else if (nobody || (isOwner && !data.me)) {
    return null; // nobody has points (the card above says so), or the owner is already in the top 5
  } else if (!row || row.rank === 0) {
    const none = current ? 'no points yet this month' : `no points in ${month}`;
    body = <span style={{ fontSize: 15, color: RC.muted }}>{isOwner ? `${none[0].toUpperCase()}${none.slice(1)}.` : `${who} ${name ? 'has' : 'have'} ${none}.`}</span>;
  } else {
    body = <Row r={row} you={isOwner} shared={false} month={month} current={current} />;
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

function Row({ r, you, shared, month, current }: { r: BoardRow; you: boolean; shared: boolean; month: string; current: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0' }}>
      <Rank rank={r.rank} shared={shared} />
      <Avatar name={r.displayName} color={r.color} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
          {/* The name takes only its width, so "You" sits right after it, not against the points. */}
          <span style={{ ...nameStyle, flex: '0 1 auto' }}>{r.displayName}</span>
          {you && <span style={{ fontSize: 13, fontWeight: 700, color: RC.accent }}>You</span>}
        </span>
        <Movement r={r} month={month} current={current} />
      </span>
      <span style={{ fontSize: 15, fontWeight: 800, color: RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {fmtPts(r.pts)} pts
      </span>
    </div>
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

/** A rise, "New", or the person's own drop — the server sends no one else's drop (BR-PTS-45). Nothing = no line. */
function Movement({ r, month, current }: { r: BoardRow; month: string; current: boolean }) {
  const line = { display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, fontSize: 13 } as const;
  if (r.isNew) return <span style={{ ...line, color: RC.muted }}>{current ? 'New this month' : `New in ${month}`}</span>;
  if (r.movement === null) return null;
  const up = r.movement > 0;
  const n = Math.abs(r.movement);
  return (
    <span style={{ ...line, color: up ? RC.green : RC.muted }}>
      <FontAwesomeIcon icon={up ? faArrowUp : faArrowDown} style={{ fontSize: 11 }} /> {up ? 'Up' : 'Down'} {n}
      <span style={srOnly}>{n === 1 ? ' place' : ' places'} since the month before</span>
    </span>
  );
}

function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <span aria-hidden style={{
      width: 32, height: 32, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: color, color: '#fff', fontSize: 13, fontWeight: 800,
    }}>
      {name.trim().charAt(0).toUpperCase()}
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

const nameStyle = {
  flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: RC.text,
  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
} as const;

const srOnly = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0,0,0,0)', border: 0,
} as const;
