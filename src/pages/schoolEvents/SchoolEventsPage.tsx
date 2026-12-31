import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faAnglesDown, faAnglesUp, faArrowLeft, faArrowRight, faBan, faCheck, faCalendarDays, faChevronDown, faChevronLeft, faChevronRight, faCircleExclamation, faPen, faPlus,
} from '@fortawesome/free-solid-svg-icons';
import { PLAN_EVENTS_VIEW, datedWhen, fetchManagedEvents, managedEventsKey, type ManagedEventRow, type ManagedView } from '../../api/schoolEvents.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { FilterPillStyles, PILL_HEIGHT } from '../../components/common/FilterPill.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { ADMIN_THEME as T, StateCard, cardStyle, eyebrow } from '../staffNotices/NoticeParts.js';
import { isEventDay, monthLabel, planCountdown, shortDatesLabel, timesLabel } from './eventDisplay.js';
import { ClashMark, EVENTS_PATH, EventStatusPill, PLANNING_PATH, eventPath } from './EventParts.js';
import StageMeter from './StageMeter.js';
import MoreMenu from './MoreMenu.js';
import { NextStageButton } from './StageStepper.js';
import { ConfirmEventModal, EditEventModal, SetDateModal } from './EventPopups.js';
import MonthsFilter, { MONTH_NAMES, type MonthsPreset } from './MonthsFilter.js';
import { CALM } from '../../api/refresh.js';

// Operation → Planning: two pages of one table (BR-EV-31, 43, 44, 49; ADR 0026), each of one year (this year to start),
// kept in the address so Back works (user, 2026-12-03). Upcoming Events (trackers and planners): Confirmed events that
// haven't ended, by month, with no Status column; past and cancelled behind a quiet row. Event Planning (planners
// only): every month of the year, Planning and Confirmed-not-ended events, with Set date / Confirm on each row.

const PAST_PAGE = 50;
type Tab = 'upcoming' | 'planning';

export default function SchoolEventsPage({ page }: { page: Tab }) {
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const [params, setParams] = useSearchParams();
  const today = todayInMalaysia();
  const thisYear = Number(today.slice(0, 4));
  const past = params.get('view') === 'past';
  const tab = page;
  const oldPlanningLink = page === 'upcoming' && params.get('view') === 'planning';
  const { hasView } = usePermissions();
  const canPlan = hasView(PLAN_EVENTS_VIEW);
  const year = Number(params.get('year')) || thisYear;
  const view: ManagedView = past ? { view: 'past' } : tab === 'planning' ? { view: 'year', year } : { view: 'upcoming' };
  const q = useQuery({ queryKey: managedEventsKey(view), queryFn: () => fetchManagedEvents(view), ...CALM });
  // Past and cancelled: the quiet row's count and "Show cancelled" — Upcoming only.
  const ended = useQuery({ queryKey: managedEventsKey({ view: 'past' }), queryFn: () => fetchManagedEvents({ view: 'past' }), enabled: page === 'upcoming' });
  const spinner = useDelayedFlag(q.isPending);
  // Upcoming and Past come for every year; only the year shown is listed (by the month each is filed under).
  const inYear = (e: ManagedEventRow) => e.filedMonth.startsWith(`${year}-`);
  // Upcoming is Confirmed only; Planning is the year's live plan — completed and cancelled ones are only under "Past and
  // cancelled" (user, 2026-12-03).
  const coming = (e: ManagedEventRow) => past || (tab === 'planning' ? e.status !== 'CANCELLED' && e.phase !== 'PAST' : e.status === 'CONFIRMED');
  // Upcoming also lists cancelled events whose date hasn't passed — staff were told they're off (user, 2026-12-03); they
  // come from the "past and cancelled" list and slot in by date. Once their date passes they're only under that list.
  // …only when "Show cancelled" is ticked — off to start (user, 2026-12-03); kept in the address.
  const showCancelled = params.get('cancelled') === '1';
  const setShowCancelled = (on: boolean) => {
    const next = new URLSearchParams(params);
    if (on) next.set('cancelled', '1'); else next.delete('cancelled');
    setParams(next, { replace: true });
  };
  const cancelledAhead = showCancelled ? (ended.data?.events ?? []).filter(e => e.status === 'CANCELLED' && !!e.lastDay && e.lastDay >= today) : [];
  const rows = tab === 'upcoming' && !past
    ? [...(q.data?.events ?? []).filter(e => inYear(e) && coming(e)), ...cancelledAhead.filter(inYear)]
      // By month; within a month the ones still happening first, the cancelled after them (user, 2026-12-03); then by date.
      .sort((a, b) => a.filedMonth.localeCompare(b.filedMonth) || Number(a.status === 'CANCELLED') - Number(b.status === 'CANCELLED')
        || (a.firstDay ?? '').localeCompare(b.firstDay ?? '') || (a.startMinute ?? -1) - (b.startMinute ?? -1) || a.title.localeCompare(b.title))
    : (q.data?.events ?? []).filter(e => inYear(e) && coming(e));
  const pastCount = (ended.data?.events ?? []).filter(inYear).length;
  /** The address for a view, keeping the year shown (this year is the bare address). */
  const at = (v: Record<string, string> = {}) => ({ ...v, ...(year !== thisYear ? { year: String(year) } : {}) });
  const go = (next: Record<string, string>) => setParams(next, { replace: true });
  // From Planning a new event starts as a month in that year (design: year planning).
  const add = () => navigate(tab === 'planning' && !past ? `${EVENTS_PATH}/new?when=month&year=${year}` : `${EVENTS_PATH}/new`);
  const [limit, more] = [Number(params.get('n')) || PAST_PAGE, () => go(at({ view: 'past', n: String((Number(params.get('n')) || PAST_PAGE) + PAST_PAGE) }))];
  // Planning's month filter (user, 2026-12-03): "Active months" to start — this month and later (the whole year when it's
  // ahead); "All months"; or one month. Kept in the address. A past year has no active months, so it shows all.
  const monthParam = params.get('months');
  const activeFrom = year === thisYear ? today.slice(0, 7) : year > thisYear ? `${year}-01` : null;
  // Planning's months (user, 2026-12-03): Active months to start — this month and later (the whole year when it's ahead),
  // plus any earlier month still holding an event not confirmed in time (BR-EV-38); All months; or the months ticked
  // (`?months=03,04`). A past year has no active months, so it shows all.
  const yearGroups = byMonth(rows, year);
  const ALL_MM = yearGroups.map(g => g.month.slice(5, 7));
  const activeSet = yearGroups.filter(g => (activeFrom !== null && g.month >= activeFrom) || g.events.some(e => e.overdue)).map(g => g.month.slice(5, 7));
  const ticked = monthParam && /^(0[1-9]|1[0-2])(,(0[1-9]|1[0-2]))*$/.test(monthParam) ? [...new Set(monthParam.split(','))].sort() : null;
  const same = (x: string[], y: string[]) => x.length === y.length && x.every((m, i) => m === y[i]);
  const chosen = monthParam === 'all' || (!ticked && !activeFrom) ? ALL_MM : ticked ?? activeSet;
  const monthsPreset: MonthsPreset | null = same(chosen, ALL_MM) ? 'all' : activeFrom && same(chosen, activeSet) ? 'active' : null;
  const chosenSet = new Set(chosen);
  const planShown = (g: MonthGroup) => chosenSet.has(g.month.slice(5, 7));
  const monthCounts = Object.fromEntries(yearGroups.map(g => [g.month.slice(5, 7), g.events.length]));
  const yearParam = year !== thisYear ? { year: String(year) } : {};
  const setMonths = (v: MonthsPreset) => go({ ...yearParam, ...(v === 'active' ? {} : { months: v }) });
  const chooseMonths = (list: string[]) => go({ ...yearParam, months: list.join(',') });
  const open = (id: string) => navigate(eventPath(id));
  // Planning's Set date / Confirm open as pop-ups over the list (user, 2026-12-03) — it keeps its place and folded months.
  const [step, setStep] = useState<Step | null>(null);
  // Months fold by their heading; "Collapse all" / "Expand all" does every month shown at once (user, 2026-12-03).
  const [folded, setFolded] = useState<Set<string>>(() => new Set());
  const foldable = past ? [] : (tab === 'planning' ? byMonth(rows, year).filter(planShown) : monthsWith(rows)).filter(g => g.events.length).map(g => g.month);
  const allFolded = foldable.length > 0 && foldable.every(m => folded.has(m));
  const table = (list: ManagedEventRow[], opts: { monthsOf?: number } = {}) => (
    <EventTable today={today} year={year} mobile={isMobile} onOpen={open} onStep={setStep} canPlan={canPlan} past={past} folded={folded} setFolded={setFolded}
      groups={opts.monthsOf ? joinEmpty(byMonth(list, opts.monthsOf).filter(planShown)) : past ? [{ month: '', name: '', events: list }] : monthsWith(list)}
      mode={past ? 'past' : tab} />
  );

  // The pair link (design): Upcoming ↔ Planning, the year kept — Planning only for planners. Phone: under the list.
  const otherPage = past ? null : tab === 'upcoming'
    ? (canPlan ? <PairLink to={PLANNING_PATH} search={year !== thisYear ? `?year=${year}` : ''} label="Event planning" mobile={isMobile} /> : null)
    : <PairLink to={EVENTS_PATH} search={year !== thisYear ? `?year=${year}` : ''} label="Upcoming events" mobile={isMobile} />;
  // Planning with the months shown holding nothing: say so, and offer every month.
  const shownGroups = tab === 'planning' && !past ? byMonth(rows, year).filter(planShown) : [];
  const nothingShown = tab === 'planning' && !past && rows.length > 0 && !shownGroups.some(g => g.events.length);
  // An old bookmark of the Planning tab (?view=planning) opens Event Planning, the year kept.
  if (oldPlanningLink) return <Navigate to={{ pathname: PLANNING_PATH, search: year !== thisYear ? `?year=${year}` : '' }} replace />;

  // ── The toolbar (design, 2026-12-03; user agreed): matching 36px pills (44 on a phone) — the year, the page's own
  // filter, Collapse all on the right. Desktop: the card's first row; phone: above the month cards.
  const h = isMobile ? 44 : PILL_HEIGHT;
  const toolbar = (
    <div style={{
      // Wraps only when it must (a phone with Show cancelled and Collapse all both showing) — never wider than the screen.
      display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
      ...(isMobile ? { marginBottom: 16 } : { padding: '12px 16px', borderBottom: '1px solid #e2e8f0', background: '#fff' }),
    }}>
      {past && (
        <Link to={{ pathname: EVENTS_PATH, search: new URLSearchParams(at()).toString() }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: h, marginRight: 8, color: T.accent, fontSize: 13, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}>
          <FontAwesomeIcon icon={faArrowLeft} /> Upcoming events
        </Link>
      )}
      <YearPill year={year} thisYear={thisYear} height={h} mobile={isMobile} onChange={y => go({ ...(past ? { view: 'past' } : {}), ...(y !== thisYear ? { year: String(y) } : {}) })} />
      {!past && tab === 'upcoming' && (
        <TogglePill on={showCancelled} onChange={setShowCancelled} height={h} icon={faBan} label="Show cancelled" />
      )}
      {/* Phone: on its own full-width row under the year and Collapse all, its label never cut (order puts it last). */}
      {!past && tab === 'planning' && (
        <div style={isMobile ? { order: 1, flexBasis: '100%', display: 'flex', minWidth: 0 } : { display: 'contents' }}>
          <MonthsFilter chosen={chosen} preset={monthsPreset} hasActive={!!activeFrom} counts={monthCounts}
            onChoose={chooseMonths} onPreset={setMonths} height={h} grow={isMobile} />
        </div>
      )}
      {!past && foldable.length > 1 && (
        // Phone: icon only, so the row fits on one line; the words stay as its name.
        <button type="button" className="pill-select" onClick={() => setFolded(allFolded ? new Set() : new Set(foldable))} aria-label={allFolded ? 'Expand all' : 'Collapse all'} title={allFolded ? 'Expand all' : 'Collapse all'}
          style={{ ...pill(h), marginLeft: 'auto', ...(isMobile ? { width: 44, padding: 0, justifyContent: 'center' } : {}) }}>
          <FontAwesomeIcon icon={allFolded ? faAnglesDown : faAnglesUp} style={{ fontSize: 11, color: '#64748b' }} />
          {!isMobile && (allFolded ? 'Expand all' : 'Collapse all')}
        </button>
      )}
    </div>
  );

  // ── What sits under the toolbar: loading → error (Retry) → empty → the table. ──
  const inCard = !isMobile;
  const state = (title: string, action?: { label: string; onClick: () => void }) => (inCard ? <InCardState title={title} action={action} /> : <StateCard t={T} title={title} action={action} />);
  // In the card: a 200px box with a small spinner, so the card doesn't balloon then jump when the rows arrive.
  const body = q.isPending ? (inCard ? <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{spinner && <LoadingSpinner inline />}</div> : spinner ? <LoadingSpinner /> : null)
    : q.isError ? state(tab === 'planning' && !past ? `Couldn’t load the ${year} plan.` : 'Couldn’t load events.', { label: 'Retry', onClick: () => void q.refetch() })
    : past ? (rows.length === 0 ? state(`No past events in ${year}.`) : table(rows.slice(0, limit)))
    : tab === 'planning' ? (
      rows.length === 0 ? state(`Nothing planned for ${year}.`, { label: 'Add event', onClick: add })
        : nothingShown ? state(monthsPreset === 'active' && activeFrom ? `Nothing planned from ${MONTH_NAMES[Number(activeFrom.slice(5, 7)) - 1]} on.` : chosen.length === 1 ? `Nothing planned in ${MONTH_NAMES[Number(chosen[0]) - 1]}.` : 'Nothing planned in these months.', { label: 'Show all months', onClick: () => setMonths('all') })
        : table(rows, { monthsOf: year }))
    : rows.length === 0 ? state(`Nothing coming up in ${year}.`, canPlan ? { label: 'Go to Event planning', onClick: () => navigate({ pathname: PLANNING_PATH, search: year !== thisYear ? `?year=${year}` : '' }) } : undefined)
    : table(rows);
  const showMore = past && rows.length > limit && (
    <button type="button" onClick={more} style={{ margin: inCard ? '12px 16px' : '12px 0 0', minHeight: 36, padding: '0 14px', borderRadius: 999, border: 'none', background: T.soft, color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
      Show {Math.min(PAST_PAGE, rows.length - limit)} more
    </button>
  );
  // Past and cancelled is reached from Upcoming only — Planning is about what's still ahead (user, 2026-12-03). Desktop:
  // the card's last row; phone: its own box under the cards.
  const pastRow = !past && tab === 'upcoming' && pastCount > 0 && (
    <button type="button" onClick={() => go(at({ view: 'past' }))} style={{
      display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: '0 16px', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
      fontSize: 13, fontWeight: 600, color: '#334155',
      ...(inCard ? { border: 'none', borderTop: '1px solid #e2e8f0', background: '#fafbfc' } : { marginTop: 16, border: `1px solid ${T.border}`, borderRadius: T.radius, background: '#fff' }),
    }}>
      <span style={{ flex: 1 }}>Past and cancelled</span>
      <span style={{ color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>{pastCount}</span>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 11, color: '#94a3b8' }} />
    </button>
  );

  return (
    <div style={{ padding: isMobile ? '20px 16px 40px' : '24px 32px 48px', minHeight: '100vh', background: '#f8fafc' }}>
      <FilterPillStyles />
      {/* 1040 wide (design, 2026-12-03 redesign): a few short columns, no dead gap between them. */}
      <div style={{ maxWidth: 1040, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <h1 style={{ flex: 1, margin: 0, fontSize: 24, fontWeight: 800, color: T.strong }}>{past ? 'Past and cancelled events' : tab === 'planning' ? 'Event planning' : 'Upcoming events'}</h1>
          {!isMobile && otherPage}
          {/* Events are added to the plan — on Planning only (user, 2026-12-03). */}
          {tab === 'planning' && !past && (
            <button type="button" onClick={add} style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: isMobile ? 44 : 36, padding: '0 14px', border: 'none', borderRadius: 8,
              background: T.accent, color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
            }}><FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> {isMobile ? 'Add' : 'Add event'}</button>
          )}
        </div>

        {/* The toolbar, the events and the way to the archive read as one piece (user, 2026-12-03). */}
        {inCard ? (
          <div style={cardStyle(T)}>
            {toolbar}
            {body}
            {showMore}
            {pastRow}
          </div>
        ) : (
          <>
            {toolbar}
            {body}
            {showMore}
            {pastRow}
          </>
        )}
        {isMobile && otherPage && <div style={{ marginTop: 16 }}>{otherPage}</div>}
      </div>
      {step?.kind === 'date' && <SetDateModal eventId={step.id} title={step.title} onClose={() => setStep(null)} />}
      {step?.kind === 'confirm' && <ConfirmEventModal eventId={step.id} title={step.title} onClose={() => setStep(null)} />}
      {step?.kind === 'edit' && <EditEventModal eventId={step.id} onClose={() => setStep(null)} />}
      {/* Hover: a clear tint on the row, never a lift (house rule) — so the row's actions read as belonging to it. */}
      <style>{'.row-hover { transition: background-color 120ms; } .row-hover:hover { background: #f8fafc; } @media (prefers-reduced-motion: reduce) { .row-hover { transition: none; } }'}</style>
    </div>
  );
}

/** The toolbar pill's look (FilterPill's): white, hairline border, radius 9, a faint shadow, 13px 600. */
const pill = (height: number): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 8, height, padding: '0 12px', boxSizing: 'border-box', borderRadius: 9,
  border: '1px solid #e2e8f0', background: '#fff', boxShadow: '0 1px 2px rgba(15,23,42,0.04)', color: '#334155',
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
});

/**
 * ‹ 2027 › as one pill (design). Another year shown: a quiet "This year" jumps back — on a phone the year itself is that
 * button ("2027, back to this year").
 */
function YearPill({ year, thisYear, onChange, height, mobile }: { year: number; thisYear: number; onChange: (y: number) => void; height: number; mobile: boolean }) {
  const arrow = (label: string, icon: typeof faChevronLeft, to: number) => (
    <button type="button" aria-label={label} title={label} onClick={() => onChange(to)} style={{
      width: mobile ? 44 : 32, height: '100%', border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer', padding: 0,
    }} className="year-arrow"><FontAwesomeIcon icon={icon} style={{ fontSize: 11 }} /></button>
  );
  const other = year !== thisYear;
  const yearText: React.CSSProperties = {
    minWidth: 56, padding: '0 12px', height: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
    borderLeft: '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', fontSize: 13, fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums',
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
      <span aria-live="polite" style={SR_ONLY}>{year}</span>
      <span className="pill-select" style={{ ...pill(height), padding: 0, gap: 0, overflow: 'hidden', cursor: 'default' }}>
        {arrow('Previous year', faChevronLeft, year - 1)}
        {mobile && other
          ? <button type="button" aria-label={`${year}, back to this year`} onClick={() => onChange(thisYear)} style={{ ...yearText, border: 'none', borderLeft: '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', color: T.accent }}>{year}</button>
          : <span aria-hidden style={yearText}>{year}</span>}
        {arrow('Next year', faChevronRight, year + 1)}
      </span>
      {!mobile && other && (
        <button type="button" onClick={() => onChange(thisYear)} style={{ height, padding: '0 4px', border: 'none', background: 'none', color: T.accent, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>This year</button>
      )}
      <style>{'.year-arrow:hover { background: #f1f5f9 !important; }'}</style>
    </span>
  );
}

/** An on / off filter as a pill (house toggle-pill style): off grey with its icon; on indigo with a ✓ — never colour alone. */
/** `label`: what it shows (shorter on a phone, so the one-line toolbar fits 328px); `name`: its full accessible name. */
function TogglePill({ on, onChange, height, icon, label, name }: { on: boolean; onChange: (on: boolean) => void; height: number; icon: typeof faBan; label: string; name?: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={name} onClick={() => onChange(!on)} className={on ? undefined : 'pill-select'} style={{
      ...pill(height), ...(on ? { background: '#eef2ff', border: '1px solid #5a67d8', color: '#4338ca' } : { color: '#475569' }),
    }}>
      <FontAwesomeIcon icon={on ? faCheck : icon} style={{ fontSize: 11, color: on ? '#4338ca' : '#64748b' }} />
      {label}
    </button>
  );
}

/** A state inside the card, under the toolbar — not a card in a card. */
function InCardState({ title, action }: { title: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div style={{ padding: '40px 16px', textAlign: 'center' }}>
      <div style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>{title}</div>
      {action && (
        <button type="button" onClick={action.onClick} style={{ marginTop: 12, minHeight: 36, padding: '0 14px', borderRadius: 8, border: `1px solid ${T.border}`, background: '#fff', color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
          {action.label}
        </button>
      )}
    </div>
  );
}

const cell: React.CSSProperties = { padding: '12px 16px', color: '#334155', verticalAlign: 'top', height: 56, boxSizing: 'border-box' };
const muted: React.CSSProperties = { display: 'block', fontSize: 12, color: '#64748b', marginTop: 2 };

/**
 * The Date column: "Sun 31 Jan"; a month-only event "No date yet" (user, 2026-12-03: "if no date, don't show the month,
 * show something easy to identify") — its month is already the group it sits under. Outside month groups (Past) the
 * month follows: "No date yet · January".
 */
function dateText(e: ManagedEventRow, today: string, yearShown?: number): { text: string; noDate: boolean } {
  if (e.month) return { text: yearShown ? 'No date yet' : `No date yet · ${monthLabel(e.month, today)}`, noDate: true };
  const dated = datedWhen(e);
  // The year only when it isn't the year shown (design) — measured against the year on screen, not today's.
  return { text: dated ? shortDatesLabel(dated, yearShown ? `${yearShown}-01-01` : today) : '', noDate: false };
}

/** "No date yet": a dashed outline with a calendar — easy to pick out from a real date at a glance. */
function NoDate({ text }: { text: string }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 8px', borderRadius: 999, border: '1px dashed #94a3b8',
      color: '#475569', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap',
    }}><FontAwesomeIcon icon={faCalendarDays} style={{ fontSize: 10, color: '#64748b' }} />{text}</span>
  );
}

/**
 * The countdown (BR-EV-44), or the status where a countdown doesn't apply. `second`: as the When column's second line
 * (Planning) — 12px, regular weight, still accent on the day and amber when not confirmed in time.
 */
function Starts({ e, today, second = false }: { e: ManagedEventRow; today: string; second?: boolean }) {
  if (e.status === 'CANCELLED') return <EventStatusPill status={e.status} phase={e.phase} lastDay={e.lastDay} today={today} />;
  const label = planCountdown(e, today);
  if (e.overdue) return <span style={{ color: '#b45309', fontWeight: 600, fontSize: second ? 12 : undefined }}><FontAwesomeIcon icon={faCircleExclamation} /> {label}</span>;
  const dated = datedWhen(e);
  const onDay = !!dated && e.status === 'CONFIRMED' && isEventDay(dated, today);
  const quiet = e.phase === 'PAST';
  return <span style={{ fontWeight: second ? (onDay ? 600 : 400) : quiet ? 400 : 700, fontSize: second ? 12 : undefined, color: onDay ? T.accent : quiet || second ? '#64748b' : '#334155' }}>{label}</span>;
}

/**
 * The one When column (redesign, 2026-12-03): two lines that never wrap. Upcoming leads with the countdown (the user's
 * "countdown first"), then date · time; Planning leads with the date (and start time), then the countdown or "Not
 * confirmed in time"; Past: the date, then the time. A cancelled row's date is struck out.
 */
/** A row's second line, wrapping only between its parts — the date · time, then "· countdown" — never inside one. */
function DateLine({ e, today, date, countdown }: { e: ManagedEventRow; today: string; date: { text: string; noDate: boolean }; countdown: boolean }) {
  return (
    <span style={muted}>
      <span style={{ whiteSpace: 'nowrap' }}>{date.noDate ? <NoDate text={date.text} /> : date.text}{timesLabel(e) ? ` · ${timesLabel(e)}` : ''}</span>
      {countdown && <> <span style={{ whiteSpace: 'nowrap' }}>· <Starts e={e} today={today} second /></span></>}
    </span>
  );
}

function WhenCell({ e, today, lead, yearShown }: { e: ManagedEventRow; today: string; lead: 'countdown' | 'date' | 'past'; yearShown?: number }) {
  const d = dateText(e, today, yearShown);
  const cancelled = e.status === 'CANCELLED';
  const line2: React.CSSProperties = { display: 'block', marginTop: 2, fontSize: 12, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...(cancelled && lead !== 'past' ? { textDecoration: 'line-through' } : {}) };
  // The start time only — a date and a full range don't fit one 200px line; the range is on the event page.
  const start = e.startMinute !== null && !d.noDate ? timesLabel({ startMinute: e.startMinute, endMinute: null }) : null;
  if (lead === 'countdown') {
    return <>
      <span style={{ display: 'block', whiteSpace: 'nowrap' }}><Starts e={e} today={today} /></span>
      <span style={line2}>{d.text}{start ? ` · ${start}` : ''}</span>
    </>;
  }
  return <>
    <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
      {d.noDate ? <NoDate text={d.text} /> : <>{d.text}{lead === 'date' && start ? ` · ${start}` : ''}</>}
    </span>
    {lead === 'date'
      ? (!cancelled && <span style={{ ...line2, overflow: 'visible' }}><Starts e={e} today={today} second /></span>)
      : timesLabel(e) && <span style={line2}>{timesLabel(e)}</span>}
  </>;
}

/** The link to the other page of the pair (design) — quiet accent text, the year kept. */
function PairLink({ to, search, label, mobile }: { to: string; search: string; label: string; mobile: boolean }) {
  return (
    <Link to={{ pathname: to, search }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: mobile ? 44 : 36, color: T.accent, fontSize: 13, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}>
      {label}<FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 10 }} />
    </Link>
  );
}

interface MonthGroup {
  month: string; name: string; events: ManagedEventRow[];
  /** A run of months with nothing planned, shown as one slim line: "January – May" (redesign Q2). */
  emptyRun?: string;
}
/** Runs of empty months become one line each — eleven grey bands never bury one event (user, 2026-12-03). */
const joinEmpty = (groups: MonthGroup[]): MonthGroup[] => {
  const out: (MonthGroup & { runStart?: string; runEnd?: string })[] = [];
  const nextMonth = (m: string) => { const [y, mm] = m.split('-').map(Number); return mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`; };
  for (const g of groups) {
    const last = out[out.length - 1];
    // Only the month right after the run's last one joins it (ticked months can be far apart — review, 2026-12-03).
    if (!g.events.length && last?.runEnd && nextMonth(last.runEnd) === g.month) {
      last.runEnd = g.month;
      last.emptyRun = `${MONTH_NAMES[Number(last.runStart!.slice(5, 7)) - 1]} – ${g.name}`;
      last.month = `${last.runStart}..${g.month}`;
    } else out.push(g.events.length ? g : { ...g, emptyRun: g.name, runStart: g.month, runEnd: g.month });
  }
  return out;
};
/** Planning: the year's twelve months in order, each with its events — an empty month still shows, as one line. */
const byMonth = (rows: ManagedEventRow[], year: number): MonthGroup[] => MONTH_NAMES.map((name, i) => {
  const month = `${year}-${String(i + 1).padStart(2, '0')}`;
  return { month, name, events: rows.filter(e => e.filedMonth === month) };
});
/** Upcoming: only the months that have events, in the rows' order (user, 2026-12-03: "group by months as well"). */
const monthsWith = (rows: ManagedEventRow[]): MonthGroup[] => {
  const out: MonthGroup[] = [];
  for (const e of rows) {
    const last = out[out.length - 1];
    if (last?.month === e.filedMonth) last.events.push(e);
    else out.push({ month: e.filedMonth, name: MONTH_NAMES[Number(e.filedMonth.slice(5, 7)) - 1], events: [e] });
  }
  return out;
};

/**
 * The columns and their widths (the Event column takes the rest; redesign, 2026-12-03). One When column (two lines); no
 * "In charge" or "For" column — both are on the event's page (user, 2026-12-03). Upcoming's actions are narrower.
 */
const COLUMN_WIDTH = { When: 200, Event: undefined, Status: 140, Stage: 240, '': 220 } as const;
type Column = keyof typeof COLUMN_WIDTH;

/**
 * Planning's two steps for a Planning row (user, 2026-12-03). Each opens its pop-up — Set date: the when; Confirm: what
 * staff will see, then one press tells them. A confirmed row shows neither — its Confirmed pill says there's nothing
 * left to do (user, 2026-12-03 redesign Q1, replacing "disable it if it's already confirmed").
 */
interface Step { kind: 'date' | 'confirm' | 'edit'; id: string; title: string }
function PlanStep({ e, onStep }: { e: ManagedEventRow; onStep: (s: Step) => void }) {
  if (e.status !== 'PLANNING') return null;
  const base: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px', borderRadius: 8, fontSize: 12, fontWeight: 700,
    fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: 'pointer',
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <button type="button" onClick={() => onStep({ kind: 'date', id: e.id, title: e.title })}
        style={{ ...base, border: `1px solid ${T.border}`, background: '#fff', color: T.accent }}>
        <FontAwesomeIcon icon={faCalendarDays} style={{ fontSize: 11 }} /> Set date
      </button>
      {/* "Confirm" in full — no "…" that reads as cut-off text (user, 2026-12-03). */}
      <button type="button" onClick={() => onStep({ kind: 'confirm', id: e.id, title: e.title })}
        style={{ ...base, border: `1px solid ${T.accent}`, background: T.accent, color: '#fff' }}>
        Confirm
      </button>
    </span>
  );
}

function EventTable({ today, year, mobile, onOpen, onStep, canPlan, past = false, groups, mode, folded, setFolded }: {
  onStep: (s: Step) => void;
  /** The year on screen — a month band names its year only when it's another one. */
  year: number;
  /** Edit and Cancel event are planners' (BR-EV-51) — a tracker's ⋯ menu only opens the event. */
  canPlan: boolean;
  folded: Set<string>; setFolded: React.Dispatch<React.SetStateAction<Set<string>>>;
  today: string; mobile: boolean; onOpen: (id: string) => void;
  past?: boolean;
  /** The rows by month (a group with no month = one plain list). */
  groups: MonthGroup[];
  /** Upcoming is all Confirmed, so it has no Status column. */
  /**
   * Upcoming: the countdown first, the stage and "Next stage". Planning: date, event, status, countdown and the step that
   * gets it confirmed — no stage (user, 2026-12-03). Past: the status (Ended / Cancelled) and the stage it ended on.
   */
  mode: 'upcoming' | 'planning' | 'past';
}) {
  // Upcoming leads with the countdown and has no Status (all Confirmed) — user, 2026-12-03.
  const upcoming = mode === 'upcoming';
  // Status on Planning (the user, 2026-12-03: "add the status column back to planning") and Past; Upcoming is all Confirmed.
  const showStatus = mode !== 'upcoming';
  const columns = (Object.keys(COLUMN_WIDTH) as Column[]).filter(c => (c !== 'Status' || showStatus) && (c !== 'Stage' || mode !== 'planning'));
  // The actions fit their buttons, so every ⋯ lands at the same x (design); Past's "Ended Wed 2 Dec" pill needs 170.
  const width = (c: Column) => (c === '' ? (upcoming ? 176 : 240) : c === 'Status' && past ? 170 : COLUMN_WIDTH[c]);
  const alignRight = (c: Column) => c === '';
  const thisMonth = today.slice(0, 7);
  const grouped = groups.some(g => g.month);
  // A month folds and unfolds by its heading (user, 2026-12-03) — all open to start; an empty month has nothing to fold.
  // The page keeps which are folded, so "Collapse all" / "Expand all" can do every month.
  const toggle = (month: string) => setFolded(cur => { const next = new Set(cur); if (next.has(month)) next.delete(month); else next.add(month); return next; });
  const shown = (g: MonthGroup) => !folded.has(g.month);
  /**
   * A month's heading: its name, "· This month" and its count — the whole band is one button that folds the month (when it
   * has events; user, 2026-12-03: "click on the whole row"), so it works from the keyboard too.
   */
  const heading = (g: MonthGroup, big: boolean) => {
    const pad = big ? '8px 16px' : '0';
    const label = <>
      {g.emptyRun ?? g.name}{g.month.slice(0, 4) !== String(year) ? ` ${g.month.slice(0, 4)}` : ''}
      {g.month === thisMonth && <span style={{ color: T.accent, fontWeight: 700 }}> · This month</span>}
      <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 400, color: '#64748b', textTransform: 'none', letterSpacing: 0 }}>
        {g.events.length ? (g.events.length === 1 ? '1 event' : `${g.events.length} events`) : 'Nothing planned'}
      </span>
    </>;
    if (!g.events.length) return <span style={{ display: 'block', padding: pad, paddingLeft: big ? 36 : 22 }}>{label}</span>;
    return (
      <button type="button" aria-expanded={shown(g)} onClick={() => toggle(g.month)} style={{
        display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: big ? 36 : 44, padding: pad, boxSizing: 'border-box', border: 'none', background: 'transparent',
        color: 'inherit', font: 'inherit', fontWeight: 'inherit', textTransform: 'inherit', letterSpacing: 'inherit', cursor: 'pointer', textAlign: 'left',
      }}>
        <FontAwesomeIcon icon={shown(g) ? faChevronDown : faChevronRight} aria-hidden style={{ width: 14, fontSize: 11, color: '#64748b' }} />
        <span>{label}</span>
      </button>
    );
  };
  if (mobile) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {groups.map(g => (
          <section key={g.month || 'all'}>
            {grouped && <div style={{ ...eyebrow(T), marginBottom: g.events.length && shown(g) ? 8 : 0 }}>{heading(g, false)}</div>}
            {g.events.length > 0 && shown(g) && (
              <div style={cardStyle(T)}>
                {g.events.map((e, i) => {
                  const d = dateText(e, today, grouped ? Number(g.month.slice(0, 4)) : undefined);
                  return (
                    <Link key={e.id} to={eventPath(e.id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', minHeight: 44, textDecoration: 'none', color: 'inherit', borderTop: i ? `1px solid ${T.border}` : 'none' }}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                          <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: T.strong }}>{e.title}</span>
                          <span style={{ fontSize: 13, flexShrink: 0 }}>{showStatus ? <EventStatusPill status={e.status} phase={e.phase} lastDay={e.lastDay} today={today} /> : <Starts e={e} today={today} />}</span>
                        </span>
                        <DateLine e={e} today={today} date={d} countdown={mode === 'planning' && e.status !== 'CANCELLED'} />
                        {e.stage && upcoming && <span style={{ ...muted, display: 'flex' }}><StageMeter stage={e.stage} position={e.stagePosition} /></span>}
                        {e.clashes.length > 0 && <span style={muted}><ClashMark clashes={e.clashes} /></span>}
                      </span>
                      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: '#94a3b8' }} />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>
    );
  }
  return (
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
        <colgroup>
          {columns.map(c => <col key={c} style={width(c) ? { width: width(c) } : undefined} />)}
        </colgroup>
        <thead>
          <tr style={{ textAlign: 'left', color: '#64748b', fontSize: 12, background: '#fff' }}>
            {columns.map(c => (
              <th key={c} style={{ height: 36, padding: '0 16px', fontWeight: 600, borderBottom: '1px solid #e2e8f0', textAlign: alignRight(c) ? 'right' : 'left' }}>
                {c === '' ? <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Actions</span> : c}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map(g => (
          <tbody key={g.month || 'all'}>
            {/* A month heading that reads as one (user, 2026-12-03: "hard to see the group for months"): a filled band with the
                dark bold name and its count — a divider, not the loudest thing on the page (redesign Q4). A run of empty
                months is one slim white line (Q2). */}
            {grouped && (g.emptyRun !== undefined ? (
              <tr style={{ background: '#fff', borderTop: '1px solid #e2e8f0' }}>
                <th colSpan={columns.length} scope="rowgroup" style={{ height: 36, padding: '0 16px 0 38px', textAlign: 'left', fontSize: 13, fontWeight: 400, color: '#64748b' }}>
                  {g.emptyRun} · Nothing planned
                </th>
              </tr>
            ) : (
              <tr style={{ background: '#f1f5f9', borderTop: '1px solid #e2e8f0' }}>
                <th colSpan={columns.length} scope="rowgroup" style={{ padding: 0, textAlign: 'left', fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  {heading(g, true)}
                </th>
              </tr>
            ))}
            {shown(g) && g.events.map(e => {
              const changeable = e.status !== 'CANCELLED' && e.phase !== 'PAST';
              const cancelled = e.status === 'CANCELLED';
              const content: Record<Column, React.ReactNode> = {
                // A date or a time never breaks over two lines (user, 2026-12-03).
                When: <WhenCell e={e} today={today} lead={upcoming ? 'countdown' : past ? 'past' : 'date'} yearShown={grouped ? Number(g.month.slice(0, 4)) : undefined} />,
                Event: <>
                  <Link to={eventPath(e.id)} style={{ fontWeight: 700, color: cancelled && upcoming ? '#64748b' : T.strong, textDecoration: 'none', overflowWrap: 'anywhere' }}>{e.title}</Link>
                  {(e.place || e.clashes.length > 0) && <span style={muted}>{e.place}{e.place && e.clashes.length > 0 ? ' · ' : ''}<ClashMark clashes={e.clashes} /></span>}
                </>,
                Status: <EventStatusPill status={e.status} phase={e.phase} lastDay={e.lastDay} today={today} />,
                Stage: e.stage && !(cancelled && upcoming) && <StageMeter stage={e.stage} position={e.stagePosition} />,
                // The row's actions (user, 2026-12-03) — the row itself doesn't open. Upcoming: the next stage. Planning: the
                // step that gets it confirmed. The rest in ⋯.
                '': (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {upcoming && e.stagePosition && <NextStageButton eventId={e.id} stageId={e.stageId} title={e.title} />}
                    {mode === 'planning' && <PlanStep e={e} onStep={onStep} />}
                    <MoreMenu size={28} label={`Actions for ${e.title}`} items={[
                      ...(changeable && canPlan ? [{ icon: faPen, label: 'Edit…', onClick: () => onStep({ kind: 'edit', id: e.id, title: e.title }) }] : []),
                      { icon: faArrowRight, label: 'Open event', onClick: () => onOpen(e.id) },
                      // Cancel a confirmed one from the list (user, 2026-12-03) — the event's own Cancel dialog asks the reason.
                      ...(e.status === 'CONFIRMED' && changeable && canPlan ? [{ icon: faBan, label: 'Cancel event…', danger: true, gap: true, onClick: () => onOpen(`${e.id}?ask=cancel`) }] : []),
                    ]} />
                  </span>
                ),
              };
              return (
                <tr key={e.id} className="row-hover" style={{ borderTop: `1px solid ${T.border}` }}>
                  {columns.map(c => (
                    <td key={c} style={{ ...cell, textAlign: alignRight(c) ? 'right' : 'left', ...(c === 'When' ? { fontVariantNumeric: 'tabular-nums' } : {}), ...(c === 'Stage' ? { maxWidth: 0 } : {}) }}>{content[c]}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
  );
}
