import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPlus, faMagnifyingGlass,
  faClipboardCheck, faChevronRight, faListCheck, faLayerGroup, faClockRotateLeft, faFilter, faStar, } from '@fortawesome/free-solid-svg-icons';
import { fetchTemplates } from '../../api/sop-templates.js';
import { fetchSteps } from '../../api/sop-steps.js';
import { fetchCategories } from '../../api/sop-categories.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { NO_LABEL, findLabels, guideHasLabel, labelSummaries, labelsInUse } from './sopLabels.js';
import SopSortSelect from './SopSortSelect.js';
import { SopLabelHeader, SopLabelsList } from './SopLabelsView.js';
import SopPagination from './SopPagination.js';
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import { hasMoreToScroll, visibleGuides } from './sopPaging.js';
import SopLabelFilter from './SopLabelFilter.js';
import { DEFAULT_SOP_SORT, SOP_SORTS, parseSopSort, sortGuides, type SopSort } from './sopSort.js';
import { resolveSopIcon } from '../../utils/sopTemplateIcons.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useScrolledPast } from '../../hooks/useScrolledPast.js';
import { TEACHER_TOPBAR_SPACE } from '../../components/common/TeacherTopBar.js';
import { resolveLibraryView, viewParam, type LibraryView } from './sopFavorites.js';
import { useSopFavorites } from './useSopFavorites.js';
import FavoriteStarButton from './FavoriteStarButton.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { teacherPageBg } from '../../components/common/teacherPageBg.js';
import StaffStateCard from '../../components/common/StaffStateCard.js';
import { categoryToneStyle } from '../../components/common/categoryTone.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { STAFF, STAFF_H1 } from '../../components/common/staffTheme.js';
import { filteredToNothing, type WayOut } from './libraryStates.js';

// ── Design tokens ────────────────────────────────────────────────────────────
const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eef0f4',
  divider: '#f1f5f9',
  text: '#0f172a',
  textSub: '#475569',
  muted: '#64748b',
  mutedSoft: '#64748b',
  // True neutral, no blue undertone — reserved for the goal preview text on
  // each card, which otherwise reads like link text next to the page's
  // actual indigo accents (same fix as SopTemplateStepsPage's textBody).
  textBody: '#52525b',
  primary: '#5a67d8',
  primarySoft: '#eef2ff',
  primaryBorder: '#c7d2fe',
  danger: '#dc2626',
};
// The teacher app's own accent + font, applied instead of C's indigo/
// system-ui when this page is reached from its Guides tab on mobile (see
// themeIsTeacher below) — matches TeacherHomePage.tsx / TeacherTopBar.tsx.
const TEACHER_ACCENT = { accent: STAFF.violet, soft: STAFF.lilac, border: STAFF.lilac };
/** A staff guide card's hover: a tint (it has no border to colour). */
const STAFF_CARD_HOVER = '#FAF9FE';
/** The unstarred star in the staff app (a control glyph, 3.6:1). */
const STAFF_STAR_OFF = STAFF.chevron;
const TEACHER_FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
// Same violet wash TeacherHomePage.tsx uses behind its identity hero —
// holds solid behind the Learn/Follow/Improve strip, then fades to the
// calm page base, instead of flat gray top to bottom.
const RADIUS = 14;
const SHADOW = '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)';
const PAGE_SIZE = 10;


function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' });
}


export default function SopLibraryPage() {
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  // Admins, and anyone whose AuthRole grants OPERATION_SOP_APPROVE (the
  // "Supervisor" tier — same view that unlocks Approve/Reject on the
  // Improvement Inbox), add a How-To Guide directly. Everyone else drafts a
  // suggestion that has to be reviewed first — same starting intent,
  // different landing page and honest button label.
  const rawUser = localStorage.getItem('user');
  const currentUser = rawUser ? (JSON.parse(rawUser) as { role?: string; teacherId?: string | null }) : null;
  const { hasView } = usePermissions();
  const realIsAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'SUPERADMIN' || hasView('OPERATION_SOP_APPROVE');
  // Dev-only preview: ?previewTeacher=1 forces the teacher view for an
  // admin so they can check it without a separate USER login. Query-param
  // read is gated on import.meta.env.DEV so it's inert in production even
  // if someone guesses the param.
  const [searchParams, setSearchParams] = useSearchParams();
  const previewingTeacher = import.meta.env.DEV && searchParams.get('previewTeacher') === '1';
  // Reached via the teacher app's own Guides tab (see TeacherMobileNav.tsx)
  // rather than the admin Navbar's Operation menu — keeps the floating
  // TeacherTopBar/TeacherMobileNav showing instead of switching to the
  // admin chrome (App.tsx's isTeacherSurface, TeacherTopBar.tsx's
  // teacherSopTopBar) and, below, reserves top padding to clear that bar.
  const fromTeacherApp = searchParams.get('app') === 'teacher';
  // The staff app (?app=teacher) is the same for every position — editing guides lives in the manager view.
  const isAdmin = previewingTeacher || fromTeacherApp ? false : realIsAdmin;
  // Both roles go through the same Basic Info -> Steps wizard now
  // (SopProposePage.tsx) — admin used to get a separate single-step
  // "instant create" form (SopTemplateFormPage.tsx) with no steps editor
  // at all, which routinely produced zero-step "shell" guides that then
  // had to be populated one step at a time, after the fact, on the
  // guide's own detail page. canSelfPublish there already covers admin
  // (see SopProposePage.tsx), so Publish Now still goes live immediately
  // — same end result, just with steps authored up front instead of never.
  const addSopPath = '/operations/sops/propose';
  // Carried through so clicking into a guide keeps the same context on
  // the next page — the DEV-only teacher preview and/or the real teacher
  // app's chrome (see SopTemplateStepsPage.tsx / SopProposePage.tsx).
  const contextParams = new URLSearchParams();
  if (previewingTeacher) contextParams.set('previewTeacher', '1');
  if (fromTeacherApp) contextParams.set('app', 'teacher');
  const detailPathSuffix = contextParams.size > 0 ? `?${contextParams.toString()}` : '';
  // "Add" implies it goes live immediately — true for an admin, not for a
  // teacher, whose submission just starts a review. Label it honestly.
  const addSopLabel = isAdmin ? 'Add How-To Guide' : 'Suggest a new guide';

  const templatesQuery = useQuery({
    queryKey: ['sop-templates'],
    queryFn: () => fetchTemplates(),
  });
  const { data: allTemplates = [], isLoading: templatesLoading } = templatesQuery;
  // The list didn't come: the failed card, kept through a Retry ("Trying again…") until it does.
  const templatesLoad = useFailedLoad(templatesQuery);
  const templates = useMemo(
    () => [...allTemplates].sort((a, b) => a.title.localeCompare(b.title)),
    [allTemplates],
  );

  const { data: categories = [], isSuccess: categoriesLoaded } = useQuery({ queryKey: ['sop-categories'], queryFn: () => fetchCategories() });

  const [search, setSearch] = useState('');
  const [labelQuery, setLabelQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  // Favourites ↔ All guides ↔ Labels, and the label opened from the Labels view — kept in
  // the URL (?view=…&label=…) so the browser's back and shared links work. With no
  // ?view the library opens on Favourites.
  const favorites = useSopFavorites();
  const view: LibraryView = resolveLibraryView(searchParams.get('view'));
  const openLabel = view === 'labels' ? searchParams.get('label') : null;
  const showLabelsList = view === 'labels' && !openLabel;
  const setLibraryParams = (next: { view: LibraryView; label?: string | null }) => setSearchParams(prev => {
    const p = new URLSearchParams(prev);
    p.set('view', viewParam(next.view));
    if (next.label) p.set('label', next.label); else p.delete('label');
    return p;
  });
  const labelSummary = useMemo(() => labelSummaries(categories, templates), [categories, templates]);
  const openLabelInfo = openLabel === NO_LABEL
    ? { name: 'No category', color: '#cbd5e1', count: labelSummary.unlabelled }
    : labelSummary.labels.find(l => l.id === openLabel);
  // A category this reader can't see (or one since deleted) opens the Categories list instead, like an unknown view —
  // never "this category" with nothing in it, which would say it exists (ADR 0076).
  const unknownLabel = !!openLabel && openLabel !== NO_LABEL && categoriesLoaded && !openLabelInfo;
  useEffect(() => {
    if (unknownLabel) setSearchParams(prev => { const p = new URLSearchParams(prev); p.delete('label'); return p; }, { replace: true });
  }, [unknownLabel, setSearchParams]);

  // On Favourites the label filter only offers labels your favourite guides use;
  // a label picked elsewhere that none of them has falls back to All labels.
  const filterLabels = view === 'favorites'
    ? labelsInUse(categories, templates.filter(t => favorites.isFavorite(t.id)))
    : categories;
  const pickedLabel = categoryFilter === 'ALL' || filterLabels.some(l => l.id === categoryFilter) ? categoryFilter : 'ALL';
  // An opened label replaces the dropdown filter.
  const effectiveLabel = openLabel ?? pickedLabel;
  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter(t => {
      const matchesSearch = !q || t.title.toLowerCase().includes(q) || (t.goal ?? '').toLowerCase().includes(q);
      const inView = view !== 'favorites' || favorites.isFavorite(t.id);
      return inView && matchesSearch && guideHasLabel(t, effectiveLabel);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates, search, effectiveLabel, view, favorites.ids]);

  // Each template's step + section counts, fetched once so the card can
  // show real document scope ("3 sections · 13 steps") without a click-through.
  const { data: meta = {} } = useQuery({
    queryKey: ['sop-step-meta', templates.map(t => t.id).join(',')],
    queryFn: async () => {
      const out: Record<string, { steps: number; sections: number }> = {};
      await Promise.all(templates.map(async t => {
        const steps = await fetchSteps(t.id);
        out[t.id] = { steps: steps.length, sections: new Set(steps.map(s => s.section)).size };
      }));
      return out;
    },
    enabled: templates.length > 0,
  });

  // Sort order — in the URL (?sort=updated) like the view, so back / links keep it.
  const sort = parseSopSort(searchParams.get('sort'));
  const setSort = (next: SopSort) => setSearchParams(prev => {
    const p = new URLSearchParams(prev);
    if (next === DEFAULT_SOP_SORT) p.delete('sort'); else p.set('sort', next);
    return p;
  }, { replace: true });
  const sortedTemplates = useMemo(() => {
    const stepCounts = Object.fromEntries(Object.entries(meta).map(([id, m]) => [id, m.steps]));
    return sortGuides(filteredTemplates, sort, stepCounts);
  }, [filteredTemplates, sort, meta]);

  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [search, effectiveLabel, sort, view]);
  const pageCount = Math.max(1, Math.ceil(sortedTemplates.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  // A phone reveals 10 more as you reach the end; a computer gets page buttons.
  const pagingMode = isMobile ? 'scroll' : 'pages';
  const pagedTemplates = visibleGuides(sortedTemplates, safePage, PAGE_SIZE, pagingMode);

  // Reached from the teacher app's Guides tab, on the phone-sized surface
  // where that app's own chrome is showing (see App.tsx's isTeacherSurface)
  // — the only case where this shared page should also pick up the teacher
  // app's violet look instead of its own admin indigo one.
  const themeIsTeacher = fromTeacherApp && isMobile;
  const sopAccentVars = {
    '--sop-accent': themeIsTeacher ? TEACHER_ACCENT.accent : C.primary,
    '--sop-accent-soft': themeIsTeacher ? TEACHER_ACCENT.soft : C.primarySoft,
    '--sop-accent-border': themeIsTeacher ? TEACHER_ACCENT.border : C.primaryBorder,
  } as React.CSSProperties;

  // Anchored to this page's own root div (rather than the portaled "⋯"
  // button itself) purely so the ref attaches on the very first render
  // no matter what — see useScrolledPast's own comment for why that
  // matters on SopTemplateStepsPage.tsx specifically. `scrolled` itself
  // is unused now that the "⋯" button is always liquid glass — kept
  // only for the `pageRootRef` it also returns.
  const { ref: pageRootRef } = useScrolledPast(4, themeIsTeacher);

  // The other teacher tabs (Home, Leaderboard) never nest a card inside
  // another card — individually-bordered cards sit flat on the page
  // background under a small uppercase caption. Match that here instead
  // of this page's own admin convention (everything inside one white
  // sheet with a plain-text counter), which only applies outside the
  // teacher app now.
  // The staff app's cards (the user's mock-up, 2026-12-27, in the v4 look): soft white, radius 20, no border; a 44
  // circle in the first category's colour, the title 15/700, one line of purpose, the category chips, the star top-right.
  const countLabelStyle: React.CSSProperties = s.cardSub;
  const listWrapStyle: React.CSSProperties = themeIsTeacher
    ? {}
    : { ...s.card, ...(isMobile ? sMobile.card : null) };
  const rowStyle: React.CSSProperties = themeIsTeacher
    ? { ...T.card, alignItems: 'flex-start' }
    : { ...s.templateRow, ...(isMobile ? sMobile.templateRow : null) };
  // The admin library's empty / failed boxes (the staff app uses the shared state card).
  const emptyBoxStyle = (padding: string): React.CSSProperties => ({ padding, textAlign: 'center' });

  // Search + category filter: the admin/plain-mobile layout stacks them
  // as two full-width bars (sMobile.toolbar). In the teacher app that
  // wastes vertical space above the fold — put them in one row instead,
  // search taking the width and the filter as a compact trigger next to
  // it, same footprint as a typical mobile search-and-filter bar.
  const filterRowStyle: React.CSSProperties = themeIsTeacher
    // The search takes the row; the label filter is a square button beside it. Sort sits on the count line below.
    ? { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }
    : { ...s.toolbar, ...(isMobile ? sMobile.toolbar : null) };
  const searchWrapStyle: React.CSSProperties = themeIsTeacher
    ? { position: 'relative', flex: 1, minWidth: 0 }
    : { ...s.searchWrap, ...(isMobile ? sMobile.searchWrap : null) };
  // The search names what it searches: "Search favourites", "Search all guides", "Search labels", "Search Health".
  const searchScope = showLabelsList ? 'categories' : openLabel ? openLabelInfo?.name ?? 'this category' : view === 'favorites' ? 'favourites' : 'all guides';
  // The count line shows only over a list of guides (not the labels, loading or "No favourites yet").
  const showCountLine = themeIsTeacher && !showLabelsList && templates.length > 0 && !templatesLoading && !favorites.isLoading
    && !(view === 'favorites' && favorites.ids.length === 0);
  const pickedLabelName = pickedLabel === 'ALL' ? null : filterLabels.find(l => l.id === pickedLabel)?.name ?? null;
  // The staff app's filtered-to-nothing card and its one way out (an opened category is the page, not a filter).
  const nothingFound = filteredToNothing(search, openLabel ? null : pickedLabelName);
  const leaveNothingFound = (way: WayOut) => {
    if (way !== 'clear-filter') setSearch('');
    if (way !== 'clear-search') setCategoryFilter('ALL');
  };

  // With the in-page heading/subheading hidden (themeIsTeacher — the
  // floating TeacherTopBar already carries the title), this strip is the
  // very first thing on the page instead of the third — give it real
  // breathing room below the floating bar and a bit more presence
  // (bigger pills, bigger number badges) instead of the tight, purely
  // decorative treatment it had underneath a full heading+subheading.

  // Longhand only when mobile — never mix the `padding` shorthand with a
  // `paddingTop` override in the same style object (React can drop the
  // longhand on re-render). Desktop keeps s.page's shorthand untouched;
  // fromTeacherApp only matters on mobile, since desktop always shows the
  // normal admin chrome regardless (see App.tsx's isTeacherSurface).
  const openGuide = (id: string) => navigate(`/operations/sops/${id}${detailPathSuffix}`);

  const pageStyle: React.CSSProperties = isMobile
    ? {
        // Clears just the back/"⋯" row (TEACHER_TOPBAR_SPACE), not the
        // full TEACHER_CONTENT_TOP reservation — the page's own <h1>
        // below is the title now for the teacher-app case (see
        // TeacherTopBar.tsx's collapsed-only title), so there's no
        // separate title row to also clear.
        paddingTop: fromTeacherApp ? TEACHER_TOPBAR_SPACE : 18,
        paddingRight: 14,
        paddingBottom: 14,
        paddingLeft: 14,
        fontFamily: themeIsTeacher ? TEACHER_FONT : 'system-ui, -apple-system, "Segoe UI", sans-serif',
        // The staff app's violet wash behind the title on a phone (teacherPageBg — the one copy); flat otherwise.
        background: teacherPageBg(themeIsTeacher),
        minHeight: '100vh', color: C.text,
        ...sopAccentVars,
      }
    : { ...s.page, ...sopAccentVars };

  return (
    <div ref={pageRootRef} style={pageStyle}>
      <style>{`
        /* hover-only guard — without it, tapping a card on a touchscreen
           triggers :hover with no mouse ever "leaving" to clear it, so
           the last-tapped card stays stuck with a violet border/shadow
           until something else is tapped. Real hover-capable devices
           (mouse/trackpad) still get the effect on actual mouseover. */
        @media (hover: hover) {
          .sop-share-btn:hover { background: var(--sop-accent-soft) !important; color: var(--sop-accent) !important; }
          /* A colour change only — never a growing shadow (no hover lift). The staff card has no border: a tint. */
          .sop-tpl-row:hover { ${themeIsTeacher ? `background: ${STAFF_CARD_HOVER} !important;` : 'border-color: var(--sop-accent-border) !important;'} }
          .sop-more-menu-item:hover { background: ${C.divider} !important; }
        }
        .sop-tpl-row:focus-visible { outline-offset: 2px; }
        ${themeIsTeacher ? `
        /* The staff card dims a touch while pressed — not while its star is (the star has its own press). */
        .sop-tpl-row { transition: filter 100ms ease-out, background 100ms ease-out; }
        .sop-tpl-row:active:not(:has(button:active)) { filter: brightness(0.97); transition: none; }
        /* The white search capsule: no box of its own (doubled class outranks main.tsx's input rules); a violet ring on focus. */
        .sop-search-staff.sop-search-staff { border-color: transparent !important; }
        .sop-search-staff.sop-search-staff:focus { outline: 2px solid ${STAFF.violet} !important; outline-offset: 2px; box-shadow: none !important; }
        .sop-search-staff::placeholder { color: ${STAFF.dusk}; opacity: 1; }` : ''}
      `}</style>
      <div style={s.inner}>
        {themeIsTeacher ? (
          // Page title lives here as plain content (same left margin as
          // every card below it), not in the shared floating bar.
          // TeacherTopBar suppresses its own at-rest title for this
          // route to match; it still shows a small centered version
          // once scrolled (TeacherTopBar.tsx draws its title only once collapsed).
          <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4 }}>
            {/* An open label takes the title (the top bar's back button returns to all labels). */}
            {openLabel ? openLabelInfo?.name ?? 'Category' : 'Guides'}
          </h1>
        ) : (
          <div style={{ marginBottom: isMobile ? 16 : 18 }}>
            <h1 style={{ ...s.heading, ...(isMobile ? sMobile.heading : null) }}>How-To Guides</h1>
          </div>
        )}

        {/* All guides ↔ Labels (iOS segmented control: one-of view switch). */}
        {templates.length > 0 && (
          <div style={{ marginBottom: 16, maxWidth: isMobile ? undefined : 420 }}>
            <SegmentedControl<LibraryView>
              ariaLabel="Show guides" value={view} accent={C.primary} tone={themeIsTeacher ? 'staff' : 'default'}
              onChange={v => setLibraryParams({ view: v })}
              segments={[{ key: 'favorites', label: 'Favourites' }, { key: 'guides', label: 'All guides' }, { key: 'labels', label: 'Categories' }]}
            />
          </div>
        )}

        <div style={filterRowStyle}>
          {/* One toolbar for both views — it searches / sorts guides or labels. */}
          {templates.length > 0 && (
            <div style={searchWrapStyle}>
              <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden style={{ position: 'absolute', left: themeIsTeacher ? 16 : 14, top: '50%', transform: 'translateY(-50%)', fontSize: themeIsTeacher ? 16 : 12.5, color: themeIsTeacher ? STAFF.dusk : C.mutedSoft }} />
              <input
                type="search"
                value={showLabelsList ? labelQuery : search}
                onChange={e => (showLabelsList ? setLabelQuery : setSearch)(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') (showLabelsList ? setLabelQuery : setSearch)(''); }}
                placeholder={themeIsTeacher ? `Search ${searchScope}` : showLabelsList ? 'Search categories…' : 'Search guides…'}
                aria-label={themeIsTeacher ? `Search ${searchScope}` : showLabelsList ? 'Search categories' : 'Search guides'}
                className={themeIsTeacher ? 'sop-search-staff' : undefined}
                style={themeIsTeacher ? T.search : s.searchInput}
              />
            </div>
          )}

          {/* Labels are always A–Z — no sort to pick there. */}
          {!themeIsTeacher && templates.length > 1 && !showLabelsList && (
            <SopSortSelect<SopSort> options={SOP_SORTS} value={sort} onChange={setSort} label="Sort guides" grow={isMobile} />
          )}

          {/* Like the search: nothing to filter while there are no guides (none yet, or they didn't load). */}
          {templates.length > 0 && filterLabels.length > 0 && view !== 'labels' && (
            <SopLabelFilter labels={filterLabels} value={pickedLabel} onChange={setCategoryFilter} iconOnly={themeIsTeacher} fullWidth={isMobile} />
          )}

          {/* Desktop/admin surface only — restricted to roles actually
              granted OPERATION_SOP_APPROVE (or ADMIN/SUPERADMIN), same
              `isAdmin` check that gates direct-edit affordances
              everywhere else on this page. The teacher app's equivalent
              (the floating circular button below) is open to everyone,
              not just isAdmin — see the comment there. */}
          {!themeIsTeacher && isAdmin && (
            <button onClick={() => navigate(`${addSopPath}${detailPathSuffix}`)} style={{ ...s.primaryBtn, marginLeft: isMobile ? 0 : 'auto', ...(isMobile ? { width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } : null) }}>
              <FontAwesomeIcon icon={faPlus} style={{ marginRight: 6 }} />
              {addSopLabel}
            </button>
          )}
        </div>

        {/* Staff app: "4 guides" (and the label it's filtered to) with the sort beside it, as quiet text. */}
        {showCountLine ? (
          <div style={T.countLine}>
            <span style={{ minWidth: 0 }}>
              {sortedTemplates.length} guide{sortedTemplates.length === 1 ? '' : 's'}{pickedLabelName && !openLabel ? ` in ${pickedLabelName}` : ''}
            </span>
            {templates.length > 1 && <SopSortSelect<SopSort> options={SOP_SORTS} value={sort} onChange={setSort} label="Sort guides" quiet />}
          </div>
        ) : themeIsTeacher && <div style={{ height: 12 }} />}

        {/* The staff app's Guides list is the same for every position — no "+" here;
            adding and editing guides is in the manager view (Manage Guides). */}

        <div style={listWrapStyle}>
          {openLabel && !themeIsTeacher && (
            <SopLabelHeader name={openLabelInfo?.name ?? 'Category'} color={openLabelInfo?.color ?? '#94a3b8'}
              onAllLabels={() => setLibraryParams({ view: 'labels' })} />
          )}
          {/* Failed before loading: a Retry is loading again, and its card must stay up meanwhile. */}
          {templatesLoad.failed ? (
            // Never "No guides yet." when the list simply didn't come.
            themeIsTeacher ? (
              <StaffStateCard tone="error" title="Couldn’t load guides."
                action={{ label: 'Retry', onClick: templatesLoad.retry, busy: templatesLoad.retrying }} />
            ) : (
              <div role="alert" style={emptyBoxStyle('48px 20px')}>
                <h3 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 700, color: C.text }}>Couldn’t load How-To Guides.</h3>
                <button type="button" onClick={templatesLoad.retry} disabled={templatesLoad.retrying}
                  style={{ ...s.primaryBtnGhost, ...(templatesLoad.retrying ? { cursor: 'default' } : null) }}>
                  {templatesLoad.retrying ? 'Trying again…' : 'Retry'}
                </button>
              </div>
            )
          ) : templatesLoading || favorites.isLoading ? (
            themeIsTeacher ? <LoadingSpinner delay={250} /> : <p style={{ padding: 32, textAlign: 'center', color: C.mutedSoft }}><LoadingSpinner /></p>
          ) : showLabelsList && templates.length > 0 ? (
            <SopLabelsList labels={findLabels(labelSummary.labels, labelQuery)} unlabelled={labelSummary.unlabelled}
              query={labelQuery} onOpen={id => setLibraryParams({ view: 'labels', label: id })}
              look={themeIsTeacher ? {
                row: T.labelRow, icon: T.labelTile, title: T.title, meta: T.sub, count: T.labelsCount, empty: {},
                chevronColor: STAFF.chevron, tileTint: categoryToneStyle, gap: 12, staff: true,
              } : {
                row: rowStyle, icon: s.catIconWrap, title: { fontSize: 14.5, fontWeight: 600, color: C.text }, meta: s.metaItem,
                count: countLabelStyle, empty: emptyBoxStyle('48px 20px'), chevronColor: C.mutedSoft,
              }} />
          ) : themeIsTeacher && templates.length === 0 ? (
            // Staff may see none because guides are hidden from them, not because there are none — so never "the first".
            <StaffStateCard icon={faClipboardCheck} title="No guides yet."
              action={{ label: 'Suggest a guide', onClick: () => navigate(`${addSopPath}${detailPathSuffix}`) }} />
          ) : themeIsTeacher && view === 'favorites' && favorites.ids.length === 0 ? (
            <StaffStateCard icon={faStar} title="No favourites yet" body="Tap the star on a guide you use often to keep it here."
              action={{ label: 'Show all guides', onClick: () => setLibraryParams({ view: 'guides' }) }} />
          ) : themeIsTeacher && filteredTemplates.length === 0 ? (
            nothingFound ? (
              <StaffStateCard icon={nothingFound.byCategory ? faFilter : faMagnifyingGlass} title={nothingFound.title}
                action={{ label: nothingFound.label, onClick: () => leaveNothingFound(nothingFound.wayOut) }} />
            ) : <StaffStateCard icon={faClipboardCheck} title="No guides in this category yet." />
          ) : templates.length === 0 ? (
            <div style={emptyBoxStyle('56px 20px')}>
              <div style={s.emptyIconWrap}>
                <FontAwesomeIcon icon={faClipboardCheck} style={{ fontSize: 20, color: 'var(--sop-accent)' }} />
              </div>
              {/* Staff may see none because guides are hidden from them, not because there are none — so never "the first". */}
              {isAdmin ? (
                <>
                  <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 700, color: C.text }}>No How-To Guides yet</h3>
                  <p style={{ margin: '0 0 16px', fontSize: 13, color: C.muted, maxWidth: 360, marginLeft: 'auto', marginRight: 'auto' }}>
                    Capture the first one — a simple, shared way for the team to do a task well and consistently.
                  </p>
                </>
              ) : (
                <h3 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 700, color: C.text }}>No guides yet.</h3>
              )}
              <button onClick={() => navigate(`${addSopPath}${detailPathSuffix}`)} style={s.primaryBtnGhost}>
                <FontAwesomeIcon icon={faPlus} style={{ marginRight: 6 }} />
                {isAdmin ? 'Add the first How-To Guide' : 'Suggest a guide'}
              </button>
            </div>
          ) : view === 'favorites' && favorites.ids.length === 0 ? (
            <div style={emptyBoxStyle('48px 20px')}>
              <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 700, color: C.text }}>No favourites yet</h3>
              <p style={{ margin: '0 0 16px', fontSize: 13, color: C.muted }}>Tap the star on a guide you use often to keep it here.</p>
              <button onClick={() => setLibraryParams({ view: 'guides' })} style={s.primaryBtnGhost}>Show all guides</button>
            </div>
          ) : filteredTemplates.length === 0 ? (
            <div style={emptyBoxStyle('48px 20px')}>
              <p style={{ margin: 0, fontSize: 13, color: C.muted }}>
                {search ? `No How-To Guides match "${search}".` : 'No How-To Guides in this category yet.'}
              </p>
            </div>
          ) : (
            <>
              {!themeIsTeacher && (
                <div style={countLabelStyle}>
                  {filteredTemplates.length} How-To Guide{filteredTemplates.length === 1 ? '' : 's'}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: themeIsTeacher ? 12 : 10, marginTop: themeIsTeacher ? 0 : 12 }}>
                {pagedTemplates.map(t => {
                  const tMeta = meta[t.id];
                  return (
                    // The whole card opens the guide — by keyboard too (Enter or Space), as a category row does.
                    <div
                      key={t.id}
                      className="sop-tpl-row"
                      role="link"
                      tabIndex={0}
                      aria-label={t.title}
                      onClick={() => openGuide(t.id)}
                      onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openGuide(t.id); } }}
                      style={rowStyle}
                    >
                      <div style={themeIsTeacher ? { ...T.tile, ...(t.categories?.[0] ? categoryToneStyle(t.categories[0].color) : null) } : s.catIconWrap}>
                        <FontAwesomeIcon icon={resolveSopIcon(t.icon)} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {themeIsTeacher ? (
                          <>
                            <span style={{ ...T.title, display: 'block' }}>{t.title}</span>
                            {/* One line of purpose (the full one is on the guide itself). */}
                            {t.goal && <p style={{ ...T.sub, margin: '4px 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.goal}</p>}
                            {(t.categories ?? []).length > 0 && (() => {
                              const visibleCats = t.categories!.slice(0, 3);
                              const extra = t.categories!.length - visibleCats.length;
                              return (
                                <div style={{ ...s.categoryChipRow, gap: 6, marginTop: 8, flexWrap: 'nowrap', overflow: 'hidden' }}>
                                  {visibleCats.map(c => (
                                    <span key={c.id} title={c.name} style={{ ...s.categoryChip, ...T.chip, ...categoryToneStyle(c.color) }}>
                                      {c.name}
                                    </span>
                                  ))}
                                  {extra > 0 && <span style={{ ...s.categoryChip, ...T.chip, flexShrink: 0, background: STAFF.lilac, color: STAFF.dusk }}>+{extra}</span>}
                                </div>
                              );
                            })()}
                          </>
                        ) : (
                          <span style={{ fontSize: 14.5, fontWeight: 600, color: C.text }}>{t.title}</span>
                        )}
                        {!themeIsTeacher && t.goal && <p style={s.templateGoal}>{t.goal}</p>}
                        {!themeIsTeacher && (t.categories ?? []).length > 0 && (
                          <div style={s.categoryChipRow}>
                            {t.categories!.map(c => (
                              <span key={c.id} style={{ ...s.categoryChip, background: `${c.color}1c`, color: c.color }}>
                                {c.name}
                              </span>
                            ))}
                          </div>
                        )}
                        {/* Sections/steps/updated-date is card-back-of-
                            house bookkeeping, not something a teacher
                            deciding "is this the guide I need" reads —
                            keep it for admins scanning the library for
                            gaps to fill. */}
                        {!themeIsTeacher && (
                          <div style={s.metaRow}>
                            <span style={s.metaItem}>
                              <FontAwesomeIcon icon={faLayerGroup} style={{ fontSize: 10.5 }} />
                              {tMeta ? `${tMeta.sections} section${tMeta.sections === 1 ? '' : 's'}` : '…'}
                            </span>
                            <span style={s.metaDot} />
                            <span style={s.metaItem}>
                              <FontAwesomeIcon icon={faListCheck} style={{ fontSize: 10.5 }} />
                              {tMeta ? `${tMeta.steps} step${tMeta.steps === 1 ? '' : 's'}` : '…'}
                            </span>
                            <span style={s.metaDot} />
                            <span style={s.metaItem}>
                              <FontAwesomeIcon icon={faClockRotateLeft} style={{ fontSize: 10.5 }} />
                              {/* "Improved" implies an edit happened — true from v2
                                  onward, but a v1 guide (however it was created —
                                  direct add, or an approved "New How-To Guide"
                                  proposal) has never actually been revised yet.
                                  Saying "Improved {today}" for a guide that was
                                  simply just added today is misleading. */}
                              {t.currentVersion > 1 ? `Improved ${fmtDate(t.updatedAt)}` : `Added ${fmtDate(t.createdAt)}`}
                            </span>
                          </div>
                        )}
                      </div>
                      {/* The star: filled amber on a favourite; tapping it (44 px) stars or unstars without opening the guide. */}
                      <FavoriteStarButton title={t.title} on={favorites.isFavorite(t.id)} onToggle={on => favorites.toggle(t.id, on)}
                        style={themeIsTeacher ? T.star : s.shareBtn} className={themeIsTeacher ? 'kc-press' : undefined}
                        offColor={themeIsTeacher ? STAFF_STAR_OFF : undefined} />
                      {!themeIsTeacher && <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: C.mutedSoft, marginLeft: 4, flexShrink: 0 }} />}
                    </div>
                  );
                })}
              </div>
              {pagingMode === 'pages'
                ? <SopPagination page={safePage} pageCount={pageCount} totalCount={sortedTemplates.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
                : hasMoreToScroll(pagedTemplates.length, sortedTemplates.length) && <LoadMoreSentinel key={safePage} onReach={() => setPage(p => Math.min(p + 1, pageCount))} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const s: Record<string, React.CSSProperties> = {
  page: { padding: '28px 32px', fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', background: C.bg, minHeight: '100vh', color: C.text },
  inner: { maxWidth: 1100, margin: '0 auto' },
  heading: { margin: '0 0 4px', fontSize: 24, fontWeight: 700, color: C.text, letterSpacing: '-0.02em' },
  toolbar: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const, marginBottom: 20 },
  searchWrap: { position: 'relative', flex: '1 1 320px', maxWidth: 420, minWidth: 220 },
  searchInput: {
    width: '100%', padding: '9px 12px 9px 36px', fontSize: 13,
    border: `1px solid ${C.cardBorder}`, borderRadius: 10,
    outline: 'none', color: C.text, boxSizing: 'border-box', background: '#fff',
  },
  card: {
    background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: RADIUS,
    padding: '22px 26px', boxShadow: SHADOW,
  },
  cardSub: { fontSize: 11, color: C.mutedSoft },
  primaryBtn: {
    padding: '9px 16px', borderRadius: 10, border: 'none',
    background: 'var(--sop-accent)', color: '#fff', fontWeight: 600, fontSize: 13, cursor: 'pointer',
  },
  primaryBtnGhost: {
    padding: '8px 16px', borderRadius: 10, border: `1px dashed ${'var(--sop-accent-border)'}`,
    background: 'var(--sop-accent-soft)', color: 'var(--sop-accent)', fontWeight: 600, fontSize: 13, cursor: 'pointer',
  },
  // Same size + always-on liquid glass as the shared TeacherTopBar's
  // own "⋯" (TeacherTopBar.tsx) — this is a second, page-specific "⋯"
  // portaled into the same slot (different menu contents: "Suggest a
  // new guide" here vs. Settings/admin links there), but the button
  // chrome itself should read as identical, not a visibly different
  // control in the same spot depending on which page you're on.
  // Per-guide share icon — 36px so it's an easy tap target on a phone.
  shareBtn: {
    width: 36, height: 36, borderRadius: 8, border: 'none', background: 'transparent',
    color: C.mutedSoft, fontSize: 14, cursor: 'pointer', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  emptyIconWrap: {
    width: 44, height: 44, borderRadius: 12, background: 'var(--sop-accent-soft)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    margin: '0 auto 14px',
  },
  templateRow: {
    display: 'flex', gap: 14, alignItems: 'center', padding: '14px 16px',
    border: `1px solid ${C.cardBorder}`, borderRadius: 12, background: '#fff',
    cursor: 'pointer', transition: 'box-shadow 120ms ease, border-color 120ms ease',
  },
  catIconWrap: {
    width: 36, height: 36, borderRadius: 10, display: 'flex',
    alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0,
    background: 'var(--sop-accent-soft)', color: 'var(--sop-accent)',
  },
  templateGoal: {
    margin: '4px 0 0', fontSize: 12, color: C.textBody, lineHeight: 1.5,
    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden',
  },
  categoryChipRow: { display: 'flex', gap: 5, flexWrap: 'wrap' as const, marginTop: 6 },
  // A long label name is cut with "…" (the full name shows on hover / to screen readers).
  categoryChip: {
    display: 'inline-block', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'middle', padding: '2px 8px',
    borderRadius: 999, fontSize: 10.5, fontWeight: 700,
  },
  metaRow: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' as const },
  metaItem: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: C.mutedSoft, fontWeight: 500 },
  metaDot: { width: 3, height: 3, borderRadius: '50%', background: C.mutedSoft, flexShrink: 0 },
};

// The staff app's Guides (themeIsTeacher): the user's mock-up of 2026-12-27 in the v4 look (Guides SPEC, staffTheme).
const T: Record<string, React.CSSProperties> = {
  // Soft white cards, no border and no shadow (the wash shows between them).
  card: {
    display: 'flex', gap: 12, padding: '12px 4px 12px 12px', border: 'none', borderRadius: 20, background: STAFF.card,
    cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
  },
  tile: {
    // Quieter than before (user, 2026-12-28: "the guide title is taking too much focus"): a 44 circle, a 15/700 title.
    width: 44, height: 44, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 18, background: 'var(--sop-accent-soft)', color: 'var(--sop-accent)',
  },
  title: { fontSize: 15, fontWeight: 700, color: STAFF.plum, lineHeight: 1.3 },
  sub: { fontSize: 13, color: STAFF.dusk, lineHeight: 1.4 },
  chip: { fontSize: 12, fontWeight: 700, padding: '0 10px', lineHeight: '24px', borderRadius: 999, maxWidth: '100%', minWidth: 0, flexShrink: 1 },
  // Its own 44 px tap area, nudged up into the card's corner.
  star: {
    width: 44, height: 44, margin: '-12px 0 0', flexShrink: 0, border: 'none', background: 'transparent', borderRadius: 999,
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
  },
  // A white capsule; its focus ring is in the page's <style> (.sop-search-staff), so no inline outline.
  search: {
    width: '100%', height: 48, padding: '0 16px 0 44px', fontSize: 16, fontFamily: 'inherit',
    border: 'none', borderRadius: 999, color: STAFF.plum, boxSizing: 'border-box', background: STAFF.card,
  },
  countLine: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44, marginBottom: 8, padding: '0 4px', fontSize: 14, color: STAFF.dusk },
  labelsCount: { fontSize: 14, color: STAFF.dusk, padding: '0 4px' },
  // The Categories view: each category its own card.
  labelRow: {
    display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '12px 16px', boxSizing: 'border-box', border: 'none',
    borderRadius: 20, background: STAFF.card, cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
  },
  labelTile: {
    width: 40, height: 40, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17,
  },
};

// Mobile overrides, merged onto the base styles via useIsMobile so the
// layout reacts to live window resize (see TeacherMissionBoardPage.tsx for
// the same pattern).
const sMobile: Record<string, React.CSSProperties> = {
  // page's mobile padding is computed inline above (pageStyle) since it
  // depends on fromTeacherApp — this object no longer carries it.
  heading: { fontSize: 20 },
  // Single row, no wrap — the three chips split the full row width
  // evenly (each flex: 1) instead of sizing to their own content and
  // leaving empty space on the right.
  toolbar: { flexDirection: 'column' as const, alignItems: 'stretch' },
  searchWrap: { flex: '1 1 auto', maxWidth: 'none', minWidth: 0 },
  card: { padding: '16px 14px' },
  templateRow: { padding: '12px 12px' },
};
