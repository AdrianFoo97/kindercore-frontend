import { whatsappSendUrl } from '../../utils/whatsapp.js';
import { signOut } from '../../utils/signOut.js';
import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate, useMatch } from 'react-router-dom';
import { isSettingsArea } from '../../pages/settings/settingsNav.js';
import { useIsTestServer } from '../../hooks/useIsTestServer.js';
import { useQuery } from '@tanstack/react-query';
import { fetchSettings } from '../../api/settings.js';
import { fetchCandidateFormOptions } from '../../api/candidates.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { MODULES } from '../../constants/authModules.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark, faCalendarCheck, faCartShopping, faArrowUpRightFromSquare, faUsers, faGraduationCap, faBars, faClipboardList, faClipboardCheck, faUserPlus, faBullhorn, faChartLine, faCoins, faLink, faCopy, faCircleCheck, faMoneyBillTrendUp, faReceipt, faChartPie, faGift, faChalkboardUser, faSliders, faScrewdriverWrench, faChildren, faGears, faIdCard, faStar, faCalendarDays, faBookOpen, faBug, faLightbulb, faBell, faFileLines, faInbox, faRightFromBracket, faVial, faDatabase, faSitemap, faCode, faTriangleExclamation, faListCheck, faHouse, faThumbtack, faTrophy, faTableCells, faCalendarWeek, faAward, faBoxOpen, faNotesMedical } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import MessageTemplatesModal from './MessageTemplatesModal.js';
import FormLinksModal from './FormLinksModal.js';
import NotificationBell from './NotificationBell.js';
import { teacherNavMatch } from './TeacherMobileNav.js';
import { fetchUnread, noticeUnreadKey } from '../../api/staffNotices.js';
import { PLAN_EVENTS_VIEW, TRACK_EVENTS_VIEW } from '../../api/schoolEvents.js';
import { PLAN_TIMETABLE_VIEW } from '../../api/planner.js';
import { badgeText, notificationSettingsPath } from './notificationDisplay.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { useSettingsGroups } from '../../pages/settings/useSettingsAccess.js';
import MyAvatar from './MyAvatar.js';
import ViewSwitch, { type BarView } from './ViewSwitch.js';
import { isTeacherSurface } from '../../teacherSurface.js';
import { isOthersStaffApp, viewedStaffId } from '../../utils/staffAppWindow.js';
import { MANAGER_HOME, useManagerAreas } from '../../pages/manage/useManagerAreas.js';
import { managerStartPath } from '../../utils/landingPath.js';

import { shownName, useSignedInUser } from '../../utils/signedInUser.js';
import { FRESH } from '../../api/refresh.js';
import { ADMIN_BAR_BLUE } from '../../utils/themeColour.js';
import { useScrollLock } from '../../hooks/useScrollLock.js';
import { NAVBAR_HEIGHT } from './navbarHeight.js';

/** A staff member's own app, in the phone tabs' order (TeacherMobileNav TABS); Guides needs the Operation module. */
const STAFF_LINKS = [
  { seg: 'home', label: 'Home', icon: faHouse },
  { seg: 'timetable', label: 'Timetable', icon: faCalendarDays },
  // Notices replaced My Career (user, 2026-12-01); Career opens from Home's identity card.
  { seg: 'notices', label: 'Notices', icon: faThumbtack },
  // "Ranking", as the phone tab: "Leaderboard" pushes a full admin + staff Navbar into ☰ at 1440 (the page keeps its name).
  { seg: 'leaderboard', label: 'Ranking', icon: faTrophy },
  { seg: 'sop', label: 'Guides', icon: faBookOpen },
] as const;
/** Small uppercase heading that groups items inside a nav dropdown (Tools, Operation). */
function NavSectionLabel({ label, first, mobile }: { label: string; first?: boolean; mobile: boolean }) {
  const top = first ? 8 : 10;
  return (
    <div style={{ padding: mobile ? `${top}px 20px 6px` : `${top}px 14px 6px`, fontSize: 10, fontWeight: 700, color: '#64748b', letterSpacing: '0.07em', textTransform: 'uppercase' }}>
      {label}
    </div>
  );
}

function NavSectionDivider() {
  return <div style={{ height: 1, background: '#f0f0f0', margin: '6px 8px' }} />;
}

/**
 * The computer's top bar (phones get the staff app's own bars). One bar, two views for a linked account (ADR 0094): on a
 * staff app page only the staff links, on any other page only the admin menus, with the view dropdown beside the avatar.
 * `mode` is the view the address decides (ProtectedLayout passes it); left out, it is worked out here the same way.
 */
export default function Navbar({ mode }: { mode?: BarView } = {}) {
  const { isMobile, isTablet, width } = useIsMobile();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  // Kept up to date — a new display name (My Profile) shows straight away.
  const signedIn = useSignedInUser();
  const user = signedIn ? { ...signedIn, name: shownName(signedIn) } : null;
  // The bell shows for anyone signed in; it hides itself when their roles come with no notifications.
  const showBell = !!user;
  const { pathname, search } = useLocation();
  const view: BarView = mode ?? (isTeacherSurface(pathname, search) ? 'staff' : 'manager');
  // Whose staff links: the person a View Staff App window shows (BR-VIEW-13), else the signed-in person (null: unlinked).
  const staffAppOwner = viewedStaffId() ?? user?.teacherId ?? null;
  // Each view shows only its own links (BR-VIEW-17); an unlinked account keeps the admin menus everywhere, as before.
  const showStaffLinks = view === 'staff' && !!staffAppOwner;
  const showAdminMenus = !showStaffLinks;
  // How much room the row needs depends on which modules this account
  // has, the teacher-linked flat links, browser zoom and OS display
  // scaling (a 1920px laptop at 150% is a ~1280px CSS viewport) — no
  // fixed breakpoint gets all of those right, and the old ones let a full
  // admin row run off the right edge, taking Admin/Logout with it. So the
  // fit is measured instead (see the layout effect below): full →
  // compact (no top-level icons, avatar-only profile, tighter gaps) →
  // hamburger. Below the tablet width it's always the hamburger.
  type NavFit = 'full' | 'compact' | 'collapsed';
  const [fit, setFit] = useState<NavFit>('full');
  const navRef = useRef<HTMLElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  // Width each tier needed when it was last found overflowing — lets a
  // widening window step back up without trial-and-error.
  const fitNeeds = useRef<Partial<Record<NavFit, number>>>({});
  const fitKey = useRef('');
  const navCollapsed = isTablet || fit === 'collapsed';
  const navCompact = !navCollapsed && fit === 'compact';
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  // Server-side enforcement already exists via requireModule() on the API
  // routes (see RequireModule.tsx) — this is nav-hiding only. While
  // permissions are still loading, show every module rather than flashing
  // the nav empty then populating it — matches today's behaviour (every
  // authenticated user sees all 7) for the common case where the request
  // resolves in a moment anyway.
  const { hasModule, hasView, loading: permLoading, permissions } = usePermissions();
  // Nothing shows until permissions have loaded — never a flash of menus someone doesn't have.
  const holdsModule = (m: string) => !permLoading && hasModule(m as any);
  // An admin menu: only in the manager view (or for an unlinked account).
  const allowModule = (m: string) => showAdminMenus && holdsModule(m);
  // Settings only when this person has something there (no access role → no Settings link).
  const { groups: settingsGroups } = useSettingsGroups();

  // The view dropdown (BR-VIEW-5, 12, 13): a linked person's own pages only — never View Staff App or someone else's
  // staff page. On a staff page only when they manage something (not while that's loading or unknown); on an admin page
  // always, so "Staff view" is the way back.
  const { groups: managerGroups } = useManagerAreas();
  const pageStaffId = pathname.match(/^\/teachers\/([^/]+)\//)?.[1] ?? null;
  const ownPages = !!user?.teacherId && !viewedStaffId() && !(view === 'staff' && isOthersStaffApp(pageStaffId, user.teacherId));
  const showViewSwitch = ownPages && (view === 'manager' || managerGroups.length > 0);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  // The same page as the bell's gear, in this view.
  const myNotificationsPath = notificationSettingsPath(view === 'staff');

  // Measures before paint, so stepping a tier down never flashes the
  // overflowing row. "Fits" = the right-hand profile cluster (last flex
  // item, flexShrink 0) still ends inside the nav's padding box — not
  // nav.scrollWidth, which would also count an open dropdown panel
  // hanging past the edge. The set of rendered items changes when
  // permissions finish loading (all modules → just the granted ones), so
  // that resets the ladder to "full" and re-measures from the top.
  const navItemsKey = `${permLoading}|${user?.role ?? ''}|${user?.teacherId ?? ''}|${view}|${showViewSwitch}`;
  useLayoutEffect(() => {
    if (fitKey.current !== navItemsKey) {
      fitKey.current = navItemsKey;
      fitNeeds.current = {};
      if (fit !== 'full') { setFit('full'); return; }
    }
    const nav = navRef.current;
    if (!nav || isTablet) return;
    const avail = nav.clientWidth;
    if (fit === 'collapsed') {
      const need = fitNeeds.current.compact;
      if (need !== undefined && avail >= need) setFit('compact');
      return;
    }
    const right = rightRef.current;
    if (!right) return;
    const padRight = parseFloat(getComputedStyle(nav).paddingRight) || 0;
    const need = right.getBoundingClientRect().right - nav.getBoundingClientRect().left + padRight;
    if (need > avail + 1) {
      fitNeeds.current[fit] = need;
      setFit(fit === 'full' ? 'compact' : 'collapsed');
    } else if (fit === 'compact') {
      const fullNeed = fitNeeds.current.full;
      if (fullNeed !== undefined && avail >= fullNeed) setFit('full');
    }
  }, [fit, width, isTablet, navItemsKey]);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [studentsOpen, setStudentsOpen] = useState(false);
  const [marketingOpen, setMarketingOpen] = useState(false);
  const [hrOpen, setHrOpen] = useState(false);
  const [financeOpen, setFinanceOpen] = useState(false);
  const [operationOpen, setOperationOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [developerOpen, setDeveloperOpen] = useState(false);
  const [whatsappModal, setWhatsappModal] = useState(false);
  // On a phone the page behind scrolls, so a pop-up holds it still (UI-CONVENTIONS §5).
  useScrollLock((navCollapsed && mobileMenuOpen) || whatsappModal);
  const [templatesModal, setTemplatesModal] = useState(false);
  const [formLinksModal, setFormLinksModal] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [waTemplate, setWaTemplate] = useState('none');
  const [waLang, setWaLang] = useState<'en' | 'zh'>('zh');
  const analysisRef = useRef<HTMLDivElement>(null);
  const studentsRef = useRef<HTMLDivElement>(null);
  const marketingRef = useRef<HTMLDivElement>(null);
  const hrRef = useRef<HTMLDivElement>(null);
  const financeRef = useRef<HTMLDivElement>(null);
  const operationRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const devRef = useRef<HTMLDivElement>(null);
  const developerRef = useRef<HTMLDivElement>(null);
  const onFinanceRoute = !!useMatch('/operations/operating-costs');
  // The flat "Guides" link (`/operations/sops?app=teacher`) used NavLink's
  // default prefix match, so it lit up for every route under
  // /operations/sops/* — including /operations/sops/author (the Author
  // Guides hub) and /operations/sops/propose, which are reached from the
  // Operation dropdown, not from "Guides" itself. "author", "propose",
  // "new" are reserved route segments here, not real guide ids, so
  // they're excluded from counting as "browsing a guide".
  const guidesDetailMatch = useMatch('/operations/sops/:segment');
  const onGuidesRoute = !!useMatch('/operations/sops') ||
    (!!guidesDetailMatch && !['author', 'propose', 'new'].includes(guidesDetailMatch.params.segment ?? ''));
  // SOP Revisions still lives at /hr/sop-revisions (unchanged URL), but its
  // nav entry moved to the Operation dropdown — so route-highlighting has
  // to follow the nav placement, not the URL prefix, or visiting it would
  // light up "HR" instead of (or as well as) "Operation". Operation's own
  // library-page match is deliberately narrowed to exclude whatever
  // onGuidesRoute already owns (the bare library list and a single guide's
  // detail page) — otherwise "Guides" and "Operation" both lit up at once
  // on those shared pages, since Operation's dropdown also links to the
  // same library ("How-To Guides"). Operation still owns the pages that
  // are genuinely its own: Author Guides, the propose/edit wizard, and
  // Improvement Inbox.
  const sopRevisionsMatch = useMatch('/hr/sop-revisions');
  const incidentsMatch = useMatch('/operations/incidents/*');
  // Planner keeps its /tools URL (bookmarks, login landing) but lives in the
  // Operation menu, so it lights up Operation rather than Tools.
  const plannerMatch = useMatch('/tools/operations-planner/*');
  const facilitiesMatch = useMatch('/operations/facilities');
  const shoppingMatch = useMatch('/operations/shopping-list');
  const schoolEventsMatch = useMatch('/operations/school-events/*');
  // One appraisal being scored / read — it belongs to HRMS → Appraisals.
  const appraisalsMatch = useMatch('/appraisals/*');
  const onOperationRoute = (!!useMatch('/operations/sops/*') && !(showStaffLinks && onGuidesRoute)) || !!sopRevisionsMatch || !!incidentsMatch || !!plannerMatch || !!facilitiesMatch || !!shoppingMatch || !!schoolEventsMatch;
  const onToolsRoute = !!useMatch('/tools/*') && !plannerMatch;
  // Both useMatch calls must run every render, unconditionally — `||`
  // short-circuits, which would skip the second call whenever the first
  // matches, changing the number of hooks called between renders and
  // crashing React's hook-order check on the next navigation.
  // The Developer pages keep their /admin/* URLs (bookmarks keep working)
  // but sit under the Developer dropdown, so they light that up, not Admin.
  // All three useMatch calls run unconditionally (same hook-order footgun).
  const testCatalogMatch = useMatch('/admin/test-catalog');
  const dbDesignMatch = useMatch('/admin/database-design');
  const architectureMatch = useMatch('/admin/architecture');
  const onDeveloperRoute = !!(testCatalogMatch || dbDesignMatch || architectureMatch);
  const onDevRoute = !!useMatch('/settings/test/*');
  // The Talent matrix is under Analysis, at its older /hr address (bookmarks and links keep working).
  const onTalentMatrix = !!useMatch('/hr/appraisal-analysis');
  const onAnalysisRoute = !!useMatch('/analysis/*') || onTalentMatrix;
  // Settings is lit anywhere in the Settings area — including Team & access pages under /admin/*.
  // Which staff link is lit — the phone tabs' one copy (teacherNavMatch): Home on everything opened from Home (My Pay
  // and its pages, Incidents, My guide ideas…), Career on its missions too. A guide opened without ?app=teacher (e.g.
  // from the Operation menu) still lights Guides, as before.
  // Only on their OWN app — HR opening a colleague's /teachers/<other>/… lights none of these.
  const staffMatch = teacherNavMatch(pathname, search);
  // The Notices link's unread count (the phone tab's badge, from the same query).
  const notices = useQuery({ queryKey: noticeUnreadKey, queryFn: fetchUnread, enabled: showStaffLinks, ...FRESH });
  const unreadNotices = notices.data?.unread ?? 0;
  const noticesBadge = badgeText(unreadNotices);
  const staffSeg = (staffMatch && staffMatch.teacherId === staffAppOwner ? staffMatch.activeSeg : null) ?? (onGuidesRoute ? 'sop' : null);
  const onSettingsRoute = isSettingsArea(pathname) && !onDevRoute;
  const studentsMatch = useMatch('/students');
  const onboardingMatch = useMatch('/onboarding');
  const onStudentsRoute = !!(studentsMatch || onboardingMatch);
  // Three separate useMatch calls, each called unconditionally — `||`
  // short-circuits, which would skip later calls once an earlier one
  // matches, changing the number of hooks called between renders and
  // crashing React's hook-order check on the next navigation (same
  // footgun documented above for onOperationRoute/onAdminRoute).
  const leadsRouteMatch = useMatch('/leads');
  const leadsWildcardMatch = useMatch('/leads/*');
  const marketingWildcardMatch = useMatch('/marketing/*');
  const onMarketingRoute = !!(leadsRouteMatch || leadsWildcardMatch || marketingWildcardMatch);
  const teachersRouteMatch = useMatch('/teachers/*');
  const hrRouteMatch = useMatch('/hr/*');
  // Not a staff app page (/teachers/:id/home…): only the page's own item is ever lit.
  const onHrRoute = !!(teachersRouteMatch || hrRouteMatch || appraisalsMatch) && !sopRevisionsMatch && !onTalentMatrix && !isTeacherSurface(pathname, search);

  // Templates for WhatsApp modal
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });

  // Delete-everything / dummy-data tools only exist on the test server
  // (backend answers 404 elsewhere).
  const isTestServer = useIsTestServer(user?.role === 'ADMIN' || user?.role === 'SUPERADMIN');

  // Referral sources for the Apply Form Links modal — same public
  // endpoint + cache key the Candidates page and apply form both use,
  // so this list can never drift from what applicants actually see.
  const { data: candidateFormOptions } = useQuery({
    queryKey: ['candidate-form-options'],
    queryFn: fetchCandidateFormOptions,
  });
  const applyReferralSources = (candidateFormOptions?.referralSources ?? [])
    .filter(s => s.toLowerCase() !== 'other');
  interface TplOption { id: string; name: string; en: string; zh: string; }
  const waTemplates: TplOption[] = [
    { id: 'enquiry', name: 'Enquiry', en: String(settings?.whatsapp_template ?? ''), zh: String(settings?.whatsapp_template_zh ?? '') },
    { id: 'follow_up', name: 'Follow Up', en: String(settings?.whatsapp_followup_template ?? ''), zh: String(settings?.whatsapp_followup_template_zh ?? '') },
    ...(Array.isArray(settings?.whatsapp_custom_templates)
      ? (settings.whatsapp_custom_templates as { id: string; name: string; content_en: string; content_zh: string }[]).map(t => ({
          id: t.id, name: t.name, en: t.content_en, zh: t.content_zh,
        }))
      : []),
  ];

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (analysisRef.current && !analysisRef.current.contains(e.target as Node)) setAnalysisOpen(false);
      if (studentsRef.current && !studentsRef.current.contains(e.target as Node)) setStudentsOpen(false);
      if (marketingRef.current && !marketingRef.current.contains(e.target as Node)) setMarketingOpen(false);
      if (hrRef.current && !hrRef.current.contains(e.target as Node)) setHrOpen(false);
      if (financeRef.current && !financeRef.current.contains(e.target as Node)) setFinanceOpen(false);
      if (operationRef.current && !operationRef.current.contains(e.target as Node)) setOperationOpen(false);
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) setToolsOpen(false);
      if (devRef.current && !devRef.current.contains(e.target as Node)) setDevOpen(false);
      if (developerRef.current && !developerRef.current.contains(e.target as Node)) setDeveloperOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Full reload (not an in-app navigate) so nothing loaded stays in memory for the next person.
  const handleLogout = () => signOut();

  // Close mobile menu on navigate
  useEffect(() => { setMobileMenuOpen(false); }, [navCollapsed]);

  const closeAll = () => { setViewMenuOpen(false); setMobileMenuOpen(false); setAnalysisOpen(false); setStudentsOpen(false); setMarketingOpen(false); setHrOpen(false); setFinanceOpen(false); setOperationOpen(false); setToolsOpen(false); setDevOpen(false); setDeveloperOpen(false); setProfileOpen(false); };

  // With the switch beside it the avatar is a circle in every tier (the name is in its menu), so the right-hand cluster
  // never changes width between views — only the links react to the space.
  const avatarOnly = navCompact || showViewSwitch;
  // Opening it closes any other bar menu (closeAll), so only one is ever open.
  const viewSwitch = showViewSwitch && user?.teacherId && (
    <ViewSwitch view={view} staffPath={`/teachers/${user.teacherId}/home`}
      managerPath={permissions ? managerStartPath(permissions, managerGroups) : MANAGER_HOME}
      open={viewMenuOpen} panelStyle={styles.profileMenu}
      onOpenChange={o => { if (o) closeAll(); setViewMenuOpen(o); }} />
  );

  // Shared nav items renderer (used for both desktop and mobile drawer)
  const renderNavItems = (mobile = false) => {
    const mLink: React.CSSProperties = mobile
      ? { display: 'block', padding: '12px 20px', color: '#374151', textDecoration: 'none', fontSize: 15, fontWeight: 500, borderBottom: '1px solid #f1f5f9' }
      : {};
    const mLinkActive: React.CSSProperties = mobile
      ? { color: '#3c339a', fontWeight: 600, background: '#eef0fa' }
      : {};
    const mDropBtn: React.CSSProperties = mobile
      ? { ...mLink, display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', border: 'none', cursor: 'pointer', background: 'none', fontFamily: 'inherit', textAlign: 'left' as const }
      : { ...styles.link, ...styles.dropBtn };
    const mPanel: React.CSSProperties = mobile
      ? { background: '#f8fafc', borderBottom: '1px solid #f1f5f9' }
      : styles.panel;
    const mPanelItem: React.CSSProperties = mobile
      ? { display: 'block', padding: '10px 20px 10px 36px', color: '#374151', textDecoration: 'none', fontSize: 14 }
      : styles.panelItem;

    // One icon-before-label helper instead of repeating the same style
    // object at all nine top-level triggers. Dropped in the compact tier —
    // ~20px × every trigger is the cheapest room to win back before
    // falling all the way to the hamburger; the labels carry the meaning.
    const navIcon = (icon: any) => (!mobile && navCompact)
      ? null
      : <FontAwesomeIcon icon={icon} style={{ fontSize: 13, marginRight: 7, opacity: 0.9 }} />;

    // The two groupDividers below used to render unconditionally — fine
    // for a full admin (all three clusters populated), but an account
    // with only the teacherId-linked flat links and zero module grants
    // (a plain Teacher AuthRole, most of them) got both dividers anyway,
    // dangling right after "Guides" with nothing ever following either
    // one. Each divider now only shows when there's real content on
    // both sides of it — same admin-role checks as the dropdowns they
    // sit next to (lines ~503/~556 for Settings/Admin).
    const isAdminRole = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
    // Analysis: the Analysis module's pages, and the Talent matrix for anyone with HR (a team lead may have only HR).
    const showAnalysis = allowModule(MODULES.ANALYSIS) || allowModule(MODULES.HR);
    const hasPeoplePipelineCluster = allowModule(MODULES.MARKETING) || allowModule(MODULES.STUDENTS) || allowModule(MODULES.HR) || allowModule(MODULES.FINANCE);
    const hasOpsInsightsCluster = allowModule(MODULES.OPERATION) || showAnalysis;
    const hasConfigAdminCluster = allowModule(MODULES.TOOLS) || isAdminRole;
    const showDivider1 = hasPeoplePipelineCluster && (hasOpsInsightsCluster || hasConfigAdminCluster);
    const showDivider2 = hasOpsInsightsCluster && hasConfigAdminCluster;

    return (
      <>
        {/* Home — a teacher-linked account's own self-service app
            (Home / Timetable / Career / Guides), separate from the admin-facing
            Module system: shown whenever the account is linked to a
            Teacher, regardless of what (if any) AuthRole/modules it also
            has. Always first — for a Teacher-tier account this is often
            the only thing they have. */}
        {/* Then Timetable / Career / Guides — the same destinations as the
            tabs on the floating bottom nav (TeacherMobileNav.tsx), which
            only renders on mobile, so desktop staff have the same way
            round their own app. Same icons as the mobile tabs. My Pay
            isn't here, as it isn't a tab: it opens from Home's "My pay"
            tile (UI-CONVENTIONS §5). Which one is lit comes from the
            tabs' one copy (staffSeg), so exactly one link is lit. */}
        {showStaffLinks && STAFF_LINKS
          .filter(l => l.seg !== 'sop' || holdsModule(MODULES.OPERATION))
          .map(l => {
            const lit = staffSeg === l.seg;
            return (
              <Link key={l.seg} to={l.seg === 'sop' ? '/operations/sops?app=teacher' : `/teachers/${staffAppOwner}/${l.seg}`} onClick={closeAll}
                className={mobile ? '' : 'nav-link nav-bar-control'} aria-current={lit ? 'page' : undefined}
                style={mobile
                  ? { ...mLink, ...(lit ? mLinkActive : {}) }
                  : { ...styles.link, ...(lit ? styles.activeLink : {}) }
                }>{navIcon(l.icon)}{l.label}
                {l.seg === 'notices' && noticesBadge && (
                  <span style={{ marginLeft: 6, minWidth: 18, height: 18, padding: '0 6px', boxSizing: 'border-box', borderRadius: 999, background: '#dc2626', color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}><span aria-hidden>{noticesBadge}</span><span style={SR_ONLY}>, {unreadNotices} unread</span></span>
                )}</Link>
            );
          })}

        {/* The manager view's (or an unlinked account's) admin menus — never beside the staff links (BR-VIEW-17). */}
        {showAdminMenus && (<>
        {/* Marketing dropdown — Leads (the pipeline) + Campaigns (promo
            codes tied to a marketing push), grouped the same way Students
            groups "All Students" + "Onboarding" under one umbrella. */}
        {allowModule(MODULES.MARKETING) && (
        <div ref={mobile ? undefined : marketingRef} style={mobile ? {} : { position: 'relative' }}>
          <button onClick={() => setMarketingOpen(o => !o)} className={mobile ? '' : 'nav-link'}
            style={{ ...mDropBtn, ...(onMarketingRoute && !mobile ? styles.activeLink : {}), ...(onMarketingRoute && mobile ? mLinkActive : {}) }}>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faBullhorn)}Marketing</span>
            {mobile ? (marketingOpen ? '−' : '+') : '▾'}
          </button>
          {marketingOpen && (
            <div style={mPanel}>
              <NavLink to="/leads" end onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faInbox} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Leads
              </NavLink>
              <NavLink to="/marketing/campaigns" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faBullhorn} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Campaigns
              </NavLink>
            </div>
          )}
        </div>
        )}

        {/* Students dropdown */}
        {allowModule(MODULES.STUDENTS) && (
        <div ref={mobile ? undefined : studentsRef} style={mobile ? {} : { position: 'relative' }}>
          <button onClick={() => setStudentsOpen(o => !o)} className={mobile ? '' : 'nav-link'}
            style={{ ...mDropBtn, ...(onStudentsRoute && !mobile ? styles.activeLink : {}), ...(onStudentsRoute && mobile ? mLinkActive : {}) }}>
            {/* Icon+label grouped in their own span — the button's own
                flex (space-between on mobile) is what pushes the +/−/▾
                suffix to the far edge, and a 3rd top-level flex child
                would get spread apart by that same rule. */}
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faGraduationCap)}Students</span>
            {mobile ? (studentsOpen ? '−' : '+') : '▾'}
          </button>
          {studentsOpen && (
            <div style={mPanel}>
              <NavLink to="/students" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faUsers} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                All Students
              </NavLink>
              <NavLink to="/onboarding" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faClipboardList} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Onboarding
              </NavLink>
            </div>
          )}
        </div>
        )}

        {/* HRMS dropdown — the people-ops workflows (routes under /hr and
            /teachers), grouped like the classic HR modules and in their usual
            order, matching the HR groups in Settings: the team itself,
            Recruitment & Hiring, then Performance Management. */}
        {allowModule(MODULES.HR) && (
        <div ref={mobile ? undefined : hrRef} style={mobile ? {} : { position: 'relative' }}>
          <button onClick={() => setHrOpen(o => !o)} className={mobile ? '' : 'nav-link'}
            style={{ ...mDropBtn, ...(onHrRoute && !mobile ? styles.activeLink : {}), ...(onHrRoute && mobile ? mLinkActive : {}) }}>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faUsers)}HRMS</span>
            {mobile ? (hrOpen ? '−' : '+') : '▾'}
          </button>
          {hrOpen && (() => {
            const linkStyle = ({ isActive }: { isActive: boolean }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) });
            const itemClass = mobile ? '' : 'nav-drop-item';
            return (
              <div style={mPanel}>
                <NavSectionLabel label="Team" first mobile={mobile} />
                <NavLink to="/teachers" end onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faChalkboardUser} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Staff
                </NavLink>

                {/* Points: whoever grants them (their team) and whole-school HR (FB-102 F1); rewards to deliver: whole-school HR (F2);
                    medical claims: whoever sees pay (FB-137; ADR 0059). */}
                {(hasView('HR_POINTS_GRANT') || hasView('HR_SEE_ALL_STAFF') || hasView('HR_SEE_PAY')) && (<>
                <NavSectionDivider />
                <NavSectionLabel label="Compensation & Benefits" mobile={mobile} />
                {(hasView('HR_POINTS_GRANT') || hasView('HR_SEE_ALL_STAFF')) && (
                <NavLink to="/hr/points" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faAward} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Staff Happiness Points
                </NavLink>
                )}
                {hasView('HR_SEE_ALL_STAFF') && (
                <NavLink to="/hr/rewards" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Rewards to Deliver
                </NavLink>
                )}
                {hasView('HR_SEE_PAY') && (
                <NavLink to="/hr/medical-claims" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faNotesMedical} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Medical Claims
                </NavLink>
                )}
                </>)}

                {/* The school-wide HR desks — whole-school HR only (a Team Lead manages just their team). */}
                {hasView('HR_SEE_ALL_STAFF') && (<>
                <NavSectionDivider />
                <NavSectionLabel label="Recruitment & Hiring" mobile={mobile} />
                <NavLink to="/hr/candidates" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faUserPlus} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Recruitment
                </NavLink>
                {/* Joiners who didn't come through Recruitment — HR approves them onto Staff. */}
                <NavLink to="/hr/new-staff" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faIdCard} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  New Staff
                </NavLink>
                {/* Last step of bringing someone in: their joiner checklist. */}
                <NavLink to="/hr/onboarding" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faListCheck} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Onboarding
                </NavLink>
                </>)}

                {/* Performance management — same name as its Settings group (the forms, scoring forms, rating scales). */}
                <NavSectionDivider />
                <NavSectionLabel label="Performance Management" mobile={mobile} />
                {/* Monthly appraisals for every staff member — who's done, who's due. */}
                <NavLink to="/hr/appraisals" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faStar} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Appraisals
                </NavLink>
                {/* Appraisals done with a form: who's due, start them, give someone their own form. */}
                <NavLink to="/hr/appraisal-schedule" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faCalendarCheck} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Appraisal schedule
                </NavLink>
                <NavLink to="/hr/sop-observations" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faClipboardCheck} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Practice Observations
                </NavLink>

                {/* Employee relations — telling staff what's new; for whoever may post notices (an HR function). */}
                {hasView('HR_NOTICES_POST') && (<>
                <NavSectionDivider />
                <NavSectionLabel label="Employee Relations" mobile={mobile} />
                <NavLink to="/hr/staff-notices" onClick={closeAll} className={itemClass} style={linkStyle}>
                  <FontAwesomeIcon icon={faThumbtack} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Staff Notices
                </NavLink>
                </>)}
              </div>
            );
          })()}
        </div>
        )}

        {/* Finance dropdown — grouped with the people-pipeline cluster
            (Leads/Students/HR) rather than Analysis: it's a workflow
            surface (operating costs), not a report. */}
        {allowModule(MODULES.FINANCE) && (
        <div ref={mobile ? undefined : financeRef} style={mobile ? {} : { position: 'relative' }}>
          <button onClick={() => setFinanceOpen(o => !o)} className={mobile ? '' : 'nav-link'}
            style={{ ...mDropBtn, ...(onFinanceRoute && !mobile ? styles.activeLink : {}) }}>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faMoneyBillTrendUp)}Finance</span>
            {mobile ? (financeOpen ? '−' : '+') : '▾'}
          </button>
          {financeOpen && (
            <div style={mPanel}>
              <NavLink to="/operations/operating-costs" className={mobile ? '' : 'nav-drop-item'}
                style={{ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}
                onClick={closeAll}>
                <FontAwesomeIcon icon={faReceipt} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Operating Costs
              </NavLink>
            </div>
          )}
        </div>
        )}

        {/* Operation dropdown — the org-wide library of How-To Guides (how we
            currently do each task). Separate from Finance/HR since it isn't
            scoped to a person or a cost line, and separate from Settings
            since it's a working library staff add to and improve regularly,
            not config set once. The menus are an unlinked account's with the
            same access roles: a linked account sees them only in the manager
            view, never beside the staff "Guides" link (ADR 0094). */}
        {allowModule(MODULES.OPERATION) && (
        <div ref={mobile ? undefined : operationRef} style={mobile ? {} : { position: 'relative' }}>
          <button onClick={() => setOperationOpen(o => !o)} className={mobile ? '' : 'nav-link'}
            style={{ ...mDropBtn, ...(onOperationRoute && !mobile ? styles.activeLink : {}) }}>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faGears)}Operation</span>
            {mobile ? (operationOpen ? '−' : '+') : '▾'}
          </button>
          {operationOpen && (() => {
            // Grouped by job: the guides library (read / write / review),
            // incidents, facilities and planning.
            const canReviewGuides = hasView('OPERATION_SOP_APPROVE');
            // Planning the timetable is an Operation function (BR-PLAN-47; ADR 0034), not the Tools module.
            const showPlanner = hasView(PLAN_TIMETABLE_VIEW);
            const canManagePurchases = hasView('OPERATION_PURCHASE_MANAGE');
            // Two pages (ADR 0026): planners see both, trackers Upcoming Events only.
            const canPlanEvents = hasView(PLAN_EVENTS_VIEW);
            const canTrackEvents = hasView(TRACK_EVENTS_VIEW) || canPlanEvents;
            const linkStyle = ({ isActive }: { isActive: boolean }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) });
            return (
              <div style={mPanel}>
                <NavSectionLabel label="Guides" first mobile={mobile} />
                <NavLink to="/operations/sops" end className={mobile ? '' : 'nav-drop-item'} style={linkStyle} onClick={closeAll}>
                  <FontAwesomeIcon icon={faClipboardCheck} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  How-To Guides
                </NavLink>
                {/* Own unpublished work — kept apart from the Improvement
                    Inbox, which reviews OTHER people's submissions. */}
                {canReviewGuides && (
                  <NavLink to="/operations/sops/author" onClick={closeAll} className={mobile ? '' : 'nav-drop-item'} style={linkStyle}>
                    <FontAwesomeIcon icon={faFileLines} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                    Author Guides
                  </NavLink>
                )}
                {/* The reviewer workbench — same guard as the
                    /hr/sop-revisions route itself. */}
                {canReviewGuides && (
                  <NavLink to="/hr/sop-revisions" onClick={closeAll} className={mobile ? '' : 'nav-drop-item'} style={linkStyle}>
                    <FontAwesomeIcon icon={faClipboardList} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                    Improvement Inbox
                  </NavLink>
                )}

                <NavSectionDivider />
                <NavSectionLabel label="Incidents" mobile={mobile} />
                {/* Follow-up queue for incident reports staff file (teachers
                    from their mobile app) — replaces the Google Form. */}
                <NavLink to="/operations/incidents" onClick={closeAll} className={mobile ? '' : 'nav-drop-item'} style={linkStyle}>
                  <FontAwesomeIcon icon={faTriangleExclamation} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Incident Reports
                </NavLink>

                {/* Broken door, leaking pipe… — everyone reports here;
                    facility managers see them all and move the status. */}
                <NavSectionDivider />
                <NavSectionLabel label="Facilities" mobile={mobile} />
                <NavLink to="/operations/facilities" onClick={closeAll} className={mobile ? '' : 'nav-drop-item'} style={linkStyle}>
                  <FontAwesomeIcon icon={faScrewdriverWrench} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                  Facility Issues
                </NavLink>
                {/* The weekly list of what staff asked to be bought — same guard as its route. */}
                {canManagePurchases && (
                  <NavLink to="/operations/shopping-list" onClick={closeAll} className={mobile ? '' : 'nav-drop-item'} style={linkStyle}>
                    <FontAwesomeIcon icon={faCartShopping} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                    Shopping List
                  </NavLink>
                )}

                {/* Day-to-day planning: the Plan the timetable function (ADR 0034). */}
                {(showPlanner || canTrackEvents) && <NavSectionDivider />}
                {(showPlanner || canTrackEvents) && <NavSectionLabel label="Planning" mobile={mobile} />}
                {showPlanner && (
                  // Opens full screen in its own tab — the timetable needs the whole window.
                  <NavLink to="/tools/operations-planner" onClick={closeAll} className={mobile ? '' : 'nav-drop-item'} style={linkStyle}>
                    <FontAwesomeIcon icon={faCalendarWeek} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                    Planner
                  </NavLink>
                )}
                {/* School events (ADR 0026) — the same guards as their routes. */}
                {canPlanEvents && (
                  <NavLink to="/operations/school-events/planning" onClick={closeAll} className={mobile ? '' : 'nav-drop-item'} style={linkStyle}>
                    <FontAwesomeIcon icon={faCalendarDays} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                    Event Planning
                  </NavLink>
                )}
                {canTrackEvents && (
                  <NavLink to="/operations/school-events" end onClick={closeAll} className={mobile ? '' : 'nav-drop-item'} style={linkStyle}>
                    <FontAwesomeIcon icon={faCalendarCheck} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                    Upcoming Events
                  </NavLink>
                )}
              </div>
            );
          })()}
        </div>
        )}

        {/* Groups the nav into three clusters: people pipeline (Leads →
            Finance), operations/insights (Operation, Analysis), and
            config/admin (Tools → Admin) — was previously nine items with
            no visual grouping at all. */}
        {!mobile && showDivider1 && <div style={styles.groupDivider} />}

        {/* Analysis dropdown */}
        {showAnalysis && (
        <div ref={mobile ? undefined : analysisRef} style={mobile ? {} : { position: 'relative' }}>
          <button onClick={() => setAnalysisOpen(o => !o)} className={mobile ? '' : 'nav-link'}
            style={{ ...mDropBtn, ...(onAnalysisRoute && !mobile ? styles.activeLink : {}), ...(onAnalysisRoute && mobile ? mLinkActive : {}) }}>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faChartLine)}Analysis</span>
            {mobile ? (analysisOpen ? '−' : '+') : '▾'}
          </button>
          {analysisOpen && (
            <div style={mPanel}>
              {allowModule(MODULES.ANALYSIS) && (
              <>
              <NavLink to="/analysis/sales-marketing" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faBullhorn} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Marketing
              </NavLink>
              <NavLink to="/analysis/sales" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faChartLine} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Sales
              </NavLink>
              <NavLink to="/analysis/revenue" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faCoins} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Revenue
              </NavLink>
              <NavLink to="/analysis/employee-cost" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faUsers} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Staff
              </NavLink>
              <NavLink to="/analysis/operating-cost" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faReceipt} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Operating Cost
              </NavLink>
              <NavLink to="/analysis/finance" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faMoneyBillTrendUp} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Finance
              </NavLink>
              <NavLink to="/analysis/profit-sharing" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faChartPie} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Profit Sharing
              </NavLink>
              <NavLink to="/analysis/annual-bonus" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faGift} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Annual Bonus
              </NavLink>
              </>
              )}
              {allowModule(MODULES.HR) && (
              <NavLink to="/hr/appraisal-analysis" onClick={closeAll}
                className={mobile ? '' : 'nav-drop-item'}
                style={({ isActive }) => ({ ...mPanelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>
                <FontAwesomeIcon icon={faTableCells} style={{ fontSize: 12, color: '#64748b', width: 16 }} />
                Talent Matrix
              </NavLink>
              )}
            </div>
          )}
        </div>
        )}

        {!mobile && showDivider2 && <div style={styles.groupDivider} />}

        {/* Tools dropdown */}
        {allowModule(MODULES.TOOLS) && (
        <div ref={mobile ? undefined : toolsRef} style={mobile ? {} : { position: 'relative' }}>
          <button onClick={() => setToolsOpen(o => !o)} className={mobile ? '' : 'nav-link'}
            style={{ ...mDropBtn, ...(onToolsRoute && !mobile ? styles.activeLink : {}) }}>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faScrewdriverWrench)}Tools</span>
            {mobile ? (toolsOpen ? '−' : '+') : '▾'}
          </button>
          {toolsOpen && (() => {
            // Divider pattern borrowed from the Settings dropdown, but section
            // headers drop the icon: with only a handful of shallow groups here
            // (vs. Settings' 10-group mega-menu) a second icon per row next to the
            // item's own icon reads as noise rather than a scanning aid, and
            // it forced a 4px text-alignment mismatch between header and item
            // labels (14px icon+8px gap vs 16px icon+10px gap). Plain
            // uppercase labels align cleanly with the item rail below them.
            const sep = <NavSectionDivider />;
            const section = (label: string, first?: boolean) => <NavSectionLabel label={label} first={first} mobile={mobile} />;
            const item = (icon: any, iconColor: string, label: string, onClick: () => void) => (
              <button
                key={label}
                className={mobile ? '' : 'nav-drop-item'}
                style={{ ...mPanelItem, width: '100%', border: 'none', cursor: 'pointer', textAlign: 'left' as const, background: 'none', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 10 }}
                onClick={onClick}>
                <FontAwesomeIcon icon={icon} style={{ fontSize: 12, color: iconColor, width: 16 }} />
                {label}
              </button>
            );
            return (
              <div style={mPanel}>
                {/* Planner moved to Operation → Planning. */}
                {section('Messaging', true)}
                {item(faWhatsapp, '#25D366', 'WhatsApp', () => { closeAll(); setWaPhone(''); setWaMessage(''); setWaTemplate('none'); setWaLang('zh'); setWhatsappModal(true); })}
                {item(faCopy, '#94a3b8', 'Message Templates', () => { closeAll(); setTemplatesModal(true); })}
                {sep}
                {section('Forms')}
                {item(faArrowUpRightFromSquare, '#94a3b8', 'Enquiry Form', () => { closeAll(); window.open('/enquiry', '_blank'); })}
                {item(faArrowUpRightFromSquare, '#94a3b8', 'Job Application Form', () => { closeAll(); window.open('/apply', '_blank'); })}
                {item(faLink, '#94a3b8', 'Form Links', () => { closeAll(); setFormLinksModal(true); })}
                {/* Bug Reports lives in the account menu (top right). */}
              </div>
            );
          })()}
        </div>
        )}

        {/* Settings — one link to the Settings area (grouped home page + sidebar;
            see pages/settings/settingsNav.ts). Only for people with something there:
            each sees just their access roles' settings — no role, no link. */}
        {settingsGroups.length > 0 && (
          <Link to="/settings" onClick={closeAll} className={mobile ? '' : 'nav-link'} aria-current={onSettingsRoute ? 'page' : undefined}
            style={{
              ...(mobile ? mLink : styles.link), display: 'flex', alignItems: 'center',
              ...(onSettingsRoute && !mobile ? styles.activeLink : {}), ...(onSettingsRoute && mobile ? mLinkActive : {}),
            }}>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faSliders)}Settings</span>
          </Link>
        )}

        {/* Developer — ADMIN+ only. Read-only docs of how the app is built
            (tests, database, backend). URLs stay under /admin/*. */}
        {(user?.role === 'ADMIN' || user?.role === 'SUPERADMIN') && (
          <div ref={mobile ? undefined : developerRef} style={mobile ? {} : { position: 'relative' }}>
            <button onClick={() => setDeveloperOpen(o => !o)} className={mobile ? '' : 'nav-link'}
              style={{ ...mDropBtn, ...(onDeveloperRoute && !mobile ? styles.activeLink : {}), ...(onDeveloperRoute && mobile ? mLinkActive : {}) }}>
              <span style={{ display: 'inline-flex', alignItems: 'center' }}>{navIcon(faCode)}Developer</span>
              {mobile ? (developerOpen ? '−' : '+') : '▾'}
            </button>
            {developerOpen && (
              <div style={mobile ? { ...mPanel } : { position: 'absolute', top: 'calc(100% + 8px)', right: 0, background: '#fff', borderRadius: 10, boxShadow: '0 10px 40px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)', minWidth: 210, zIndex: 100, padding: '6px', border: '1px solid #e8eaed' }}>
                {/* Read-only — a plain-English list of every automated test. */}
                <NavLink to="/admin/test-catalog" onClick={closeAll}
                  className={mobile ? '' : 'nav-drop-item'}
                  style={({ isActive }) => ({
                    display: 'flex', alignItems: 'center', gap: 8, padding: mobile ? '10px 20px' : '9px 14px', fontSize: 13, textDecoration: 'none',
                    color: isActive ? '#3c339a' : '#374151', fontWeight: isActive ? 600 : 500,
                    background: isActive ? '#eef0fa' : 'none', borderRadius: 6,
                  })}>
                  <FontAwesomeIcon icon={faVial} style={{ fontSize: 12, color: '#64748b' }} /> Test Catalog
                </NavLink>
                {/* Read-only — live structure of this environment's database. */}
                <NavLink to="/admin/database-design" onClick={closeAll}
                  className={mobile ? '' : 'nav-drop-item'}
                  style={({ isActive }) => ({
                    display: 'flex', alignItems: 'center', gap: 8, padding: mobile ? '10px 20px' : '9px 14px', fontSize: 13, textDecoration: 'none',
                    color: isActive ? '#3c339a' : '#374151', fontWeight: isActive ? 600 : 500,
                    background: isActive ? '#eef0fa' : 'none', borderRadius: 6,
                  })}>
                  <FontAwesomeIcon icon={faDatabase} style={{ fontSize: 12, color: '#64748b' }} /> Database Design
                </NavLink>
                {/* Read-only — routes → controllers → services → tables, generated from the backend code. */}
                <NavLink to="/admin/architecture" onClick={closeAll}
                  className={mobile ? '' : 'nav-drop-item'}
                  style={({ isActive }) => ({
                    display: 'flex', alignItems: 'center', gap: 8, padding: mobile ? '10px 20px' : '9px 14px', fontSize: 13, textDecoration: 'none',
                    color: isActive ? '#3c339a' : '#374151', fontWeight: isActive ? 600 : 500,
                    background: isActive ? '#eef0fa' : 'none', borderRadius: 6,
                  })}>
                  <FontAwesomeIcon icon={faSitemap} style={{ fontSize: 12, color: '#64748b' }} /> Backend Architecture
                </NavLink>
              </div>
            )}
          </div>
        )}

        {/* Dev tools — SUPERADMIN only, test server only */}
        {user?.role === 'SUPERADMIN' && isTestServer && (
          <div ref={mobile ? undefined : devRef} style={mobile ? {} : { position: 'relative' }}>
            <button onClick={() => setDevOpen(o => !o)} className={mobile ? '' : 'nav-link'}
              style={{ ...mDropBtn, ...(onDevRoute && !mobile ? { ...styles.activeLink } : {}), ...(mobile ? {} : { color: '#fde68a' }) }}>
              Dev {mobile ? (devOpen ? '−' : '+') : '▾'}
            </button>
            {devOpen && (
              <div style={mPanel}>
                <NavLink to="/settings/test/reset-leads" onClick={closeAll}
                  className={mobile ? '' : 'nav-drop-item'}
                  style={({ isActive }) => ({ ...mPanelItem, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>Reset Leads</NavLink>
                <NavLink to="/settings/test/reset-students" onClick={closeAll}
                  className={mobile ? '' : 'nav-drop-item'}
                  style={({ isActive }) => ({ ...mPanelItem, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>Reset Students</NavLink>
                <NavLink to="/settings/test/seed-dummy" onClick={closeAll}
                  className={mobile ? '' : 'nav-drop-item'}
                  style={({ isActive }) => ({ ...mPanelItem, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>Seed Dummy Leads</NavLink>
                <NavLink to="/settings/test/seed-candidates" onClick={closeAll}
                  className={mobile ? '' : 'nav-drop-item'}
                  style={({ isActive }) => ({ ...mPanelItem, ...(isActive ? (mobile ? mLinkActive : styles.panelItemActive) : {}) })}>Seed Dummy Candidates</NavLink>              </div>
            )}
          </div>
        )}
        </>)}
      </>
    );
  };

  return (
    <>
    <style>{`
      .nav-drop-item { border-radius: 6px !important; transition: background 0.1s ease; }
      .nav-drop-item:hover { background: #f1f5f9 !important; }
      .incident-row:hover { background: #f8fafc !important; }
      .nav-link { transition: all 0.15s ease; }
      .nav-link:hover { color: #fff !important; background: rgba(255,255,255,0.12); }
      /* The bar's own controls keep a white ring on its indigo in the staff view too (main.tsx turns rings violet there,
         about 1.6:1 on the bar); its menu panels keep the violet. */
      .kc-staff .nav-bar-control:focus-visible, .kc-staff .nav-bar-bell > div > button:focus-visible { outline-color: #fff !important; }
    `}</style>
    {/* The compact tier tightens only the left padding: the right-hand cluster stays put between views. */}
    <nav ref={navRef} style={{ ...styles.nav,
      ...navSidePadding(navCollapsed ? [12, 12] : navCompact ? [16, 24] : [24, 24]), gap: navCompact ? 12 : styles.nav.gap }}>
      {/* ── Mobile/Tablet/overflow: hamburger on left ── */}
      {navCollapsed && (
        <button onClick={() => setMobileMenuOpen(o => !o)} className="nav-bar-control" aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} title={mobileMenuOpen ? 'Close menu' : 'Open menu'} style={{
          width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
          // Frosted-glass circle on the navbar's own solid colour —
          // same round, translucent language as the teacher app's other
          // icon-only buttons (back chevron, "⋯"), just against a
          // colour instead of a page background this time.
          background: 'rgba(255,255,255,0.16)',
          backdropFilter: 'blur(8px) saturate(180%)',
          WebkitBackdropFilter: 'blur(8px) saturate(180%)',
          border: '1px solid rgba(255,255,255,0.28)',
          color: '#fff', fontSize: 16, cursor: 'pointer', marginRight: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <FontAwesomeIcon icon={mobileMenuOpen ? faXmark : faBars} />
        </button>
      )}

      <span style={styles.brand}>
        <span style={styles.brandMark}><FontAwesomeIcon icon={faChildren} style={{ fontSize: 13 }} /></span>
        KinderTech
      </span>

      {/* Collapsed: the view dropdown, then the bell — never in the drawer, so it's one tap at every width. */}
      {navCollapsed && (showBell || viewSwitch) && (
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>{viewSwitch}{showBell && <span className="nav-bar-bell"><NotificationBell /></span>}</div>
      )}

      {/* ── Desktop nav ── */}
      {!navCollapsed && (
        <>
          <div style={styles.divider} />
          <div style={styles.links}>{renderNavItems(false)}</div>
          {/* Profile chip opens a small account menu holding Sign out,
              rather than Sign out sitting as its own always-visible
              button — signing out is a rare action, and that button plus its
              divider was ~90px of the row the menus need. */}
          <div ref={rightRef} style={styles.right}>
            {viewSwitch}
            {showBell && <span className="nav-bar-bell"><NotificationBell /></span>}
            {user ? (
              <div ref={profileRef} style={{ position: 'relative' }}>
                <button onClick={() => setProfileOpen(o => !o)} className="nav-link nav-bar-control" title={user.name}
                  aria-label="Account menu" aria-expanded={profileOpen}
                  style={{ ...styles.profileChip, ...(avatarOnly ? { padding: 4 } : {}), border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
                  <MyAvatar name={user.name} size={26} style={styles.avatar} />
                  {!avatarOnly && <span style={styles.userName}>{user.name}</span>}
                </button>
                {profileOpen && (
                  <div style={styles.profileMenu}>
                    <div style={{ padding: '8px 12px 10px', borderBottom: '1px solid #f0f0f0', marginBottom: 4 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{user.name}</div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, textTransform: 'capitalize' as const }}>{user.role.toLowerCase()}</div>
                    </div>
                    {/* Your own choices — personal, so here rather than in Settings. */}
                    <Link to={myNotificationsPath} onClick={() => { setProfileOpen(false); closeAll(); }} className="nav-drop-item"
                      style={{ ...styles.panelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <FontAwesomeIcon icon={faBell} style={{ fontSize: 12, width: 16, color: '#64748b' }} />
                      My Notifications
                    </Link>
                    {allowModule(MODULES.TOOLS) && (
                      <Link to="/tools/bug-reports" onClick={() => { setProfileOpen(false); closeAll(); }} className="nav-drop-item"
                        style={{ ...styles.panelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <FontAwesomeIcon icon={faBug} style={{ fontSize: 12, width: 16, color: '#64748b' }} />
                        Bug Reports
                      </Link>
                    )}
                    {allowModule(MODULES.TOOLS) && (
                      <Link to="/tools/feature-requests" onClick={() => { setProfileOpen(false); closeAll(); }} className="nav-drop-item"
                        style={{ ...styles.panelItem, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <FontAwesomeIcon icon={faLightbulb} style={{ fontSize: 12, width: 16, color: '#64748b' }} />
                        Feature Requests
                      </Link>
                    )}
                    <button onClick={handleLogout} className="nav-drop-item"
                      style={{ ...styles.panelItem, width: '100%', border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' as const, display: 'flex', alignItems: 'center', gap: 10, color: '#c53030' }}>
                      <FontAwesomeIcon icon={faRightFromBracket} style={{ fontSize: 12, width: 16 }} />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button onClick={handleLogout} style={styles.logoutBtn}>Sign out</button>
            )}
          </div>
        </>
      )}
    </nav>

    {/* ── Mobile drawer ── */}
    {navCollapsed && mobileMenuOpen && (
      <>
        <div onClick={closeAll} style={{ position: 'fixed', inset: 0, top: `calc(${NAVBAR_HEIGHT}px + env(safe-area-inset-top))`, background: 'rgba(0,0,0,0.3)', zIndex: 99 }} />
        <div style={{ position: 'fixed', top: `calc(${NAVBAR_HEIGHT}px + env(safe-area-inset-top))`, left: 0, right: 0, bottom: 0, paddingBottom: 'env(safe-area-inset-bottom)', background: '#fff', zIndex: 100, overflowY: 'auto', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }}>
          {renderNavItems(true)}
          {/* Account: My Notifications, Bug Reports, Feature Requests, then user info + Sign out at bottom (same as the desktop account menu) */}
          <Link to={myNotificationsPath} onClick={closeAll}
            style={{ padding: '14px 20px', minHeight: 44, boxSizing: 'border-box', fontSize: 15, fontWeight: 500, color: '#374151', borderTop: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
            <FontAwesomeIcon icon={faBell} style={{ fontSize: 13, width: 16, color: '#64748b' }} />
            My Notifications
          </Link>
          {allowModule(MODULES.TOOLS) && (
            <Link to="/tools/bug-reports" onClick={closeAll}
              style={{ padding: '14px 20px', minHeight: 44, boxSizing: 'border-box', fontSize: 15, fontWeight: 500, color: '#374151', borderTop: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
              <FontAwesomeIcon icon={faBug} style={{ fontSize: 13, width: 16, color: '#64748b' }} />
              Bug Reports
            </Link>
          )}
          {allowModule(MODULES.TOOLS) && (
            <Link to="/tools/feature-requests" onClick={closeAll}
              style={{ padding: '14px 20px', minHeight: 44, boxSizing: 'border-box', fontSize: 15, fontWeight: 500, color: '#374151', borderTop: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
              <FontAwesomeIcon icon={faLightbulb} style={{ fontSize: 13, width: 16, color: '#64748b' }} />
              Feature Requests
            </Link>
          )}
          <div style={{ borderTop: '1px solid #e5e7eb', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            {user && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <MyAvatar name={user.name} size={26} style={{ ...styles.avatar, background: '#5a79c8', color: '#fff' }} />
                <span style={{ fontSize: 14, fontWeight: 500, color: '#374151' }}>{user.name}</span>
              </div>
            )}
            <button onClick={handleLogout} style={{ padding: '6px 14px', background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
              Sign out
            </button>
          </div>
        </div>
      </>
    )}
    {templatesModal && (
      <MessageTemplatesModal
        onClose={() => setTemplatesModal(false)}
        canEdit={user?.role === 'ADMIN' || user?.role === 'SUPERADMIN'}
      />
    )}
    {whatsappModal && (() => {
      const raw = waPhone.replace(/[\s\-()]/g, '');
      const normalized = raw.startsWith('+') ? raw.replace(/\D/g, '')
        : raw.startsWith('0') ? '60' + raw.slice(1)
        : /^(60|65|62|66|63|91|44|1)\d+$/.test(raw) ? raw
        : '60' + raw;
      const valid = normalized.length >= 10;
      const open = () => {
        if (!valid) return;
        window.open(whatsappSendUrl(normalized, waMessage), '_blank', 'noopener,noreferrer');
        setWhatsappModal(false);
      };
      return (
        <div style={modal.overlay} onClick={() => setWhatsappModal(false)}>
          <div style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 440, boxShadow: '0 20px 60px rgba(0,0,0,0.18)', overflow: 'hidden' as const }} onClick={e => e.stopPropagation()}>

            {/* ── Header ── */}
            <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid #f0f0f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={modal.waIcon}>
                    <FontAwesomeIcon icon={faWhatsapp} style={{ fontSize: 16, color: '#fff' }} />
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>Send WhatsApp</h2>
                  </div>
                </div>
                <button onClick={() => setWhatsappModal(false)} style={{ background: 'none', border: 'none', fontSize: 15, cursor: 'pointer', color: '#64748b', padding: '2px 4px', lineHeight: 1 }}><FontAwesomeIcon icon={faXmark} /></button>
              </div>
            </div>

            {/* ── Body ── */}
            <div style={{ padding: '16px 24px 0', display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Phone */}
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#8893a7', textTransform: 'uppercase' as const, letterSpacing: '0.04em', display: 'block', marginBottom: 5 }}>To</label>
                <input
                  autoFocus
                  style={{ ...modal.input, borderColor: waPhone ? (valid ? '#5b9a6f' : '#c47272') : '#e2e8f0' }}
                  placeholder="e.g. 0123456789 or 6591234567"
                  value={waPhone}
                  onChange={e => setWaPhone(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && open()}
                />
                {waPhone && (
                  <span style={{ fontSize: 11, color: valid ? '#5b9a6f' : '#c47272', marginTop: 3, display: 'block' }}>
                    {valid ? `+${normalized}` : 'Enter a valid phone number'}
                  </span>
                )}
              </div>

              {/* Message */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: '#8893a7', textTransform: 'uppercase' as const, letterSpacing: '0.04em' }}>Message</label>
                  <div style={{ flex: 1 }} />
                  {waTemplate !== 'none' && (() => {
                    const tpl = waTemplates.find(t => t.id === waTemplate);
                    return tpl?.zh ? (
                      <div style={{ display: 'inline-flex', borderRadius: 5, background: '#f1f5f9', padding: 2 }}>
                        {(['en', 'zh'] as const).map(l => (
                          <button key={l} onClick={() => { setWaLang(l); if (tpl) setWaMessage(l === 'zh' ? tpl.zh : tpl.en); }} style={{
                            padding: '2px 10px', borderRadius: 4, fontSize: 10, fontWeight: 600, cursor: 'pointer', lineHeight: '15px',
                            border: 'none', background: waLang === l ? '#fff' : 'transparent',
                            color: waLang === l ? '#1e293b' : '#94a3b8',
                            boxShadow: waLang === l ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                          }}>{l === 'en' ? 'EN' : '中文'}</button>
                        ))}
                      </div>
                    ) : null;
                  })()}
                  <select
                    value={waTemplate}
                    onChange={e => {
                      const id = e.target.value;
                      setWaTemplate(id);
                      if (id !== 'none') {
                        const tpl = waTemplates.find(t => t.id === id);
                        if (tpl) setWaMessage(waLang === 'zh' ? tpl.zh : tpl.en);
                      }
                    }}
                    style={{ padding: '3px 8px', border: '1px solid #e2e8f0', borderRadius: 5, fontSize: 11, fontWeight: 600, cursor: 'pointer', background: '#fff', color: '#475569' }}
                  >
                    <option value="none">No template</option>
                    {waTemplates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <textarea
                  placeholder="Type your message..."
                  style={{
                    display: 'block', width: '100%', padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: 8,
                    fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' as const, background: '#fff',
                    height: 200, resize: 'vertical' as const, lineHeight: 1.5, color: '#1e293b', outline: 'none',
                  }}
                  value={waMessage} onChange={e => setWaMessage(e.target.value)}
                />
                {/\{\{.+?\}\}/.test(waMessage) && (
                  <span style={{ fontSize: 11, color: '#d97706', marginTop: 3, display: 'block', lineHeight: 1.4 }}>
                    Placeholders like {'{{childName}}'} won't be auto-filled here.
                  </span>
                )}
              </div>
            </div>

            {/* ── Footer ── */}
            <div style={{ padding: '16px 24px 20px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <button onClick={() => setWhatsappModal(false)} style={{
                padding: '8px 16px', background: 'none', border: '1px solid #e2e8f0', borderRadius: 8,
                cursor: 'pointer', fontSize: 13, color: '#64748b', fontWeight: 500,
              }}>Cancel</button>
              <div style={{ flex: 1 }} />
              <button onClick={open} disabled={!valid} style={{
                padding: '9px 22px', background: valid ? '#22c55e' : '#e2e8f0', color: valid ? '#fff' : '#94a3b8',
                border: 'none', borderRadius: 8, cursor: valid ? 'pointer' : 'default',
                fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 7,
                boxShadow: valid ? '0 1px 3px rgba(34,197,94,0.3)' : 'none',
              }}>
                <FontAwesomeIcon icon={faWhatsapp} style={{ fontSize: 15 }} />
                Open in WhatsApp
                <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 9, opacity: 0.7, marginLeft: 1 }} />
              </button>
            </div>
          </div>
        </div>
      );
    })()}

    {formLinksModal && (
      <FormLinksModal applySources={applyReferralSources} onClose={() => setFormLinksModal(false)} />
    )}
    </>
  );
}

const modal: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
  },
  box: {
    background: '#fff', borderRadius: 14, padding: '24px 28px', width: 420, maxWidth: '90vw',
    display: 'flex', flexDirection: 'column', gap: 18,
    boxShadow: '0 20px 60px rgba(0,0,0,0.18)',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
  },
  waIcon: {
    width: 36, height: 36, borderRadius: 10, background: '#25D366',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  title: { fontWeight: 700, fontSize: 16, color: '#0f172a', lineHeight: 1.3 },
  subtitle: { fontSize: 12, color: '#64748b', fontWeight: 400, lineHeight: 1.3 },
  closeBtn: {
    background: 'none', border: 'none', fontSize: 18, cursor: 'pointer',
    color: '#64748b', lineHeight: 1, padding: 4,
  },
  field: { display: 'flex', flexDirection: 'column', gap: 5 },
  label: { fontSize: 13, fontWeight: 600, color: '#374151' },
  input: {
    padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: 8,
    fontSize: 14, fontFamily: 'inherit', color: '#1e293b', outline: 'none',
    width: '100%', boxSizing: 'border-box',
  },
  textarea: {
    padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: 8,
    fontSize: 14, fontFamily: 'inherit', resize: 'vertical', color: '#1e293b',
    outline: 'none',
  },
  footer: {
    display: 'flex', gap: 8, justifyContent: 'flex-end',
    paddingTop: 4,
  },
  cancelBtn: {
    padding: '8px 18px', background: '#f8fafc', border: '1px solid #e2e8f0',
    borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#64748b',
  },
  openBtn: {
    padding: '8px 18px', background: '#25D366', color: '#fff', border: 'none',
    borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700,
  },
  openBtnDisabled: {
    padding: '8px 18px', background: '#e2e8f0', color: '#64748b', border: 'none',
    borderRadius: 8, cursor: 'default', fontSize: 13, fontWeight: 700,
  },
};

/** The bar's side padding, kept clear of a phone-on-its-side's notch (the viewport is viewport-fit=cover). */
function navSidePadding([left, right]: [number, number]): React.CSSProperties {
  return { paddingLeft: `max(${left}px, env(safe-area-inset-left))`, paddingRight: `max(${right}px, env(safe-area-inset-right))` };
}

const styles: Record<string, React.CSSProperties> = {
  nav: {
    display: 'flex',
    alignItems: 'center',
    height: NAVBAR_HEIGHT,
    background: ADMIN_BAR_BLUE,
    color: '#fff',
    gap: 20,
    fontFamily: 'system-ui, sans-serif',
    // A flat color block sitting flush against the page reads as part of
    // the content rather than a fixed chrome layer. A hairline shadow is
    // enough to give it elevation without a heavy border.
    boxShadow: '0 1px 3px rgba(15,23,42,0.12)',
    position: 'relative',
    zIndex: 50,
  },
  brand: {
    display: 'flex', alignItems: 'center', gap: 9,
    fontWeight: 800,
    fontSize: 17,
    letterSpacing: '-0.3px',
    color: '#fff',
    flexShrink: 0,
  },
  brandMark: {
    width: 26, height: 26, borderRadius: 8,
    background: 'rgba(255,255,255,0.16)', color: '#fff',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  // NOT overflow-x:auto here, tempting as it looks for the narrow-window
  // case — setting only the x-axis makes the y-axis compute to auto too
  // (CSS overflow spec), and every dropdown panel is an absolutely
  // positioned descendant of this row that extends below it. That turned
  // this into a clipping container and silently hid every dropdown menu
  // in the app. flexShrink:0 on `right` (profile+Logout) is the actual
  // fix for narrow windows; this row is just allowed to overflow visibly.
  links: { display: 'flex', gap: 3, flex: 1, alignItems: 'center' },
  link: {
    color: 'rgba(255,255,255,0.75)',
    textDecoration: 'none',
    padding: '6px 10px',
    borderRadius: 6,
    fontSize: 14,
    fontWeight: 500,
    // Without this, flex-shrink squeezes labels down to whatever fits —
    // "Settings" clipping mid-word into "Settir" — instead of the row
    // just scrolling past whichever items don't fit.
    flexShrink: 0,
    whiteSpace: 'nowrap' as const,
  },
  activeLink: {
    color: '#fff',
    background: 'rgba(255,255,255,0.18)',
    fontWeight: 600,
  },
  dropBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    fontFamily: 'inherit',
  },
  // Unified panel style for all dropdowns
  panel: {
    position: 'absolute',
    top: 'calc(100% + 8px)',
    left: 0,
    background: '#fff',
    borderRadius: 10,
    boxShadow: '0 10px 40px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)',
    minWidth: 200,
    zIndex: 100,
    border: '1px solid #e8eaed',
    padding: '6px',
  },
  // Same card as `panel`, anchored to the right edge — the chip is the
  // last thing in the row, so a left-anchored panel would hang off-screen.
  profileMenu: {
    position: 'absolute',
    top: 'calc(100% + 8px)',
    right: 0,
    background: '#fff',
    borderRadius: 10,
    boxShadow: '0 10px 40px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)',
    minWidth: 200,
    zIndex: 100,
    border: '1px solid #e8eaed',
    padding: '6px',
  },
  panelItem: {
    display: 'block',
    padding: '9px 14px',
    color: '#374151',
    textDecoration: 'none',
    fontSize: 13,
    fontWeight: 500,
    whiteSpace: 'nowrap',
    background: 'none',
    borderRadius: 6,
  },
  panelItemActive: {
    color: '#3c339a',
    fontWeight: 600,
    background: '#eef0fa',
  },
  // One divider style reused in both spots (brand↔links, profile↔logout) —
  // they'd drifted to different heights (22 vs 18) despite reading as the
  // same visual element.
  divider: { width: 1, height: 20, background: 'rgba(255,255,255,0.2)', flexShrink: 0 },
  // Lighter/shorter than `divider` — marks a sub-grouping within the nav
  // links themselves (people pipeline / insights / config) rather than a
  // major section break like brand↔links.
  groupDivider: { width: 1, height: 14, background: 'rgba(255,255,255,0.16)', flexShrink: 0, margin: '0 2px' },
  right: { display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 },
  // Wrapped in the same pill treatment as Logout right next to it — before,
  // Logout was a bordered button while the avatar+name sat bare, an
  // inconsistent visual weight for two adjacent "identity" controls.
  profileChip: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '4px 10px 4px 4px',
    background: 'rgba(255,255,255,0.1)',
    borderRadius: 20,
  },
  avatar: {
    width: 26, height: 26, borderRadius: '50%',
    background: 'rgba(255,255,255,0.22)', color: '#fff',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 12, fontWeight: 700, flexShrink: 0,
  },
  userName: { fontSize: 13, color: 'rgba(255,255,255,0.9)', fontWeight: 500 },
  logoutBtn: {
    padding: '5px 14px',
    background: 'rgba(255,255,255,0.15)',
    color: '#fff',
    border: '1px solid rgba(255,255,255,0.25)',
    borderRadius: 6,
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 500,
  },
};
