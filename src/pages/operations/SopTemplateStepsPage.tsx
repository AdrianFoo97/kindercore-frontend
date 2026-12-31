import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPlus, faTrash, faPen, faPenToSquare, faArrowLeft, faCircleExclamation, faBullseye, faCheck, faXmark, faChevronRight,
  faLink, faVideo, faCirclePlay, faDownload, faTableCells, faCopy,
} from '@fortawesome/free-solid-svg-icons';
import { fetchTemplate, fetchTemplates, sopTemplateKey, updateTemplate, deleteTemplate, setTemplateCategories } from '../../api/sop-templates.js';
import { ApiError } from '../../api/client.js';
import { fetchSteps, deleteStep, reorderSteps, type SopStep } from '../../api/sop-steps.js';
import { fetchCategories } from '../../api/sop-categories.js';
import { fetchSections } from '../../api/sop-sections.js';
import { useToast } from '../../components/common/Toast.js';
import { copyGuideLink } from './copyGuideLink.js';
import { useSopFavorites } from './useSopFavorites.js';
import FavoriteStarButton from './FavoriteStarButton.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { downloadSopPdf } from '../../utils/sopPdf.js';
import { isSafeExternalUrl, videoLinkProblem } from '../../utils/externalLink.js';
import { ALLOWED_SOP_ICONS, resolveSopIcon } from '../../utils/sopTemplateIcons.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useScrolledPast } from '../../hooks/useScrolledPast.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useScrollSpySection } from '../../hooks/useScrollSpySection.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import StaffStateCard, { StaffStatePill } from '../../components/common/StaffStateCard.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { FilterPillStyles } from '../../components/common/FilterPill.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { STEPS_VIEW_SEGMENTS, useStepsCollapsed, type StepsView } from './guideView/useStepsCollapsed.js';
import SectionSelect, { ALL_SECTIONS, EMPTY_STEPS_LINE_ID } from './guideView/SectionSelect.js';
import GuideReader from './guideView/GuideReader.js';
import GuideMoreMenu, { type MenuItem } from './guideView/GuideMoreMenu.js';
import ManagerSteps from './guideView/ManagerSteps.js';
import StepDrawer, { type DrawerState } from './guideView/StepDrawer.js';
import { READER_CSS } from './guideView/readerLook.js';
import { C, s, sMobile, TEACHER_ACCENT, TEACHER_FONT } from './guideView/guidePageStyles.js';

/** The last part of this page's guide and steps keys: their data may be null (a 404), unlike other pages' copies. */
const READ_OR_NOT_FOUND = 'or-not-found';

/** A read whose 404 (missing, or hidden from this reader — ADR 0076) is "not found": null instead of an error. */
async function orNotFound<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export default function SopTemplateStepsPage() {
  const { templateId } = useParams<{ templateId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { confirm: confirmDelete } = useDeleteDialog();
  const { isMobile } = useIsMobile();

  // Admins, and anyone whose AuthRole grants OPERATION_SOP_APPROVE (the
  // "Supervisor" tier), edit directly — they're the ones who'd otherwise
  // just be approving their own change. Everyone else goes through the
  // propose-then-approve flow (SopProposePage), so their edit affordances
  // are hidden entirely rather than shown-then-blocked.
  const rawUser = localStorage.getItem('user');
  const currentUser = rawUser ? (JSON.parse(rawUser) as { role?: string }) : null;
  const { hasView } = usePermissions();
  const realIsAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'SUPERADMIN' || hasView('OPERATION_SOP_APPROVE');
  // Dev-only preview: ?previewTeacher=1 forces the teacher view for an
  // admin, carried over when navigating in from the library's own
  // teacher-preview link (see SopLibraryPage.tsx) so the two stay in sync.
  const [searchParams] = useSearchParams();
  const previewingTeacher = import.meta.env.DEV && searchParams.get('previewTeacher') === '1';
  // Reached via the teacher app's Guides tab (see TeacherMobileNav.tsx) —
  // keeps the floating TeacherTopBar/TeacherMobileNav showing here too
  // instead of the admin Navbar (App.tsx's isTeacherSurface), and this
  // page reserves top padding to clear that bar (see pageStyle below).
  const fromTeacherApp = searchParams.get('app') === 'teacher';
  // The staff app (?app=teacher) is the same for every position — editing guides lives in the manager view.
  const isAdmin = previewingTeacher || fromTeacherApp ? false : realIsAdmin;
  // Carried through every further navigation out of this page (back to
  // the library, into a linked guide, into "Suggest an Improvement") so
  // the same preview/teacher-app context survives the whole visit.
  const contextParams = new URLSearchParams();
  if (previewingTeacher) contextParams.set('previewTeacher', '1');
  if (fromTeacherApp) contextParams.set('app', 'teacher');
  const contextSuffix = contextParams.size > 0 ? `?${contextParams.toString()}` : '';
  // This guide, read on its own (ADR 0076): a guide hidden from the reader answers 404 ("not found"), and one only their
  // training opens comes with trainingOnly. The library list below is only for the guides a step links to.
  // A 404 comes back as data (null), not an error: "not found" must not hang on an error React Query clears whenever it
  // refetches a query with no data. Its own key (READ_OR_NOT_FOUND), so pages sharing the guide's cache never get null.
  const one = useQuery({
    queryKey: [...sopTemplateKey(templateId ?? ''), READ_OR_NOT_FOUND], queryFn: () => orNotFound(fetchTemplate(templateId!)),
    enabled: !!templateId, retry: 2,
  });
  const template = one.data ?? null;
  const guideNotFound = one.isSuccess && one.data === null;
  // A failed read stays failed through its Retry — React Query clears isError while it refetches.
  const guideLoad = useFailedLoad(one);
  const guideFailed = guideLoad.failed;
  // Open only through their training: no favourite star and no suggesting (it stays out of their lists; BR-GUIDE-9).
  const trainingOnly = !!template?.trainingOnly;
  const showSuggestButton = !isAdmin && !trainingOnly;

  const { data: allTemplates = [] } = useQuery({ queryKey: ['sop-templates'], queryFn: () => fetchTemplates() });
  const { data: allCategories = [] } = useQuery({ queryKey: ['sop-categories'], queryFn: () => fetchCategories() });
  // Org-wide picker list for "which section does this step belong to" —
  // distinct from `sections` below, which is this one document's own
  // filter-tab list (only sections that actually have a step here).
  const { data: globalSections = [] } = useQuery({ queryKey: ['sop-sections'], queryFn: () => fetchSections() });

  // As the guide: a 404 (missing, or hidden from them) is null — "not found". "No steps yet" only once the steps have come
  // back empty — never while they're loading or after a failed load.
  const stepsQuery = useQuery({
    queryKey: ['sop-steps', templateId, READ_OR_NOT_FOUND],
    queryFn: () => orNotFound(fetchSteps(templateId!)),
    enabled: !!templateId,
    retry: 2,
  });
  // Failed wins over loading: a Retry loads again, and the failed card stays up ("Trying again…") until the steps come —
  // React Query clears isError while it refetches a query with no data, so this remembers the failure (useFailedLoad).
  const stepsLoad = useFailedLoad(stepsQuery);
  const stepsFailed = stepsLoad.failed;
  const stepsLoading = stepsQuery.isPending && !stepsFailed;
  const stepsNotFound = stepsQuery.isSuccess && stepsQuery.data === null;
  const allSteps = stepsQuery.data;
  const steps = useMemo(
    () => [...(allSteps ?? [])].sort((a, b) => a.displayOrder - b.displayOrder),
    [allSteps],
  );
  // Canonical org-wide order (Pre-shift Preparation → Main Process →
  // Exception Handling, per globalSections' own displayOrder) — not the
  // order sections happened to receive their first step, which would
  // reshuffle the grouped view based on step-creation history rather than
  // staying stable like the printed SOP. Any section not in the global list
  // (a stale/custom one) falls back to first-appearance order, appended
  // after the canonical set.
  const sections = useMemo(() => {
    const present = new Set(steps.map(s => s.section));
    const canonical = globalSections.map(sec => sec.name).filter(name => present.has(name));
    const extras = [...present].filter(name => !canonical.includes(name));
    return [...canonical, ...extras];
  }, [steps, globalSections]);

  const [sectionFilter, setSectionFilter] = useState<string>(ALL_SECTIONS);
  // Spinners only after 250 ms, so a quick load never flashes one.
  const slowGuide = useDelayedFlag(one.isPending && !!templateId);
  const slowSteps = useDelayedFlag(stepsLoading);
  // "Full" or "Steps only" (titles per section; tap one to open it) — remembered on this device.
  const stepsView = useStepsCollapsed();

  const sectionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of steps) map.set(s.section, (map.get(s.section) ?? 0) + 1);
    return map;
  }, [steps]);

  // "All sections" clusters steps by section (first-seen order) rather than
  // raw displayOrder — displayOrder can interleave sections after
  // reordering, but a document reads as one section fully, then the next.
  const displaySteps = useMemo(() => {
    if (sectionFilter !== ALL_SECTIONS && sections.includes(sectionFilter)) return steps.filter(s => s.section === sectionFilter);
    const bySection = new Map<string, SopStep[]>();
    for (const s of steps) {
      if (!bySection.has(s.section)) bySection.set(s.section, []);
      bySection.get(s.section)!.push(s);
    }
    return sections.flatMap(sec => bySection.get(sec) ?? []);
  }, [steps, sectionFilter, sections]);

  // Inline edit state for the title + purpose — editing either happens
  // directly on this page (click the text, it becomes an input in place)
  // instead of navigating to a separate form for a two-field correction.
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [editingVideo, setEditingVideo] = useState(false);
  const [videoDraft, setVideoDraft] = useState('');
  const [savingVideo, setSavingVideo] = useState(false);
  // Categories apply immediately per click (no draft/Save step) — standard
  // for a label-assignment dropdown (GitHub/Linear/Notion all work this
  // way), and simpler than a chip picker with its own save/cancel cycle.
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const categoryMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!categoryMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (categoryMenuRef.current && !categoryMenuRef.current.contains(e.target as Node)) {
        setCategoryMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [categoryMenuOpen]);

  const [iconMenuOpen, setIconMenuOpen] = useState(false);
  const iconMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!iconMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (iconMenuRef.current && !iconMenuRef.current.contains(e.target as Node)) {
        setIconMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [iconMenuOpen]);
  const pickIcon = async (name: string) => {
    setIconMenuOpen(false);
    if (!templateId || name === template?.icon) return;
    try {
      await updateTemplate(templateId, { icon: name });
      invalidateTemplates();
    } catch (e: any) {
      showToast(e?.message ?? 'Save failed', 'error');
    }
  };

  // Add/edit step lives in a non-blocking side panel, not a separate page —
  // the whole point is that the rest of the steps table stays visible and
  // scrollable behind it, so the admin can check wording/phrasing against
  // other steps while writing a new one.
  const [drawer, setDrawer] = useState<DrawerState>({ mode: 'closed' });
  // Hiding ≠ closing: hiding slides the panel off-screen without unmounting
  // it, so whatever's half-typed survives — closing (Cancel, Save, or the
  // "discard" action on the resume tab) actually resets `drawer` and loses
  // it. Kept as a separate flag from `drawer.mode` specifically so
  // StepDrawer stays mounted (and its own draft state alive) while hidden.
  const [panelHidden, setPanelHidden] = useState(false);
  const discardDrawer = () => { setDrawer({ mode: 'closed' }); setPanelHidden(false); };

  const invalidateTemplates = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['sop-templates'] }), qc.invalidateQueries({ queryKey: ['sop-template'] }),
  ]);

  const startEditTitle = () => { setTitleDraft(template!.title); setEditingTitle(true); };
  const saveTitle = async () => {
    if (!editingTitle || !templateId) return;
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === template!.title) { setEditingTitle(false); return; }
    setSavingTitle(true);
    try {
      await updateTemplate(templateId, { title: trimmed });
      invalidateTemplates();
      setEditingTitle(false);
    } catch (e: any) {
      showToast(e?.message ?? 'Save failed', 'error');
    } finally {
      setSavingTitle(false);
    }
  };

  const startEditGoal = () => { setGoalDraft(template!.goal ?? ''); setEditingGoal(true); };
  const saveGoal = async () => {
    if (!templateId) return;
    const trimmed = goalDraft.trim();
    setSavingGoal(true);
    try {
      await updateTemplate(templateId, { goal: trimmed || null });
      invalidateTemplates();
      setEditingGoal(false);
    } catch (e: any) {
      showToast(e?.message ?? 'Save failed', 'error');
    } finally {
      setSavingGoal(false);
    }
  };

  const startEditVideo = () => { setVideoDraft(template!.videoUrl ?? ''); setEditingVideo(true); };
  // An http or broken link is said under the field as it's typed, and Save waits until it's fixed or cleared.
  // The guide's own link may be saved back unchanged, even an old http one (the server's rule, guideVideo.logic).
  const videoProblem = editingVideo ? videoLinkProblem(videoDraft, template?.videoUrl) : null;
  const saveVideo = async () => {
    if (!templateId || videoProblem) return;
    const trimmed = videoDraft.trim();
    setSavingVideo(true);
    try {
      await updateTemplate(templateId, { videoUrl: trimmed || null });
      invalidateTemplates();
      setEditingVideo(false);
    } catch (e: any) {
      showToast(e?.message ?? 'Save failed — check the URL is valid', 'error');
    } finally {
      setSavingVideo(false);
    }
  };

  const toggleCategory = async (categoryId: string) => {
    if (!templateId) return;
    const current = (template!.categories ?? []).map(c => c.id);
    const next = current.includes(categoryId) ? current.filter(id => id !== categoryId) : [...current, categoryId];
    try {
      await setTemplateCategories(templateId, next);
      invalidateTemplates();
    } catch (e: any) {
      showToast(e?.message ?? 'Failed to update categories', 'error');
    }
  };

  const invalidate = () => qc.invalidateQueries({ queryKey: ['sop-steps', templateId] });

  const openAddDrawer = () => {
    // Only preset a section when the user was already looking at one specific
    // section tab — that's a real, deliberate choice worth honoring. From the
    // "All sections" view there's no such signal, so leave it blank rather
    // than silently guessing the first section (which looked "decided" but
    // wasn't, and left the picker below contradicting it).
    const section = sections.includes(sectionFilter) ? sectionFilter : '';
    setPanelHidden(false);
    setDrawer({ mode: 'new', section, insertAfterId: null });
  };

  const onDelete = async (st: SopStep) => {
    const ok = await confirmDelete({
      entityType: 'Step',
      entityName: st.title,
      consequence: 'The step will be archived. Past observation checklists that recorded it stay in history (read-only).',
      actionLabel: 'Archive',
      onConfirm: async () => {
        await deleteStep(st.id);
        invalidate();
        showToast('Step archived');
      },
    });
    if (!ok) return;
  };

  // The page opens read-only even for admins — every pencil, Add step,
  // drag handle, and per-step insert/edit/delete icon stays hidden until
  // "Edit" is picked from the "…" menu, so a normal visit (checking a
  // procedure, following along) doesn't present as a big editable form.
  // `canEdit` is the gate every one of those affordances actually checks.
  const [editMode, setEditMode] = useState(false);
  const canEdit = isAdmin && editMode;

  // Star this guide from its own page too (same favourites as the Guides list).
  const favorites = useSopFavorites();

  const onCopyGuideLink = () => {
    if (templateId) copyGuideLink(templateId, showToast);
  };
  const onDeleteTemplate = async () => {
    if (!template) return;
    const ok = await confirmDelete({
      entityType: 'How-To Guide',
      entityName: template.title,
      consequence: 'This How-To Guide will be archived. Past observation records against it stay in history (read-only).',
      actionLabel: 'Archive',
      onConfirm: async () => {
        await deleteTemplate(template.id);
        invalidateTemplates();
        showToast('How-To Guide archived');
        navigate('/operations/sops');
      },
    });
    if (!ok) return;
  };

  const reorder = async (ids: string[]) => {
    if (!templateId) return;
    try {
      await reorderSteps(templateId, ids);
      invalidate();
    } catch (err: any) {
      showToast(err?.message ?? 'Reorder failed', 'error');
    }
  };

  // Reached from the staff app's Guides tab (?app=teacher): the staff reading view at every width (UI-CONVENTIONS §1
  // "A staff page at computer width"). Its floating top bar — where the ⋯ and the section title go — is the phone's only.
  const themeIsTeacher = fromTeacherApp;
  const teacherTopBar = themeIsTeacher && isMobile;
  // The teacher app's "⋯" menu for this page lives inside the floating
  // TeacherTopBar (mounted once in ProtectedLayout, outside this page's
  // own tree) so it sits on the same row as the back chevron instead of
  // cramped into the page content next to the title. Portaled there via
  // this DOM anchor — see TeacherTopBar.tsx's #teacher-topbar-right-slot.
  // Looked up post-mount (not during render) since the topbar and this
  // page mount in the same pass; the slot isn't in the real DOM yet
  // while this component is still rendering.
  const [topbarSlot, setTopbarSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (teacherTopBar) setTopbarSlot(document.getElementById('teacher-topbar-right-slot'));
  }, [teacherTopBar]);
  // Anchored to this page's own root div (rather than the portaled "⋯"
  // button itself) — attached below on BOTH the "template not found"
  // early return and the real page below, since which one mounts first
  // is exactly the timing useScrolledPast's callback ref is built to
  // not care about.
  const { ref: pageRootRef } = useScrolledPast(4, teacherTopBar);
  // Scroll-position-aware title — as the teacher scrolls through a
  // long guide, the shared bar shows whichever section they're
  // currently reading (e.g. "Pre-shift Preparation", then "Main
  // Process") instead of a generic "Guide" label, same idea as iOS
  // Contacts' sticky index letter. Synced into the `section` query
  // param below so TeacherTopBar.tsx's teacherSopTopBar (a pure
  // function of pathname/search, outside this page's own component
  // tree) can read it — same pattern SopProposePage.tsx already uses
  // for its own wizardStep.
  const { anchorRef: sectionSpyAnchorRef, sectionRef, currentSection } = useScrollSpySection();
  const combinedRootRef = useCallback((el: HTMLDivElement | null) => {
    pageRootRef(el);
    sectionSpyAnchorRef(el);
  }, [pageRootRef, sectionSpyAnchorRef]);
  useEffect(() => {
    if (!teacherTopBar) return;
    // Guide name synced alongside the section — teacherSopTopBar reads
    // both to build "Picking - Main Process", not just the section
    // alone, so the teacher always knows which guide they're in, not
    // only which part of it.
    const guideName = template?.title ?? null;
    const existingSection = searchParams.get('section');
    const existingGuide = searchParams.get('guide');
    if ((currentSection ?? null) === existingSection && guideName === existingGuide) return;
    const params = new URLSearchParams(searchParams);
    if (currentSection) params.set('section', currentSection);
    else params.delete('section');
    if (guideName) params.set('guide', guideName);
    else params.delete('guide');
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  }, [teacherTopBar, currentSection, template?.title, searchParams, location.pathname, navigate]);
  const sopAccentVars = {
    '--sop-accent': themeIsTeacher ? TEACHER_ACCENT.accent : C.primary,
    '--sop-accent-soft': themeIsTeacher ? TEACHER_ACCENT.soft : C.primarySoft,
    '--sop-accent-border': themeIsTeacher ? TEACHER_ACCENT.border : C.primaryBorder,
  } as React.CSSProperties;

  // Longhand only when mobile — never mix the `padding` shorthand with a
  // `paddingTop` override in the same style object (React can drop the
  // longhand on re-render). Desktop keeps s.page's shorthand; in the staff
  // app its background is the layout's (the staff view's wash).
  const pageStyle: React.CSSProperties = isMobile
    ? {
        paddingTop: fromTeacherApp ? TEACHER_CONTENT_TOP : 16,
        paddingRight: 12,
        paddingBottom: 16,
        paddingLeft: 12,
        fontFamily: themeIsTeacher ? TEACHER_FONT : 'system-ui, -apple-system, "Segoe UI", sans-serif',
        background: C.bg, minHeight: '100vh', color: C.text,
        ...sopAccentVars,
      }
    : { ...s.page, ...(themeIsTeacher ? { fontFamily: TEACHER_FONT, background: 'transparent', padding: '28px 32px 40px' } : null), ...sopAccentVars };
  // The staff app's page column at every width (UI-CONVENTIONS §1); the manager view's wide document.
  const innerStyle: React.CSSProperties = themeIsTeacher ? { maxWidth: 640, margin: '0 auto' } : s.inner;

  // The manager view and desktop read the guide as one document card: header, Purpose, then the steps.
  const outerWrapStyle: React.CSSProperties = { ...s.card, ...(isMobile ? sMobile.card : null) };

  // A real load failure can be retried; only a 404 (missing, or hidden from them) is "not found". Checked before the
  // pending branch: a Retry loads again, and the card stays up meanwhile ("Trying again…").
  if (!template && guideFailed) {
    return (
      <div ref={pageRootRef} style={pageStyle}>
        <div style={innerStyle}>
          {themeIsTeacher ? (
            <StaffStateCard tone="error" title="Couldn’t load this guide." action={{ label: 'Retry', onClick: guideLoad.retry, busy: guideLoad.retrying }} />
          ) : (
            <div style={{ ...s.card, textAlign: 'center', padding: '64px 32px' }}>
              <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 28, color: C.mutedSoft, marginBottom: 14 }} />
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700, color: C.text }}>Couldn’t load this guide.</h3>
              <button onClick={guideLoad.retry} disabled={guideLoad.retrying} style={{ ...s.secondaryBtn, ...(guideLoad.retrying ? { cursor: 'default' } : null) }}>
                {guideLoad.retrying ? 'Trying again…' : 'Retry'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
  if (!template && one.isPending && !!templateId) {
    return (
      <div ref={pageRootRef} style={pageStyle}>
        <div style={innerStyle}>{slowGuide && <p style={{ padding: 32, textAlign: 'center', color: C.mutedSoft }}><LoadingSpinner /></p>}</div>
      </div>
    );
  }
  // The steps answering 404 means the same: the guide is gone, or hidden from them (ADR 0076).
  if (!template || guideNotFound || stepsNotFound) {
    return (
      <div ref={pageRootRef} style={pageStyle}>
        <div style={innerStyle}>
          {themeIsTeacher ? (
            <StaffStateCard icon={faCircleExclamation} title="This guide isn’t available.">
              <StaffStatePill variant="outline" onClick={() => navigate(`/operations/sops?view=all&app=teacher`)}>Show all guides</StaffStatePill>
            </StaffStateCard>
          ) : (
          <div style={{ ...s.card, textAlign: 'center', padding: '64px 32px' }}>
            <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 28, color: C.mutedSoft, marginBottom: 14 }} />
            <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: C.text }}>How-To Guide not found</h3>
            <button onClick={() => navigate(`/operations/sops${contextSuffix}`)} style={s.primaryBtnGhost}>
              <FontAwesomeIcon icon={faArrowLeft} style={{ marginRight: 6 }} />
              Back to How-To Guides
            </button>
          </div>
          )}
        </div>
      </div>
    );
  }

  const safeVideoUrl = template.videoUrl && isSafeExternalUrl(template.videoUrl) ? template.videoUrl : null;
  const toggleFavorite = () => {
    const on = !favorites.isFavorite(template.id);
    favorites.toggle(template.id, on);
    showToast(on ? 'Added to favourites' : 'Removed from favourites');
  };
  // A step's linked guide shows only once it resolves to one in the reader's own list (BR-GUIDE-18).
  const linkedGuide = (id: string | null) => (id ? allTemplates.find(t => t.id === id) : undefined);
  const guideHref = (id: string) => `/operations/sops/${id}${contextSuffix}`;
  const suggest = () => navigate(`/operations/sops/${templateId}/propose${contextSuffix}`);
  // The ⋯ (UI-CONVENTIONS §5 "How-To Guide page — reading one guide"): sharing and printing, then — on the phone, or a
  // manager's — the rest. One name for suggesting everywhere: "Suggest an improvement".
  const moreItems: MenuItem[] = [
    { label: 'Copy link', icon: faLink, onClick: onCopyGuideLink },
    {
      label: 'Download PDF', icon: faDownload, onClick: () => downloadSopPdf(template, steps),
      disabledReason: stepsLoading ? 'Wait for the steps to load.' : stepsFailed ? 'The steps didn’t load — retry them first.' : undefined,
    },
    { label: 'Poster', icon: faTableCells, onClick: () => navigate(`/operations/sops/${templateId}/poster${contextSuffix}`) },
    ...(showSuggestButton && (isMobile || themeIsTeacher) ? ['separator' as const, { label: 'Suggest an improvement', icon: faPenToSquare, onClick: suggest }] : []),
    ...(isAdmin ? [
      'separator' as const,
      { label: editMode ? 'Done editing' : 'Edit', icon: faPen, onClick: () => setEditMode(m => !m) },
      { label: 'Duplicate this guide…', icon: faCopy, onClick: () => navigate(`/operations/sops/propose?duplicateFrom=${templateId}${contextSuffix ? '&' + contextSuffix.slice(1) : ''}`) },
      'separator' as const,
      { label: 'Delete', icon: faTrash, onClick: () => void onDeleteTemplate(), danger: true },
    ] : []),
  ];

  // The staff app, at every width: the reading view (no editing there — that's the manager view's).
  if (themeIsTeacher) {
    return (
      <GuideReader rootRef={combinedRootRef} template={template} steps={steps} sections={sections}
        counts={sectionCounts} stepsLoading={stepsLoading} stepsFailed={stepsFailed} onRetrySteps={stepsLoad.retry} retryingSteps={stepsLoad.retrying}
        linkedGuide={linkedGuide} guideHref={guideHref} sectionRef={sectionRef} topbarSlot={topbarSlot}
        star={trainingOnly ? null : {
          on: favorites.isFavorite(template.id), toggle: toggleFavorite,
          label: favorites.isFavorite(template.id) ? `Remove ${template.title} from favourites` : `Add ${template.title} to favourites`,
        }}
        menu={moreItems} onSuggest={showSuggestButton ? suggest : null} />
    );
  }

  return (
    <div ref={combinedRootRef} style={pageStyle}>
      <style>{`
        .sop-row-action:focus-visible { opacity: 1 !important; }
        .sop-grip:active { cursor: grabbing !important; }
        .sop-detail-cell > :last-child { margin-bottom: 0 !important; }
        .sop-row-action:last-child { margin-right: 0 !important; }
        /* hover-only guard — without it, tapping a row/button on a
           touchscreen triggers :hover with no mouse ever "leaving" to
           clear it, so whatever was last tapped stays stuck highlighted
           until something else is tapped. The desktop-only table row's
           .sop-row-action reveal is unaffected on mobile either way —
           the mobile step-card layout renders its own action buttons
           unconditionally, never gated behind row hover. */
        @media (hover: hover) {
          .sop-step-row:hover { background: ${C.divider} !important; }
          .sop-step-row:hover .sop-row-action { opacity: 1 !important; }
          .sop-grip:hover { color: ${'var(--sop-accent)'} !important; }
          .sop-cat-item:hover { background: ${C.divider} !important; }
          .sop-cat-add:hover { border-color: ${'var(--sop-accent)'} !important; color: ${'var(--sop-accent)'} !important; }
          .sop-download-btn:hover { border-color: ${'var(--sop-accent-border)'} !important; background: ${'var(--sop-accent-soft)'} !important; color: ${'var(--sop-accent)'} !important; }
          .sop-section-head:hover { background: ${C.bg} !important; }
        }
      `}</style>
      <style>{READER_CSS}</style>
      <FilterPillStyles />
      {/* The panel is a floating overlay, not a layout push — it never
          resizes or shifts this content. On a wide viewport it simply has
          room to sit beside the centered table; on a narrower one it
          covers the table's right edge instead. Either way the table
          itself never reflows, so nothing here needs to react to whether
          the panel is open. */}
      <div style={s.inner}>
        {/* Reached from the teacher app, the floating TeacherTopBar
            already shows a back chevron to the guides list — this
            in-page link would just repeat it right underneath. */}
        <button className="back-btn" onClick={() => navigate(`/operations/sops${contextSuffix}`)} style={s.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} style={{ marginRight: 6, fontSize: 11 }} />
          How-To Guides
        </button>

        {/* Title, purpose, and steps read as one continuous document — not
            three separate floating pieces — with a divider marking where
            the free-text header ends and the structured step list begins. */}
        <div style={outerWrapStyle}>
        {/* One row: the title takes the room and wraps onto more lines itself, so the
            favourite star stays beside it instead of dropping onto its own line. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, minHeight: 36, flexWrap: 'nowrap' as const }}>
          {canEdit ? (
            <div style={{ position: 'relative' }} ref={iconMenuRef}>
              <button
                onClick={() => setIconMenuOpen(o => !o)}
                style={s.iconPickBtn}
                aria-label="Change icon"
                title="Change icon"
              >
                <FontAwesomeIcon icon={resolveSopIcon(template.icon)} />
              </button>
              {iconMenuOpen && (
                <div style={s.iconMenu}>
                  {ALLOWED_SOP_ICONS.map(name => {
                    const active = template.icon === name;
                    return (
                      <button aria-label={name} title={name}
                        key={name}
                        type="button"
                        onClick={() => pickIcon(name)}
                        style={{
                          ...s.iconMenuItem,
                          background: active ? 'var(--sop-accent-soft)' : '#fff',
                          border: `2px solid ${active ? 'var(--sop-accent)' : C.cardBorder}`,
                          color: active ? 'var(--sop-accent)' : C.muted,
                        }}
                      >
                        <FontAwesomeIcon icon={resolveSopIcon(name)} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div style={s.iconPickBtn}>
              <FontAwesomeIcon icon={resolveSopIcon(template.icon)} />
            </div>
          )}
          {editingTitle ? (
            <input
              autoFocus
              value={titleDraft}
              disabled={savingTitle}
              onChange={e => setTitleDraft(e.target.value)}
              onFocus={e => e.currentTarget.select()}
              onKeyDown={e => {
                if (e.key === 'Enter') saveTitle();
                if (e.key === 'Escape') setEditingTitle(false);
              }}
              onBlur={saveTitle}
              style={s.headingInput}
            />
          ) : (
            <>
              <h1 style={{ ...s.heading, flex: '0 1 auto', minWidth: 0, overflowWrap: 'anywhere' }}>{template.title}</h1>
              <span style={s.versionBadge} title="Current version — bumps only when a proposed revision is approved">
                v{template.currentVersion}
              </span>
              {canEdit && (
                <button onClick={startEditTitle} style={s.editIconBtn} aria-label="Edit title" title="Edit title">
                  <FontAwesomeIcon icon={faPen} style={{ fontSize: 11 }} />
                </button>
              )}
              {/* Is this one of my favourites? Filled amber star = yes; tap to change. Not for a guide only training opens. */}
              {!trainingOnly && <FavoriteStarButton
                title={template.title}
                on={favorites.isFavorite(template.id)}
                onToggle={toggleFavorite}
                style={{
                  flexShrink: 0, width: isMobile ? 44 : 28, height: isMobile ? 44 : 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'none', border: 'none', borderRadius: 8, fontSize: 15, cursor: 'pointer',
                }}
              />}
            </>
          )}
          {/* Four buttons in a row became one + ⋯ (UI-CONVENTIONS §5 "How-To Guide page — reading one guide"). */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {showSuggestButton && !isMobile && (
              <button onClick={suggest} style={{ ...s.secondaryBtn, height: 32, padding: '0 12px', color: 'var(--sop-accent)', borderColor: 'var(--sop-accent-border)' }}>
                <FontAwesomeIcon icon={faPenToSquare} style={{ marginRight: 6, fontSize: 11 }} />
                Suggest an improvement
              </button>
            )}
            <GuideMoreMenu items={moreItems} phone={isMobile} buttonStyle={{ ...s.moreBtn, width: isMobile ? 44 : 32, height: isMobile ? 44 : 32 }} />
          </div>
        </div>

        <div style={s.categorySection} ref={categoryMenuRef}>
          <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap' as const, alignItems: 'center', gap: 7 }}>
            {template.categories?.map(c => (
              <span key={c.id} style={{ ...s.categoryChip, background: `${c.color}1a`, color: c.color, border: `1px solid ${c.color}40` }}>
                {c.name}
              </span>
            ))}
            {canEdit && (
              <button
                type="button"
                className="sop-cat-add"
                onClick={() => setCategoryMenuOpen(o => !o)}
                style={s.categoryAddChip}
                aria-label="Add category"
                title="Add category"
              >
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: 9, marginRight: 5 }} />
                Category
              </button>
            )}

            {categoryMenuOpen && (
              <div style={s.categoryMenu}>
                <div style={s.categoryMenuList}>
                  {allCategories.length === 0 ? (
                    <div style={{ padding: '10px 12px', fontSize: 12, color: C.mutedSoft }}>No categories yet.</div>
                  ) : (
                    allCategories.map(c => {
                      const active = (template.categories ?? []).some(x => x.id === c.id);
                      return (
                        <button key={c.id} type="button" className="sop-cat-item" onClick={() => toggleCategory(c.id)} style={s.categoryMenuItem}>
                          <span style={{ ...s.categoryCheckbox, ...(active ? { background: c.color, borderColor: c.color } : {}) }}>
                            {active && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 8, color: '#fff' }} />}
                          </span>
                          <span style={{ ...s.categoryDot, background: c.color }} />
                          <span style={{ flex: 1, textAlign: 'left' as const }}>{c.name}</span>
                        </button>
                      );
                    })
                  )}
                </div>
                {/* Creating new labels lives in Settings, not scattered
                    across every SOP — this menu only assigns from the
                    existing set. */}
                <Link to="/settings/sop-categories" style={s.categoryManageLink} onClick={() => setCategoryMenuOpen(false)}>
                  Manage categories
                  <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 9, marginLeft: 6 }} />
                </Link>
              </div>
            )}
          </div>
        </div>

        {(template.goal || canEdit || editingGoal) && (
        <div style={s.goalCallout}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {editingGoal ? (
                <>
                  <div style={s.goalLabel}>
                    <FontAwesomeIcon icon={faBullseye} aria-hidden style={{ fontSize: 12, marginRight: 6 }} />
                    Purpose
                  </div>
                  <textarea
                    autoFocus
                    value={goalDraft}
                    disabled={savingGoal}
                    onChange={e => setGoalDraft(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape') setEditingGoal(false); }}
                    placeholder="What does this procedure exist to ensure?"
                    style={s.goalTextarea}
                  />
                </>
              ) : (
                // The label runs in on the goal's first line.
                <p style={{ ...s.goalText, ...(template.goal ? null : { color: C.mutedSoft, fontStyle: 'italic' }) }}>
                  <FontAwesomeIcon icon={faBullseye} aria-hidden style={{ fontSize: 12, marginRight: 6, color: 'var(--sop-accent)', fontStyle: 'normal' }} />
                  <strong style={{ ...s.goalLabel, display: 'inline', marginRight: 6, fontStyle: 'normal' }}>Purpose</strong>
                  {template.goal ?? 'No purpose yet.'}
                </p>
              )}
            </div>
            {canEdit && !editingGoal && (
              <button onClick={startEditGoal} style={s.editIconBtn} aria-label="Edit purpose" title="Edit purpose">
                <FontAwesomeIcon icon={faPen} style={{ fontSize: 11 }} />
              </button>
            )}
          </div>
          {editingGoal && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
              <button onClick={saveGoal} disabled={savingGoal} style={s.goalSaveBtn}>
                <FontAwesomeIcon icon={faCheck} style={{ marginRight: 5, fontSize: 10 }} />
                {savingGoal ? 'Saving…' : 'Save'}
              </button>
              <button onClick={() => setEditingGoal(false)} disabled={savingGoal} style={s.goalCancelBtn}>
                <FontAwesomeIcon icon={faXmark} style={{ marginRight: 5, fontSize: 10 }} />
                Cancel
              </button>
            </div>
          )}
        </div>
        )}

        {/* The video only when there is one; in edit mode the add / edit row stays. */}
        {(safeVideoUrl || editingVideo || canEdit) && (
        <div style={s.videoRow}>
          <FontAwesomeIcon icon={faVideo} style={{ fontSize: 11, color: C.mutedSoft, flexShrink: 0 }} />
          {editingVideo ? (
            <>
              <input
                autoFocus
                type="text"
                value={videoDraft}
                disabled={savingVideo}
                onChange={e => setVideoDraft(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') saveVideo(); if (e.key === 'Escape') setEditingVideo(false); }}
                placeholder="https://youtube.com/watch?v=…"
                aria-invalid={!!videoProblem} aria-describedby={videoProblem ? 'sop-video-error' : undefined}
                style={videoProblem ? { ...s.videoInput, borderColor: C.danger } : s.videoInput}
              />
              <button onClick={saveVideo} disabled={savingVideo || !!videoProblem}
                style={videoProblem ? { ...s.goalSaveBtn, opacity: 0.5, cursor: 'default' } : s.goalSaveBtn}>
                {savingVideo ? 'Saving…' : 'Save'}
              </button>
              <button onClick={() => setEditingVideo(false)} disabled={savingVideo} style={s.goalCancelBtn}>
                Cancel
              </button>
            </>
          ) : safeVideoUrl ? (
            <a href={safeVideoUrl} target="_blank" rel="noopener noreferrer" style={s.videoLink}>
              <FontAwesomeIcon icon={faCirclePlay} style={{ marginRight: 5 }} />
              Watch video
            </a>
          ) : template.videoUrl ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: C.danger }}>
              <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 12 }} />
              This video link can’t be opened — use an https:// link.
            </span>
          ) : (
            <span style={{ fontSize: 12.5, color: C.mutedSoft, fontStyle: 'italic' }}>No video yet</span>
          )}
          {canEdit && !editingVideo && (
            <button onClick={startEditVideo} style={{ ...s.editIconBtn, marginLeft: 'auto' }} aria-label="Edit video link" title="Edit video link">
              <FontAwesomeIcon icon={faPen} style={{ fontSize: 10.5 }} />
            </button>
          )}
        </div>
        )}
        {videoProblem && <p id="sop-video-error" role="alert" style={{ margin: '4px 0 0', fontSize: 12.5, fontWeight: 600, color: C.danger }}>{videoProblem}</p>}

        <div style={s.docDivider} />

        {/* Readers get no "Steps · 13 steps" heading — the steps speak for themselves; edit mode keeps its Add step row. */}
        {canEdit && (
          <div style={s.cardHeader}>
            <div>
              <h3 style={s.cardTitle}>Steps</h3>
              <div style={s.cardSub}>
                {`${steps.length} step${steps.length === 1 ? '' : 's'} across ${sections.length} section${sections.length === 1 ? '' : 's'} · Drag to reorder`}
              </div>
            </div>
            <button onClick={openAddDrawer} style={{ ...s.primaryBtn, ...(isMobile ? { width: '100%', display: 'flex', justifyContent: 'center' } : null) }}>
              <FontAwesomeIcon icon={faPlus} style={{ marginRight: 6 }} />
              Add step
            </button>
          </div>
        )}

        {/* Full / Steps only, then the section dropdown — always shown; a filter, so a dropdown (sections can be many). */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <div style={isMobile ? { flex: 1, minWidth: 0 } : { width: 240, flexShrink: 0 }}>
            <SegmentedControl<StepsView> ariaLabel="How much to show" accent={C.primary} segments={STEPS_VIEW_SEGMENTS}
              value={stepsView.collapsed ? 'steps' : 'full'} onChange={v => stepsView.setCollapsed(v === 'steps')} />
          </div>
          <SectionSelect variant={isMobile ? 'phone' : 'desktop'} accent={C.primary} sections={sections} counts={sectionCounts}
            total={steps.length} value={sections.includes(sectionFilter) ? sectionFilter : ALL_SECTIONS} onChange={setSectionFilter}
            describedBy={!stepsLoading && !stepsFailed && !steps.length ? EMPTY_STEPS_LINE_ID : undefined} />
        </div>

        {stepsLoading ? (
          slowSteps ? <p style={{ padding: 32, textAlign: 'center', color: C.mutedSoft }}><LoadingSpinner /></p> : null
        ) : stepsFailed ? (
          <div role="alert" style={s.stateBox}>
            <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 20, color: C.muted }} />
            <p style={{ margin: '10px 0 14px', fontSize: 14, fontWeight: 700, color: C.text }}>Couldn’t load the steps.</p>
            {/* Disabled while it reads again — the plain arrow then, not the hand. */}
            <button onClick={stepsLoad.retry} disabled={stepsLoad.retrying} style={{ ...s.secondaryBtn, ...(stepsLoad.retrying ? { cursor: 'default' } : null) }}>
              {stepsLoad.retrying ? 'Trying again…' : 'Retry'}
            </button>
          </div>
        ) : steps.length === 0 ? (
          <div style={s.stateBox}>
            <p id={EMPTY_STEPS_LINE_ID} style={{ margin: 0, fontSize: 14, fontWeight: 600, color: C.textSub }}>No steps yet.</p>
            {canEdit ? (
              <button onClick={openAddDrawer} style={{ ...s.primaryBtnGhost, marginTop: 14 }}>
                <FontAwesomeIcon icon={faPlus} style={{ marginRight: 6 }} />
                Add the first step
              </button>
            ) : showSuggestButton && (
              <button onClick={suggest} style={{ ...s.secondaryBtn, marginTop: 14, color: 'var(--sop-accent)', borderColor: 'var(--sop-accent-border)' }}>
                Suggest an improvement
              </button>
            )}
          </div>
        ) : (
          <ManagerSteps steps={displaySteps} sectionCounts={sectionCounts} linkedGuide={linkedGuide} guideHref={guideHref}
            canEdit={canEdit} isMobile={isMobile} stepsView={stepsView} onReorder={ids => void reorder(ids)}
            onInsertAfter={st => { setPanelHidden(false); setDrawer({ mode: 'new', section: st.section, insertAfterId: st.id }); }}
            onEdit={st => { setPanelHidden(false); setDrawer({ mode: 'edit', step: st }); }} onDelete={st => void onDelete(st)} />
        )}
        </div>
      </div>

      {drawer.mode !== 'closed' && (
        <StepDrawer
          // Forces a remount (fresh title/detail/section state) whenever
          // *what* the drawer is editing actually changes — e.g. clicking
          // Edit on a different row while a hidden draft from another step
          // is still mounted. Without this, StepDrawer's useState fields
          // only seed once on mount and silently keep showing whatever the
          // previous target had (including a blank "new step" draft) since
          // React reuses the same instance across a prop change alone.
          // Same target reopened (e.g. resuming a hidden draft) keeps the
          // same key, so the mounted instance — and its draft — survives.
          key={drawer.mode === 'edit' ? `edit-${drawer.step.id}` : `new-${drawer.insertAfterId ?? drawer.section}`}
          drawer={drawer}
          templateId={templateId!}
          steps={steps}
          sections={globalSections.map(s => s.name)}
          allTemplates={allTemplates}
          hidden={panelHidden}
          onHide={() => setPanelHidden(true)}
          onCancel={discardDrawer}
          onSaved={() => { invalidate(); discardDrawer(); }}
        />
      )}

      {drawer.mode !== 'closed' && panelHidden && (
        <button
          onClick={() => setPanelHidden(false)}
          style={s.resumeTab}
          aria-label={drawer.mode === 'edit' ? 'Resume editing step' : 'Resume new step draft'}
          title={drawer.mode === 'edit' ? 'Resume editing step' : 'Resume new step draft'}
        >
          <FontAwesomeIcon icon={faPen} style={{ fontSize: 13 }} />
        </button>
      )}
    </div>
  );
}
