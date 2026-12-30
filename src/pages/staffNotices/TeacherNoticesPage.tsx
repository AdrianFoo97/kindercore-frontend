import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUp, faChevronDown, faCircleExclamation, faFilter, faPlus, faThumbtack } from '@fortawesome/free-solid-svg-icons';
import { fetchNoticeCategories, noticeCategoriesKey, type NoticeCategoryTag } from '../../api/staffNoticeCategories.js';
import {
  POST_NOTICES_VIEW, fetchBoard, fetchUnread, invalidateStaffNotices, markNewsSeen, noticeBoardKey,
  noticeUnreadKey, type BoardNews, type BoardPool,
} from '../../api/staffNotices.js';
import { SCHOOL_NEWS_KEY, hideSchoolNews } from '../../api/schoolNews.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import TeacherFab, { TEACHER_FAB_CLEARANCE } from '../../components/common/TeacherFab.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useToast } from '../../components/common/Toast.js';
import { MODULES } from '../../constants/authModules.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import CategoryTile from './CategoryTile.js';
import { STAFF, STAFF_H1, STAFF_PRIMARY_PILL } from '../../components/common/staffTheme.js';
import { accentText } from './boardRow.js';
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import { scrollParent } from '../../utils/scrollParent.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { HeadingLine, NoticeGroups, NoticeSkeleton, RefreshFailedLine, STAFF_THEME as T, StateCard, TextLink } from './NoticeParts.js';
import {
  BOARD_STEP, countKeeping, countToReach, emptyKindLabel, filterBoard, hiddenWaitingLabel, inLatest, isUpcomingEvent, visibleBoard,
} from './noticeDisplay.js';
import { useShownRows } from './useShownRows.js';

// Staff app → Notices (a tab): what management has posted for you, and the school news (requirement
// staff-noticeboard.md; design spec A; ADR 0075). Groups: To confirm, New students, Pinned, Upcoming events, School
// visits, Latest; a filter by kind (only the kinds switched on in Settings → Staff notices). A
// school-news post counts as seen once it's shown here — its dot shows for this visit (the board answers with the state
// from before it), the seen call goes after drawing, and only the tab badge refreshes. Posters get "New notice", Drafts
// and the counts.

export default function TeacherNoticesPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navType = useNavigationType();
  const chosen = params.get('category');
  const board = useQuery({ queryKey: noticeBoardKey, queryFn: fetchBoard, refetchOnWindowFocus: 'always' });
  const boardLoad = useFailedLoad(board);
  const categoryList = useQuery({ queryKey: noticeCategoriesKey, queryFn: fetchNoticeCategories });
  const waitingForList = !!chosen && categoryList.isPending;
  // Latest shows 15 rows, 15 more each time its end is reached (BR-NB-63/64); To confirm and Pinned always in full.
  const rows = useShownRows(!!board.data && !waitingForList);
  /** The last Latest row drawn — kept on a refresh (below); cleared whenever the count starts again. */
  const lastDrawn = useRef<string | null>(null);
  const toTop = () => { const box = scrollParent(rows.anchor.current); if (box) box.scrollTop = 0; };
  // The category filter lives in the address (replace): Back from a notice keeps it; the tab, Home and the bell link to
  // the bare address, so entering the tab starts on All notices (BR-NB-60). A new filter starts again at 15, at the
  // top (BR-NB-65). `push`: "See all N events" — Back returns to the whole board.
  const setChosen = (kind: string | null, push = false) => {
    const next = new URLSearchParams(params);
    if (kind) next.set('category', kind); else next.delete('category');
    next.delete('shown');
    lastDrawn.current = null;
    setParams(next, { replace: !push });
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
  // Posting (New notice, Drafts) is the signed-in person's: only on their own app, never on someone else's they're viewing
  // (View Staff App, user 2026-12-28).
  const own = useSignedInUser()?.teacherId === id;
  const poster = own && hasView(POST_NOTICES_VIEW);
  // The badge's summary also says how many drafts there are (posters) — the same query as the tab badge.
  const summary = useQuery({ queryKey: noticeUnreadKey, queryFn: fetchUnread });
  const draftCount = poster ? summary.data?.drafts ?? 0 : 0;
  // New notices while the board is open (UI-CONVENTIONS §5 "New notices" prompt): the board never refetches by itself here — that
  // would clear the school-news dots meant to last the visit and move rows — so when the badge's count (polled every
  // minute) goes up, a prompt offers it. Never on a drop: the count falls as school news gets seen.
  const [newAvailable, setNewAvailable] = useState(false);
  const lastUnread = useRef<number | null>(null);
  /** The board's last load as of the poll before — a board that has loaded since already shows the rise. */
  const boardAtLastSummary = useRef(board.dataUpdatedAt);
  useEffect(() => {
    const n = summary.data?.unread;
    if (n === undefined) return;
    // Coming back to the app refetches both: if the board answered first, its rows already hold what the count rose by.
    const boardLoadedSince = board.dataUpdatedAt > boardAtLastSummary.current;
    if (lastUnread.current !== null && n > lastUnread.current && !boardLoadedSince) setNewAvailable(true);
    lastUnread.current = n;
    boardAtLastSummary.current = board.dataUpdatedAt;
    // Every poll, not only a changed count — so the baseline above never goes stale.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each poll is what decides it; the board time is read, not watched
  }, [summary.dataUpdatedAt]);
  /** Set by the prompt: once the new rows are in, start again at 15 and focus the first row. */
  const restart = useRef(false);
  // Any refetch of the board (coming back to the app, the tab re-tapped, the prompt) shows what's new — the prompt goes.
  // Declared before the effect that keeps the count, so a restart's cleared place is what that effect sees.
  useEffect(() => {
    setNewAvailable(false);
    if (!restart.current) return;
    restart.current = false;
    lastDrawn.current = null;
    rows.setCount(BOARD_STEP);
    // After the new rows are drawn (this effect runs on them) — the first row, not the Drafts / Past links above it.
    const first = rows.anchor.current?.querySelector<HTMLElement>('[data-board-card] > *');
    if (first) {
      if (!first.matches('button, a[href]')) first.tabIndex = -1;
      first.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new load is what decides it
  }, [board.dataUpdatedAt]);
  const showSkeleton = useDelayedFlag(board.isPending);
  const categories = categoryList.data?.categories ?? [];
  const category = chosen ? categories.find(c => c.id === chosen) : undefined;
  // Back to All notices when the chosen kind was switched off meanwhile (or an old link — a category's id), or when the
  // list can't load — the whole board then shows, openly unfiltered (what's shown may be marked seen; nothing is hidden).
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
  const latestIds = shown.filter(inLatest).map(i => i.id).join(',');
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
  // Not in someone else's staff app (View Staff App): seeing it there isn't the person seeing it.
  const unseenDrawn = waitingForList || !own ? '' : visible.filter((i): i is BoardNews => i.type === 'SCHOOL_NEWS' && !i.seen && !sent.current.has(i.id)).map(i => i.id).join(',');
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
  // The prompt: start again as a re-tapped tab does (15 rows, the filter kept, BR-NB-68), at the top, focus on the first row.
  const showNew = () => {
    setNewAvailable(false);
    restart.current = true; // the rows on screen stay until the new ones arrive (no skeleton)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    scrollParent(rows.anchor.current)?.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    // A failed load changes nothing — drop the restart, so a later load doesn't start the board again unasked.
    void board.refetch().then(r => { if (r.isError) restart.current = false; });
  };
  const showAll = () => setChosen(null);
  const openPool = (p: BoardPool) => rows.openKeepingPlace(`/teachers/${id}/my-compensation/pools?quarter=${encodeURIComponent(p.quarter)}&from=notices`);
  // "See all N events" ends the Upcoming events card on the whole board, with 3 or more upcoming (design).
  const upcomingCount = items.filter(isUpcomingEvent).length;
  const allEvents = !chosen && upcomingCount >= 3 ? { count: upcomingCount, onOpen: () => setChosen('EVENTS', true) } : undefined;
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
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: T.text, background: '#f8fafc',
    }}>
      <style>{`
        .notice-flash { animation: notice-flash 1.5s ease-out; }
        @keyframes notice-flash { from { background: ${T.soft}; } }
        .notice-new-pill { background: #fff; animation: notice-new-in 200ms ease-out; }
        .notice-new-pill:hover { background: ${STAFF.lilacSoft}; }
        .notice-new-pill:active { filter: brightness(0.97); }
        .notice-new-pill:focus-visible { outline: 2px solid ${STAFF.violet}; outline-offset: 2px; }
        @keyframes notice-new-in { from { opacity: 0; transform: translateY(-8px); } }
        @media (prefers-reduced-motion: reduce) { .notice-flash, .notice-new-pill { animation: none; } }
      `}</style>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 16px' }}>
          <h1 style={{ ...STAFF_H1, paddingLeft: 4, fontSize: isMobile ? 30 : 24 }}>Notices</h1>
          {/* The filter — always there once the kinds are in, an empty board too. */}
          {categories.length > 0 && <CategoryFilter categories={categories} value={category ?? null} onChange={setChosen} />}
          <span style={{ flex: 1 }} />
          {poster && !isMobile && (
            <button type="button" onClick={newNotice} className="kc-press" style={{
              ...STAFF_PRIMARY_PILL, display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 16px',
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
              minHeight: 44, padding: '0 8px', border: 'none', background: 'transparent', color: accentText(T), fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
            }}>Show all</button>
          </div>
        )}

        {/* Said once when the prompt appears; always in the page so screen readers hear the change. */}
        <div role="status" aria-live="polite" style={SR_ONLY}>{newAvailable ? 'New notices are available.' : ''}</div>
        {/* Floats over the rows (a zero-height sticky wrapper), so nothing moves when it appears. */}
        <div style={{ position: 'sticky', top: isMobile ? `calc(${TEACHER_CONTENT_TOP} + 8px)` : 16, height: 0, zIndex: 5, display: 'flex', justifyContent: 'center' }}>
          {newAvailable && (
            <button type="button" className="notice-new-pill" aria-label="Show new notices" onClick={showNew} style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, height: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 999,
              // The background is in .notice-new-pill, so :hover can change it (an inline one always wins).
              color: STAFF.violetText, fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(15,23,42,.16)', whiteSpace: 'nowrap',
            }}><FontAwesomeIcon icon={faArrowUp} style={{ fontSize: 12 }} /> New notices</button>
          )}
        </div>
        <div ref={rows.anchor}>
          {/* The links lead the empty states too; hidden while loading and when the board can't load at all. */}
          {!board.isPending && !waitingForList && board.data && !drawnBoard && linksLine}
          {/* Rows already here stay on a failed refresh — a Retry at the end instead (BR-NB-63); the card only with none. */}
          {boardLoad.failed ? <StateCard t={T} tone="error" title="Couldn’t load notices." action={{ label: 'Retry', onClick: boardLoad.retry, busy: boardLoad.retrying }} />
            : board.isPending || waitingForList ? (showSkeleton || waitingForList ? <NoticeSkeleton t={T} /> : null)
            // With the banner up, its "Show all" is the one way back — no second button here.
            : shown.length === 0 && category ? <StateCard t={T} icon={faFilter} title={emptyKindLabel(category)} action={hiddenWaiting > 0 ? undefined : { label: 'Show all notices', onClick: showAll }} />
            : shown.length === 0 && chosen ? null
            : items.length === 0 ? <StateCard t={T} icon={faThumbtack} title="No notices yet." action={poster ? { label: 'New notice', onClick: newNotice } : undefined} />
            : <NoticeGroups items={visible} t={T} highlightNews={flash?.id} headerEnd={links}
                onOpen={nid => rows.openKeepingPlace(`/teachers/${id}/notices/${nid}`)}
                onOpenEvent={eid => rows.openKeepingPlace(`/teachers/${id}/notices/events/${eid}`)}
                onOpenPool={openPool} allEvents={allEvents}
                onHideNews={own && hasModule(MODULES.STUDENTS) ? setHiding : undefined} />}
          {/* The next 15 appear as the end comes near (no button, no spinner — they're already here). */}
          {drawnBoard && !waitingForList && rows.count < latestTotal && <LoadMoreSentinel key={rows.count} onReach={rows.showMore} />}
          {board.isError && board.data && <RefreshFailedLine t={T} what="notices" onRetry={() => void board.refetch()} />}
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
 * The board's filter by kind (design: a pill beside the title). The chosen name is plain text so the pill hugs it; the
 * real select lies invisibly over the whole pill (as BranchPicker). Quiet on All notices, accent with the kind's tile
 * when one is chosen. Options are names only — a native option can't show an icon.
 */
function CategoryFilter({ categories, value, onChange }: { categories: NoticeCategoryTag[]; value: NoticeCategoryTag | null; onChange: (id: string | null) => void }) {
  const on = !!value;
  return (
    // Borderless (the v4 look): white on All notices, lilac once a kind is chosen; the ring comes from kc-select-pill.
    <label className={on ? 'kc-press kc-select-pill' : 'kc-press kc-select-pill kc-hover-tint'} style={{
      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, maxWidth: '60%', minHeight: 44,
      padding: on ? '0 16px 0 12px' : '0 16px', boxSizing: 'border-box', borderRadius: 999, cursor: 'pointer', border: 'none',
      background: on ? T.soft : T.card, color: on ? accentText(T) : T.text, fontSize: 15, fontWeight: on ? 800 : 700,
    }}>
      {value && <CategoryTile color={value.color} icon={value.icon} size={20} round />}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value?.name ?? 'All notices'}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 11, flexShrink: 0, color: on ? undefined : T.muted }} />
      {/* fontSize 16: iOS zooms into a focused field under 16 px. */}
      <select className="in-frame" aria-label="Show" value={value?.id ?? ''} onChange={e => onChange(e.target.value || null)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer', fontSize: 16 }}>
        <option value="">All notices</option>
        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}
