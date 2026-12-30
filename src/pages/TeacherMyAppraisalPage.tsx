import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faClipboardCheck } from '@fortawesome/free-solid-svg-icons';
import { MyAppraisalTasksCard } from './teacherHome/MyAppraisalTasksCard.js';
import { fetchTeacherAppraisals } from '../api/teacher-appraisals.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { useScoreBand } from './appraisals/useScoreBand.js';
import { HISTORY_PAGE_MONTHS, groupByQuarter, withinLastMonths } from './myAppraisalHistory.js';
import FormModal from '../components/common/FormModal.js';
import type { TeacherAppraisal } from '../api/teacher-appraisals.js';
import { useOthersStaffApp } from '../hooks/useOthersStaffApp.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { useDelayedFlag } from '../hooks/useDelayedFlag.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { STAFF, STAFF_CARD, STAFF_H1, STAFF_H2, STAFF_H3, STAFF_RADIUS } from '../components/common/staffTheme.js';
import { RefreshFailedLine, StaffStateCard, StaffStatePill } from '../components/common/StaffStateCard.js';

// ─────────────────────────────────────────────────────────────────────────────
// My Appraisal — read-only spoke off the Pay hub, right after Benefits &
// Perks (the card that already gates on "reach X appraisal"). Same
// ['teacher-appraisals', teacherId] data the admin AppraisalTab and the
// Career readiness pill already use — this just surfaces the teacher's
// own history, no edit controls (recording scores stays an HR action).
// ─────────────────────────────────────────────────────────────────────────────

const C = { text: STAFF.ink, textStrong: STAFF.plum, muted: STAFF.dusk, divider: STAFF.hairline };

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The Year-to-date card's 14 px lines: 92 % white, 5.1:1 on the gradient's lightest stop. */
const ON_HERO = 'rgba(255,255,255,0.92)';

/** The Year-to-date card's place while the first read is on its way: a lilac block at its height, no text, after 250 ms. */
function AverageCardLoading() {
  const late = useDelayedFlag(true);
  return <div aria-hidden style={{ ...s.avgCard, background: late ? STAFF.lilac : 'transparent', minHeight: AVG_CARD_HEIGHT, boxSizing: 'border-box' }} />;
}

/**
 * Year to date as the main figure, and the average of their latest three appraised months under a hairline (user's
 * mock-up and wording, 2026-12-29). Recorded months only — a month with no appraisal isn't counted as 0.
 */
function AverageCard({ items, ytdYear, ytdAverage, ytdCount }: {
  items: TeacherAppraisal[]; ytdYear: number | null; ytdAverage: number | null; ytdCount: number;
}) {
  // The secondary figure: the average of every month recorded, all years.
  const avg = items.length ? items.reduce((t, it) => t + it.score, 0) / items.length : null;
  return (
    <section aria-label="Year to date" style={s.avgCard}>
      {/* Two faint rings, bottom right, as in the mock-up. */}
      <span aria-hidden style={{ ...s.ring, width: 260, height: 260, right: -90, bottom: -150 }} />
      <span aria-hidden style={{ ...s.ring, width: 180, height: 180, right: -50, bottom: -110 }} />
      <h2 style={{ position: 'relative', margin: 0, fontSize: 17, fontWeight: 700, color: '#fff' }}>Year to date</h2>
      <div style={{ position: 'relative', marginTop: 10, display: 'flex', alignItems: 'baseline', fontVariantNumeric: 'tabular-nums' }}>
        <span style={{ fontSize: 44, lineHeight: 1, fontWeight: 800, letterSpacing: '-0.02em' }}>{ytdAverage == null ? '—' : Math.round(ytdAverage)}</span>
        {ytdAverage != null && <span style={{ fontSize: 24, fontWeight: 800, marginLeft: 2 }}>%</span>}
      </div>
      <div style={{ position: 'relative', marginTop: 6, fontSize: 14, color: ON_HERO }}>
        {/* The server always sends this year with a null average when nothing's recorded, so go by the months. */}
        {items.length === 0 ? 'No appraisals yet'
          : ytdAverage == null ? `No appraisals in ${ytdYear ?? 'this year'} yet`
          : `${ytdYear} so far · ${ytdCount} ${ytdCount === 1 ? 'month' : 'months'}`}
      </div>
      {avg != null && (
        <div style={{
          position: 'relative', marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.28)',
          display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, color: ON_HERO,
        }}>
          <span>Average · {items.length === 1 ? '1 month' : `all ${items.length} months`}</span>
          <span style={{ fontWeight: 800, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{avg.toFixed(1)}%</span>
        </div>
      )}
    </section>
  );
}

export default function TeacherMyAppraisalPage() {
  const { id } = useParams<{ id: string }>();
  // Someone else's app: their appraisal opens read-only, even outside the View Staff App window (?view=only).
  const runSuffix = useOthersStaffApp(id) ? '&view=only' : '';
  const bandOf = useScoreBand();
  const { isMobile } = useIsMobile();
  const appraisals = useQuery({
    queryKey: ['teacher-appraisals', id],
    queryFn: () => fetchTeacherAppraisals(id!),
    enabled: !!id,
  });
  const load = useFailedLoad(appraisals);
  const data = appraisals.data;

  const items = [...(data?.items ?? [])].sort((a, b) => b.year - a.year || b.month - a.month);
  const ytd = data?.yearToDate;
  const ytdCount = ytd ? items.filter(it => it.year === ytd.year).length : 0;
  // The last 12 months to start; reaching the bottom shows 12 more, until there's nothing older.
  const [shownMonths, setShownMonths] = useState(HISTORY_PAGE_MONTHS);
  /** A hand-recorded month opened in a sheet. */
  const [openMonth, setOpenMonth] = useState<TeacherAppraisal | null>(null);
  const now = new Date();
  const shown = withinLastMonths(items, { year: now.getFullYear(), month: now.getMonth() }, shownMonths);
  const hasMore = shown.length < items.length;
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bottom.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setShownMonths(m => m + HISTORY_PAGE_MONTHS); });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, shownMonths]);
  const byQuarter = groupByQuarter(shown, data?.quarters ?? []);

  return (
    <div style={s.page}>
      <div style={s.inner}>
        {/* The page's own title (the top bar shows it once it scrolls away). */}
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4, fontSize: isMobile ? 30 : 24 }}>My appraisal</h1>
        {/* A failed refresh keeps what's shown, with this line under the title. */}
        {appraisals.isError && data && (
          <div style={{ marginBottom: 12 }}>
            <RefreshFailedLine what="your appraisals" onRetry={() => void appraisals.refetch()} busy={appraisals.isFetching} />
          </div>
        )}
        {/* One waiting for them to read and confirm shows first. */}
        {id && <MyAppraisalTasksCard teacherId={id} sectionLabelStyle={STAFF_H2} />}

        {load.failed ? (
          <StaffStateCard tone="error" role="alert" title="Couldn’t load your appraisals." body="Check your connection and try again.">
            <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
          </StaffStateCard>
        ) : (
          <>
            {/* ── Summary (layout from the user's mock-up, 2026-12-29) ── */}
            {data
              ? <AverageCard items={items} ytdYear={ytd?.year ?? null} ytdAverage={ytd?.average ?? null} ytdCount={ytdCount} />
              : <AverageCardLoading />}

            {/* ── History ─────────────────────────────────────────── */}
            <h2 style={STAFF_H2}>History</h2>
            {!data ? <LoadingSpinner delay={250} label="Loading your appraisals" />
              : items.length === 0 ? (
                <StaffStateCard icon={faClipboardCheck} title="No appraisals yet" body="Your monthly appraisals show here once recorded." />
              ) : byQuarter.map((q, qi) => (
                <div key={`${q.year}-${q.quarter}`} style={{ marginBottom: QUARTER_GAP }}>
                  {/* A divider at each new year (not above the first). */}
                  {qi > 0 && byQuarter[qi - 1].year !== q.year && (
                    <div role="separator" aria-label={String(q.year)} style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '8px 4px 20px' }}>
                      <span style={{ flex: 1, height: 1, background: C.divider }} />
                      <span style={{ fontSize: 13, fontWeight: 800, color: C.muted }}>{q.year}</span>
                      <span style={{ flex: 1, height: 1, background: C.divider }} />
                    </div>
                  )}
                  {/* The quarter and its average (the months' average, from the server): History > Q4 2026 in the outline. */}
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, margin: '0 4px 8px' }}>
                    <h3 style={{ ...STAFF_H3, margin: 0 }}>Q{q.quarter} {q.year}</h3>
                    <span style={{ fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: q.average == null ? C.muted : bandOf(q.average).color }}>
                      {q.average == null ? '—' : `Quarter ${Math.round(q.average)}%`}
                    </span>
                  </div>
                  <div style={STAFF_CARD}>
                    {q.items.map((it, i) => {
                      const band = bandOf(it.score);
                      // After the first, each row's hairline starts 16 in (ROW_CSS).
                      const className = `kc-appr-row kc-press-row kc-focus-in${i > 0 ? ' kc-appr-rule' : ''}`;
                      const body = (
                        <>
                          {/* Just the month and the mark — the details are a tap away (the appraisal itself). */}
                          <span style={s.rowMonth}>{MONTH_LABELS[it.month]} {it.year}</span>
                          <span style={{ ...s.scorePill, background: band.bg, color: band.color }}>{Math.round(it.score)}%</span>
                          <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron }} />
                        </>
                      );
                      // Scored with a form: opens the appraisal — the exact form it was scored on, and every score.
                      return it.engineAppraisalId ? (
                        <Link key={it.id} to={`/appraisals/${it.engineAppraisalId}?app=teacher${runSuffix}`} className={className} style={{ ...s.row, textDecoration: 'none', color: 'inherit' }}>{body}</Link>
                      ) : (
                        <button key={it.id} type="button" onClick={() => setOpenMonth(it)} className={className} style={{ ...s.row, width: '100%', border: 'none', background: 'none', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>{body}</button>
                      );
                    })}
                  </div>
                </div>
              ))}
          </>
        )}
        {/* A month recorded by hand (no form behind it): its score and the appraiser's comment. */}
        {openMonth && (
          <FormModal phone="popup" width={420} title={`${MONTH_LABELS[openMonth.month]} ${openMonth.year}`} onClose={() => setOpenMonth(null)}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 28, fontWeight: 800, color: bandOf(openMonth.score).color }}>{Math.round(openMonth.score)}%</span>
              <span style={{ fontSize: 15, fontWeight: 700, color: bandOf(openMonth.score).color }}>{bandOf(openMonth.score).label}</span>
            </div>
            <div style={{ marginTop: 16, fontSize: 13, fontWeight: 700, color: C.muted }}>From your appraiser</div>
            <p style={{ margin: '4px 0 0', fontSize: 15, color: openMonth.notes ? C.text : C.muted, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{openMonth.notes || 'No comments.'}</p>
          </FormModal>
        )}
        {/* Reaching this loads the next 12 months. */}
        {hasMore && <div ref={bottom} style={{ padding: 16, textAlign: 'center' }}><LoadingSpinner inline /></div>}
      </div>
      <style>{ROW_CSS}</style>
    </div>
  );
}

/** Space between quarters in the history. */
const QUARTER_GAP = 24;

/** The Year-to-date card's height with its average line, for its loading block. */
const AVG_CARD_HEIGHT = 180;

/** History rows: the hairline inset 16 from the left, and a lilac tint on hover, only where there is hover. */
const ROW_CSS = `.kc-appr-row{position:relative}.kc-appr-rule::before{content:'';position:absolute;top:0;left:16px;right:0;height:1px;background:${STAFF.hairline}}@media (hover: hover){.kc-appr-row:hover{background:${STAFF.lilacSoft}!important}}`;

const s: Record<string, React.CSSProperties> = {
  page: { paddingTop: TEACHER_CONTENT_TOP, paddingRight: 16, paddingBottom: 40, paddingLeft: 16, minHeight: '100vh', color: C.text },
  inner: { maxWidth: 640, margin: '0 auto' },

  avgCard: {
    position: 'relative', overflow: 'hidden', borderRadius: STAFF_RADIUS.hero, padding: '20px 20px 18px', marginBottom: 32, color: '#fff',
    background: 'linear-gradient(135deg, #6d28d9 0%, #5b4ee6 55%, #4f46e5 100%)',
  },
  ring: { position: 'absolute', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.14)', pointerEvents: 'none' },

  row: { display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', minHeight: 56, boxSizing: 'border-box' },
  rowMonth: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: C.textStrong },
  scorePill: {
    flexShrink: 0, display: 'inline-flex', alignItems: 'center', height: 28, padding: '0 10px', borderRadius: STAFF_RADIUS.pill,
    fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums',
  },
};
