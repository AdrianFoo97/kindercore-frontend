import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronRight, faCircleExclamation, faPlus } from '@fortawesome/free-solid-svg-icons';
import { fetchNoticeCategories, noticeCategoriesKey, type NoticeCategory } from '../../api/staffNoticeCategories.js';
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
import CategoryTile from './CategoryTile.js';
import { NoticeGroups, NoticeSkeleton, STAFF_THEME as T, StateCard, cardStyle } from './NoticeParts.js';
import { emptyCategoryLabel, filterBoard, hiddenWaitingLabel } from './noticeDisplay.js';

// Staff app → Notices (a tab): what management has posted for you, and the school news (requirement
// staff-noticeboard.md; design spec A). Groups: To confirm, Pinned, Latest. A school-news post counts as seen once it's
// shown here — its dot shows for this visit (the board answers with the state from before it), the seen call goes after
// drawing, and only the tab badge refreshes. Posters get "New notice", Drafts and the counts.

export default function TeacherNoticesPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const highlight = params.get('news');
  // The category filter lives in the address (replace): Back from a notice keeps it; the tab, Home and the bell link to
  // the bare address, so entering the tab starts on All categories (BR-NB-60).
  const chosen = params.get('category');
  const setChosen = (categoryId: string | null) => {
    const next = new URLSearchParams(params);
    if (categoryId) next.set('category', categoryId); else next.delete('category');
    setParams(next, { replace: true });
  };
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
  const categoryList = useQuery({ queryKey: noticeCategoriesKey, queryFn: fetchNoticeCategories });
  const categories = categoryList.data?.categories ?? [];
  const category = chosen ? categories.find(c => c.id === chosen) : undefined;
  // Back to All categories when the chosen one was deleted meanwhile (or a stale link), or when the list can't load —
  // the whole board then shows, openly unfiltered (what's shown may be marked seen; nothing is hidden).
  useEffect(() => {
    if (chosen && ((categoryList.isSuccess && !category) || categoryList.isError)) setChosen(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setChosen is rebuilt every render; these decide it
  }, [chosen, categoryList.isSuccess, categoryList.isError, category]);

  const items = board.data ?? [];
  // Filter by the id in the address, never by the looked-up category (still loading on a fresh visit): drawing the
  // unfiltered board first would mark hidden school news as seen (BR-NB-59). An unknown id empties it until dropped above.
  const { shown, hiddenWaiting } = filterBoard(items, chosen);
  const waitingForList = !!chosen && categoryList.isPending;

  // School news shown in this list is now seen (BR-NB-39) — after it's drawn; only the badge refreshes, so the dots stay.
  // Only what the filter shows: hidden news stays unread until it's shown (BR-NB-59).
  const sentFor = useRef<string>('');
  // Nothing while the skeleton stands in for a filtered board (the rows aren't on screen yet).
  const unseenShown = waitingForList ? '' : shown.filter((i): i is BoardNews => i.type === 'SCHOOL_NEWS' && !i.seen).map(i => i.id).join(',');
  useEffect(() => {
    if (!unseenShown || sentFor.current === unseenShown) return;
    sentFor.current = unseenShown;
    void markNewsSeen(unseenShown.split(',')).then(() => qc.invalidateQueries({ queryKey: noticeUnreadKey })).catch(() => { /* tried again next visit */ });
  }, [unseenShown, qc]);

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

  const newNotice = () => navigate(`/teachers/${id}/notices/new`);
  const showAll = () => setChosen(null);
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
          <h1 style={{ margin: 0, paddingLeft: 4, fontSize: isMobile ? 30 : 24, fontWeight: 800, color: '#334155', letterSpacing: '-0.02em' }}>Notices</h1>
          {/* The filter — hidden while the board itself is empty (nothing to filter). */}
          {items.length > 0 && categories.length > 0 && <CategoryFilter categories={categories} value={category ?? null} onChange={setChosen} />}
          <span style={{ flex: 1 }} />
          {poster && !isMobile && (
            <button type="button" onClick={newNotice} style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 36, padding: '0 14px', border: 'none', borderRadius: 10,
              background: T.accent, color: '#fff', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
            }}><FontAwesomeIcon icon={faPlus} style={{ fontSize: 12 }} /> New notice</button>
          )}
        </div>
        {poster && isMobile && <TeacherFab label="New notice" onClick={newNotice} />}

        {/* loading → error (Retry) → empty → content */}
        {/* A filter never hides a confirmation silently (BR-NB-58). */}
        {hiddenWaiting > 0 && (
          <div role="status" style={{
            display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '-4px 0 16px', padding: 12, borderRadius: 12,
            background: '#fffbeb', border: '1px solid #fcd34d', color: '#78350f', fontSize: 14, lineHeight: 1.45,
          }}>
            <FontAwesomeIcon icon={faCircleExclamation} style={{ color: '#b45309' }} />
            <span style={{ flex: 1, minWidth: 180 }}>{hiddenWaitingLabel(hiddenWaiting)}</span>
            <button type="button" onClick={showAll} style={{
              minHeight: 44, padding: '0 8px', border: 'none', background: 'transparent', color: T.accent, fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
            }}>Show all</button>
          </div>
        )}

        {board.isPending || waitingForList ? (showSkeleton || waitingForList ? <NoticeSkeleton t={T} /> : null)
          : board.isError ? <StateCard t={T} title="Couldn’t load notices." action={{ label: 'Retry', onClick: () => void board.refetch() }} />
          : items.length === 0 ? <StateCard t={T} title="No notices yet." action={poster ? { label: 'New notice', onClick: newNotice } : undefined} />
          // With the banner up, its "Show all" is the one way back — no second button here.
          : shown.length === 0 && category ? <StateCard t={T} title={emptyCategoryLabel(category)} action={hiddenWaiting > 0 ? undefined : { label: 'Show all categories', onClick: showAll }} />
          : shown.length === 0 && chosen ? null
          : <NoticeGroups items={shown} t={T} highlightNews={highlight} onOpen={nid => navigate(`/teachers/${id}/notices/${nid}`)}
              onOpenEvent={eid => navigate(`/teachers/${id}/notices/events/${eid}`)}
              onHideNews={hasModule(MODULES.STUDENTS) ? setHiding : undefined} />}

        {!board.isPending && !board.isError && (
          <div style={{ ...cardStyle(T), marginTop: shown.length ? 0 : 16 }}>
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

/**
 * The board's category filter (design: a pill beside the title). The chosen name is plain text so the pill hugs it; the
 * real select lies invisibly over the whole pill (as BranchPicker). Quiet on All categories, accent with the category's
 * tile when one is chosen. Options are names only — a native option can't show an icon.
 */
function CategoryFilter({ categories, value, onChange }: { categories: NoticeCategory[]; value: NoticeCategory | null; onChange: (id: string | null) => void }) {
  const on = !!value;
  return (
    <label className="frame" style={{
      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, maxWidth: '60%', minHeight: 44,
      padding: on ? '0 14px 0 12px' : '0 14px 0 16px', boxSizing: 'border-box', borderRadius: 999, cursor: 'pointer',
      border: `1px solid ${on ? T.accent : '#e2e8f0'}`, background: on ? T.soft : '#fff', color: on ? T.accent : '#475569',
      fontSize: 14, fontWeight: on ? 700 : 600,
    }}>
      {value && <CategoryTile color={value.color} icon={value.icon} size={20} />}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value?.name ?? 'All categories'}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 11, flexShrink: 0 }} />
      {/* fontSize 16: iOS zooms into a focused field under 16 px. */}
      <select className="in-frame" aria-label="Category" value={value?.id ?? ''} onChange={e => onChange(e.target.value || null)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer', fontSize: 16 }}>
        <option value="">All categories</option>
        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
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
