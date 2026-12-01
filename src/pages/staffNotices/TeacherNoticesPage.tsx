import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faPlus } from '@fortawesome/free-solid-svg-icons';
import {
  POST_NOTICES_VIEW, fetchBoard, fetchUnread, invalidateStaffNotices, markNewsSeen, noticeBoardKey,
  noticeUnreadKey, type BoardNews,
} from '../../api/staffNotices.js';
import { SCHOOL_NEWS_KEY, hideSchoolNews } from '../../api/schoolNews.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import TeacherFab, { TEACHER_FAB_CLEARANCE } from '../../components/common/TeacherFab.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useToast } from '../../components/common/Toast.js';
import { MODULES } from '../../constants/authModules.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { NoticeGroups, NoticeSkeleton, STAFF_THEME as T, StateCard, cardStyle } from './NoticeParts.js';

// Staff app → Notices (a tab): what management has posted for you, and the school news (requirement
// staff-noticeboard.md; design spec A). Groups: To confirm, Pinned, Latest. A school-news post counts as seen once it's
// shown here — its dot shows for this visit (the board answers with the state from before it), the seen call goes after
// drawing, and only the tab badge refreshes. Posters get "New notice", Drafts and the counts.

export default function TeacherNoticesPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const highlight = params.get('news');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { hasView, hasModule } = usePermissions();
  const poster = hasView(POST_NOTICES_VIEW);
  const board = useQuery({ queryKey: noticeBoardKey, queryFn: fetchBoard, refetchOnWindowFocus: 'always' });
  // The badge's summary also says how many drafts there are (posters) — the same query as the tab badge.
  const summary = useQuery({ queryKey: noticeUnreadKey, queryFn: fetchUnread });
  const draftCount = poster ? summary.data?.drafts ?? 0 : 0;
  const showSkeleton = useDelayedFlag(board.isPending);

  // School news shown in this list is now seen (BR-NB-39) — after it's drawn; only the badge refreshes, so the dots stay.
  const sentFor = useRef<string>('');
  useEffect(() => {
    const unseen = (board.data ?? []).filter((i): i is BoardNews => i.type === 'SCHOOL_NEWS' && !i.seen).map(i => i.id);
    const key = unseen.join(',');
    if (!unseen.length || sentFor.current === key) return;
    sentFor.current = key;
    void markNewsSeen(unseen).then(() => qc.invalidateQueries({ queryKey: noticeUnreadKey })).catch(() => { /* tried again next visit */ });
  }, [board.data, qc]);

  // From the bell: scroll to that post (it fades a tint for 1.5 s — CSS below).
  useEffect(() => {
    if (highlight && board.data) document.getElementById(`news-${highlight}`)?.scrollIntoView({ block: 'center' });
  }, [highlight, board.data]);

  const [hiding, setHiding] = useState<BoardNews | null>(null);
  const hide = useMutation({
    mutationFn: (n: BoardNews) => hideSchoolNews(n.id),
    onSuccess: () => {
      setHiding(null);
      showToast('Hidden for everyone');
      void qc.invalidateQueries({ queryKey: SCHOOL_NEWS_KEY });
      void invalidateStaffNotices(qc);
    },
    onError: (e: unknown) => showToast(e instanceof Error ? e.message : 'Couldn’t hide it.', 'error'),
  });

  const items = board.data ?? [];
  const newNotice = () => navigate(`/teachers/${id}/notices/new`);
  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32,
      paddingBottom: isMobile && poster ? 40 + TEACHER_FAB_CLEARANCE : 40, minHeight: '100vh',
      fontFamily: '"Nunito", "Segoe UI", Roboto, Arial, sans-serif', color: T.text, background: '#f8fafc',
    }}>
      <style>{`
        .notice-flash { animation: notice-flash 1.5s ease-out; }
        @keyframes notice-flash { from { background: ${T.soft}; } to { background: transparent; } }
        @media (prefers-reduced-motion: reduce) { .notice-flash { animation: none; } }
      `}</style>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 16px' }}>
          <h1 style={{ flex: 1, margin: 0, paddingLeft: 4, fontSize: isMobile ? 30 : 24, fontWeight: 800, color: '#334155', letterSpacing: '-0.02em' }}>Notices</h1>
          {poster && !isMobile && (
            <button type="button" onClick={newNotice} style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 36, padding: '0 14px', border: 'none', borderRadius: 10,
              background: T.accent, color: '#fff', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
            }}><FontAwesomeIcon icon={faPlus} style={{ fontSize: 12 }} /> New notice</button>
          )}
        </div>
        {poster && isMobile && <TeacherFab label="New notice" onClick={newNotice} />}

        {/* loading → error (Retry) → empty → content */}
        {board.isPending ? (showSkeleton ? <NoticeSkeleton t={T} /> : null)
          : board.isError ? <StateCard t={T} title="Couldn’t load notices." action={{ label: 'Retry', onClick: () => void board.refetch() }} />
          : items.length === 0 ? <StateCard t={T} title="No notices yet." action={poster ? { label: 'New notice', onClick: newNotice } : undefined} />
          : <NoticeGroups items={items} t={T} highlightNews={highlight} onOpen={nid => navigate(`/teachers/${id}/notices/${nid}`)}
              onHideNews={hasModule(MODULES.STUDENTS) ? setHiding : undefined} />}

        {!board.isPending && !board.isError && (
          <div style={{ ...cardStyle(T), marginTop: items.length ? 0 : 16 }}>
            {poster && draftCount > 0 && <LinkRow label="Drafts" count={draftCount} onClick={() => navigate(`/teachers/${id}/notices/drafts`)} />}
            <LinkRow label="Past notices" divider={poster && draftCount > 0} onClick={() => navigate(`/teachers/${id}/notices/past`)} />
          </div>
        )}
      </div>
      {hiding && (
        <ConfirmDialog title="Hide this news for everyone?" message="It comes off Home and Notices for every staff member." confirmLabel="Hide" destructive
          loading={hide.isPending} onConfirm={() => hide.mutate(hiding)} onCancel={() => setHiding(null)} />
      )}
    </div>
  );
}

function LinkRow({ label, count, divider, onClick }: { label: string; count?: number; divider?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="tap" style={{
      display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 48, padding: '0 14px 0 22px', textAlign: 'left',
      border: 'none', borderTop: divider ? `1px solid ${T.border}` : 'none', background: 'transparent', cursor: 'pointer', font: 'inherit',
      fontSize: 15, fontWeight: 600, color: '#334155', WebkitTapHighlightColor: 'transparent',
    }}>
      <span style={{ flex: 1 }}>{label}</span>
      {count !== undefined && <span style={{ fontSize: 13, color: T.muted, fontVariantNumeric: 'tabular-nums' }}>{count}</span>}
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8' }} />
    </button>
  );
}
