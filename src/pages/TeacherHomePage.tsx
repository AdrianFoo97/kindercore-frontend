import { useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faChevronRight, faStar, faBullseye, faArrowTrendUp,
  faHandHoldingDollar, faTrophy,
} from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { fetchTeachers } from '../api/planner.js';
import { fetchTeacherCareer, MissionWithProgress } from '../api/career-missions.js';
import { TEACHER_TOPBAR_SPACE } from '../components/common/TeacherTopBar.js';
import { MilestoneTrack, remainingLabel, type MonthDotState } from '../components/common/MilestoneTrack.js';
import { useAnnualBonusSummary } from '../hooks/useAnnualBonusSummary.js';
import { useTeamPoolSummary } from '../hooks/useTeamPoolSummary.js';
import { MyOnboardingCard } from './teacherHome/MyOnboardingCard.js';
import { MyAppraisalTasksCard } from './teacherHome/MyAppraisalTasksCard.js';
import { SchoolNewsCard } from './teacherHome/SchoolNewsCard.js';
import { NextUpCard } from './teacherHome/NextUpCard.js';
import { ComingUpCard } from './teacherHome/ComingUpCard.js';
import { QuickActions } from './teacherHome/QuickActions.js';
import { SHOW_TEACHER_POOLS } from '../config/releaseFlags.js';
import CurrentFocus from './teacherHome/CurrentFocus.js';
import { focusMissions } from '../utils/focusMissions.js';
import MissionDetailPopup from './career/MissionDetailPopup.js';
import { useMissionTargets } from '../hooks/useMissionTargets.js';
import IdentityHero from './teacherHome/IdentityHero.js';
import StrengthsRow from './teacherHome/StrengthsRow.js';
import { fetchStrengths, strengthsKey } from '../api/strengths.js';
import { fetchTeacherAppraisals } from '../api/teacher-appraisals.js';
import { latestScore } from './appraisals/scoreBands.js';
import { useIsHighPerformer } from './teacherHome/useHighPerformer.js';
import { useSignedInUser } from '../utils/signedInUser.js';
import { teacherPageBg } from '../components/common/teacherPageBg.js';
import { staffAvatarColor } from '../utils/avatarColor.js';
import { poolTrackLabel } from './profitSharing/publishState.js';

// ─────────────────────────────────────────────────────────────────────────────
// Teacher Home — a warm, motivating landing. Answers three things at a
// glance: what's my growth status, what should I focus on today, where
// do I go next. Real data only (career query — same source as My
// Career); never fabricated, never discouraging. Light gamification
// (missions / next role / progress) kept calm and professional.
// ─────────────────────────────────────────────────────────────────────────────

const FONT =
  '"Segoe UI", Roboto, Arial, sans-serif';

const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eceef2',
  text: '#475569',
  textStrong: '#334155',
  muted: '#64748b',
  mutedSoft: '#64748b',
  slateSoft: '#f1f5f9',
  track: '#ede9fe',
  pAccent: '#7c3aed',
  pSoft: '#f5f3ff',
  pBorder: '#ddd6fe',
  pDeep: '#5b21b6',
};


// Level stars — visualises the teacher's current LEVEL within their
// position (0..maxLevel), not the position's titleWeight. Stars actually
// move as the teacher levels up, which is the real gamified moment.
// Total = position.maxLevel (capped visually at 10 to keep the row
// from wrapping); filled = current level, clamped to total.
function levelStars(
  level: number | null | undefined,
  maxLevel: number | undefined,
): { filled: number; total: number } {
  const total = maxLevel && maxLevel > 0 ? Math.min(10, maxLevel) : 5;
  const filled = Math.max(0, Math.min(total, level ?? 0));
  return { filled, total };
}

// Team-pool headline for the "Team this month" card on Home. Icon tile
// stays the left anchor now — the RM figure moved to a small secondary
// badge so the milestone track (not the dollar amount) is the first
// thing a teacher's eye lands on.
function pickTeamHeadline(hits: number, elapsed: number, pooled: number): {
  icon: IconDefinition; color: string;
  amount: string | null;          // small secondary badge; null → nothing pooled yet
  headline: string; subline: string;
} {
  const VIOLET = '#7c3aed';
  const GREEN  = '#16a34a';
  const rm = (n: number) =>
    `RM ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(n))}`;

  if (elapsed === 0) {
    return {
      icon: faHandHoldingDollar, color: VIOLET, amount: null,
      headline: 'Quarter just started',
      subline: 'First month coming up',
    };
  }
  if (pooled <= 0) {
    return {
      icon: faHandHoldingDollar, color: VIOLET, amount: null,
      headline: 'Aiming for the first hit',
      subline: `${elapsed} of 3 elapsed · pool unlocks at first hit`,
    };
  }
  const onStreak = hits === elapsed;
  return {
    icon: onStreak ? faArrowTrendUp : faHandHoldingDollar,
    color: onStreak ? GREEN : VIOLET,
    amount: rm(pooled),
    headline: onStreak ? 'On a streak!' : 'Building up',
    subline: `${hits} of 3 months hit`,
  };
}


export default function TeacherHomePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();

  const { data: teachers = [] } = useQuery({
    queryKey: ['planner-teachers'],
    queryFn: fetchTeachers,
  });
  const teacher = (teachers as { id: string; name: string; color?: string }[]).find(t => t.id === id);

  const { data: career } = useQuery({
    queryKey: ['teacher-career', id],
    queryFn: () => fetchTeacherCareer(id!),
    enabled: !!id,
  });
  // My strengths' row under the identity card shows only once they have a top value; none yet, loading or a failure → no row.
  const { data: strengths } = useQuery({ queryKey: strengthsKey(id!), queryFn: () => fetchStrengths(id!), enabled: !!id });
  const topStrength = strengths?.top ?? null;
  // Current Focus opens a quest's details right here, over a blurred Home — no tab switch.
  const [openMissionId, setOpenMissionId] = useState<string | null>(null);
  const openMission = career?.missions.find(m => m.id === openMissionId) ?? null;
  const { isTargeted, toggle: toggleTarget, canPinMore } = useMissionTargets(id);

  const firstName = (teacher?.name ?? career?.teacher?.name ?? '').trim().split(/\s+/)[0];
  const currentRole = career?.currentPosition?.name ?? null;
  const badgeUrl = career?.currentPosition?.badgeUrl ?? null;
  // Their latest appraisal — a High Performer score (the Pay page's rule) turns the Home ring gold.
  const { data: appraisalHistory } = useQuery({ queryKey: ['teacher-appraisals', id], queryFn: () => fetchTeacherAppraisals(id!), enabled: !!id });
  const latestAppraisal = latestScore(appraisalHistory?.items ?? []);
  const isHighPerformer = useIsHighPerformer();
  // On their own Home, the name they chose on My Profile (if any).
  const signedIn = useSignedInUser();
  const nextRole = career?.nextPosition?.name ?? null;
  const isFinalStage = career?.readiness?.isFinalStage ?? false;
  const mDone = career?.readiness?.missions?.completed ?? 0;
  const mTotal = career?.readiness?.missions?.total ?? 0;
  // The teacher's pinned quests (isTargeted on their progress rows), unfinished, up to three —
  // the same list as Career's Active Quests, never an auto-picked suggestion.
  const focus = focusMissions(career?.missions ?? []);
  // Distinguishes the two reasons `focus` can be null — genuinely
  // nothing left to do vs. just nothing pinned yet — so the empty state
  // doesn't claim "all caught up" when there's plenty open, just unpicked.
  const hasOpenMissions = (career?.missions ?? []).some(m => m.progress?.status !== 'COMPLETED');
  // Level stars — filled = current level within the position, total =
  // the position's maxLevel. Reaching all-filled is the cue to promote.
  const stars = levelStars(career?.teacher?.level, career?.currentPosition?.maxLevel);

  const pct = mTotal > 0 ? Math.round((mDone / mTotal) * 100) : 0;

  // This quarter's team pool and this year's annual bonus — worked out on the
  // server (only hit / missed / upcoming per month and the team pool — no
  // personal share), shared with the Pay pages so they never disagree.
  // Hidden for now (FB-133): no request while the cards are switched off.
  const teamPool = useTeamPoolSummary(SHOW_TEACHER_POOLS ? id : undefined);
  const teamStats = useMemo(() => {
    if (teamPool.monthlyPools.length === 0) return null;
    // Per-month state, not just totals — the milestone track shows WHICH
    // months hit, so a miss mid-quarter reads honestly.
    const monthStates: MonthDotState[] = teamPool.monthlyPools.map(m => (m.isForecast ? 'pending' : m.hit ? 'hit' : 'missed'));
    return { hits: teamPool.hitsCount, elapsed: teamPool.elapsedCount, pooled: teamPool.poolAmount, monthStates };
  }, [teamPool.monthlyPools, teamPool.hitsCount, teamPool.elapsedCount, teamPool.poolAmount]);
  const annualBonus = useAnnualBonusSummary(SHOW_TEACHER_POOLS ? id : undefined);

  // Personal avatar colour — the same as on the Leaderboard (staffAvatarColor); the neutral default until the teacher
  // has loaded, so it never flashes a different colour first.
  const myAvatarColor = useMemo(() => (id && teacher ? staffAvatarColor(id, teacher.color) : '#94a3b8'), [id, teacher]);

  const pageStyle: React.CSSProperties = {
    // Longhand only — never combine the `padding` shorthand with the
    // `paddingTop` longhand: React can drop the longhand on re-render
    // (when async queries resolve), collapsing the top inset so the
    // greeting slides up under the floating top bar.
    // On desktop this collapses to a flat 28 (no floating bar to clear
    // — the real admin Navbar is already in-flow). On mobile, clears
    // just the back/"⋯" row (TEACHER_TOPBAR_SPACE) rather than the
    // full TEACHER_CONTENT_TOP reservation — the page's own <h1> below
    // is the title now (see titleMovedToPage in TeacherTopBar.tsx), so
    // there's no separate title row to also clear; the old extra 10px
    // breathing room just left a gap between the bar and this title.
    paddingTop: isMobile ? TEACHER_TOPBAR_SPACE : 28,
    paddingRight: isMobile ? 16 : 32,
    paddingBottom: 40,
    paddingLeft: isMobile ? 16 : 32,
    minHeight: '100vh',
    fontFamily: FONT,
    color: C.text,
    // The staff app's violet wash (teacherPageBg — the one copy), reaching behind the identity hero on a phone.
    background: teacherPageBg(isMobile, 'hero'),
  };

  const goMissionBoard = () => navigate(`/teachers/${id}/career/missions`);
  // Current Focus card — Mission Board reads this same `focus` param
  // back and opens straight into that mission's own detail popup, not
  // just the Career hub the teacher would then have to hunt through
  // again. With nothing pinned, goes straight to the board to pick
  // one (same destination Career's own "Browse missions" CTA uses) —
  // there's nothing to jump into a detail popup for yet.
  const goFocusMission = (missionId: string | null) => {
    if (missionId) setOpenMissionId(missionId);
    else goMissionBoard();
  };

  const sectionLabel: React.CSSProperties = {
    fontSize: 11, fontWeight: 800, color: C.muted,
    textTransform: 'uppercase', letterSpacing: '0.09em', margin: '0 2px 8px',
  };

  return (
    <div style={pageStyle} data-own-wash>
      {/* 640 was really only ever a "don't stretch too wide" safety cap
          for a mobile-first page — real phone viewports never come
          close to it, so it went untested at any width that actually
          hits it until this page got a direct desktop entry point (the
          Navbar's own "My Profile" link). A bit wider there so the
          cards don't read as a narrow column stranded on an otherwise
          empty page. */}
      <div style={{ maxWidth: isMobile ? 640 : 760, margin: '0 auto' }}>

        {/* Page title — lives here as plain content (same left margin
            as every card below it), not in the shared floating bar.
            TeacherTopBar suppresses its own at-rest title for this
            route to match; it still shows a small centered version
            once scrolled (see TeacherTopBar.tsx's titleMovedToPage). */}
        {isMobile && (
          <h1 style={{
            margin: '0 0 16px', paddingLeft: 4, fontSize: 30, fontWeight: 800,
            color: C.textStrong, letterSpacing: '-0.02em',
          }}>
            Home
          </h1>
        )}

        {/* ── Identity hero ────────────────────────────────────── */}
        {/* Them first: photo in a progress ring toward the next rank, their rank badge worn like a medal. */}
        <IdentityHero
          name={isOwnHome(id) && signedIn?.displayName ? signedIn.displayName : firstName} ownPhoto={isOwnHome(id)} avatarColor={myAvatarColor} role={currentRole} stars={stars.filled} badgeUrl={badgeUrl}
          progress={mTotal > 0 ? {
            pct,
            label: isFinalStage ? 'Top role reached' : mDone >= mTotal ? 'Ready for what’s next' : `${pct}% to ${nextRole ?? 'your next role'}`,
          } : null}
          topPerformer={latestAppraisal != null && isHighPerformer(latestAppraisal)}
          to={id ? `/teachers/${id}/my-career` : undefined}
          footer={id && topStrength ? <StrengthsRow teacherId={id} top={topStrength} /> : undefined} />

        {/* Order (user, 2026-12-15): the shortcut tiles first, Next up straight under them so both are on a phone's first
            screen, then to-dos, news and events — every card hides when it has nothing. */}

        {/* Shortcuts: the school's daily work, then their own pay and growth */}
        {id && <QuickActions teacherId={id} group="operations" sectionLabelStyle={sectionLabel} />}
        {id && <QuickActions teacherId={id} group="hr" sectionLabelStyle={sectionLabel} />}

        {/* What's on now / next, from the published timetable — the card used every hour of a school day */}
        {id && <NextUpCard teacherId={id} sectionLabelStyle={sectionLabel} />}

        {/* To-dos: appraisals waiting for them (score, sign off, read), then onboarding (new joiners only) */}
        {id && <MyAppraisalTasksCard teacherId={id} sectionLabelStyle={sectionLabel} />}
        {id && <MyOnboardingCard teacherId={id} sectionLabelStyle={sectionLabel} />}

        {/* A new child joining — for everyone to celebrate */}
        <SchoolNewsCard sectionLabelStyle={sectionLabel} noticesHref={id ? `/teachers/${id}/notices` : undefined} />

        {/* School events coming up, with a countdown in days */}
        {id && <ComingUpCard teacherId={id} sectionLabelStyle={sectionLabel} />}

        {/* ── Current focus ────────────────────────────────────── */}
        {/* The next role is said once, here — not under every mission. */}
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
          <h2 style={sectionLabel}>Current focus</h2>
          {nextRole && <span style={{ margin: '0 2px 8px', fontSize: 12, fontWeight: 600, color: C.muted }}>For {nextRole}</span>}
        </div>
        {/* Every pinned quest (up to three) — see utils/focusMissions.ts. */}
        <div style={{ marginBottom: 24 }}>
          <CurrentFocus missions={focus} hasOpenMissions={hasOpenMissions} palette={C} onOpen={goFocusMission} />
          {openMission && (
            <MissionDetailPopup
              mission={openMission}
              onClose={() => setOpenMissionId(null)}
              isTargeted={isTargeted(openMission.id)}
              onToggleTarget={() => toggleTarget(openMission.id)}
              canPinMore={canPinMore}
            />
          )}
        </div>

        {/* ── Team this month (team pool preview) ──────────────── */}
        {/* Collective lane — sits next to the personal "This month"
            card so Home shows both motivational engines daily. Adaptive
            headline tells the team's story without exposing raw
            finances. Tap → the full Team Pool page. */}
        {/* Pool previews are held back for a future release (config/releaseFlags.ts). */}
        {SHOW_TEACHER_POOLS && teamStats && (() => {
          const h = pickTeamHeadline(teamStats.hits, teamStats.elapsed, teamStats.pooled);
          const remaining = 3 - teamStats.elapsed;
          return (
            <>
              <h2 style={sectionLabel}>Profit Sharing Pool</h2>
              <Link
                to={`/teachers/${id}/my-compensation/pools`}
                style={{
                  display: 'flex', flexDirection: 'column', gap: 12, width: '100%',
                  textDecoration: 'none', color: 'inherit',
                  marginBottom: 24,
                  background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 16,
                  padding: '16px 16px',
                  WebkitTapHighlightColor: 'transparent',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{
                    width: 42, height: 42, borderRadius: 13, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: `${h.color}1f`, color: h.color, fontSize: 17,
                  }}>
                    <FontAwesomeIcon icon={h.icon} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      fontSize: 14, fontWeight: 800, color: C.textStrong, letterSpacing: '-0.01em',
                    }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {h.headline}
                      </span>
                      {/* No RM figure here at all now — Home leads
                          entirely with the milestone track (the thing a
                          teacher can actually act on today); the real
                          number is one tap away on the full pool page,
                          same honest data, just not the first thing seen. */}
                      <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 700, color: C.mutedSoft }}>
                        See target ›
                      </span>
                    </div>
                  </div>
                  <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 13, color: C.mutedSoft, flexShrink: 0 }} />
                </div>
                <MilestoneTrack states={teamStats.monthStates} color={h.color} label={poolTrackLabel(teamPool.monthlyPools, teamPool.year, new Date())} />
                <div style={{
                  fontSize: 11.5, fontWeight: 600, color: C.mutedSoft,
                  fontVariantNumeric: 'tabular-nums',
                }}>
                  {remainingLabel(remaining, 'quarter')}
                </div>
              </Link>
            </>
          );
        })()}

        {/* ── Annual Bonus preview ──────────────────────────────── */}
        {/* Same card language as Profit Sharing Pool above — the two
            live pool previews sit together so Home shows every honest-
            money lever, not just the quarterly one. Sourced from the
            shared hook (not an inline recompute) so it can never
            disagree with the Pay Breakdown preview or the full page. */}
        {SHOW_TEACHER_POOLS && !annualBonus.isLoading && (() => {
          const onStreak = annualBonus.hitsCount === annualBonus.elapsedCount && annualBonus.hitsCount > 0;
          const abColor = onStreak ? '#16a34a' : '#7c3aed';
          const abStates: MonthDotState[] = annualBonus.monthlyPools.map(m =>
            m.isForecast ? 'pending' : m.hit ? 'hit' : 'missed');
          const remaining = 12 - annualBonus.elapsedCount;
          return (
            <>
              <h2 style={sectionLabel}>Annual Bonus Pool</h2>
              <Link
                to={`/teachers/${id}/my-compensation/annual-bonus`}
                style={{
                  display: 'flex', flexDirection: 'column', gap: 12, width: '100%',
                  textDecoration: 'none', color: 'inherit',
                  marginBottom: 24,
                  background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 16,
                  padding: '16px 16px',
                  WebkitTapHighlightColor: 'transparent',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{
                    width: 42, height: 42, borderRadius: 13, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: `${abColor}1f`, color: abColor, fontSize: 17,
                  }}>
                    <FontAwesomeIcon icon={faTrophy} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      fontSize: 14, fontWeight: 800, color: C.textStrong, letterSpacing: '-0.01em',
                    }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {onStreak ? 'On a streak!' : 'Building up'}
                      </span>
                      <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 700, color: C.mutedSoft }}>
                        See target ›
                      </span>
                    </div>
                  </div>
                  <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 13, color: C.mutedSoft, flexShrink: 0 }} />
                </div>
                <MilestoneTrack states={abStates} color={abColor} label={poolTrackLabel(annualBonus.monthlyPools, annualBonus.year, new Date())} />
                <div style={{
                  fontSize: 11.5, fontWeight: 600, color: C.mutedSoft,
                  fontVariantNumeric: 'tabular-nums',
                }}>
                  {remainingLabel(remaining, 'year')}
                </div>
              </Link>
            </>
          );
        })()}


      </div>
    </div>
  );
}

/** Whether this Home is the signed-in person's own (their teacher record) — only then is it their photo. */
function isOwnHome(teacherId: string | undefined): boolean {
  try {
    const u = JSON.parse(localStorage.getItem('user') ?? 'null') as { teacherId?: string | null } | null;
    return !!teacherId && u?.teacherId === teacherId;
  } catch {
    return false;
  }
}
