import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faChevronRight, faCircleExclamation, faPlus } from '@fortawesome/free-solid-svg-icons';
import { fetchManagedEvents, managedEventsKey, type ManagedEventRow } from '../../api/schoolEvents.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { ADMIN_THEME as T, StateCard, cardStyle, eyebrow } from '../staffNotices/NoticeParts.js';
import { countdownLabel, isEventDay, shortDatesLabel, timesLabel } from './eventDisplay.js';
import { ClashMark, EVENTS_PATH, EventStatusPill, eventPath, useAudienceLabel } from './EventParts.js';

// Operation → Planning → School Events (design spec B; BR-EV-31): Planning first (what needs the manager next), then
// Upcoming (Confirmed, Postponed last); past and cancelled behind a quiet row (?view=past, so Back works). Managers only.

const PAST_PAGE = 50;

export default function SchoolEventsPage() {
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const [params, setParams] = useSearchParams();
  const past = params.get('view') === 'past';
  const today = todayInMalaysia();
  const upcoming = useQuery({ queryKey: managedEventsKey('upcoming'), queryFn: () => fetchManagedEvents('upcoming'), enabled: !past });
  const ended = useQuery({ queryKey: managedEventsKey('past'), queryFn: () => fetchManagedEvents('past') });
  const q = past ? ended : upcoming;
  const spinner = useDelayedFlag(q.isPending);
  const forLabel = useAudienceLabel();
  const add = () => navigate(`${EVENTS_PATH}/new`);
  const rows = q.data?.events ?? [];
  const planning = rows.filter(e => e.status === 'PLANNING');
  const coming = rows.filter(e => e.status !== 'PLANNING');
  const pastCount = ended.data?.events.length ?? 0;
  const [limit, more] = [Number(params.get('n')) || PAST_PAGE, () => setParams({ view: 'past', n: String((Number(params.get('n')) || PAST_PAGE) + PAST_PAGE) }, { replace: true })];

  return (
    <div style={{ padding: isMobile ? '20px 16px 40px' : '24px 32px 48px', minHeight: '100vh', background: '#f8fafc' }}>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <h1 style={{ flex: 1, margin: 0, fontSize: 24, fontWeight: 800, color: T.strong }}>School events</h1>
          <button type="button" onClick={add} style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: isMobile ? 44 : 36, padding: '0 14px', border: 'none', borderRadius: 8,
            background: T.accent, color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
          }}><FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> Add event</button>
        </div>
        {past && (
          <Link to={EVENTS_PATH} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, marginBottom: 8, color: T.accent, fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>
            <FontAwesomeIcon icon={faArrowLeft} /> All events
          </Link>
        )}

        {q.isPending ? (spinner ? <LoadingSpinner /> : null)
          : q.isError ? <StateCard t={T} title="Couldn’t load events." action={{ label: 'Retry', onClick: () => void q.refetch() }} />
          : past ? (
            rows.length === 0 ? <StateCard t={T} title="No past events." /> : (
              <section>
                <div style={eyebrow(T)}>Past and cancelled</div>
                <EventTable rows={rows.slice(0, limit)} past today={today} forLabel={forLabel} mobile={isMobile} onOpen={id => navigate(eventPath(id))} />
                {rows.length > limit && (
                  <button type="button" onClick={more} style={{ marginTop: 12, minHeight: 36, padding: '0 14px', borderRadius: 999, border: 'none', background: T.soft, color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                    Show {Math.min(PAST_PAGE, rows.length - limit)} more
                  </button>
                )}
              </section>
            ))
          : rows.length === 0 ? <StateCard t={T} title={pastCount ? 'Nothing coming up.' : 'No events yet.'} action={{ label: 'Add event', onClick: add }} />
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              {planning.length > 0 && (
                <section>
                  <div style={eyebrow(T)}>Planning</div>
                  <div style={{ fontSize: 12, color: '#64748b', margin: '-4px 2px 8px' }}>Not shown to staff until confirmed.</div>
                  <EventTable rows={planning} today={today} forLabel={forLabel} mobile={isMobile} onOpen={id => navigate(eventPath(id))} />
                </section>
              )}
              {coming.length > 0 && (
                <section>
                  <div style={eyebrow(T)}>Upcoming</div>
                  <EventTable rows={coming} today={today} forLabel={forLabel} mobile={isMobile} onOpen={id => navigate(eventPath(id))} />
                </section>
              )}
            </div>
          )}

        {!past && pastCount > 0 && (
          <button type="button" onClick={() => setParams({ view: 'past' })} style={{
            display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, marginTop: 16, padding: '0 14px', border: `1px solid ${T.border}`,
            borderRadius: T.radius, background: '#fff', color: T.text, fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left',
          }}>
            <span style={{ flex: 1 }}>Past and cancelled</span>
            <span style={{ color: T.muted, fontVariantNumeric: 'tabular-nums' }}>{pastCount}</span>
            <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 11, color: '#94a3b8' }} />
          </button>
        )}
      </div>
      <style>{'.row-hover:hover { background: #f8fafc; }'}</style>
    </div>
  );
}

const cell: React.CSSProperties = { padding: '10px 14px', color: '#334155', verticalAlign: 'top' };
const muted: React.CSSProperties = { display: 'block', fontSize: 12, color: '#64748b', marginTop: 2 };

/** Postponed shows "Was <told dates>"; the dates column otherwise reads the event's own. */
const datesOf = (e: ManagedEventRow, today: string) =>
  e.status === 'POSTPONED' && e.announced ? `Was ${shortDatesLabel(e.announced, today)}` : shortDatesLabel(e, today);

function Starts({ e, today }: { e: ManagedEventRow; today: string }) {
  if (e.status === 'POSTPONED' || e.status === 'CANCELLED' || e.phase === 'PAST') return <EventStatusPill status={e.status} phase={e.phase} lastDay={e.lastDay} today={today} />;
  if (e.status === 'PLANNING' && e.firstDay < today) return <span style={{ color: '#b45309', fontWeight: 600 }}><FontAwesomeIcon icon={faCircleExclamation} /> Date passed</span>;
  const label = countdownLabel(e, today);
  return <span style={{ fontWeight: 700, color: isEventDay(e, today) ? T.accent : '#334155' }}>{label?.startsWith('On now') ? 'On now' : label}</span>;
}

function ForCell({ e, forLabel }: { e: ManagedEventRow; forLabel: (a: ManagedEventRow['audience']) => string }) {
  return e.audienceCount === 0
    ? <span style={{ color: '#b45309' }}><FontAwesomeIcon icon={faCircleExclamation} /> No staff match</span>
    : <>{forLabel(e.audience)}</>;
}

function EventTable({ rows, today, forLabel, mobile, onOpen, past = false }: {
  rows: ManagedEventRow[]; today: string; forLabel: (a: ManagedEventRow['audience']) => string; mobile: boolean; onOpen: (id: string) => void; past?: boolean;
}) {
  if (mobile) {
    return (
      <div style={cardStyle(T)}>
        {rows.map((e, i) => (
          <Link key={e.id} to={eventPath(e.id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', minHeight: 44, textDecoration: 'none', color: 'inherit', borderTop: i ? `1px solid ${T.border}` : 'none' }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: T.strong }}>{e.title}</span>
                <span style={{ fontSize: 13, flexShrink: 0 }}><Starts e={e} today={today} /></span>
              </span>
              <span style={muted}>{datesOf(e, today)}{timesLabel(e) ? ` · ${timesLabel(e)}` : ''}</span>
              <span style={muted}><ForCell e={e} forLabel={forLabel} />{e.clashes.length > 0 && <> · <ClashMark clashes={e.clashes} /></>}</span>
            </span>
            <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: '#94a3b8' }} />
          </Link>
        ))}
      </div>
    );
  }
  return (
    <div style={cardStyle(T)}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
        <colgroup><col /><col style={{ width: 190 }} /><col style={{ width: 170 }} /><col style={{ width: 130 }} /><col style={{ width: 28 }} /></colgroup>
        <thead>
          <tr style={{ textAlign: 'left', color: T.muted, fontSize: 12 }}>
            {['Event', 'Date', 'For', past ? 'Outcome' : 'Starts'].map((c, i) => (
              <th key={c} style={{ padding: '10px 14px', fontWeight: 700, borderBottom: `1px solid ${T.border}`, textAlign: i === 3 ? 'right' : 'left' }}>{c}</th>
            ))}
            <th style={{ borderBottom: `1px solid ${T.border}` }} />
          </tr>
        </thead>
        <tbody>
          {rows.map(e => (
            <tr key={e.id} className="row-hover" onClick={() => onOpen(e.id)} style={{ cursor: 'pointer', borderTop: `1px solid ${T.border}` }}>
              <td style={cell}>
                <Link to={eventPath(e.id)} onClick={ev => ev.stopPropagation()} style={{ fontWeight: 700, color: T.strong, textDecoration: 'none', overflowWrap: 'anywhere' }}>{e.title}</Link>
                {(e.place || e.clashes.length > 0) && (
                  <span style={muted}>{e.place}{e.place && e.clashes.length > 0 ? ' · ' : ''}<ClashMark clashes={e.clashes} /></span>
                )}
              </td>
              <td style={{ ...cell, fontVariantNumeric: 'tabular-nums' }}>
                <span style={e.status === 'POSTPONED' ? { color: '#64748b' } : undefined}>{datesOf(e, today)}</span>
                {timesLabel(e) && <span style={muted}>{timesLabel(e)}</span>}
              </td>
              <td style={cell}><ForCell e={e} forLabel={forLabel} /></td>
              <td style={{ ...cell, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                {past ? (e.status === 'CANCELLED' ? <EventStatusPill status={e.status} phase={e.phase} lastDay={e.lastDay} today={today} /> : <span style={{ color: '#64748b' }}>Ended</span>)
                  : <Starts e={e} today={today} />}
              </td>
              <td style={{ ...cell, color: '#94a3b8' }}><FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 11 }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
