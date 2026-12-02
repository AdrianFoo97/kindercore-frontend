import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faCalendarDays, faClock, faClockRotateLeft, faHourglassHalf, faLocationDot, faUser } from '@fortawesome/free-solid-svg-icons';
import { ApiError } from '../../api/client.js';
import { fetchStaffEvent, markEventSeen, staffEventKey, type StaffEvent } from '../../api/schoolEvents.js';
import { noticeBoardKey, noticeUnreadKey, pastNoticesKey, type BoardItem } from '../../api/staffNotices.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import CategoryTile from '../staffNotices/CategoryTile.js';
import { NoticeText, STAFF_THEME as T, StateCard, StatusPill } from '../staffNotices/NoticeParts.js';
import { countdownLabel, isEventDay, longDatesLabel, shortDatesLabel, timesLabel } from './eventDisplay.js';

// Staff app → one school event (design spec G; BR-EV-13, 16, 18, 22, 23): one reading card on the violet wash — the
// Events tile and status, the title, the date with its countdown, the time, place and person in charge, each changed
// fact with what it was ("Was" struck out), Postponed / Cancelled bands with the reason, then the details. No footer or
// menu (managing is on the desktop). Opening it marks it seen — for the version on screen; a change meanwhile reloads it.

export default function TeacherEventPage() {
  const { id = '', eventId = '' } = useParams<{ id: string; eventId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const q = useQuery({ queryKey: staffEventKey(eventId), queryFn: () => fetchStaffEvent(eventId), retry: false });
  const spinner = useDelayedFlag(q.isPending);

  // Opening it = seen (BR-EV-23). The badge refreshes and the board row loses its dot. If it changed since it loaded
  // (409), reload it — the next render sends seen for the new version.
  const markedFor = useRef<string | null>(null);
  const { data, refetch } = q;
  useEffect(() => {
    if (!data || data.seen || markedFor.current === `${eventId}@${data.version}`) return;
    markedFor.current = `${eventId}@${data.version}`;
    markEventSeen(eventId, data.version).then(() => {
      void qc.invalidateQueries({ queryKey: noticeUnreadKey });
      void qc.invalidateQueries({ queryKey: pastNoticesKey });
      qc.setQueryData<BoardItem[]>(noticeBoardKey, items => items?.map(i => (i.type === 'EVENT' && i.id === eventId ? { ...i, seen: true } : i)));
    }).catch(err => {
      // Changed since it loaded: reload (then seen goes for the new version). Anything else: try again next render.
      if (err instanceof ApiError && err.status === 409) void refetch();
      else markedFor.current = null;
    });
  }, [data, refetch, eventId, qc]);

  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: 40,
      minHeight: '100vh', fontFamily: '"Nunito", "Segoe UI", Roboto, Arial, sans-serif', color: T.text, background: '#f8fafc',
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {q.isPending ? (spinner ? <LoadingSpinner /> : null)
          : q.isError && (q.error as { status?: number }).status === 404
            ? <StateCard t={T} title="This event isn’t available." body="It may have been cancelled or isn’t for you." action={{ label: 'Back to Notices', onClick: () => navigate(`/teachers/${id}/notices`) }} />
          : q.isError ? <StateCard t={T} title="Couldn’t load the event." action={{ label: 'Retry', onClick: () => void q.refetch() }} />
          : <EventCard e={q.data} />}
      </div>
    </div>
  );
}

function Fact({ icon, children }: { icon: typeof faClock; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
      <FontAwesomeIcon icon={icon} style={{ width: 16, fontSize: 14, color: '#64748b', marginTop: 3 }} />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

const Was = ({ children }: { children: React.ReactNode }) => (
  <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>Was <del>{children}</del></div>
);

function EventCard({ e }: { e: StaffEvent }) {
  const { isMobile } = useIsMobile();
  /** The reading size — as the notice page: 17 on a phone, 15 wider. */
  const size = isMobile ? 17 : 15;
  const today = todayInMalaysia();
  const stopped = e.status === 'POSTPONED' || e.status === 'CANCELLED';
  const past = e.phase === 'PAST';
  const countdown = !stopped && !past ? countdownLabel(e, today) : null;
  const was = e.changedFrom;
  const times = timesLabel(e);
  const wasTimes = was ? timesLabel(was) : null;
  const datesChanged = !!was && (was.firstDay !== e.firstDay || was.lastDay !== e.lastDay);
  const timesChanged = !!was && (was.startMinute !== e.startMinute || was.endMinute !== e.endMinute);
  const placeChanged = !!was && (was.place ?? null) !== (e.place ?? null);
  return (
    <article style={{ background: '#fff', border: '1px solid #eceef2', borderRadius: 16, padding: isMobile ? 20 : 24 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {e.category && <><CategoryTile color={e.category.color} icon={e.category.icon} size={28} /><span style={{ fontSize: 14, fontWeight: 700, color: '#334155' }}>{e.category.name}</span></>}
        {e.status === 'CANCELLED' && <StatusPill icon={faBan} label="Cancelled" fg="#b91c1c" bg="#fef2f2" />}
        {e.status === 'POSTPONED' && <StatusPill icon={faHourglassHalf} label="Postponed" fg="#b45309" bg="#fffbeb" />}
        {!stopped && !past && was && <StatusPill icon={faClockRotateLeft} label="Changed" fg="#b45309" bg="#fffbeb" />}
        {past && e.status !== 'CANCELLED' && <StatusPill icon={faClock} label={`Ended ${shortDatesLabel({ firstDay: e.lastDay, lastDay: e.lastDay }, today)}`} fg="#475569" bg="#f1f5f9" />}
      </div>
      <h1 style={{ margin: '12px 0 0', fontSize: 22, fontWeight: 800, color: T.strong, overflowWrap: 'anywhere' }}>{e.title}</h1>

      {stopped && (
        <div style={{ marginTop: 12, padding: '12px 16px', borderRadius: 12, background: e.status === 'CANCELLED' ? '#fef2f2' : '#fffbeb', color: e.status === 'CANCELLED' ? '#991b1b' : '#78350f', fontSize: 14, lineHeight: 1.5 }}>
          <FontAwesomeIcon icon={e.status === 'CANCELLED' ? faBan : faHourglassHalf} style={{ marginRight: 6, color: e.status === 'CANCELLED' ? '#b91c1c' : '#b45309' }} />
          <strong>{e.status === 'CANCELLED' ? 'Cancelled.' : 'Postponed. New date to come.'}</strong>{e.reason ? ` ${e.reason}` : ''}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
        <Fact icon={faCalendarDays}>
          {stopped
            ? <div style={{ fontSize: size, color: '#64748b' }}>Was <del>{longDatesLabel(e)}</del></div>
            : <>
              <div style={{ fontSize: size, color: '#334155' }}>{longDatesLabel(e)}</div>
              {countdown && <div style={{ fontSize: 13, fontWeight: 700, color: isEventDay(e, today) ? T.accent : '#64748b', marginTop: 2 }}>{countdown}</div>}
              {datesChanged && was && <Was>{longDatesLabel(was)}</Was>}
            </>}
        </Fact>
        {(times || (timesChanged && wasTimes)) && !stopped && (
          <Fact icon={faClock}>
            <div style={{ fontSize: size, color: '#334155' }}>{times ?? 'No set times'}</div>
            {timesChanged && wasTimes && <Was>{wasTimes}</Was>}
          </Fact>
        )}
        {(e.place || (placeChanged && was?.place)) && !stopped && (
          <Fact icon={faLocationDot}>
            <div style={{ fontSize: size, color: '#334155' }}>{e.place ?? 'No place set'}</div>
            {placeChanged && was?.place && <Was>{was.place}</Was>}
          </Fact>
        )}
        {e.inChargeName && <Fact icon={faUser}><div style={{ fontSize: size, color: '#334155' }}>Ask {e.inChargeName}</div></Fact>}
      </div>

      {e.body && <div style={{ borderTop: '1px solid #eceef2', marginTop: 16, paddingTop: 16 }}><NoticeText text={e.body} t={T} size={size} /></div>}
    </article>
  );
}
