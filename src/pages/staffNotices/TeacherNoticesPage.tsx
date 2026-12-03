import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faCircleExclamation, faPlus } from '@fortawesome/free-solid-svg-icons';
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
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import { scrollParent } from '../../utils/scrollParent.js';
import { HeadingLine, NoticeGroups, NoticeSkeleton, STAFF_THEME as T, StateCard, TextLink } from './NoticeParts.js';
import { BOARD_STEP, countKeeping, countToReach, emptyCategoryLabel, filterBoard, hiddenWaitingLabel, visibleBoard } from './noticeDisplay.js';
import { useShownRows } from './useShownRows.js';

// Staff app → Notices (a tab): what management has posted for you, and the school news (requirement
// staff-noticeboard.md; design spec A). Groups: To confirm, Pinned, Latest. A school-news post counts as seen once it's
// shown here — its dot shows for this visit (the board answers with the state from before it), the seen call goes after
// drawing, and only the tab badge refreshes. Posters get "New notice", Drafts and the counts.

export default function TeacherNoticesPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navType = useNavigationType();
  const chosen = params.get('category');
  const board = useQuery({ queryKey: noticeBoardKey, queryFn: fetchBoard, refetchOnWindowFocus: 'always' });
  const categoryList = useQuery({ queryKey: noticeCategoriesKey, queryFn: fetchNoticeCategories });
  const waitingForList = !!chosen && categoryList.isPending;
  // Latest shows 15 rows, 15 more each time its end is reached (BR-NB-63/64); To confirm and Pinned always in full.
  const rows = useShownRows(!!board.data && !waitingForList);
  /** The last Latest row drawn — kept on a refresh (below); cleared whenever the count starts again. */
  const lastDrawn = useRef<string | null>(null);
  const toTop = () => { const box = scrollParent(rows.anchor.current); if (box) box.scrollTop = 0; };
  // The category filter lives in the address (replace): Back from a notice keeps it; the tab, Home and the bell link to
  // the bare address, so entering the tab starts on All categories (BR-NB-60). A new filter starts again at 15, at the
  // top (BR-NB-65).
  const setChosen = (categoryId: string | null) => {
    const next = new URLSearchParams(params);
    if (categoryId) next.set('category', categoryId); else next.delete('category');
    next.delete('shown');
    lastDrawn.current = null;
    setParams(next, { replace: true });
    toTop();
  };
  // Entered again while already open (the Notices tab tapped, or a bell): the same page stays mounted, so start afresh by
  // hand — 15 rows, at the top (BR-NB-68). Declared before the effects that keep the count, so they see it cleared.
  const entry = useRef(location.key);
  useEffect(() => {
    if (entry.current === location.key) return;
    entry.current = location.key;
    if (navType !== 'PUSH') return;
    lastDrawn.current = null;
    toTop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new history entry is what decides it
  }, [location.key]);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { hasView, hasModule } = usePermissions();
  const poster = hasView(POST_NOTICES_VIEW);
  // The badge's summary also says how many drafts there are (posters) — the same query as the tab badge.
  const summary = useQuery({ queryKey: noticeUnreadKey, queryFn: fetchUnread });
  const draftCount = poster ? summary.data?.drafts ?? 0 : 0;
  const showSkeleton = useDelayedFlag(board.isPending);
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
  const { visible, latestTotal } = visibleBoard(shown, rows.count);

  // A refresh that adds rows above never pulls a drawn row off the screen: when the rows change, the count grows to keep
  // the last one drawn. Only on a change of rows — a count put back to 15 (fresh entry, new filter) stays at 15.
  const latestIds = shown.filter(i => !i.waiting && !i.pinned).map(i => i.id).join(',');
  const prevIds = useRef(latestIds);
  useEffect(() => {
    const ids = latestIds ? latestIds.split(',') : [];
    const changed = prevIds.current !== latestIds;
    prevIds.current = latestIds;
    const keep = changed ? countKeeping(ids, lastDrawn.current, rows.count) : rows.count;
    if (keep !== rows.count) { rows.setCount(keep); return; }
    lastDrawn.current = ids[Math.min(rows.count, ids.length) - 1] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setCount is rebuilt with the address; these decide it
  }, [latestIds, rows.count]);

  // From a School news bell (`?news=`, on arrival or while already here): show enough rows to reach the post (whole
  // steps), then drop it from the address — so Back from a row returns to the saved place, not to the post (BR-NB-67).
  const newsParam = params.get('news');
  const [flash, setFlash] = useState<{ id: string; at: number } | null>(null);
  useEffect(() => {
    if (!newsParam || !board.data) return;
    setFlash({ id: newsParam, at: Date.now() });
    const next = new URLSearchParams(params);
    next.delete('news');
    const n = countToReach(board.data, newsParam);
    if (n > BOARD_STEP) next.set('shown', String(n)); else next.delete('shown');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the post in the address and the board decide it
  }, [newsParam, board.data]);
  // …then scroll to it once it's drawn (it fades a tint for 1.5 s — CSS below); again for each bell.
  const flashDrawn = !!flash && visible.some(i => i.id === flash.id);
  useEffect(() => {
    if (flashDrawn && flash) document.getElementById(`news-${flash.id}`)?.scrollIntoView({ block: 'center' });
  }, [flashDrawn, flash]);

  // School news drawn here is now seen (BR-NB-39) — only what's drawn: hidden by the filter or below the shown rows, it
  // stays unread until it's drawn (BR-NB-59/66). Each post is sent once; only the badge refreshes, so the dots stay.
  const sent = useRef(new Set<string>());
  // Nothing while the skeleton stands in for a filtered board (the rows aren't on screen yet).
  const unseenDrawn = waitingForList ? '' : visible.filter((i): i is BoardNews => i.type === 'SCHOOL_NEWS' && !i.seen && !sent.current.has(i.id)).map(i => i.id).join(',');
  useEffect(() => {
    if (!unseenDrawn) return;
    const ids = unseenDrawn.split(',');
    ids.forEach(i => sent.current.add(i));
    // A failure isn't retried here (no request loop on a bad connection): the news stays unread — the safe side — and is
    // sent again on the next visit, when this page starts with an empty `sent`.
    void markNewsSeen(ids).then(() => qc.invalidateQueries({ queryKey: noticeUnreadKey })).catch(() => { /* tried again next visit */ });
  }, [unseenDrawn, qc]);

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
  // Drafts and Past notices sit at the top right of the list, reachable without loading every row (BR-NB-64).
  const links = (
    <>
      {poster && draftCount > 0 && <TextLink t={T} isMobile={isMobile} label={`Drafts (${draftCount})`} onClick={() => navigate(`/teachers/${id}/notices/drafts`)} />}
      <TextLink t={T} isMobile={isMobile} label="Past notices" onClick={() => navigate(`/teachers/${id}/notices/past`)} />
    </>
  );
  const linksLine = <HeadingLine t={T} label="" end={links} isMobile={isMobile} />;
  const drawnBoard = shown.length > 0;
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

        <div ref={rows.anchor}>
          {/* The links lead the empty states too; hidden while loading and when the board can't load at all. */}
          {!board.isPending && !waitingForList && board.data && !drawnBoard && linksLine}
          {board.isPending || waitingForList ? (showSkeleton || waitingForList ? <NoticeSkeleton t={T} /> : null)
            // Rows already here stay on a failed refresh — a Retry at the end instead (BR-NB-63); the card only with none.
            : board.isError && !board.data ? <StateCard t={T} title="Couldn’t load notices." action={{ label: 'Retry', onClick: () => void board.refetch() }} />
            : items.length === 0 ? <StateCard t={T} title="No notices yet." action={poster ? { label: 'New notice', onClick: newNotice } : undefined} />
            // With the banner up, its "Show all" is the one way back — no second button here.
            : shown.length === 0 && category ? <StateCard t={T} title={emptyCategoryLabel(category)} action={hiddenWaiting > 0 ? undefined : { label: 'Show all categories', onClick: showAll }} />
            : shown.length === 0 && chosen ? null
            : <NoticeGroups items={visible} t={T} highlightNews={flash?.id} headerEnd={links}
                onOpen={nid => rows.openKeepingPlace(`/teachers/${id}/notices/${nid}`)}
                onOpenEvent={eid => rows.openKeepingPlace(`/teachers/${id}/notices/events/${eid}`)}
                onHideNews={hasModule(MODULES.STUDENTS) ? setHiding : undefined} />}
          {/* The next 15 appear as the end comes near (no button, no spinner — they're already here). */}
          {drawnBoard && !waitingForList && rows.count < latestTotal && <LoadMoreSentinel key={rows.count} onReach={rows.showMore} />}
          {board.isError && board.data && (
            <div role="status" style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 8, fontSize: 13, color: T.muted }}>
              Couldn’t refresh notices.
              <TextLink t={T} isMobile={isMobile} label="Retry" onClick={() => void board.refetch()} />
            </div>
          )}
        </div>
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

