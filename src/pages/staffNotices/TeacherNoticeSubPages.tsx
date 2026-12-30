import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { faClockRotateLeft, faPenToSquare } from '@fortawesome/free-solid-svg-icons';
import {
  draftsKey, fetchDrafts, fetchNotice, fetchPastNotices, noticeKey, pastNoticesKey, type PastItem,
} from '../../api/staffNotices.js';
import EventRow from '../schoolEvents/EventRow.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { STAFF_H1 } from '../../components/common/staffTheme.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import NoticeHistory from './NoticeHistory.js';
import { NoticeRow, NoticeSkeleton, PoolRow, RefreshFailedLine, STAFF_THEME as T, SchoolNewsRow, StateCard, cardStyle } from './NoticeParts.js';
import NoticeReadList from './NoticeReadList.js';
import { whenLabel } from './noticeDisplay.js';
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import { useShownRows } from './useShownRows.js';

// Staff app → Notices' spokes (design spec C, D, E): Read list, History, Past notices, Drafts. Each has the top bar's
// back chevron and keeps the Notices tab lit.

/** A spoke page with its own heading (the top bar's at-rest title is off on staff-app pages). */
function Page({ title, children }: { title: string; children: React.ReactNode }) {
  const { isMobile } = useIsMobile();
  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: 40,
      minHeight: '100vh', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: T.text, background: '#f8fafc',
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4, fontSize: isMobile ? 30 : 24 }}>{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function NoticeReadListPage() {
  const { noticeId = '' } = useParams<{ noticeId: string }>();
  const n = useQuery({ queryKey: noticeKey(noticeId), queryFn: () => fetchNotice(noticeId) });
  return <Page title="Read list"><NoticeReadList noticeId={noticeId} title={n.data?.title ?? ''} t={T} /></Page>;
}

export function NoticeHistoryPage() {
  const { noticeId = '' } = useParams<{ noticeId: string }>();
  return <Page title="History"><NoticeHistory noticeId={noticeId} t={T} /></Page>;
}

export function PastNoticesPage() {
  const { id = '' } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: pastNoticesKey, queryFn: fetchPastNotices });
  // The card only when nothing has loaded (kept through Retry); a failed refresh keeps the rows, with a line under them.
  const load = useFailedLoad(q);
  const skeleton = useDelayedFlag(q.isPending);
  // 15 at a time, more as the end comes near; Back from one returns to the same rows and place (BR-NB-69).
  const rows = useShownRows(!!q.data);
  const all = q.data ?? [];
  return (
    <Page title="Past notices">
      <div ref={rows.anchor}>
        {load.failed ? <StateCard t={T} tone="error" title="Couldn’t load past notices." action={{ label: 'Retry', onClick: load.retry, busy: load.retrying }} />
          : q.isPending ? (skeleton ? <NoticeSkeleton t={T} /> : null)
          : all.length === 0 ? <StateCard t={T} icon={faClockRotateLeft} title="No past notices." />
          : (
            <div style={cardStyle(T)}>
              {all.slice(0, rows.count).map((n: PastItem, i) => <PastRow key={`${n.type}-${n.id}`} n={n} divider={i > 0} open={rows.openKeepingPlace} staffId={id} />)}
            </div>
          )}
        {/* Only under the rows — never under the error card (it would keep "reaching" and climb to the end). */}
        {!load.failed && !!q.data && rows.count < all.length && <LoadMoreSentinel key={rows.count} onReach={rows.showMore} />}
        {q.isError && q.data && <RefreshFailedLine t={T} what="past notices" onRetry={() => void q.refetch()} />}
      </div>
    </Page>
  );
}

/**
 * One Past notices row, never unread (design): the board's rows, each with the day it left the board. Enrolment news and
 * Team pool rows are read-only — no tile pop, no Hide; a Team pool row still opens My Pay.
 */
function PastRow({ n, divider, open, staffId }: { n: PastItem; divider: boolean; open: (to: string) => void; staffId: string }) {
  switch (n.type) {
    case 'EVENT': return <EventRow e={{ ...n, seen: true }} t={T} endedOn={n.endedOn} divider={divider} onOpen={() => open(`/teachers/${staffId}/notices/events/${n.id}`)} />;
    case 'SCHOOL_NEWS': return <SchoolNewsRow n={{ ...n, seen: true }} t={T} endedOn={n.endedOn} divider={divider} />;
    case 'TEAM_POOL': return <PoolRow p={n} t={T} endedOn={n.endedOn} divider={divider} onOpen={() => open(`/teachers/${staffId}/my-compensation/pools?quarter=${encodeURIComponent(n.quarter)}&from=notices`)} />;
    default: return <NoticeRow n={{ ...n, seen: true }} t={T} endedOn={n.endedOn} divider={divider} onOpen={() => open(`/teachers/${staffId}/notices/${n.id}`)} />;
  }
}

export function NoticeDraftsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: draftsKey, queryFn: fetchDrafts });
  const load = useFailedLoad(q);
  const drafts = q.data ?? [];
  const skeleton = useDelayedFlag(q.isPending);
  return (
    <Page title="Drafts">
      {load.failed ? <StateCard t={T} tone="error" title="Couldn’t load drafts." action={{ label: 'Retry', onClick: load.retry, busy: load.retrying }} />
        : q.isPending ? (skeleton ? <NoticeSkeleton t={T} /> : null)
        : drafts.length === 0 ? <StateCard t={T} icon={faPenToSquare} title="No drafts." action={{ label: 'New notice', onClick: () => navigate(`/teachers/${id}/notices/new`) }} />
        : (
          <div style={cardStyle(T)}>
            {drafts.map((d, i) => (
              <button key={d.id} type="button" className="tap" onClick={() => navigate(`/teachers/${id}/notices/${d.id}/edit`)} style={{
                display: 'block', width: '100%', textAlign: 'left', padding: '12px 14px 12px 22px', minHeight: 44, border: 'none',
                borderTop: i ? `1px solid ${T.border}` : 'none', background: 'transparent', cursor: 'pointer', font: 'inherit',
              }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: T.text }}>{d.title}</span>
                <span style={{ display: 'block', fontSize: 12, color: T.muted, marginTop: 2 }}>Edited {whenLabel(d.updatedAt)}{d.updatedByName ? ` by ${d.updatedByName}` : ''}</span>
              </button>
            ))}
          </div>
        )}
      {q.isError && q.data && <RefreshFailedLine t={T} what="drafts" onRetry={() => void q.refetch()} />}
    </Page>
  );
}
