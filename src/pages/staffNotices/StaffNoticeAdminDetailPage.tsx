import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { fetchNotice, invalidateStaffNotices, noticeKey, restoreNotice } from '../../api/staffNotices.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import CategoryTile from './CategoryTile.js';
import { NoticeMenu } from './NoticeMenu.js';
import NoticeHistory from './NoticeHistory.js';
import { ADMIN_THEME as T, NoticeFiles, NoticeText, StateCard, cardStyle, eyebrow } from './NoticeParts.js';
import NoticeReadList from './NoticeReadList.js';
import { dateLabel, dateTimeLabel, dayLabel, effectiveLabel } from './noticeDisplay.js';

// HRMS → Staff notices → one notice (design spec G): the notice, its read list (with Remind) and its history in one
// column; Edit and ⋯ (Pin, Withdraw…, Delete…) at the top. A withdrawn one says so and offers "Put back".

export default function StaffNoticeAdminDetailPage() {
  const { noticeId = '' } = useParams<{ noticeId: string }>();
  const navigate = useNavigate();
  const goBack = useGoBack('/hr/staff-notices');
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const q = useQuery({ queryKey: noticeKey(noticeId), queryFn: () => fetchNotice(noticeId), retry: false });
  const putBack = useMutation({
    mutationFn: () => restoreNotice(noticeId),
    onSuccess: () => { showToast('Put back'); void invalidateStaffNotices(qc); },
    onError: (e: unknown) => showToast(e instanceof Error ? e.message : 'Couldn’t put it back.', 'error'),
  });
  const n = q.data;
  return (
    <div style={{ padding: '24px 32px 48px', minHeight: '100vh', background: '#f8fafc' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <button type="button" onClick={goBack} style={{ minHeight: 36, padding: 0, border: 'none', background: 'transparent', color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer', marginBottom: 8 }}>
          <FontAwesomeIcon icon={faArrowLeft} /> Back
        </button>
        {q.isPending ? <LoadingSpinner />
          : q.isError || !n ? <StateCard t={T} title="This notice isn’t available." body="It may have been deleted." />
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              {n.status === 'WITHDRAWN' && (
                <div style={{ padding: '12px 14px', borderRadius: 10, background: '#f1f5f9', color: '#334155', fontSize: 14 }}>
                  Withdrawn{n.updatedByName ? ` by ${n.updatedByName}` : ''}{n.withdrawnAt ? ` on ${dayLabel(n.withdrawnAt)}` : ''}. Staff can’t see it.
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: T.strong, overflowWrap: 'anywhere' }}>{n.title}</h1>
                  {/* Desktop: category · poster line (gap 4 + the "·" matches the " · " spacing inside it). Phone: the category
                      on its own line, so a wrap never leaves a "·" hanging at a line end. */}
                  <div style={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', flexWrap: 'wrap', gap: isMobile ? 6 : 4, fontSize: 13, color: T.muted, marginTop: 6 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, color: '#334155' }}>
                      <CategoryTile color={n.category.color} icon={n.category.icon} />{n.category.name}
                    </span>
                    {!isMobile && <span aria-hidden>·</span>}
                    <span>{[n.postedByName, n.postedAt && dateTimeLabel(n.postedAt), n.editedAt && `Edited ${dayLabel(n.editedAt)}`].filter(Boolean).join(' · ')}</span>
                  </div>
                  <div style={{ fontSize: 13, color: T.muted, marginTop: 2 }}>
                    {[n.pinned && 'Pinned', n.showUntil ? `Until ${dateLabel(n.showUntil)}` : 'No end date', n.effectiveFrom && effectiveLabel(n.effectiveFrom)].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {n.status === 'WITHDRAWN' ? (
                  <button type="button" onClick={() => putBack.mutate()} disabled={putBack.isPending} style={btn(true)}>{putBack.isPending ? 'Putting back…' : 'Put back'}</button>
                ) : (
                  <button type="button" onClick={() => navigate(`/hr/staff-notices/${n.id}/edit`)} style={btn(false)}>Edit</button>
                )}
                <NoticeMenu n={n} base="/hr/staff-notices" onGone={goBack} admin t={T} />
              </div>
              <div style={{ ...cardStyle(T), padding: 24 }}>
                <NoticeText text={n.body} t={T} size={15} />
                <NoticeFiles noticeId={n.id} files={n.attachments} t={T} />
              </div>
              <section><div style={eyebrow(T)}>Read list</div><NoticeReadList noticeId={n.id} title={n.title} t={T} embedded /></section>
              <section><div style={eyebrow(T)}>History</div><NoticeHistory noticeId={n.id} t={T} /></section>
            </div>
          )}
      </div>
    </div>
  );
}

const btn = (filled: boolean): React.CSSProperties => ({
  minHeight: 36, padding: '0 14px', borderRadius: 8, border: filled ? 'none' : `1px solid ${T.border}`, background: filled ? T.accent : '#fff',
  color: filled ? '#fff' : '#334155', fontSize: 13, fontWeight: 700, cursor: 'pointer',
});
