import { Component, ReactNode, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import Navbar from './components/common/Navbar.js';
import { NAVBAR_HEIGHT } from './components/common/navbarHeight.js';
import TeacherMobileNav, { teacherNavMatch, TEACHER_NAV_SPACE } from './components/common/TeacherMobileNav.js';
import ViewOnlyPill, { StaffAppSignedOut } from './components/common/ViewOnlyPill.js';
import { viewedStaffId } from './utils/staffAppWindow.js';
import TeacherTopBar, { TEACHER_TOPBAR_SPACE } from './components/common/TeacherTopBar.js';
import { useIsMobile } from './hooks/useIsMobile.js';
import { FIRST_ENTRY_STATE } from './hooks/useGoBack.js';
import { useScrollMemory } from './hooks/useScrollMemory.js';
import { usePhonePageChrome } from './hooks/usePhonePageChrome.js';
import { ADMIN_BAR_BLUE, FULL_SCREEN, useThemeColour } from './utils/themeColour.js';
import { ToastProvider } from './components/common/Toast.js';
import { DeleteDialogProvider } from './components/common/DeleteDialog.js';
import LoginPage from './pages/LoginPage.js';
import LeadsPage from './pages/LeadsPage.js';
import ImportLeadsPage from './pages/ImportLeadsPage.js';
import SettingsDataPage from './pages/settings/SettingsDataPage.js';
import SettingsPage from './pages/SettingsPage.js';
import SalesMarketingPage from './pages/analysis/SalesMarketingPage.js';
import SalesAnalysisPage from './pages/analysis/SalesAnalysisPage.js';
import RevenueAnalysisPage from './pages/analysis/RevenueAnalysisPage.js';
import EmployeeCostPage from './pages/analysis/EmployeeCostPage.js';
import OperatingCostAnalysisPage from './pages/analysis/operating-cost/OperatingCostAnalysisPage.js';
import FinanceAnalysisPage from './pages/analysis/FinanceAnalysisPage.js';
import LandingPage from './pages/LandingPage.js';
import EnquiryFormPage from './pages/EnquiryFormPage.js';
import PackagesPage from './pages/PackagesPage.js';
import ProgrammesSettingsPage from './pages/ProgrammesSettingsPage.js';
import AgeGroupsSettingsPage from './pages/AgeGroupsSettingsPage.js';
import SettingsPackagesPage from './pages/settings/SettingsPackagesPage.js';
import StudentsPage from './pages/StudentsPage.js';
import EditStudentPage from './pages/EditStudentPage.js';
import OnboardingSettingsPage, { type ChecklistSection } from './pages/OnboardingSettingsPage.js';
import OnboardingPage from './pages/OnboardingPage.js';
import WhatsAppTemplatesPage from './pages/WhatsAppTemplatesPage.js';
import LeadStatusSettingsPage from './pages/LeadStatusSettingsPage.js';
import CompanySettingsPage from './pages/CompanySettingsPage.js';
import TestToolsPage from './pages/TestToolsPage.js';
import TestCatalogPage from './pages/TestCatalogPage.js';
import DatabaseDesignPage from './pages/DatabaseDesignPage.js';
import BackendArchitecturePage from './pages/BackendArchitecturePage.js';
import AttendanceReaderSettingsPage from './pages/settings/AttendanceReaderSettingsPage.js';
import GoogleCalendarSettingsPage from './pages/GoogleCalendarSettingsPage.js';
import ImportStudentsPage from './pages/ImportStudentsPage.js';
import PlannerPage from './pages/planner/PlannerPage.js';
import PlannerHomePage from './pages/planner/home/PlannerHomePage.js';
import { forgetBeforePlanner, rememberBeforePlanner } from './pages/planner/home/plannerBack.js';
import BugReportsPage from './pages/BugReportsPage.js';
import ProfitSharingPage from './pages/ProfitSharingPage.js';
import AnnualBonusPage from './pages/AnnualBonusPage.js';
import OperatingCostsPage from './pages/operations/OperatingCostsPage.js';
import ImportPnlPage from './pages/operations/pnl-import/ImportPnlPage.js';
import OperatingCostCategoriesPage from './pages/settings/OperatingCostCategoriesPage.js';
import OperatingCostMainCategoriesPage from './pages/settings/OperatingCostMainCategoriesPage.js';
import SettingsOperatingCostPage from './pages/settings/SettingsOperatingCostPage.js';
import TimetableSettingsPage from './pages/settings/TimetableSettingsPage.js';
import TaskCategoriesPage from './pages/settings/TaskCategoriesPage.js';
import EventStagesPage from './pages/settings/EventStagesPage.js';
import EditTeacherPage from './pages/settings/EditTeacherPage.js';
import EmployeeSalaryPage from './pages/settings/EmployeeSalaryPage.js';
import SettingsHrPage from './pages/settings/SettingsHrPage.js';
import PositionEditPage from './pages/settings/PositionEditPage.js';
import CareerMissionSettingsPage from './pages/settings/CareerMissionSettingsPage.js';
import MissionCategoriesPage from './pages/settings/MissionCategoriesPage.js';
import AppraisalFormsPage from './pages/settings/appraisalForms/AppraisalFormsPage.js';
import AppraisalFormEditPage from './pages/settings/appraisalForms/AppraisalFormEditPage.js';
import RatingScalesPage from './pages/settings/appraisalForms/RatingScalesPage.js';
import RatingScalePage from './pages/settings/appraisalForms/RatingScalePage.js';
import ScoringFormsPage from './pages/settings/appraisalForms/ScoringFormsPage.js';
import ScoringFormPage from './pages/settings/appraisalForms/ScoringFormPage.js';
import MarketingCampaignsPage from './pages/marketing/MarketingCampaignsPage.js';
import SopLibraryPage from './pages/operations/SopLibraryPage.js';
import SopProposePage from './pages/operations/SopProposePage.js';
import HrSopRevisionsPage from './pages/HrSopRevisionsPage.js';
import HrSopRevisionReviewPage from './pages/HrSopRevisionReviewPage.js';
import SopAuthorPage from './pages/operations/SopAuthorPage.js';
import SopTemplateStepsPage from './pages/operations/SopTemplateStepsPage.js';
import GuidePosterPage from './pages/operations/poster/GuidePosterPage.js';
import SopCategoriesPage from './pages/settings/SopCategoriesPage.js';
import SopSectionsPage from './pages/settings/SopSectionsPage.js';
import HowToGuideSettingsPage from './pages/settings/HowToGuideSettingsPage.js';
import SopObservationsPage from './pages/SopObservationsPage.js';
import SopObservationNewPage from './pages/SopObservationNewPage.js';
import SopObservationDetailPage from './pages/SopObservationDetailPage.js';
import TeachersPage from './pages/TeachersPage.js';
import TeacherCareerPage from './pages/TeacherCareerPage.js';
import TeacherHomePage from './pages/TeacherHomePage.js';
import TeacherMySettingsPage from './pages/TeacherMySettingsPage.js';
import TeacherNotificationSettingsPage from './pages/TeacherNotificationSettingsPage.js';
import AiSettingsPage from './pages/settings/ai/AiSettingsPage.js';
import ComparePnlReadingPage from './pages/settings/ai/ComparePnlReadingPage.js';
import ImportHistoryPage from './pages/operations/pnl-import/ImportHistoryPage.js';
import TeacherReportBugPage from './pages/TeacherReportBugPage.js';
import TeacherRequestFeaturePage from './pages/featureRequests/TeacherRequestFeaturePage.js';
import FeatureRequestsPage from './pages/featureRequests/FeatureRequestsPage.js';
import ManagerHomePage from './pages/manage/ManagerHomePage.js';
import ManagerTopBar, { MANAGER_TOPBAR_HEIGHT } from './pages/manage/ManagerTopBar.js';
import { managerHeaderTeacherId } from './pages/manage/useManagerHeader.js';
import { STAFF_PAGE_TOP_ON_COMPUTER } from './constants/layout.js';
import { useSignedInUser } from './utils/signedInUser.js';
import TeacherIncidentsPage from './pages/TeacherIncidentsPage.js';
import TeacherReportIncidentPage from './pages/TeacherReportIncidentPage.js';
import IncidentsPage from './pages/IncidentsPage.js';
import FacilityIssuesPage from './pages/facilities/FacilityIssuesPage.js';
import TeacherFacilitiesPage from './pages/facilities/TeacherFacilitiesPage.js';
import TeacherTimetablePage from './pages/timetable/TeacherTimetablePage.js';
import TeacherReportFacilityPage from './pages/facilities/TeacherReportFacilityPage.js';
import ShoppingListPage from './pages/purchases/ShoppingListPage.js';
import TeacherPurchasesPage from './pages/purchases/TeacherPurchasesPage.js';
import TeacherRequestItemPage from './pages/purchases/TeacherRequestItemPage.js';
import IncidentFormPage from './pages/IncidentFormPage.js';
import IncidentDetailPage from './pages/IncidentDetailPage.js';
import ChildIncidentsPage from './pages/ChildIncidentsPage.js';
import TeacherLeaderboardPage from './pages/TeacherLeaderboardPage.js';
import MyStrengthsPage from './pages/strengths/MyStrengthsPage.js';
import MomentsPage from './pages/strengths/MomentsPage.js';
import TeacherMyCompensationPoolsPage from './pages/TeacherMyCompensationPoolsPage.js';
import TeacherMyAnnualBonusPage from './pages/TeacherMyAnnualBonusPage.js';
import TeacherMyCareerPage from './pages/TeacherMyCareerPage.js';
import TeacherMyJourneyPage from './pages/TeacherMyJourneyPage.js';
import TeacherSkillBadgesPage from './pages/TeacherSkillBadgesPage.js';
import TeacherMissionBoardPage from './pages/TeacherMissionBoardPage.js';
import TeacherAppraisalPage from './pages/TeacherAppraisalPage.js';
import TeacherCompensationPage from './pages/TeacherCompensationPage.js';
import TeacherPayPage from './pages/TeacherPayPage.js';
import TeacherMyCompensationEarnMorePage from './pages/TeacherMyCompensationEarnMorePage.js';
import TeacherMyCompensationBenefitsPage from './pages/TeacherMyCompensationBenefitsPage.js';
import TeacherMyAppraisalPage from './pages/TeacherMyAppraisalPage.js';
import TeacherRewardsPage from './pages/TeacherRewardsPage.js';
import RewardsAllPage from './pages/rewards/RewardsAllPage.js';
import RewardsPastPage from './pages/rewards/RewardsPastPage.js';
import RewardsPendingPage from './pages/rewards/RewardsPendingPage.js';
import PointHistoryPage from './pages/rewards/PointHistoryPage.js';
import RequestPointsPage from './pages/rewards/RequestPointsPage.js';
import NominationDetailsPage from './pages/rewards/NominationDetailsPage.js';
import OurCulturePage from './pages/culture/OurCulturePage.js';
import MyRequestsPage from './pages/rewards/MyRequestsPage.js';
import TeacherEarnPointsPage from './pages/TeacherEarnPointsPage.js';
import TeacherRedeemedRewardPage from './pages/TeacherRedeemedRewardPage.js';
import TeacherRewardDetailsPage from './pages/TeacherRewardDetailsPage.js';
import ManageUsersPage from './pages/settings/ManageUsersPage.js';
import EditAccessPage from './pages/settings/EditAccessPage.js';
import InviteMemberPage from './pages/settings/InviteMemberPage.js';
import NotificationSettingsPage from './pages/settings/NotificationSettingsPage.js';
import AuthRolesPage from './pages/settings/AuthRolesPage.js';
import AuthRoleEditPage from './pages/settings/AuthRoleEditPage.js';
import { RequireGuides, RequireModule } from './components/common/RequireModule.js';
import { RequireView } from './components/common/RequireView.js';
import { MODULES } from './constants/authModules.js';
import NoAccessPage from './pages/NoAccessPage.js';
import YearRolloverPage from './pages/settings/YearRolloverPage.js';
import FinanceSettingsPage from './pages/FinanceSettingsPage.js';
import EarningRulesPage from './pages/settings/points/EarningRulesPage.js';
import RewardsSettingsPage from './pages/settings/points/RewardsSettingsPage.js';
import PointsItemPage from './pages/settings/points/PointsItemPage.js';
import RmValuesPage from './pages/settings/points/RmValuesPage.js';
import PointsRewardsRedirect from './pages/settings/points/PointsRewardsRedirect.js';
import SetupAccountPage from './pages/SetupAccountPage.js';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage.js';
import TermsOfServicePage from './pages/TermsOfServicePage.js';
import HomePage from './pages/HomePage.js';
import ApplyPage from './pages/ApplyPage.js';
import StaffJoinPage from './pages/StaffJoinPage.js';
import NewStaffPage from './pages/NewStaffPage.js';
import GuideShareRedirect from './pages/operations/GuideShareRedirect.js';
import StaffOnboardingPage from './pages/staffOnboarding/StaffOnboardingPage.js';
import StaffOnboardingPersonPage from './pages/staffOnboarding/StaffOnboardingPersonPage.js';
import AppraisalsPage from './pages/appraisals/AppraisalsPage.js';
import AppraisalSchedulePage from './pages/appraisals/AppraisalSchedulePage.js';
import AppraisalAnalysisPage from './pages/appraisals/analysis/AppraisalAnalysisPage.js';
import ScheduleNewPage from './pages/appraisals/ScheduleNewPage.js';
import AppraisalTasksPage from './pages/appraisals/AppraisalTasksPage.js';
import AppraisalRunPage from './pages/appraisals/AppraisalRunPage.js';
import TeacherMyTrainingPage from './pages/TeacherMyTrainingPage.js';
import TeacherMyOnboardingPage from './pages/staffOnboarding/TeacherMyOnboardingPage.js';
import TeacherExternalTrainingPage from './pages/externalTraining/TeacherExternalTrainingPage.js';
import TeacherExternalCoursePage from './pages/externalTraining/TeacherExternalCoursePage.js';
import TeacherSendProofPage from './pages/externalTraining/TeacherSendProofPage.js';
import CriterionMarksPage from './pages/appraisals/CriterionMarksPage.js';
import { loginUrlReturningTo } from './utils/loginReturn.js';
import { isSignedIn } from './api/client.js';
import IdleSignOut from './components/common/IdleSignOut.js';
import AccessLogPage from './pages/admin/AccessLogPage.js';
import SettingsLayout from './pages/settings/SettingsLayout.js';
import TitledSettingsPage from './pages/settings/TitledSettingsPage.js';
import ScoreBandsPage from './pages/settings/ScoreBandsPage.js';
import TalentMatrixPage from './pages/settings/TalentMatrixPage.js';
import TalentMatrixFormPage from './pages/settings/TalentMatrixFormPage.js';
import WorkingDaySettingsPage from './pages/settings/WorkingDaySettingsPage.js';
import StaffNoticesSettingsPage from './pages/settings/StaffNoticesSettingsPage.js';
import TeacherNoticesPage from './pages/staffNotices/TeacherNoticesPage.js';
import NoticeDetailPage from './pages/staffNotices/NoticeDetailPage.js';
import NoticeFormPage from './pages/staffNotices/NoticeFormPage.js';
import { NoticeDraftsPage, NoticeHistoryPage, NoticeReadListPage, PastNoticesPage } from './pages/staffNotices/TeacherNoticeSubPages.js';
import StaffNoticesAdminPage from './pages/staffNotices/StaffNoticesAdminPage.js';
import StaffPointsListPage from './pages/hr/points/StaffPointsListPage.js';
import StaffPointsPage from './pages/hr/points/StaffPointsPage.js';
import RewardsToDeliverPage from './pages/hr/rewards/RewardsToDeliverPage.js';
import MedicalClaimsPage from './pages/medicalClaims/MedicalClaimsPage.js';
import MedicalClaimsSettingsPage from './pages/medicalClaims/MedicalClaimsSettingsPage.js';
import PayIncentivesSettingsPage from './pages/payIncentives/PayIncentivesSettingsPage.js';
import GrowMyPaySettingsPage from './pages/growMyPay/GrowMyPaySettingsPage.js';
import StaffNoticeAdminDetailPage from './pages/staffNotices/StaffNoticeAdminDetailPage.js';
import PracticeObservationSettingsPage from './pages/settings/PracticeObservationSettingsPage.js';
import OrgChartPage from './pages/settings/OrgChartPage.js';
import PositionsPage from './pages/settings/PositionsPage.js';
import DepartmentsPage from './pages/settings/DepartmentsPage.js';
import OrgStructureRedirect from './pages/settings/OrgStructureRedirect.js';
import SettingsHomePage from './pages/settings/SettingsHomePage.js';
import MySuggestionsPage from './pages/operations/MySuggestionsPage.js';
import SchoolEventsPage from './pages/schoolEvents/SchoolEventsPage.js';
import SchoolEventFormPage from './pages/schoolEvents/SchoolEventFormPage.js';
import SchoolEventDetailPage from './pages/schoolEvents/SchoolEventDetailPage.js';
import TeacherEventPage from './pages/schoolEvents/TeacherEventPage.js';
import { PLAN_EVENTS_VIEW, TRACK_EVENTS_VIEW } from './api/schoolEvents.js';
import MySuggestionPage from './pages/operations/MySuggestionPage.js';
import CandidatesPage from './pages/CandidatesPage.js';
import ImportCandidatesPage from './pages/candidates/ImportCandidatesPage.js';
import RecruitmentSettingsPage from './pages/settings/RecruitmentSettingsPage.js';
import { APP_VERSION, LAST_UPDATED } from './version.js';
import MissionImportPage from './pages/settings/missionImport/MissionImportPage.js';
import { TEACHER_PALE, teacherWash } from './components/common/teacherPageBg.js';
import { isTeacherSurface, useStaffFocusColour } from './teacherSurface.js';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: 'monospace' }}>
          <h2 style={{ color: '#e53e3e' }}>Something went wrong</h2>
          <pre style={{ color: '#c53030', fontSize: 13, whiteSpace: 'pre-wrap' }}>
            {(this.state.error as Error).message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

// Settings → HR & Payroll → Staff Onboarding: HR's list, then the joiner's own.
const STAFF_ONBOARDING_SECTIONS: ChecklistSection[] = [
  { settingKey: 'staff_onboarding_tasks', label: 'HR’s checklist' },
  { settingKey: 'staff_self_onboarding_tasks', label: 'New staff\'s own checklist' },
];

/** Pages that fill the whole window in their own tab (no nav bar). */

/** One guide's page, started afresh for each guide: opening a linked guide resets the section, folds, edit mode and
 *  step panel (and a crash on one guide doesn't stay on the next). */
function GuidePageRoute() {
  const { templateId } = useParams<{ templateId: string }>();
  return <ErrorBoundary key={templateId}><SopTemplateStepsPage /></ErrorBoundary>;
}

/**
 * The phone's sticky top bar starts a stacking layer of its own, so everything the admin bar draws (its menu drawer at 100,
 * the bell's phone list, its pop-ups) is held to this level: above the page's own fixed bars (50), as the drawer was.
 */
const STICKY_BAR_Z = 100;

function ProtectedLayout() {
  const signedIn = isSignedIn();
  // From 768 the page content scrolls inside this div (the shell is height:100vh / overflow:hidden). Below 768 the page
  // itself scrolls, so iOS Safari's toolbar can shrink as you scroll (the user, 2027-01-01; UI-CONVENTIONS §5). Either
  // way a new page starts at the top and Back returns to where it was left (useScrollMemory).
  const scrollRef = useRef<HTMLDivElement>(null);
  const { pathname, search } = useLocation();
  const { isMobile } = useIsMobile();
  const user = useSignedInUser();
  const pageScrolls = isMobile && !FULL_SCREEN.test(pathname);
  const staffView = isTeacherSurface(pathname, search);
  useScrollMemory(scrollRef, { pageScrolls });
  // Staff on a phone, off the staff app = the manager view: a plain header
  // (back + "Staff app") instead of the admin nav bar — its tiles replace the menus.
  const managerTeacherId = managerHeaderTeacherId(isMobile, pathname, search, user?.teacherId);
  // What is stuck to the top of the screen on a phone: the staff top bar, the Manager view's bar, or the admin bar.
  const topSpace = staffView ? TEACHER_TOPBAR_SPACE
    : managerTeacherId ? `calc(${MANAGER_TOPBAR_HEIGHT}px + env(safe-area-inset-top))` : `calc(${NAVBAR_HEIGHT}px + env(safe-area-inset-top))`;
  usePhonePageChrome(pageScrolls && signedIn, { staffView, topSpace });
  useStaffFocusColour();
  // The Planner's ← returns to the page they came from (plannerBack.ts).
  useEffect(() => {
    if (!signedIn) forgetBeforePlanner();
    else if (!FULL_SCREEN.test(pathname)) rememberBeforePlanner(pathname + search);
  }, [signedIn, pathname, search]);
  // A View Staff App window never shows the login page (ADR 0067): signing in there would replace the admin's sign-in.
  if (!signedIn) return viewedStaffId() ? <StaffAppSignedOut /> : <Navigate to={loginUrlReturningTo(pathname + search)} replace />;
  // The floating teacher chrome (top bar + bottom tab capsule) is a
  // phone-first pattern — on desktop these routes fall back to the
  // normal admin Navbar/footer, same as every other page, so the
  // gate is staffView AND isMobile, not staffView alone.
  const showTeacherChrome = staffView && isMobile;
  const showBottomNavSpace = showTeacherChrome && !!teacherNavMatch(pathname, search);
  // Full-screen work pages (the Planner) bring their own header — no nav bar, no footer.
  if (FULL_SCREEN.test(pathname)) return <><Outlet /><IdleSignOut /></>;
  return (
    <div style={pageScrolls
      ? { display: 'flex', flexDirection: 'column', minHeight: '100vh' }
      : { display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {/* On a phone the page scrolls, so the admin bar and the Manager view's bar stick to the top as they did before. */}
      {/* The admin bar's blue also fills the status bar's height above it (the Manager view's bar pads itself). */}
      <div style={pageScrolls ? { position: 'sticky', top: 0, zIndex: STICKY_BAR_Z,
        ...(managerTeacherId || showTeacherChrome ? null : { paddingTop: 'env(safe-area-inset-top)', background: ADMIN_BAR_BLUE }) } : { display: 'contents' }}>
        {managerTeacherId ? <ManagerTopBar teacherId={managerTeacherId} /> : !showTeacherChrome && <Navbar mode={staffView ? 'staff' : 'manager'} />}
      </div>
      <div
        ref={scrollRef}
        style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          ...(pageScrolls ? null : { overflowY: 'auto', minHeight: 0 }),
          // The containing block for anything absolutely placed without a positioned parent (e.g. screen-reader-only
          // text): without it, such text is placed against the page itself and makes the whole window scroll too.
          position: 'relative',
          // A phone on its side gets this layout: keep content clear of the notch.
          paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)',
          paddingBottom: showBottomNavSpace ? TEACHER_NAV_SPACE : undefined,
          // Same colour as the page (the staff app's pale violet in the staff view, at every width), so the space kept
          // free under the floating bottom nav doesn't show as a strip of another colour.
          background: staffView ? TEACHER_PALE : '#f8fafc',
          // TEACHER_CONTENT_TOP when the real Navbar (in-flow, not floating) shows — see TeacherTopBar.tsx's comment: a
          // staff page on a computer starts 28 below the bar, as Home does; elsewhere (the phone's Manager view) 0.
          ...(!showTeacherChrome ? { '--teacher-content-top': staffView && !isMobile ? STAFF_PAGE_TOP_ON_COMPUTER : '0px' } as React.CSSProperties : null),
        }}
      >
        {showTeacherChrome && <TeacherTopBar />}
        {/* Every staff-app page gets the violet wash behind its title, on a phone and a computer alike (the user's rule:
            staff pages keep the violet tint) — teacherPageBg, the one copy; a page with its own taller hero marks its
            root data-own-wash. Painted on the page's root, so it scrolls with it. */}
        {staffView && <style>{`.teacher-wash > :first-child:not([data-own-wash]) { background-image: ${teacherWash('title')} !important; }`}</style>}
        <div className={staffView ? 'teacher-wash' : undefined} style={{ flex: 1, background: staffView ? TEACHER_PALE : '#f8fafc' }}>
          <Outlet />
        </div>
        <AppFooter staffView={staffView} />
      </div>
      {showTeacherChrome && <TeacherMobileNav />}
      <ViewOnlyPill />
      {/* Admin screens sign out after a while unused (office computers); the staff view doesn't, but its use counts as
          activity, so an admin tab left open isn't signed out meanwhile. */}
      {staffView ? <IdleSignOut recordOnly /> : <IdleSignOut />}
    </div>
  );
}

// Footer is suppressed on the teacher-facing mobile hubs — same
// surface definition TeacherMobileNav/TeacherTopBar already use, kept
// as one shared helper so this can't drift narrower than the real set
// of teacher routes again.
function AppFooter({ staffView }: { staffView: boolean }) {
  const { isMobile } = useIsMobile();
  // Copyright/version clutter on a narrow screen — hidden on every
  // mobile view, and in the staff view at every width (the version stays
  // in the manager view).
  if (isMobile || staffView) return null;
  return (
    <footer style={{
      padding: '12px 24px', borderTop: '1px solid #e2e8f0',
      display: 'flex', flexDirection: window.innerWidth < 768 ? 'column' as const : 'row' as const,
      justifyContent: 'space-between', alignItems: 'center', gap: 2,
      fontSize: 11, color: '#64748b', background: '#f8fafc', flexShrink: 0,
    }}>
      <span>&copy; {new Date().getFullYear()} KinderTech. All rights reserved.</span>
      <span>v{APP_VERSION} &middot; Updated {LAST_UPDATED}</span>
    </footer>
  );
}

/** Keeps the browser bar's colour in step with the page (useThemeColour); renders nothing. */
function ThemeColour() {
  useThemeColour();
  return null;
}

export default function App() {
  return (
    <ToastProvider>
    <DeleteDialogProvider>
    <BrowserRouter>
      <ThemeColour />
      <Routes>
        {/* Public homepage — explains the product, links visibly to
            /privacy and /terms, and lives outside any auth gate so
            Google's OAuth verification reviewer can read it. */}
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/setup" element={<SetupAccountPage />} />
        {/* Public legal pages — must be reachable without auth so the
            Google OAuth verification reviewer can open them. */}
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsOfServicePage />} />
        <Route path="/apply" element={<ApplyPage />} />
        <Route path="/join" element={<StaffJoinPage />} />
        <Route element={<ProtectedLayout />}>
          <Route path="/no-access" element={<ErrorBoundary><NoAccessPage /></ErrorBoundary>} />
          {/* Your own notification choices — account menu → My Notifications (staff app: My Profile → Notifications). */}
          <Route path="/notifications/settings" element={<ErrorBoundary><div style={{ maxWidth: 840, margin: '0 auto', padding: '24px 0' }}><NotificationSettingsPage /></div></ErrorBoundary>} />
          {/* Its old home under Settings — kept so saved links still work. */}
          <Route path="/settings/notifications" element={<Navigate to="/notifications/settings" replace />} />
          <Route path="/leads" element={<RequireModule module={MODULES.MARKETING}><ErrorBoundary><LeadsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/leads/import" element={<RequireModule module={MODULES.MARKETING}><ErrorBoundary><ImportLeadsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/marketing/campaigns" element={<RequireModule module={MODULES.MARKETING}><ErrorBoundary><MarketingCampaignsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/packages" element={<ErrorBoundary><PackagesPage /></ErrorBoundary>} />
          {/* Every settings page (and the admin pages that moved into Settings) shares the settings sidebar. */}
          <Route element={<SettingsLayout />}>
            <Route path="/settings" element={<ErrorBoundary><SettingsHomePage /></ErrorBoundary>} />
            <Route path="/settings/leads" element={<ErrorBoundary><LeadStatusSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/company" element={<ErrorBoundary><CompanySettingsPage /></ErrorBoundary>} />
            <Route path="/settings/leads/status" element={<Navigate to="/settings/leads" replace />} />
            <Route path="/settings/whatsapp-templates" element={<ErrorBoundary><WhatsAppTemplatesPage /></ErrorBoundary>} />
            <Route path="/settings/leads/whatsapp-templates" element={<Navigate to="/settings/whatsapp-templates" replace />} />
            <Route path="/settings/leads/whatsapp-appointment" element={<Navigate to="/settings/whatsapp-templates" replace />} />
            <Route path="/settings/leads/whatsapp-followup" element={<Navigate to="/settings/whatsapp-templates" replace />} />
            <Route path="/settings/packages/assignment" element={<Navigate to="/packages" replace />} />
            <Route path="/settings/packages/programmes" element={<ErrorBoundary><ProgrammesSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/packages/age-groups" element={<ErrorBoundary><AgeGroupsSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/packages" element={<ErrorBoundary><SettingsPackagesPage /></ErrorBoundary>} />
            <Route path="/settings/packages" element={<Navigate to="/packages" replace />} />
            <Route path="/settings/onboarding" element={<ErrorBoundary><OnboardingSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/school-news" element={<Navigate to="/settings/staff-notices" replace />} />
            {/* The default lunch break is HR's now (FB-126) — the old Operations address goes there. */}
            <Route path="/settings/lunch-break" element={<ErrorBoundary><WorkingDaySettingsPage /></ErrorBoundary>} />
            <Route path="/settings/medical-claims" element={<ErrorBoundary><MedicalClaimsSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/training-qualification" element={<ErrorBoundary><PayIncentivesSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/grow-my-pay" element={<ErrorBoundary><GrowMyPaySettingsPage /></ErrorBoundary>} />
            <Route path="/settings/working-day" element={<Navigate to="/settings/lunch-break" replace />} />
            {/* Staff to plan moved into the Planner (ADR 0041) — the old address opens it there. */}
            <Route path="/settings/staff-to-plan" element={<Navigate to="/tools/operations-planner/edit?open=staff-to-plan" replace />} />
            <Route path="/settings/staff-notices" element={<ErrorBoundary><StaffNoticesSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/notice-categories" element={<Navigate to="/settings/staff-notices" replace />} />
            <Route path="/settings/staff-onboarding" element={<ErrorBoundary><OnboardingSettingsPage title="Staff onboarding" sections={STAFF_ONBOARDING_SECTIONS} /></ErrorBoundary>} />
            <Route path="/settings/calendar" element={<ErrorBoundary><GoogleCalendarSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/attendance-reader" element={<ErrorBoundary><AttendanceReaderSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/data" element={<ErrorBoundary><SettingsDataPage /></ErrorBoundary>} />
            <Route path="/settings/recruitment" element={<ErrorBoundary><RecruitmentSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/earning-rules" element={<ErrorBoundary><EarningRulesPage /></ErrorBoundary>} />
            <Route path="/settings/earning-rules/new" element={<ErrorBoundary><PointsItemPage kind="rule" /></ErrorBoundary>} />
            <Route path="/settings/earning-rules/:id/edit" element={<ErrorBoundary><PointsItemPage kind="rule" /></ErrorBoundary>} />
            <Route path="/settings/rewards" element={<ErrorBoundary><RewardsSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/rewards/rm-values" element={<ErrorBoundary><RmValuesPage /></ErrorBoundary>} />
            <Route path="/settings/rewards/new" element={<ErrorBoundary><PointsItemPage kind="reward" /></ErrorBoundary>} />
            <Route path="/settings/rewards/:id/edit" element={<ErrorBoundary><PointsItemPage kind="reward" /></ErrorBoundary>} />
            {/* Points & rewards was one page until 1.253.0. */}
            <Route path="/settings/points-rewards/*" element={<PointsRewardsRedirect />} />
            {/* Career missions and mission categories are settings pages of their own (they were
                Payroll tabs) — shown in the settings frame, so their embedded look with the usual settings title. */}
            <Route path="/settings/employee-salary" element={<ErrorBoundary><EmployeeSalaryPage /></ErrorBoundary>} />
            <Route path="/settings/employee-salary/positions/new" element={<ErrorBoundary><PositionEditPage /></ErrorBoundary>} />
            <Route path="/settings/employee-salary/positions/:id/edit" element={<ErrorBoundary><PositionEditPage /></ErrorBoundary>} />
            <Route path="/settings/career-missions/import" element={<ErrorBoundary><MissionImportPage /></ErrorBoundary>} />
            <Route path="/settings/career-missions" element={<ErrorBoundary><TitledSettingsPage title="Career missions"><CareerMissionSettingsPage embedded /></TitledSettingsPage></ErrorBoundary>} />
            <Route path="/settings/mission-categories" element={<ErrorBoundary><TitledSettingsPage title="Mission categories"><MissionCategoriesPage embedded /></TitledSettingsPage></ErrorBoundary>} />
            <Route path="/settings/hr" element={<ErrorBoundary><SettingsHrPage /></ErrorBoundary>} />
            <Route path="/settings/appraisal-forms" element={<ErrorBoundary><AppraisalFormsPage /></ErrorBoundary>} />
            <Route path="/settings/appraisal-forms/:id" element={<ErrorBoundary><AppraisalFormEditPage /></ErrorBoundary>} />
            {/* HR Planning: Departments, Positions, Org chart — each its own page (the old tabbed page redirects). */}
            <Route path="/settings/departments" element={<ErrorBoundary><DepartmentsPage /></ErrorBoundary>} />
            <Route path="/settings/positions" element={<ErrorBoundary><PositionsPage /></ErrorBoundary>} />
            <Route path="/settings/org-chart" element={<ErrorBoundary><OrgChartPage /></ErrorBoundary>} />
            <Route path="/settings/org-structure" element={<OrgStructureRedirect />} />
            <Route path="/settings/rating-scales" element={<ErrorBoundary><RatingScalesPage /></ErrorBoundary>} />
            <Route path="/settings/score-bands" element={<ErrorBoundary><ScoreBandsPage /></ErrorBoundary>} />
            <Route path="/settings/talent-matrix" element={<ErrorBoundary><TalentMatrixPage /></ErrorBoundary>} />
            <Route path="/settings/talent-matrix/forms/:familyId" element={<ErrorBoundary><TalentMatrixFormPage /></ErrorBoundary>} />
            <Route path="/settings/practice-observations" element={<ErrorBoundary><PracticeObservationSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/rating-scales/:id" element={<ErrorBoundary><RatingScalePage /></ErrorBoundary>} />
            <Route path="/settings/scoring-forms" element={<ErrorBoundary><ScoringFormsPage /></ErrorBoundary>} />
            <Route path="/settings/scoring-forms/:id" element={<ErrorBoundary><ScoringFormPage /></ErrorBoundary>} />
            {/* Tasks moved to the Planner (Details → Tasks…); this address now opens their categories. */}
            <Route path="/settings/timetable/tasks" element={<Navigate to="/settings/task-categories" replace />} />
            <Route path="/settings/timetable/:type" element={<ErrorBoundary><TimetableSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/task-categories" element={<ErrorBoundary><TaskCategoriesPage /></ErrorBoundary>} />
            <Route path="/settings/event-stages" element={<ErrorBoundary><EventStagesPage /></ErrorBoundary>} />
            <Route path="/settings/test/reset-leads" element={<ErrorBoundary><TestToolsPage key="reset-leads" tool="reset-leads" /></ErrorBoundary>} />
            <Route path="/settings/test/reset-students" element={<ErrorBoundary><TestToolsPage key="reset-students" tool="reset-students" /></ErrorBoundary>} />
            <Route path="/settings/test/reset-candidates" element={<ErrorBoundary><TestToolsPage key="reset-candidates" tool="reset-candidates" /></ErrorBoundary>} />
            <Route path="/settings/test/seed-dummy" element={<ErrorBoundary><TestToolsPage key="seed-dummy" tool="seed-dummy" /></ErrorBoundary>} />
            <Route path="/settings/test/seed-candidates" element={<ErrorBoundary><TestToolsPage key="seed-candidates" tool="seed-candidates" /></ErrorBoundary>} />
            <Route path="/settings/test/seed-points" element={<ErrorBoundary><TestToolsPage key="seed-points" tool="seed-points" /></ErrorBoundary>} />
            <Route path="/settings/test/unit-tests" element={<Navigate to="/admin/test-catalog" replace />} />
            <Route path="/settings/users" element={<ErrorBoundary><ManageUsersPage /></ErrorBoundary>} />
            <Route path="/settings/users/invite" element={<ErrorBoundary><InviteMemberPage /></ErrorBoundary>} />
            <Route path="/settings/ai" element={<ErrorBoundary><AiSettingsPage /></ErrorBoundary>} />
            <Route path="/settings/ai/compare/pnl-reading" element={<ErrorBoundary><ComparePnlReadingPage /></ErrorBoundary>} />
            <Route path="/settings/users/:id/access" element={<ErrorBoundary><EditAccessPage /></ErrorBoundary>} />
            <Route path="/settings/auth-roles" element={<ErrorBoundary><AuthRolesPage /></ErrorBoundary>} />
            <Route path="/settings/auth-roles/new" element={<ErrorBoundary><AuthRoleEditPage /></ErrorBoundary>} />
            <Route path="/settings/auth-roles/:id/edit" element={<ErrorBoundary><AuthRoleEditPage /></ErrorBoundary>} />
            {/* Functions now live in code and are picked on the role itself — the old Views pages redirect here. */}
            <Route path="/settings/auth-roles/:id/views" element={<Navigate to="/settings/auth-roles" replace />} />
            <Route path="/settings/auth-views/*" element={<Navigate to="/settings/auth-roles" replace />} />
            <Route path="/admin/year-rollover" element={<ErrorBoundary><YearRolloverPage /></ErrorBoundary>} />
            <Route path="/admin/access-log" element={<ErrorBoundary><AccessLogPage /></ErrorBoundary>} />
            <Route path="/settings/sop-categories" element={<ErrorBoundary><SopCategoriesPage /></ErrorBoundary>} />
            <Route path="/settings/sop-sections" element={<ErrorBoundary><SopSectionsPage /></ErrorBoundary>} />
            <Route path="/settings/how-to-guides" element={<ErrorBoundary><HowToGuideSettingsPage /></ErrorBoundary>} />
            {/* Operation settings were split into Classes / Subjects / Tasks / How-to guides. */}
            <Route path="/settings/operation" element={<Navigate to="/settings/timetable/classes" replace />} />
            <Route path="/settings/operating-cost-main-categories" element={<ErrorBoundary><OperatingCostMainCategoriesPage /></ErrorBoundary>} />
            <Route path="/settings/operating-cost-categories" element={<ErrorBoundary><OperatingCostCategoriesPage /></ErrorBoundary>} />
            <Route path="/settings/operating-cost" element={<ErrorBoundary><SettingsOperatingCostPage /></ErrorBoundary>} />
            <Route path="/settings/finance" element={<ErrorBoundary><FinanceSettingsPage /></ErrorBoundary>} />
            {/* The tier marks moved to Score bands (top band = High Performer, next = Performer). */}
            <Route path="/settings/compensation" element={<Navigate to="/settings/score-bands" replace />} />
          </Route>
          <Route path="/students" element={<RequireModule module={MODULES.STUDENTS}><ErrorBoundary><StudentsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/students/import" element={<RequireModule module={MODULES.STUDENTS}><ErrorBoundary><ImportStudentsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/students/:id" element={<RequireModule module={MODULES.STUDENTS}><ErrorBoundary><EditStudentPage /></ErrorBoundary></RequireModule>} />
          <Route path="/onboarding" element={<RequireModule module={MODULES.STUDENTS}><ErrorBoundary><OnboardingPage /></ErrorBoundary></RequireModule>} />
          {/* Package Assignment was merged into the unified /packages page (matrix-based) */}
          <Route path="/teachers" element={<RequireModule module={MODULES.HR}><ErrorBoundary><TeachersPage /></ErrorBoundary></RequireModule>} />
          {/* Adding staff is whole-school HR; a Team Lead edits only their team (checked on the server). */}
          <Route path="/teachers/new" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF"><ErrorBoundary><EditTeacherPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/teachers/:id" element={<RequireModule module={MODULES.HR}><ErrorBoundary><EditTeacherPage /></ErrorBoundary></RequireModule>} />
          <Route path="/hr/candidates" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF"><ErrorBoundary><CandidatesPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/new-staff" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF"><ErrorBoundary><NewStaffPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/onboarding" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF"><ErrorBoundary><StaffOnboardingPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/onboarding/:teacherId" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF"><ErrorBoundary><StaffOnboardingPersonPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/appraisals" element={<RequireModule module={MODULES.HR}><ErrorBoundary><AppraisalsPage /></ErrorBoundary></RequireModule>} />
        <Route path="/hr/appraisal-analysis" element={<RequireModule module={MODULES.HR}><ErrorBoundary><AppraisalAnalysisPage /></ErrorBoundary></RequireModule>} />
        <Route path="/hr/appraisal-schedule" element={<RequireModule module={MODULES.HR}><ErrorBoundary><AppraisalSchedulePage /></ErrorBoundary></RequireModule>} />
        <Route path="/hr/appraisal-schedule/new" element={<RequireModule module={MODULES.HR}><ErrorBoundary><ScheduleNewPage /></ErrorBoundary></RequireModule>} />
        {/* Appraisals to do, and one appraisal — no module gate here: the server lets in whoever is on its
            steps (scorer, signer, the staff member) and HR, and refuses everyone else. */}
        <Route path="/appraisals" element={<ErrorBoundary><AppraisalTasksPage /></ErrorBoundary>} />
        <Route path="/appraisals/:id" element={<ErrorBoundary><AppraisalRunPage /></ErrorBoundary>} />
        {/* One criterion scored from a form, on its own page (each item's rating and comments). */}
        <Route path="/appraisals/:id/criteria/:criterionId" element={<ErrorBoundary><CriterionMarksPage /></ErrorBoundary>} />
          <Route path="/hr/candidates/import" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF"><ErrorBoundary><ImportCandidatesPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/sop-observations" element={<RequireModule module={MODULES.HR}><ErrorBoundary><SopObservationsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/hr/sop-observations/new" element={<RequireModule module={MODULES.HR}><ErrorBoundary><SopObservationNewPage /></ErrorBoundary></RequireModule>} />
          <Route path="/hr/sop-observations/:id" element={<RequireModule module={MODULES.HR}><ErrorBoundary><SopObservationDetailPage /></ErrorBoundary></RequireModule>} />
          {/* Lives at /hr/* but its nav entry is under the Operation dropdown
              (see Navbar.tsx) — gate follows the nav placement, not the URL
              prefix. RequireModule alone isn't enough here: every AuthRole
              with Operation access (teachers included, so they can reach
              How-To Guides) would land on the reviewer workbench itself —
              RequireView narrows it to roles actually granted
              OPERATION_SOP_APPROVE (real enforcement is server-side; see
              listRevisions' scoping in sop-revisions.controller.ts). */}
          {/* HRMS → Employee Relations → Staff notices — whoever may post notices (an HR function, ADR 0019). */}
          {/* HR's staff points (FB-102 F1): "Grant points" or Whole-school HR; whose points is the server's scope. */}
          <Route path="/hr/points" element={<RequireModule module={MODULES.HR}><RequireView anyOf={['HR_POINTS_GRANT', 'HR_SEE_ALL_STAFF']}><ErrorBoundary><StaffPointsListPage /></ErrorBoundary></RequireView></RequireModule>} />
          {/* To approve (ADR 0045): a literal path, never read as a person's id. */}
          <Route path="/hr/points/requests" element={<RequireModule module={MODULES.HR}><RequireView anyOf={['HR_POINTS_GRANT', 'HR_SEE_ALL_STAFF']}><ErrorBoundary><StaffPointsListPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/points/:teacherId" element={<RequireModule module={MODULES.HR}><RequireView anyOf={['HR_POINTS_GRANT', 'HR_SEE_ALL_STAFF']}><ErrorBoundary><StaffPointsPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/rewards" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF"><ErrorBoundary><RewardsToDeliverPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/medical-claims" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_PAY"><ErrorBoundary><MedicalClaimsPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/staff-notices" element={<RequireModule module={MODULES.HR}><RequireView view="HR_NOTICES_POST"><ErrorBoundary><StaffNoticesAdminPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/staff-notices/new" element={<RequireModule module={MODULES.HR}><RequireView view="HR_NOTICES_POST"><ErrorBoundary><NoticeFormPage admin /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/staff-notices/:noticeId" element={<RequireModule module={MODULES.HR}><RequireView view="HR_NOTICES_POST"><ErrorBoundary><StaffNoticeAdminDetailPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/staff-notices/:noticeId/edit" element={<RequireModule module={MODULES.HR}><RequireView view="HR_NOTICES_POST"><ErrorBoundary><NoticeFormPage admin /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/sop-revisions" element={<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_SOP_APPROVE"><ErrorBoundary><HrSopRevisionsPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/hr/sop-revisions/:id" element={<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_SOP_APPROVE"><ErrorBoundary><HrSopRevisionReviewPage /></ErrorBoundary></RequireView></RequireModule>} />
          {/* A supervisor's own unpublished work — deliberately separate
              from the Improvement Inbox above (a review queue about OTHER
              people's submissions), not a tab on it. Same permission gate
              since only someone who can self-publish (see SopProposePage.tsx's
              Save Draft/Publish Now) ever has drafts to see here. */}
          <Route path="/operations/sops/author" element={<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_SOP_APPROVE"><ErrorBoundary><SopAuthorPage /></ErrorBoundary></RequireView></RequireModule>} />
          {/* Admin/legacy views of a teacher's record — see the
              TeacherXyzPage vs TeacherMyXyzPage naming convention in
              CLAUDE.md. Gated under HR since these are staff HR-ops
              screens, not the teacher's own self-service mobile app. */}
          <Route path="/teachers/:id/career" element={<RequireModule module={MODULES.HR}><ErrorBoundary><TeacherCareerPage /></ErrorBoundary></RequireModule>} />
          <Route path="/teachers/:id/appraisal" element={<RequireModule module={MODULES.HR}><ErrorBoundary><TeacherAppraisalPage /></ErrorBoundary></RequireModule>} />
          <Route path="/teachers/:id/compensation" element={<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_PAY"><ErrorBoundary><TeacherCompensationPage /></ErrorBoundary></RequireView></RequireModule>} />
          {/* Teacher-facing mobile app (bottom-nav tabs Home / Timetable /
              Career / Guides; Pay opens from a Home tile) — a teacher's own self-service access to
              their own record, orthogonal to the admin nav Module system.
              Deliberately NOT gated by RequireModule here; ownership
              enforcement (a teacher only ever reaching their own :id) is a
              separate, still-open gap tracked in CLAUDE.md's known debt. */}
          <Route path="/teachers/:id/home" element={<ErrorBoundary><TeacherHomePage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-training" element={<ErrorBoundary><TeacherMyTrainingPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-training/onboarding" element={<ErrorBoundary><TeacherMyOnboardingPage /></ErrorBoundary>} />
          {/* External training (ADR 0095 §8): the list, a course, and Send proof. */}
          <Route path="/teachers/:id/my-training/external" element={<ErrorBoundary><TeacherExternalTrainingPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-training/external/:courseId" element={<ErrorBoundary><TeacherExternalCoursePage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-training/external/:courseId/proof" element={<ErrorBoundary><TeacherSendProofPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/settings" element={<ErrorBoundary><TeacherMySettingsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/settings/notifications" element={<ErrorBoundary><TeacherNotificationSettingsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/settings/report-bug" element={<ErrorBoundary><TeacherReportBugPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/settings/request-feature" element={<ErrorBoundary><TeacherRequestFeaturePage /></ErrorBoundary>} />
          <Route path="/teachers/:id/incidents" element={<ErrorBoundary><TeacherIncidentsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/incidents/new" element={<ErrorBoundary><TeacherReportIncidentPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/facilities" element={<ErrorBoundary><TeacherFacilitiesPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/timetable" element={<ErrorBoundary><TeacherTimetablePage /></ErrorBoundary>} />
          {/* Notices (a tab): every staff member reads; writing, drafts, read lists and history are for whoever may post. */}
          <Route path="/teachers/:id/notices" element={<ErrorBoundary><TeacherNoticesPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/notices/past" element={<ErrorBoundary><PastNoticesPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/notices/drafts" element={<RequireView view="HR_NOTICES_POST"><ErrorBoundary><NoticeDraftsPage /></ErrorBoundary></RequireView>} />
          <Route path="/teachers/:id/notices/new" element={<RequireView view="HR_NOTICES_POST"><ErrorBoundary><NoticeFormPage /></ErrorBoundary></RequireView>} />
          {/* A school event (ADR 0022) — literal "events" before :noticeId. */}
          <Route path="/teachers/:id/notices/events/:eventId" element={<ErrorBoundary><TeacherEventPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/notices/:noticeId" element={<ErrorBoundary><NoticeDetailPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/notices/:noticeId/edit" element={<RequireView view="HR_NOTICES_POST"><ErrorBoundary><NoticeFormPage /></ErrorBoundary></RequireView>} />
          <Route path="/teachers/:id/notices/:noticeId/read-list" element={<RequireView view="HR_NOTICES_POST"><ErrorBoundary><NoticeReadListPage /></ErrorBoundary></RequireView>} />
          <Route path="/teachers/:id/notices/:noticeId/history" element={<RequireView view="HR_NOTICES_POST"><ErrorBoundary><NoticeHistoryPage /></ErrorBoundary></RequireView>} />
          <Route path="/teachers/:id/facilities/new" element={<ErrorBoundary><TeacherReportFacilityPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/purchases" element={<ErrorBoundary><TeacherPurchasesPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/purchases/new" element={<ErrorBoundary><TeacherRequestItemPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/purchases/:requestId/edit" element={<ErrorBoundary><TeacherRequestItemPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/leaderboard" element={<ErrorBoundary><TeacherLeaderboardPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-strengths" element={<ErrorBoundary><MyStrengthsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-strengths/moments" element={<ErrorBoundary><MomentsPage /></ErrorBoundary>} />
          {/* Onboarding is a segment of My training now; old links and bookmarks land there (Back falls back to Home). */}
          <Route path="/teachers/:id/my-onboarding" element={<Navigate to="../my-training/onboarding" relative="path" replace state={FIRST_ENTRY_STATE} />} />
          <Route path="/teachers/:id/my-career" element={<ErrorBoundary><TeacherMyCareerPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-career/journey" element={<ErrorBoundary><TeacherMyJourneyPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-career/skill-badges" element={<ErrorBoundary><TeacherSkillBadgesPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/career/missions" element={<ErrorBoundary><TeacherMissionBoardPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-compensation" element={<ErrorBoundary><TeacherPayPage /></ErrorBoundary>} />
          {/* The breakdown now shows on My Pay itself; old links land there. */}
          <Route path="/teachers/:id/my-compensation/breakdown" element={<Navigate to=".." relative="path" replace state={FIRST_ENTRY_STATE} />} />
          <Route path="/teachers/:id/my-compensation/earn-more" element={<ErrorBoundary><TeacherMyCompensationEarnMorePage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-compensation/benefits" element={<ErrorBoundary><TeacherMyCompensationBenefitsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-compensation/appraisal" element={<ErrorBoundary><TeacherMyAppraisalPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-compensation/pools" element={<ErrorBoundary><TeacherMyCompensationPoolsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/my-compensation/annual-bonus" element={<ErrorBoundary><TeacherMyAnnualBonusPage /></ErrorBoundary>} />
          {/* Medical claims are for HR only now: an old link or bell opens the Pay page (Back falls back to Home). */}
          <Route path="/teachers/:id/my-compensation/medical" element={<Navigate to=".." relative="path" replace state={FIRST_ENTRY_STATE} />} />
          <Route path="/teachers/:id/rewards" element={<ErrorBoundary><TeacherRewardsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/catalog" element={<ErrorBoundary><RewardsAllPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/pending" element={<ErrorBoundary><RewardsPendingPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/past" element={<ErrorBoundary><RewardsPastPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/history" element={<ErrorBoundary><PointHistoryPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/catalog/:rewardId" element={<ErrorBoundary><TeacherRewardDetailsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/earn" element={<ErrorBoundary><TeacherEarnPointsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/requests" element={<ErrorBoundary><MyRequestsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/requests/new" element={<ErrorBoundary><RequestPointsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/requests/new/details" element={<ErrorBoundary><NominationDetailsPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/rewards/my/:redemptionId" element={<ErrorBoundary><TeacherRedeemedRewardPage /></ErrorBoundary>} />
          <Route path="/teachers/:id/culture" element={<ErrorBoundary><OurCulturePage /></ErrorBoundary>} />
          <Route path="/admin/test-catalog" element={<ErrorBoundary><TestCatalogPage /></ErrorBoundary>} />
          <Route path="/admin/database-design" element={<ErrorBoundary><DatabaseDesignPage /></ErrorBoundary>} />
          <Route path="/admin/architecture" element={<ErrorBoundary><BackendArchitecturePage /></ErrorBoundary>} />
          {/* Full screen, in its own tab — no nav bar (see FULL_SCREEN below). */}
          {/* Whoever may plan the timetable (BR-PLAN-47; ADR 0034) — the Operation function, never Tools; same as the API. */}
          <Route path="/tools/operations-planner" element={<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_TIMETABLE_PLAN"><ErrorBoundary><PlannerHomePage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/tools/operations-planner/edit" element={<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_TIMETABLE_PLAN"><ErrorBoundary><PlannerPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/operations/incidents" element={<RequireModule module={MODULES.OPERATION}><ErrorBoundary><IncidentsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/incidents/new" element={<RequireModule module={MODULES.OPERATION}><ErrorBoundary><IncidentFormPage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/incidents/child/:studentId" element={<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_INCIDENT_MANAGE"><ErrorBoundary><ChildIncidentsPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/operations/incidents/:id" element={<RequireModule module={MODULES.OPERATION}><ErrorBoundary><IncidentDetailPage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/incidents/:id/edit" element={<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_INCIDENT_MANAGE"><ErrorBoundary><IncidentFormPage /></ErrorBoundary></RequireView></RequireModule>} />
          {/* School events (ADR 0022): managers only — same guard as the Navbar link and the API. */}
          {/* School events (ADR 0026): Upcoming Events and an event's page for trackers (planners included); Event
              Planning, add and edit for planners only — anyone else gets No access, as the server answers 403. */}
          <Route path="/operations/school-events" element={<RequireModule module={MODULES.OPERATION}><RequireView view={TRACK_EVENTS_VIEW}><ErrorBoundary><SchoolEventsPage page="upcoming" /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/operations/school-events/planning" element={<RequireModule module={MODULES.OPERATION}><RequireView view={PLAN_EVENTS_VIEW}><ErrorBoundary><SchoolEventsPage key="planning" page="planning" /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/operations/school-events/new" element={<RequireModule module={MODULES.OPERATION}><RequireView view={PLAN_EVENTS_VIEW}><ErrorBoundary><SchoolEventFormPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/operations/school-events/:eventId" element={<RequireModule module={MODULES.OPERATION}><RequireView view={TRACK_EVENTS_VIEW}><ErrorBoundary><SchoolEventDetailPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/operations/school-events/:eventId/edit" element={<RequireModule module={MODULES.OPERATION}><RequireView view={PLAN_EVENTS_VIEW}><ErrorBoundary><SchoolEventFormPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/operations/shopping-list" element={<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_PURCHASE_MANAGE"><ErrorBoundary><ShoppingListPage /></ErrorBoundary></RequireView></RequireModule>} />
          <Route path="/operations/facilities" element={<RequireModule module={MODULES.OPERATION}><ErrorBoundary><FacilityIssuesPage /></ErrorBoundary></RequireModule>} />
          <Route path="/tools/bug-reports" element={<RequireModule module={MODULES.TOOLS}><ErrorBoundary><BugReportsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/tools/feature-requests" element={<RequireModule module={MODULES.TOOLS}><ErrorBoundary><FeatureRequestsPage /></ErrorBoundary></RequireModule>} />
          {/* Manager view (from the staff app's ⋯): tiles for what this person can manage — filtered by their access, each page guarded as usual. */}
          <Route path="/manage" element={<ErrorBoundary><ManagerHomePage /></ErrorBoundary>} />
          <Route path="/tools/profit-sharing" element={<Navigate to="/analysis/profit-sharing" replace />} />
          <Route path="/operations/operating-costs" element={<RequireModule module={MODULES.FINANCE}><ErrorBoundary><OperatingCostsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/operating-costs/import" element={<RequireModule module={MODULES.FINANCE}><ErrorBoundary><ImportPnlPage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/operating-costs/imports" element={<RequireModule module={MODULES.FINANCE}><ErrorBoundary><ImportHistoryPage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/sops" element={<RequireGuides><ErrorBoundary><SopLibraryPage /></ErrorBoundary></RequireGuides>} />
          {/* Your own guide suggestions (new + improvements) and where each stands — the server only returns your own. */}
          <Route path="/operations/sops/my-suggestions" element={<RequireModule module={MODULES.OPERATION}><ErrorBoundary><MySuggestionsPage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/sops/my-suggestions/:id" element={<RequireModule module={MODULES.OPERATION}><ErrorBoundary><MySuggestionPage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/sops/propose" element={<RequireModule module={MODULES.OPERATION}><ErrorBoundary><SopProposePage /></ErrorBoundary></RequireModule>} />
          <Route path="/operations/sops/:templateId" element={<RequireGuides><GuidePageRoute /></RequireGuides>} />
          <Route path="/guide/:templateId" element={<GuideShareRedirect />} />
          <Route path="/operations/sops/:templateId/poster" element={<RequireGuides><ErrorBoundary><GuidePosterPage /></ErrorBoundary></RequireGuides>} />
          <Route path="/operations/sops/:templateId/propose" element={<RequireModule module={MODULES.OPERATION}><ErrorBoundary><SopProposePage /></ErrorBoundary></RequireModule>} />
          <Route path="/analysis/sales-marketing" element={<RequireModule module={MODULES.ANALYSIS}><ErrorBoundary><SalesMarketingPage /></ErrorBoundary></RequireModule>} />
          <Route path="/analysis/sales" element={<RequireModule module={MODULES.ANALYSIS}><ErrorBoundary><SalesAnalysisPage /></ErrorBoundary></RequireModule>} />
          <Route path="/analysis/revenue" element={<RequireModule module={MODULES.ANALYSIS}><ErrorBoundary><RevenueAnalysisPage /></ErrorBoundary></RequireModule>} />
          <Route path="/analysis/employee-cost" element={<RequireModule module={MODULES.ANALYSIS}><ErrorBoundary><EmployeeCostPage /></ErrorBoundary></RequireModule>} />
          <Route path="/analysis/operating-cost" element={<RequireModule module={MODULES.ANALYSIS}><ErrorBoundary><OperatingCostAnalysisPage /></ErrorBoundary></RequireModule>} />
          <Route path="/analysis/finance" element={<RequireModule module={MODULES.ANALYSIS}><ErrorBoundary><FinanceAnalysisPage /></ErrorBoundary></RequireModule>} />
          <Route path="/analysis/profit-sharing" element={<RequireModule module={MODULES.ANALYSIS}><ErrorBoundary><ProfitSharingPage /></ErrorBoundary></RequireModule>} />
          <Route path="/analysis/annual-bonus" element={<RequireModule module={MODULES.ANALYSIS}><ErrorBoundary><AnnualBonusPage /></ErrorBoundary></RequireModule>} />
        </Route>
        <Route path="/enquiry" element={<LandingPage />} />
        <Route path="/enquiry/form" element={<EnquiryFormPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
    </DeleteDialogProvider>
    </ToastProvider>
  );
}
