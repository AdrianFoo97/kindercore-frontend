import { useParams, Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faArrowTrendUp } from '@fortawesome/free-solid-svg-icons';
import {
  MonthlySalaryBreakdown,
  useCompensationData,
} from './TeacherCompensationPage.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';

// ─────────────────────────────────────────────────────────────────────────────
// Pay Breakdown — the "anatomy" spoke of the new gamified pay hub
// (cousin of the Career Journey page). Two sections stacked:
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
//   The team pools moved to the My Pay hub (teacherPay/PoolPreviews.tsx;
//   user, 2026-12-24: "should be under my pay, not pay breakdown").
// The HR page and legacy teacher pages are untouched — this only
// consumes their shared data hook.
// ─────────────────────────────────────────────────────────────────────────────

const FONT =
  '"Segoe UI", Roboto, Arial, sans-serif';

const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  text: '#475569',
  textStrong: '#334155',
  muted: '#64748b',
  primary: '#5a67d8',
  primaryBorder: '#c7d2fe',
};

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
            next question ("how could this grow") —
            still just a link card into the full page, not the content
            itself, per the earlier "not a daily focus" direction. */}
        {id && <GrowMyPayLink teacherId={id} />}
      </div>
    </div>
  );
}
