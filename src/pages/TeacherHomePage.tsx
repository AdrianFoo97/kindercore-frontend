import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faChevronRight, faArrowTrendUp,
  faHandHoldingDollar, faTrophy,
} from '@fortawesome/free-solid-svg-icons';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { fetchTeachers } from '../api/planner.js';
import { fetchTeacherCareer } from '../api/career-missions.js';
import { TEACHER_TOPBAR_SPACE } from '../components/common/TeacherTopBar.js';
import { MilestoneTrack, remainingLabel, type MonthDotState } from '../components/common/MilestoneTrack.js';
import { useAnnualBonusSummary } from '../hooks/useAnnualBonusSummary.js';
import { useTeamPoolSummary } from '../hooks/useTeamPoolSummary.js';
import { MyAppraisalTasksCard } from './teacherHome/MyAppraisalTasksCard.js';
import { SchoolNewsCard } from './teacherHome/SchoolNewsCard.js';
import { QuickActions } from './teacherHome/QuickActions.js';
import { SHOW_TEACHER_POOLS } from '../config/releaseFlags.js';
import CurrentFocus, { nextStep } from './teacherHome/CurrentFocus.js';
import { STAFF, STAFF_H1, STAFF_H2 } from '../components/common/staffTheme.js';
import { greetingAt } from './teacherHome/greeting.js';
import IdentityHero from './teacherHome/IdentityHero.js';
import HeroLoading from './teacherHome/HeroLoading.js';
import StrengthsRow from './teacherHome/StrengthsRow.js';
import { fetchStrengths, strengthsKey } from '../api/strengths.js';
import { fetchTeacherAppraisals } from '../api/teacher-appraisals.js';
import { fetchSettings } from '../api/settings.js';
import { latestScore } from './appraisals/scoreBands.js';
import { useIsHighPerformer } from './teacherHome/useHighPerformer.js';
import { useSignedInUser } from '../utils/signedInUser.js';
import { teacherWash } from '../components/common/teacherPageBg.js';
import { staffAvatarColor } from '../utils/avatarColor.js';
import { viewedStaffId } from '../utils/staffAppWindow.js';
import { poolTrackLabel } from './profitSharing/publishState.js';

// ─────────────────────────────────────────────────────────────────────────────
// Teacher Home — a warm, motivating landing. Answers three things at a
// glance: what's my growth status, what should I focus on today, where
// do I go next. Real data only (career query — same source as My
// Career); never fabricated, never discouraging. Light gamification
// (missions / next role / progress) kept calm and professional.
// ─────────────────────────────────────────────────────────────────────────────

const FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eceef2',
  text: STAFF.dusk,
  textStrong: STAFF.plum,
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
  const { isMobile } = useIsMobile();

  const teachersQuery = useQuery({
    queryKey: ['planner-teachers'],
    queryFn: fetchTeachers,
  });
  const teachers = teachersQuery.data ?? [];
  const teacher = (teachers as { id: string; name: string; color?: string }[]).find(t => t.id === id);

  const careerQuery = useQuery({
    queryKey: ['teacher-career', id],
    queryFn: () => fetchTeacherCareer(id!),
    enabled: !!id,
  });
  const career = careerQuery.data;
  // My strengths' row under the identity card shows only once they have a top value; none yet, loading or a failure → no row.
  const { data: strengths } = useQuery({ queryKey: strengthsKey(id!), queryFn: () => fetchStrengths(id!), enabled: !!id });
  const topStrength = strengths?.top ?? null;

  const firstName = (teacher?.name ?? career?.teacher?.name ?? '').trim().split(/\s+/)[0];
  // On their own Home, the name they chose on My Profile (if any).
  const signedIn = useSignedInUser();
  const heroName = isOwnHome(id) && signedIn?.displayName ? signedIn.displayName : firstName;
  // The identity card's own states (no page spinner): a placeholder while their career (or, with no name yet, who they
  // are) is still on its way, so the card doesn't grow when its progress arrives; a Retry line, kept while it tries again, when
  // their career failed with nothing to show.
  const careerLoad = useFailedLoad(careerQuery);
  // Their latest appraisal — a High Performer score (the Pay page's rule) turns the Home ring gold.
  const appraisalQuery = useQuery({ queryKey: ['teacher-appraisals', id], queryFn: () => fetchTeacherAppraisals(id!), enabled: !!id });
  const appraisalHistory = appraisalQuery.data;
  const latestAppraisal = latestScore(appraisalHistory?.items ?? []);
  // The school's score bands (the ['settings'] cache useIsHighPerformer reads) decide where gold starts.
  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  // The card waits until gold is decided too — the appraisal and, when there's a score, the score bands — so it never
  // shows a guess first: a High performer never sees violet, and nobody sees gold judged by the usual 80.
  const goldPending = !!id && (appraisalQuery.isPending || (latestAppraisal != null && settingsQuery.isPending));
  // …but at most 1 s after their career arrives: then the everyday violet card, turning gold if gold comes later.
  // Once their card has shown it stays, whatever a later refresh does (a read that failed goes back to pending when retried).
  const [cardShownFor, setCardShownFor] = useState<string | undefined>();
  const goldWaitOver = useGoldWaitOver(careerQuery.data !== undefined && goldPending, id) || cardShownFor === id;
  const heroLoading = !careerLoad.failed && ((!!id && careerQuery.isPending) || (!heroName && teachersQuery.isPending) || (goldPending && !goldWaitOver));
  useEffect(() => { if (!heroLoading && careerQuery.data !== undefined) setCardShownFor(id); }, [heroLoading, careerQuery.data, id]);
  const currentRole = career?.currentPosition?.name ?? null;
  const badgeUrl = career?.currentPosition?.badgeUrl ?? null;
  const isHighPerformer = useIsHighPerformer();
  // Their photo shows only on their own Home, or in View Staff App on the viewed person's.
  const showsOwn = isOwnHome(id) || viewedStaffId() === id;
  const nextRole = career?.nextPosition?.name ?? null;
  const isFinalStage = career?.readiness?.isFinalStage ?? false;
  const mDone = career?.readiness?.missions?.completed ?? 0;
  const mTotal = career?.readiness?.missions?.total ?? 0;
  // Current focus: the next step toward the next role (its first unfinished required step), linking to My career.
  const step = nextStep(career?.missions ?? [], career?.nextPosition?.positionId);
  // Level stars — filled = current level within the position, total =
  // the position's maxLevel. Reaching all-filled is the cue to promote.
  const stars = levelStars(career?.teacher?.level, career?.currentPosition?.maxLevel);

  // The top role is the goal reached: a full ring and track.
  const pct = isFinalStage ? 100 : mTotal > 0 ? Math.round((mDone / mTotal) * 100) : 0;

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
    // is the title now (TeacherTopBar.tsx draws its title only once collapsed), so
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
    background: teacherWash('hero'),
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
            once scrolled (TeacherTopBar.tsx draws its title only once collapsed).
            At every width, as on My Appraisal and My training (STAFF_H1). */}
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4 }}>
          Home
        </h1>

        {/* One long Home (user's mock-up, 2026-12-24): who they are → what's next today → to-dos → shortcuts → their next
            step → events → news. Every card hides when it has nothing. */}

        {/* ── Identity: photo in a progress ring, rank badge, strengths and progress to the next role ── */}
        {heroLoading ? <HeroLoading /> : <IdentityHero greeting={greetingAt(new Date())} onRetry={careerLoad.failed ? careerLoad.retry : undefined} retrying={careerLoad.retrying}
          name={heroName} ownPhoto={showsOwn} avatarColor={myAvatarColor} role={currentRole} stars={stars.filled} badgeUrl={badgeUrl}
          progress={mTotal > 0 || isFinalStage ? {
            pct,
            label: isFinalStage ? 'Top role reached' : mDone >= mTotal ? 'Ready for what’s next' : `${pct}% of the way to ${nextRole ?? 'your next role'}`,
          } : null}
          // Gold only on the school's own score bands — never guessed from the usual 80 while they're loading or failed.
          topPerformer={latestAppraisal != null && isHighPerformer != null && isHighPerformer(latestAppraisal)}
          footer={id && topStrength ? <StrengthsRow teacherId={id} top={topStrength} /> : undefined} />}

        {/* A new child joining — a slim banner for 3 days, dismissable */}
        {id && <SchoolNewsCard teacherId={id} noticesHref={`/teachers/${id}/notices`} />}

        {/* To-dos: appraisals waiting for them (score, sign off, read), then onboarding (new joiners only) */}
        {id && <MyAppraisalTasksCard teacherId={id} />}

        {/* Shortcuts: the school's daily work, then their own pay and growth */}
        {id && <QuickActions teacherId={id} group="operations" />}
        {id && <QuickActions teacherId={id} group="hr" />}

        {/* The next step toward their next role */}
        <CurrentFocus step={step} />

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
              <h2 style={STAFF_H2}>Profit sharing pool</h2>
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
              <h2 style={STAFF_H2}>Annual bonus pool</h2>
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

/** How long the identity card waits, after their career arrives, for what decides the gold High performer look. */
const GOLD_WAIT_MS = 1000;

/** True once this person's card has waited GOLD_WAIT_MS for gold to be decided; the wait starts when `waiting` turns true,
 *  and starts afresh for another person. */
function useGoldWaitOver(waiting: boolean, id: string | undefined): boolean {
  const [overFor, setOverFor] = useState<string | undefined>();
  useEffect(() => {
    if (!waiting || overFor === id) return;
    const timer = setTimeout(() => setOverFor(id), GOLD_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting, overFor, id]);
  return overFor === id;
}
