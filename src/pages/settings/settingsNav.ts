import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faAward, faArrowTrendUp,
  faThumbtack, faBarsProgress, faBookOpen, faBoxesStacked, faBuilding, faChalkboard, faBook, faBullseye, faChalkboardUser, faGift, faTags, faCalendarDays, faClipboardCheck, faClockRotateLeft, faCoins,
  faFileImport, faBullhorn, faGears, faRobot, faGraduationCap, faIdBadge, faLayerGroup, faUserTie, faListCheck, faMessage, faMoneyBillTrendUp, faNotesMedical, faPlug, faReceipt, faSeedling, faTrash,
  faStarHalfStroke, faRankingStar, faTableCells, faSitemap, faUserCheck, faUserPlus, faUserShield, faUsers, faMugHot } from '@fortawesome/free-solid-svg-icons';

// Settings navigation — the ONE list behind the Settings home page, the
// sidebar on every settings page and settings search. Grouped by what the
// person is doing, not by how the app is built. To add a settings page, add
// it here (and its route in App.tsx); everything else picks it up.
//
// Everyone can open Settings but sees only the pages their access roles
// cover (SETTINGS_ACCESS below; a page not listed there is Admin-only). The
// server checks the same areas when anything is saved (backend
// constants/settingKeyAccess.ts and each settings endpoint's gate).

export interface SettingsItem {
  key: string;
  label: string;
  /** Where the item opens. */
  to: string;
  /** One line under the label: what you set here. */
  description: string;
  icon: IconDefinition;
  /** Other routes that belong to this item (sub-pages, tabs with their own URL). */
  alsoAt?: string[];
  /** Extra words people might search for. */
  keywords?: string[];
  /** Only on the test server (backed by test-only endpoints). */
  testServerOnly?: boolean;
  /** Destructive — shown in red. */
  danger?: boolean;
}

export interface SettingsGroup {
  key: string;
  label: string;
  items: SettingsItem[];
  /** A heading the group sits under with its neighbours — e.g. the HR modules under "HRMS". */
  section?: string;
}

/** The HR modules' groups sit together under this heading (same name as the HRMS menu). */
export const HRMS = 'HRMS';

/** Groups in order, with neighbours that share a section kept together under it (no section = on their own). */
export function groupSections(groups: SettingsGroup[]): { section: string | null; groups: SettingsGroup[] }[] {
  const out: { section: string | null; groups: SettingsGroup[] }[] = [];
  for (const g of groups) {
    const section = g.section ?? null;
    const last = out[out.length - 1];
    if (last && last.section === section) last.groups.push(g);
    else out.push({ section, groups: [g] });
  }
  return out;
}

export const SETTINGS_HOME = '/settings';

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    key: 'organisation', label: 'Organisation', items: [
      { key: 'company', label: 'Company', to: '/settings/company', icon: faBuilding,
        description: 'Vision, mission, core values, branches and their opening hours.', keywords: ['school', 'branch', 'values', 'opening hours', 'operating hours', 'branch hours', 'open days'] },
      { key: 'integrations', label: 'Integrations', to: '/settings/calendar', icon: faPlug,
        description: 'Connect Google Calendar.', keywords: ['google', 'calendar'] },
      // Next to Integrations: AI is a connection to outside services too, plus what each AI feature does.
      { key: 'ai', label: 'AI', to: '/settings/ai', icon: faRobot,
        description: 'AI providers and keys, and each feature that uses AI.',
        keywords: ['ai', 'anthropic', 'claude', 'openai', 'gpt', 'api key', 'model', 'p&l reading', 'integration'] },
      { key: 'data', label: 'Data import', to: '/settings/data', icon: faFileImport,
        description: 'Import leads, students and candidates from a spreadsheet.', keywords: ['import', 'excel', 'csv', 'upload'] },
      { key: 'messages', label: 'Message templates', to: '/settings/whatsapp-templates', icon: faMessage,
        description: 'Message templates by group — Common for everyone, Marketing and HR for those modules.', keywords: ['whatsapp', 'template', 'message'] },
    ],
  },
  // HR settings follow the classic HR modules, in their usual order — the same sections as the HRMS menu:
  // HR Planning → Compensation & Benefits → Recruitment & Hiring → Training & Development → Performance Management →
  // Employee Relations.
  {
    // HR Planning: how the organisation is shaped — departments, positions and who reports to whom.
    key: 'hr-planning', label: 'HR Planning', section: HRMS, items: [
      { key: 'departments', label: 'Departments', to: '/settings/departments', icon: faLayerGroup,
        description: 'The departments positions belong to, each with its head.', keywords: ['hr', 'department', 'team', 'management', 'head', 'organisation', 'organization'] },
      { key: 'positions', label: 'Positions', to: '/settings/positions', icon: faUserTie, alsoAt: ['/settings/employee-salary/positions'],
        description: 'Job titles, their department and who each reports to.', keywords: ['hr', 'position', 'job', 'title', 'rank', 'reports to', 'access role', 'career'] },
      { key: 'org-chart', label: 'Org chart', to: '/settings/org-chart', icon: faSitemap, alsoAt: ['/settings/org-structure'],
        description: 'Who reports to whom, with the people in each position.', keywords: ['hr', 'org chart', 'organisation', 'organization', 'hierarchy', 'reports to', 'structure', 'people'] },
      // The school's default lunch length — HR's, as each person's own is (FB-126; ADR 0053). Was Operations → Working day.
      { key: 'lunch-break', label: 'Lunch break', to: '/settings/lunch-break', icon: faMugHot, alsoAt: ['/settings/working-day'],
        description: 'Minutes a day, unless a staff record sets its own.', keywords: ['hr', 'lunch', 'break', 'working day', 'working hours', 'planner', 'timetable'] },
    ],
  },
  {
    key: 'compensation', label: 'Compensation & Benefits', section: HRMS, items: [
      { key: 'payroll', label: 'Payroll', to: '/settings/hr', icon: faCoins, alsoAt: ['/settings/employee-salary'],
        description: 'Salary bands by position, and allowances.', keywords: ['hr', 'salary', 'allowance', 'position', 'pay', 'people'] },
      { key: 'medical-claims', label: 'Medical claims', to: '/settings/medical-claims', icon: faNotesMedical,
        description: 'Limit per person, by month, quarter or year.', keywords: ['hr', 'medical', 'claim', 'clinic', 'limit', 'benefits', 'panel clinic'] },
      { key: 'training-qualification', label: 'Training & qualification', to: '/settings/training-qualification', icon: faBookOpen,
        description: 'Required training for the semester allowance, and qualification tiers.', keywords: ['hr', 'training', 'course', 'courses', 'mandatory', 'optional', 'semester', 'allowance', 'qualification', 'diploma', 'degree', 'cgpa', 'incentive', 'tier'] },
      { key: 'grow-my-pay', label: 'Grow my pay', to: '/settings/grow-my-pay', icon: faArrowTrendUp,
        description: 'The ways to earn more that staff see, and their words.', keywords: ['grow', 'earn more', 'promotion', 'level', 'training allowance', 'drive bonus', 'commission', 'enrolment', 'qualification', 'show', 'hide'] },
      // The old Points & rewards page's address opens Earning rules; its reward forms go on to Rewards (PointsRewardsRedirect).
      { key: 'earning-rules', label: 'Earning rules', to: '/settings/earning-rules', icon: faAward, alsoAt: ['/settings/points-rewards'],
        description: 'What staff earn points for, and how many.', keywords: ['hr', 'points', 'rules', 'earn', 'grant'] },
      { key: 'rewards', label: 'Rewards', to: '/settings/rewards', icon: faGift,
        description: 'What staff can redeem, its cost and RM value.', keywords: ['hr', 'points', 'rewards', 'redeem', 'catalog', 'catalogue', 'voucher', 'benefits'] },
    ],
  },
  {
    key: 'recruitment', label: 'Recruitment & Hiring', section: HRMS, items: [
      { key: 'recruitment', label: 'Recruitment', to: '/settings/recruitment', icon: faUserPlus,
        description: 'Job application form and hiring pipeline.', keywords: ['hr', 'hiring', 'candidates', 'interview', 'apply', 'people'] },
      { key: 'staff-onboarding', label: 'Staff onboarding', to: '/settings/staff-onboarding', icon: faUserCheck,
        description: 'Checklists every new staff member gets — items can have a link button.', keywords: ['hr', 'new staff', 'joiner', 'checklist', 'checklists', 'people', 'link', 'button'] },
    ],
  },
  {
    key: 'training', label: 'Training & Development', section: HRMS, items: [
      { key: 'career-missions', label: 'Career missions', to: '/settings/career-missions', icon: faBullseye,
        description: 'Missions staff complete to grow towards their next role.', keywords: ['hr', 'career', 'missions', 'promotion', 'quests', 'people'] },
      { key: 'mission-categories', label: 'Mission categories', to: '/settings/mission-categories', icon: faTags,
        description: 'The categories career missions are grouped into.', keywords: ['hr', 'career', 'missions', 'category'] },
    ],
  },
  {
    // Performance management: everything that builds an appraisal — the forms, and the scoring forms and
    // rating scales they use. (HRMS → Performance Management is where appraisals are then run.)
    key: 'performance', label: 'Performance Management', section: HRMS, items: [
      { key: 'appraisal-forms', label: 'Appraisal forms', to: '/settings/appraisal-forms', icon: faClipboardCheck,
        description: 'What staff are appraised on, and who assesses and signs off.', keywords: ['appraisals', 'kpi', 'core values', 'review', 'people'] },
      { key: 'scoring-forms', label: 'Scoring forms', to: '/settings/scoring-forms', icon: faListCheck,
        description: 'Reusable sections and criteria a criterion can be scored from.', keywords: ['appraisals', 'points', 'template', 'checklist', 'criteria'] },
      { key: 'rating-scales', label: 'Rating scales', to: '/settings/rating-scales', icon: faStarHalfStroke,
        description: 'Named rating levels that appraisal criteria pick from.', keywords: ['appraisals', 'rating', 'scale', 'levels', 'rubric'] },
      { key: 'score-bands', label: 'Score bands', to: '/settings/score-bands', icon: faRankingStar,
        description: 'What appraisal scores are called and their colours — and the marks for High Performer and Performer.', keywords: ['appraisals', 'score', 'band', 'grade', 'outstanding', 'satisfactory', 'threshold', 'high performer', 'performer', 'tier', 'benefits', 'compensation'] },
      { key: 'talent-matrix', label: 'Talent matrix', to: '/settings/talent-matrix', icon: faTableCells,
        description: 'Which appraisal sections count as Performance and Values, the cut-offs and the nine box names.', keywords: ['appraisals', 'talent', 'matrix', 'nine box', '9 box', 'performance', 'values', 'cut-off'] },
      { key: 'practice-observations', label: 'Practice observations', to: '/settings/practice-observations', icon: faChalkboardUser,
        description: 'How observation steps are marked — pass / fail or levels — and what passes.', keywords: ['sop', 'observation', 'training', 'certify', 'pass', 'fail', 'level', 'rating', 'marking'] },
    ],
  },
  {
    // Employee relations: telling staff what's new (HRMS → Staff notices). For whoever may post notices.
    key: 'employee-relations', label: 'Employee Relations', section: HRMS, items: [
      { key: 'staff-notices', label: 'Staff notices', to: '/settings/staff-notices', icon: faThumbtack,
        description: 'How long a new notice shows before it moves to Past notices.', keywords: ['notice', 'noticeboard', 'announcement', 'board', 'show until', 'days'] },
      { key: 'notice-categories', label: 'Notice categories', to: '/settings/notice-categories', icon: faTags,
        description: 'The kinds of notice, with their icon and colour.', keywords: ['category', 'categories', 'icon', 'colour', 'notice'] },
    ],
  },
  {
    // Marketing — what the Marketing Manager looks after: the leads pipeline and what we sell.
    key: 'marketing', label: 'Marketing', items: [
      { key: 'crm', label: 'CRM', to: '/settings/leads', icon: faUsers,
        description: 'Lead statuses and lost reasons.', keywords: ['leads', 'enquiry', 'status', 'marketing', 'sales'] },
      { key: 'packages', label: 'Packages & pricing', to: '/settings/packages', icon: faBoxesStacked,
        alsoAt: ['/settings/packages/programmes', '/settings/packages/age-groups'],
        description: 'Programmes, age groups and fees.', keywords: ['fees', 'price', 'programme', 'age group', 'sales', 'marketing'] },
    ],
  },
  {
    key: 'students', label: 'Students', items: [
      { key: 'students', label: 'Student onboarding', to: '/settings/onboarding', icon: faGraduationCap,
        description: 'Checklist for new students — items can have a link button.', keywords: ['enrolment', 'checklist', 'checklists', 'onboarding', 'students', 'link', 'button'] },
      { key: 'attendance-reader', label: 'Attendance reader', to: '/settings/attendance-reader', icon: faIdBadge,
        description: 'Key for the RFID card reader at the door.', keywords: ['rfid', 'card', 'attendance', 'scanner'] },
      { key: 'school-news', label: 'School news', to: '/settings/school-news', icon: faBullhorn,
        description: 'Share each new enrolment on every staff member’s Home.', keywords: ['news', 'enrolment', 'celebrate', 'announcement', 'home', 'new student'] },
    ],
  },
  {
    key: 'money', label: 'Money', items: [
      { key: 'finance', label: 'Finance', to: '/settings/finance', icon: faMoneyBillTrendUp,
        description: 'Expense target, profit-share and annual-bonus percentages.', keywords: ['profit share', 'bonus', 'expense ratio', 'target'] },
      { key: 'operating-cost', label: 'Operating cost', to: '/settings/operating-cost', icon: faReceipt,
        // Tabs: Main categories · Categories · Import rules (P&L import).
        alsoAt: ['/settings/operating-cost-categories', '/settings/operating-cost-main-categories'],
        description: 'Cost categories and P&L import rules.',
        keywords: ['expenses', 'cost', 'category', 'p&l', 'profit and loss', 'import', 'rules'] },
    ],
  },
  {
    key: 'operations', label: 'Operations', items: [
      { key: 'classes', label: 'Classes', to: '/settings/timetable/classes', icon: faChalkboard,
        description: 'Classes, their hours and capacity.', keywords: ['timetable', 'planner', 'classroom', 'capacity'] },
      { key: 'subjects', label: 'Subjects', to: '/settings/timetable/subjects', icon: faBookOpen,
        description: 'Subjects taught, for the timetable.', keywords: ['timetable', 'planner', 'lessons'] },
      // Tasks themselves are set up in the Planner (Details → Tasks…); here: their categories (FB-16).
      { key: 'task-categories', label: 'Task categories', to: '/settings/task-categories', icon: faTags,
        alsoAt: ['/settings/timetable/tasks'],
        description: 'Categories and colours for timetable tasks.', keywords: ['tasks', 'timetable', 'planner', 'duties', 'break', 'category', 'colour', 'working time'] },
      { key: 'how-to-guides', label: 'How-to guides', to: '/settings/how-to-guides', icon: faBook,
        alsoAt: ['/settings/sop-categories', '/settings/sop-sections'],
        description: 'Categories and sections for organising guides.', keywords: ['sop', 'guides', 'categories', 'sections'] },
      // School events' preparation stages and who may move them (BR-EV-39, 41) — planners only.
      { key: 'event-stages', label: 'Event stages', to: '/settings/event-stages', icon: faBarsProgress,
        description: 'Preparation stages for school events, and who may move them.', keywords: ['school events', 'stage', 'planning', 'progress', 'person in charge'] },
    ],
  },
  {
    key: 'team-access', label: 'Team & access', items: [
      { key: 'users', label: 'Team members', to: '/settings/users', icon: faUsers,
        description: 'Invite people and link accounts to staff.', keywords: ['users', 'invite', 'accounts', 'login'] },
      { key: 'roles', label: 'Access roles', to: '/settings/auth-roles', icon: faUserShield,
        description: 'Built-in and your own roles — which modules and functions each can open.', keywords: ['permissions', 'modules', 'roles', 'functions', 'views'] },
      { key: 'access-log', label: 'Access log', to: '/admin/access-log', icon: faClockRotateLeft,
        description: 'Who opened pay, finance, appraisal and applicant records.', keywords: ['audit', 'security', 'history'] },
      { key: 'year-rollover', label: 'Year rollover', to: '/admin/year-rollover', icon: faCalendarDays,
        description: 'Start a new school year.', keywords: ['new year', 'promote'] },
    ],
  },
  {
    key: 'test-tools', label: 'Test tools', items: [
      { key: 'reset-candidates', label: 'Reset all candidates', to: '/settings/test/reset-candidates', icon: faTrash,
        description: 'Delete every candidate on this test server.', testServerOnly: true, danger: true },
      { key: 'seed-points', label: 'Seed dummy points', to: '/settings/test/seed-points', icon: faSeedling,
        description: 'Fill the points screens with dummy points.', keywords: ['leaderboard', 'rewards', 'redemptions', 'seed'], testServerOnly: true },
    ],
  },
];

/** One kind of access: a module, plus a function inside it when needed. */
export interface AccessNeed { module: string; fn?: string }
/** Who a settings page is for besides Admins: anyone meeting one of the needs. */
export type SettingsAccess = AccessNeed[];

const HR_ALL: AccessNeed[] = [{ module: 'HR', fn: 'HR_SEE_ALL_STAFF' }];
const HR_PAY: AccessNeed[] = [{ module: 'HR', fn: 'HR_SEE_PAY' }];
const only = (module: string, fn?: string): AccessNeed[] => [{ module, fn }];

/** Settings pages open to more than Admins (by item key). Anything not here is Admin-only. */
export const SETTINGS_ACCESS: Record<string, SettingsAccess> = {
  // Parents' templates are Marketing's; applicants' are whole-school HR's (the server checks each one on save).
  messages: [...only('MARKETING'), ...HR_ALL],
  crm: only('MARKETING'), packages: only('MARKETING'),
  students: only('STUDENTS'), 'school-news': only('STUDENTS'),
  // HR set-up is for HR Manager and above. A Team Lead's work (their team's records,
  // missions and points) is in HRMS, so no HR page shows for them here.
  'org-chart': HR_ALL, 'earning-rules': HR_ALL, rewards: HR_ALL, 'career-missions': HR_ALL, 'mission-categories': HR_ALL,
  recruitment: HR_ALL, 'staff-onboarding': HR_ALL,
  'appraisal-forms': HR_ALL, 'scoring-forms': HR_ALL, 'rating-scales': HR_ALL, 'score-bands': HR_ALL, 'talent-matrix': HR_ALL, 'practice-observations': HR_ALL,
  positions: HR_PAY, payroll: HR_PAY, 'medical-claims': HR_PAY, 'training-qualification': HR_PAY, 'grow-my-pay': HR_PAY,
  // Finance targets drive the Profit Sharing / Annual Bonus reports (Analysis).
  finance: only('ANALYSIS'), 'operating-cost': only('FINANCE'),
  // Whoever may plan the timetable (BR-PLAN-48; ADR 0034).
  classes: only('OPERATION', 'OPERATION_TIMETABLE_PLAN'), subjects: only('OPERATION', 'OPERATION_TIMETABLE_PLAN'),
  'task-categories': only('OPERATION', 'OPERATION_TIMETABLE_PLAN'),
  // The default lunch length is whole-school HR's (FB-126; ADR 0053) — as the server's settingKeyAccess says.
  'lunch-break': HR_ALL,
  'how-to-guides': only('OPERATION', 'OPERATION_SOP_APPROVE'),
  // Planning school events includes keeping their stages (ADR 0026) — trackers read the names where they move a stage.
  'event-stages': only('OPERATION', 'OPERATION_EVENTS_MANAGE'),
  // Whoever may post staff notices (an HR function, ADR 0019) sets how long new ones show.
  'staff-notices': only('HR', 'HR_NOTICES_POST'),
  'notice-categories': only('HR', 'HR_NOTICES_POST'),
};

/** What the person viewing Settings may do (usePermissions). */
export interface SettingsViewer { isAdmin: boolean; hasAnyModule: boolean; hasModule: (m: string) => boolean; hasView: (v: string) => boolean }
const ADMIN_VIEWER: SettingsViewer = { isAdmin: true, hasAnyModule: true, hasModule: () => true, hasView: () => true };

/** Whether this person may open (and change) a settings page. */
export function canOpenSetting(item: SettingsItem, viewer: SettingsViewer): boolean {
  if (viewer.isAdmin) return true;
  const access = SETTINGS_ACCESS[item.key];
  if (!access) return false;
  return access.some(n => viewer.hasModule(n.module) && (!n.fn || viewer.hasView(n.fn)));
}

/** The groups this person should see — their pages only, test-only items only on the test server; empty groups dropped. */
export function visibleGroups(isTestServer: boolean, groups: SettingsGroup[] = SETTINGS_GROUPS, viewer: SettingsViewer = ADMIN_VIEWER): SettingsGroup[] {
  return groups
    .map(g => ({ ...g, items: g.items.filter(i => (!i.testServerOnly || isTestServer) && canOpenSetting(i, viewer)) }))
    .filter(g => g.items.length > 0);
}

const startsWithPath = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** The item a page belongs to (its own route, or one of its sub-pages), or null. Longest match wins. */
export function itemForPath(pathname: string, groups: SettingsGroup[] = SETTINGS_GROUPS): SettingsItem | null {
  let best: { item: SettingsItem; length: number } | null = null;
  for (const item of groups.flatMap(g => g.items)) {
    for (const base of [item.to, ...(item.alsoAt ?? [])]) {
      if (startsWithPath(pathname, base) && (!best || base.length > best.length)) best = { item, length: base.length };
    }
  }
  return best?.item ?? null;
}

/** Items whose label, description, group (or its section) or keywords contain every word typed (any order, any case). */
export function searchSettings(query: string, groups: SettingsGroup[] = SETTINGS_GROUPS): { group: SettingsGroup; item: SettingsItem }[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return groups.flatMap(group => group.items
    .filter(item => {
      const text = [item.label, item.description, group.label, group.section ?? '', ...(item.keywords ?? [])].join(' ').toLowerCase();
      return words.every(w => text.includes(w));
    })
    .map(item => ({ group, item })));
}

/** Does this page get the settings sidebar? Settings pages and the admin pages that moved into Settings. */
export function isSettingsArea(pathname: string): boolean {
  return pathname === SETTINGS_HOME || startsWithPath(pathname, '/settings') || itemForPath(pathname) !== null;
}
