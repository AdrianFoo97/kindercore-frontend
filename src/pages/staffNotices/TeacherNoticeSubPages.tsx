import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  draftsKey, fetchDrafts, fetchNotice, fetchPastNotices, noticeKey, pastNoticesKey, type PastItem,
} from '../../api/staffNotices.js';
import EventRow from '../schoolEvents/EventRow.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import NoticeHistory from './NoticeHistory.js';
import { NoticeRow, NoticeSkeleton, STAFF_THEME as T, StateCard, cardStyle } from './NoticeParts.js';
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
      minHeight: '100vh', fontFamily: '"Nunito", "Segoe UI", Roboto, Arial, sans-serif', color: T.text, background: '#f8fafc',
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 16px', paddingLeft: 4, fontSize: isMobile ? 30 : 24, fontWeight: 800, color: '#334155', letterSpacing: '-0.02em' }}>{title}</h1>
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
  const skeleton = useDelayedFlag(q.isPending);
  // 15 at a time, more as the end comes near; Back from one returns to the same rows and place (BR-NB-69).
  const rows = useShownRows(!!q.data);
  const all = q.data ?? [];
  return (
    <Page title="Past notices">
      <div ref={rows.anchor}>
        {q.isPending ? (skeleton ? <NoticeSkeleton t={T} /> : null)
          : q.isError ? <StateCard t={T} title="Couldn’t load past notices." action={{ label: 'Retry', onClick: () => void q.refetch() }} />
          : all.length === 0 ? <StateCard t={T} title="No past notices." />
          : (
            <div style={cardStyle(T)}>
              {all.slice(0, rows.count).map((n: PastItem, i) => (n.type === 'EVENT'
                ? <EventRow key={n.id} e={n} t={T} endedOn={n.endedOn} divider={i > 0} onOpen={() => rows.openKeepingPlace(`/teachers/${id}/notices/events/${n.id}`)} />
                : <NoticeRow key={n.id} n={n} t={T} ended divider={i > 0} onOpen={() => rows.openKeepingPlace(`/teachers/${id}/notices/${n.id}`)} />
              ))}
            </div>
          )}
        {/* Only under the rows — never under the error card (it would keep "reaching" and climb to the end). */}
        {!q.isPending && !q.isError && rows.count < all.length && <LoadMoreSentinel key={rows.count} onReach={rows.showMore} />}
      </div>
    </Page>
  );
}

export function NoticeDraftsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: draftsKey, queryFn: fetchDrafts });
  const drafts = q.data ?? [];
  const skeleton = useDelayedFlag(q.isPending);
  return (
    <Page title="Drafts">
      {q.isPending ? (skeleton ? <NoticeSkeleton t={T} /> : null)
        : q.isError ? <StateCard t={T} title="Couldn’t load drafts." action={{ label: 'Retry', onClick: () => void q.refetch() }} />
        : drafts.length === 0 ? <StateCard t={T} title="No drafts." action={{ label: 'New notice', onClick: () => navigate(`/teachers/${id}/notices/new`) }} />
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
    </Page>
  );
}
