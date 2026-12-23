import { useParams, Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faArrowTrendUp } from '@fortawesome/free-solid-svg-icons';
import {
  MonthlySalaryBreakdown,
  useCompensationData,
} from './TeacherCompensationPage.js';
import { useTeamPoolSummary } from '../hooks/useTeamPoolSummary.js';
import { useAnnualBonusSummary } from '../hooks/useAnnualBonusSummary.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { MilestoneTrack, type MonthDotState } from '../components/common/MilestoneTrack.js';
import { SHOW_TEACHER_POOLS_ON_PAY } from '../config/releaseFlags.js';
import type { PoolMonthStatus } from '../api/finance.js';
import { formatMoney } from '../utils/money.js';
import { poolTrackLabel } from './profitSharing/publishState.js';
import { LoadState } from './rewards/rewardsUi.js';

// ─────────────────────────────────────────────────────────────────────────────
// Pay Breakdown — the "anatomy" spoke of the new gamified pay hub
// (cousin of the Career Journey page). Four sections stacked:
//   1. MonthlySalaryBreakdown (full, non-compact table) — what you earn now.
//   2. GrowMyPayLink — a plain nav card into the existing "Ways your
//      earnings can grow" page (MoneyQuests, at /my-compensation/earn-
//      more), not the content inline. Sits right under the pay total so
//      it answers the natural next question ("how could this grow")
//      immediately — but stays a link card, not the content itself: it
//      used to be its own hub-level spoke with an urgent "quest"
//      callout on the Pay hub, pulled from there since growing your pay
//      is occasional, not a daily check (see TeacherPayPage.tsx), and
//      it briefly lived inline here too, which just traded one form of
//      clutter for another.
//   3–4. PoolPreviews — the TEAM Profit Sharing Pool (this quarter) and
//      Annual Bonus Pool (this year) as Finance published them: the RM
//      pool so far and a month track, each card linking to its full
//      page. Never a personal share (it isn't final until payout).
//      Title lives inside each card, same pattern as "Total Monthly Pay"
//      in section 1. The old conditions-list block on Benefits & Perks
//      stays hidden (SHOW_TEACHER_POOLS).
// The HR page and legacy teacher pages are untouched — this only
// consumes their shared data hook.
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
  primary: '#5a67d8',
  primarySoft: '#eef2ff',
  primaryBorder: '#c7d2fe',
  pDeep: '#5b21b6',
};

const POOL_TRACK_COLOR = '#7c3aed';

/** Both pool cards come from one request: while it loads, a quiet placeholder; if it fails, one card with Retry in place of both. */
function PoolPreviews({ teacherId }: { teacherId: string }) {
  const team = useTeamPoolSummary(teacherId);
  const annual = useAnnualBonusSummary(teacherId);
  if (team.isLoading || team.isError) {
    return (
      <div style={{ marginTop: 16 }}>
        <LoadState loading={team.isLoading} error={team.isError} onRetry={team.refetch} what="the pools" />
      </div>
    );
  }
  return (
    <>
      <PoolCard
        to={`/teachers/${teacherId}/my-compensation/pools`}
        eyebrow={`Profit sharing pool · Q${team.quarterIdx + 1} ${team.year}`}
        year={team.year} months={team.monthlyPools}
        poolAmount={team.poolAmount} hitsCount={team.hitsCount} publishedCount={team.elapsedCount}
      />
      <PoolCard
        to={`/teachers/${teacherId}/my-compensation/annual-bonus`}
        eyebrow={`Annual bonus pool · ${annual.year}`}
        year={annual.year} months={annual.monthlyPools}
        poolAmount={annual.poolAmount} hitsCount={annual.hitsCount} publishedCount={annual.elapsedCount}
      />
    </>
  );
}

/**
 * One TEAM pool (a quarter, or the year), the whole card one link to its page. Only published months count, and staff
 * never see a personal share — it isn't final until payout. Its amount stays smaller than the guaranteed Total Monthly
 * Pay above it, so the variable number never outranks the real one.
 */
function PoolCard({ to, eyebrow, year, months, poolAmount, hitsCount, publishedCount }: {
  to: string; eyebrow: string; year: number; months: PoolMonthStatus[];
  poolAmount: number; hitsCount: number; publishedCount: number;
}) {
  const states: MonthDotState[] = months.map(m => (m.isForecast ? 'pending' : m.hit ? 'hit' : 'missed'));
  const nothingPublished = publishedCount === 0;
  return (
    <Link
      to={to}
      style={{
        display: 'block', marginTop: 16, textDecoration: 'none', color: 'inherit',
        background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 16,
        padding: 16, boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{
            fontSize: 12, fontWeight: 700, color: C.muted,
            textTransform: 'uppercase', letterSpacing: '0.07em',
          }}>
            {eyebrow}
          </div>
          {nothingPublished ? (
            <div style={{ marginTop: 4, fontSize: 15, fontWeight: 700, color: C.text }}>
              Nothing published yet
            </div>
          ) : (
            <>
              <div style={{
                marginTop: 4, fontSize: 20, fontWeight: 800, color: C.pDeep,
                letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums',
              }}>
                {formatMoney(poolAmount)}
              </div>
              <div style={{ marginTop: 2, fontSize: 12, fontWeight: 600, color: C.muted }}>
                Team pool so far · {hitsCount} of {publishedCount} published {publishedCount === 1 ? 'month' : 'months'} hit target
              </div>
            </>
          )}
        </div>
        <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 13, color: C.mutedSoft, marginTop: 4, flexShrink: 0 }} />
      </div>
      <div style={{ marginTop: 16 }}>
        <MilestoneTrack states={states} color={POOL_TRACK_COLOR} label={poolTrackLabel(months, year, new Date())} />
      </div>
    </Link>
  );
}

// Self-contained card, no eyebrow/title floating above it — "Ways your
// earnings can grow" is the card's own heading, not a separate section
// label repeating the same idea twice.
function GrowMyPayLink({ teacherId }: { teacherId: string }) {
  return (
    <Link
      to={`/teachers/${teacherId}/my-compensation/earn-more`}
      style={{
        display: 'block',
        // MonthlySalaryBreakdown renders its own <section> with a
        // 56px marginBottom (s.section, in TeacherCompensationPage.tsx
        // — sized for that desktop admin page's rhythm, no style prop
        // to override it here). Adjacent margins collapse to the
        // LARGER value, not the sum, so a small positive marginTop
        // here did nothing — the 56px always won. A negative margin
        // combines with it correctly instead (56 + -40 = 16px, CSS's
        // actual collapsing rule for mixed-sign margins).
        marginTop: -40,
        textDecoration: 'none', color: 'inherit',
        background: `linear-gradient(135deg, ${C.primary}0f, ${C.primary}03), ${C.card}`,
        border: `1px solid ${C.primaryBorder}`, borderRadius: 16,
        padding: 16, boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{
          width: 44, height: 44, borderRadius: 13, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: '#fff', color: C.primary, fontSize: 18,
          border: `1px solid ${C.primaryBorder}`,
        }}>
          <FontAwesomeIcon icon={faArrowTrendUp} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: C.textStrong, letterSpacing: '-0.01em' }}>
            Ways your earnings can grow
          </div>
          <div style={{ marginTop: 2, fontSize: 13, fontWeight: 600, color: C.muted }}>
            Promotion, qualifications & commission
          </div>
        </div>
        <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 13, color: C.primary, flexShrink: 0 }} />
      </div>
    </Link>
  );
}

export default function TeacherPayBreakdownPage() {
  const { id } = useParams<{ id: string }>();
  // Bare call — this is the render-time side effect that populates the
  // module-level `compensationData` object MonthlySalaryBreakdown reads
  // from (see the "compensationData is module-level mutable state" note
  // in CLAUDE.md). Nothing on this page needs the returned value.
  useCompensationData(id);

  return (
    <div style={{
      paddingTop: TEACHER_CONTENT_TOP,
      paddingRight: 16,
      paddingBottom: 28,
      paddingLeft: 16,
      background: C.bg, minHeight: '100vh',
      fontFamily: FONT, color: C.text,
    }}>
      {/* MonthlySalaryBreakdown renders its own card per the non-compact
          SectionHeader variant — built to sit directly on a page
          background, not inside a second wrapping card. Admin's own
          usage (TeacherCompensationPage.tsx) wraps the `compact`
          variant in a card instead — a different prop, untouched here.
          It also renders its own "Pay Breakdown" <h2> at page-title size
          (30px) — explicitly built to BE this page's title, not a
          subsection label (see that component's own comment) — so this
          page doesn't need a second one of its own above it. A quick
          pre-beta sweep's h1-only selector missed that h2 and led to a
          real duplicate title bug here; fixed by not adding one, rather
          than by hunting the h2 down and restyling it. */}
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <MonthlySalaryBreakdown />
        {/* Right under "what you earn now" so it answers the natural
            next question ("how could this grow") before the pools —
            still just a link card into the full page, not the content
            itself, per the earlier "not a daily focus" direction. */}
        {id && <GrowMyPayLink teacherId={id} />}
        {SHOW_TEACHER_POOLS_ON_PAY && id && <PoolPreviews teacherId={id} />}
      </div>
    </div>
  );
}
