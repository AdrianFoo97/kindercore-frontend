export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  teacherId?: string | null;
}

export type LeadStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'APPOINTMENT_BOOKED'
  | 'FOLLOW_UP'
  | 'ENROLLED'
  | 'LOST'
  | 'REJECTED';

export interface Lead {
  id: string;
  submittedAt: string;
  childName: string;
  parentPhone: string;
  childDob: string;
  enrolmentYear: number;
  status: LeadStatus;
  notes: string | null;
  appointmentStart: string | null;
  appointmentEnd: string | null;
  googleEventId: string | null;
  googleEventLink: string | null;
  appointmentCreatedByUserId: string | null;
  appointmentIsPlaceholder: boolean;
  attended: boolean;
  visitOutcome: 'ATTENDED' | 'NO_SHOW' | null;
  lostReason: string | null;
  statusChangedAt: string | null;
  relationship: string | null;
  programme: string | null;
  preferredAppointmentTime: string | null;
  addressLocation: string | null;
  needsTransport: boolean | null;
  howDidYouKnow: string | null;
  ctaSource: string | null;
  utmSource: string | null;
  leadTemperature: 'COOL' | 'WARM' | 'HOT' | null;
  /** Where the parent first heard about the school — distinct from
   *  `submissionChannel` (how they submitted the form). Existing
   *  `howDidYouKnow` is kept as a fallback for legacy rows; new
   *  rows should populate this enum-style field. Optional during the
   *  rollout so backend can ship the column independently. */
  discoverySource?: 'facebook' | 'xhs' | 'tiktok' | 'referral' | 'word_of_mouth' | 'walk_in' | 'pass_by' | 'google' | 'instagram' | 'sibling' | 'billboard' | 'unknown' | null;
  /** How the enquiry actually reached us. A parent who heard of us
   *  on Facebook may still submit through a WhatsApp link — these are
   *  two different concepts. Optional until the backend ships it. */
  submissionChannel?: 'whatsapp_link' | 'website_form' | 'facebook_form' | 'qr_code' | 'manual_entry' | 'unknown' | null;
  deletedAt: string | null;
  /** The marketing campaign promo code the enquirer entered, if any. */
  promoCode: string | null;
  labels: { id: string; name: string; color: string }[];
}

export interface LeadsResponse {
  items: Lead[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CompanyBranch {
  /** Lasting id — classes and subjects point at it, so renaming a branch keeps them. Given by the server on save. */
  id?: string;
  name: string;
  address: string;
  /** Google Maps link for the address — made automatically from it (utils/mapsLink). */
  mapsUrl?: string;
  /** Opening days (0 = Monday) and hours (minutes) — set on the branch (Settings → Company → Branches). Not set = no branch limit. */
  openDays?: number[] | null;
  openMinute?: number | null;
  closeMinute?: number | null;
}

/**
 * One of the company's core values; `id` never changes, so earning rules stay linked through a rename. `icon` is a key of
 * `constants/coreValueIcons.ts` as stored: missing on a value saved before icons, and possibly one since taken out of the
 * set; both show the heart (`iconFor`).
 */
/** A core value (ADR 0044, 0056); `nameZh` its Chinese name, shown under the English (ADR 0070) — none is null or missing. */
export interface CoreValue { id: string; name: string; icon?: string; nameZh?: string | null }

/** A value as a screen draws it: its name and icon key (the server looks the icon up by id, ADR 0056). */
export interface ShownCoreValue { name: string; icon?: string | null }

export interface Settings {
  whatsapp_template: string;
  whatsapp_template_zh: string;
  whatsapp_followup_template: string;
  whatsapp_followup_template_zh: string;
  appointment_duration_minutes: number;
  appointment_lead_time_hours: number;
  kinder_address: string;
  lost_reasons: string[];
  /** Student onboarding checklist — plain text, or { task, linkLabel?, linkUrl? } (see pages/checklistItems.ts). */
  onboarding_tasks: unknown[];
  /** `{ text, zh }`, or a plain string as saved before ADR 0070: read it through `visionOf`. */
  company_vision: unknown;
  /** `{ text, zh, title, icon }[]`, or plain strings as saved before ADR 0070: read it through `missionsOf`. */
  company_missions: unknown;
  company_core_values: CoreValue[];
  company_branches: CompanyBranch[];
  [key: string]: unknown;
}

export type Programme = 'Half Day' | 'Full Day' | 'Half Day + Enrichment';

export interface Package {
  id: string;
  year: number;
  programme: Programme;
  age: number;
  name: string;
  price: number | null;
  updatedAt: string;
  /** Number of students currently assigned to this package — populated by /api/packages */
  studentCount?: number;
}

export interface OnboardingTask {
  task: string;
  done: boolean;
  /** More detail about the step — shown on hover (tap on phones). */
  description?: string;
  /** Set when the checklist item has a button with a link (Settings → … onboarding). */
  linkLabel?: string;
  linkUrl?: string;
}

/**
 * One package-enrollment period for a student. A student can have many of
 * these — they form a non-overlapping timeline. The row with `endDate=null`
 * is the current enrollment. Past rows are immutable history; revenue for
 * past months reads from whichever row covered the month-end cutoff.
 */
export interface Enrollment {
  id: string;
  studentId: string;
  packageId: string;
  package?: {
    id: string;
    name: string;
    programme: string;
    age: number;
    year: number;
    price: number | null;
  };
  monthlyFee: number;
  feeOverridden: boolean;
  /** Inclusive start date (ISO). */
  startDate: string;
  /** Exclusive end date (ISO). null = currently active. */
  endDate: string | null;
  reason: string | null;
  createdAt: string;
}

export interface Student {
  id: string;
  leadId: string;
  enrolmentYear: number;
  enrolmentMonth: number;
  packageId: string;
  enrolledAt: string;
  startDate: string | null;
  notes: string | null;
  monthlyFee: number | null;
  feeOverridden: boolean;
  ageOffset: number;
  onboardingProgress: OnboardingTask[] | null;
  onboardingCompleted: boolean;
  withdrawnAt: string | null;
  withdrawReason: string | null;
  /** RFID card identifier — taps on a physical reader create an
   *  attendance row by looking up the student via this field. */
  rfid: string | null;
  status: 'enrolled' | 'active' | 'graduated' | 'withdrawn';
  createdAt: string;
  siblings: { id: string; childName: string }[];
  lead: { childName: string; childDob: string; parentPhone: string; submittedAt: string };
  package: { name: string; programme: string; age: number; year: number };
}

export interface StudentsResponse {
  items: Student[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: { enrolled: number; active: number; graduated: number; withdrawn: number };
  onboardingCounts: { total: number; notStarted: number; inProgress: number; readyToComplete: number };
  monthlyBreakdown: { months: { month: string; count: number }[]; overdue: number; startingSoon: number; noDate: number };
  availableYears: number[];
}

// ── Employee Salary ──────────────────────────────────────────────────────────

export interface Department {
  departmentId: string;
  name: string;
  sortOrder: number;
  /** Whether positions in this department can be part of a career
   *  progression ladder at all. */
  hasCareerPath: boolean;
  /** Organisational structure: its head position — the one that reports outside the department. */
  headPositionId?: string | null;
  /** A management department: other departments' heads report into it. */
  isManagement?: boolean;
}

export interface Position {
  positionId: string;
  /** References Department.departmentId. Null on rows created before
   *  departments existed (backfilled to 'ACADEMIC' by the migration). */
  departmentId: string | null;
  name: string;
  titleWeight: number;
  /** Basic salary — no allowances. Only sent to whoever may read pay (admins, Finance, Analysis, HR with “See pay &
   *  salaries”); missing for everyone else. */
  basicSalary?: number;
  /** Total pay range: basic plus every allowance and incentive (null = not set). Missing without pay access, as above. */
  payRangeMin?: number | null;
  payRangeMax?: number | null;
  maxLevel: number;
  sortOrder: number;
  inCareerProgression: boolean;
  badgeUrl: string | null;
  /** Hex color (e.g. "#C0C0C0" silver, "#FFD700" gold) used when an
   *  achievement is fully earned at this position. Each tier feels
   *  distinct (silver → gold → blue → ...). */
  starColor: string | null;
  /** Short headline summarising what this rank is mainly responsible
   *  for (e.g. "Overall School Management"). Rendered bold above the
   *  description on the teacher career page. */
  roleFocus: string | null;
  /** Free-form description of the rank — shown on the position edit
   *  page and (later) on the teacher-facing career journey. */
  description: string | null;
  /** References AuthRole.id — what a teacher holding this position can
   *  access. Null falls back to no access (fail closed). Missing without pay access (as basicSalary). */
  authRoleId?: string | null;
  /** Organisational structure: the position this one reports to (null = top of its line). */
  reportsToPositionId?: string | null;
}

// ── Recruitment / Candidates ─────────────────────────────────────────────────

export type CandidateStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'INTERVIEWING'
  | 'PENDING_DECISION'
  | 'OFFER_SENT'
  | 'HIRED'
  | 'REJECTED'
  | 'TALENT_BANK';

/** Self-reported one-way commute time buckets (see schema). */
export type CommuteTime =
  | 'UNDER_15'
  | 'MIN_15_30'
  | 'MIN_30_45'
  | 'MIN_45_60'
  | 'OVER_60'
  | 'WILL_MOVE';

export interface Candidate {
  id: string;
  submittedAt: string;
  fullName: string;
  phone: string;
  dob: string | null;
  addressLocation: string | null;
  commuteTime: CommuteTime | null;
  /** Role name string from the admin-curated `recruitment_positions`
   *  setting. Not a FK to Position. */
  desiredPosition: string | null;
  expectedSalary: number | null;
  /** Upper bound when the applicant gave a range (e.g. RM 2,500 – 2,800). */
  expectedSalaryMax: number | null;
  availableFrom: string | null;
  /** Preferred-start bucket label from `recruitment_preferred_start_dates`. */
  preferredStartDate: string | null;
  /** Experience bucket label from `recruitment_experience_ranges`. */
  experienceRange: string | null;
  /** Qualification bucket label. */
  qualification: string | null;
  /** Free-text — only meaningful when `qualification === 'Others'`. */
  qualificationOther: string | null;
  /** Justification for the expected-salary number. Required when
   *  `expectedSalary` is set. */
  salaryJustification: string | null;
  /** Screening question — required on the form. */
  careerGoals: string | null;
  /** Screening question — required on the form. */
  whyKindergartenTeacher: string | null;
  /** Whether a resume is on file. Path itself is never sent to the
   *  client — admin downloads via GET /api/candidates/:id/resume. */
  resumePath: string | null;
  resumeOriginalName: string | null;
  howDidYouKnow: string | null;
  status: CandidateStatus;
  /** Admin's "worth interviewing" star, decoupled from status. */
  isShortlisted: boolean;
  statusChangedAt: string | null;
  interviewStart: string | null;
  interviewEnd: string | null;
  interviewLocation: string | null;
  interviewNotes: string | null;
  /** Google Calendar bookkeeping — set when scheduled, cleared on unschedule. */
  interviewEventId: string | null;
  interviewEventLink: string | null;
  /** Which Google calendar the event lives on. Null → tenant default. */
  interviewCalendarId: string | null;
  rejectionReason: string | null;
  hiredAt: string | null;
  /** Candidate's own submission ("Anything else you'd like us to know?"). */
  notes: string | null;
  /** Private admin scribble edited from the row's kebab menu. */
  adminNotes: string | null;
  /** Channel this application came in through. Null on legacy rows;
   *  rendered as apply_form for display purposes. */
  submissionSource: 'apply_form' | 'google_form' | null;
  /** Marketing attribution — utm_source URL param at apply-form load.
   *  Distinct from howDidYouKnow (self-report); this is the source of
   *  truth for which link the applicant clicked. */
  utmSource: string | null;
  /** External resume URL — populated by the Google Form / Apps Script
   *  bridge (Drive-hosted). When set, the admin "Open Resume" button
   *  opens this in a new tab instead of hitting the internal
   *  auth-gated resume endpoint. */
  resumeUrl: string | null;
  deletedAt: string | null;
}

export interface CandidatesResponse {
  items: Candidate[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LevelIncentive {
  id: string;
  positionId: string;
  level: number;
  amount: number;
}

export interface AllowanceType {
  id: string;
  name: string;
  isDefault: boolean;
  sortOrder: number;
  /** FontAwesome icon name (without `fa` prefix), e.g. "gauge-high" */
  icon: string;
  /** True = always paid (Guaranteed badge). False = conditional/confirmed-when-met. */
  isGuaranteed: boolean;
  /** Parent allowance type's id — null for top-level types. */
  parentId: string | null;
}

export interface TeacherAllowance {
  id: string;
  teacherId: string;
  allowanceTypeId: string;
  amount: number;
}

export interface CareerRecord {
  id: string;
  teacherId: string;
  positionId: string;
  level: number;
  effectiveDate: string;
  notes: string | null;
  createdAt: string;
}

// ── Operations Planner ───────────────────────────────────────────────────────

export interface Teacher {
  id: string;
  name: string;
  /** A planner-only stand-in (not hired yet) — see PlaceholderTeacher. */
  isPlaceholder?: boolean;
  color: string;
  isActive: boolean;
  /** Who they report to (another staff member) — HR / admin views only. */
  reportsToTeacherId?: string | null;
  /** What they may teach — planners and admins only; left out for anyone else (FB-123; ADR 0051). */
  allowedSubjectIds?: string[] | null;
  allowedClassroomIds?: string[] | null;
  /** Branches they work at — the Planner offers them only there. */
  branchIds?: string[] | null;
  workStartMinute: number | null;
  workEndMinute: number | null;
  workDays: number[] | null;
  /** Their own lunch break (minutes) — HR's, on the staff record; null = the school's default (Settings → Lunch break). */
  lunchBreakMinutes?: number | null;
  /** How a planner splits their lunch: 1, 2 or 3 equal parts (FB-126; ADR 0053). Planners only. */
  lunchParts?: number | null;
  /** How their lunch is planned — planners only (ADR 0053; BR-PLAN-103). */
  lunchPlan?: TeacherLunchPlan;
  positionId: string | null;
  level: number | null;
  isFixedSalary: boolean;
  fixedSalaryAmount: number | null;
  salaryType: string | null;
  hourlyRate: number | null;
  excludeFromProfitShare: boolean;
  excludeFromStaffCost: boolean;
  /** On the Leaderboard (ADR 0042) — whole-school HR's tick. On the full staff row only. */
  onLeaderboard?: boolean;
  /** Why the reader may not change that tick (their own record, or not whole-school HR), or null — the server's answer. */
  onLeaderboardRefusal?: 'own' | 'notWholeSchool' | null;
  /** The reader may change this person's staff record, working hours included (Planner: "Set working hours", BR-PLAN-98). */
  canEditRecord?: boolean;
  /** HR readers only: this person is outside the reader's team (name and colour only; nothing of theirs may be changed). */
  outsideTeam?: boolean;
  overrideProfitShareWeight: boolean;
  customProfitShareWeight: number | null;
  hasEpf: boolean;
  hasSocso: boolean;
  hasEis: boolean;
  phone: string | null;
  dob: string | null;
  employmentType: string | null;
  resignedAt: string | null;
  /** The day probation ended and they were confirmed (staff-records.md BR-STAFF-19), or null. */
  confirmedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Classroom {
  id: string;
  name: string;
  capacity: number | null;
  startMinute: number | null;
  endMinute: number | null;
  daysOfWeek: number[] | null;
  /** The branch it's at (Settings → Company → Branches). */
  branchId?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlannerSubject {
  id: string;
  name: string;
  color: string;
  lessonsPerWeek: number | null;
  defaultDuration: number | null;
  classLessons: Record<string, number> | null;
  /** Most lessons of it a class has in one day; null = 1 (no repeats in a day). */
  maxPerDay?: number | null;
  /** Preferred days per class (class id → 0 = Monday … 4 = Friday): Auto-plan tries them first; never a rule (FB-121). */
  classPreferredDays?: Record<string, number[]> | null;
  /** Its allowed time (FB-135, ADR 0058): one window for every class and day, minutes from midnight; both null = any time. A hard rule. */
  allowedStartMinute?: number | null;
  allowedEndMinute?: number | null;
  /** The branch it's taught at. */
  branchId?: string | null;
  createdAt: string;
}

/** A task category — the school's own list (Settings → Task categories; FB-16). */
export interface TaskCategory {
  id: string;
  name: string;
  color: string;
  /** Whether a NEW task in it starts as counting as working time (off for e.g. Break) — only a starting value. */
  newTasksUseWorkTime: boolean;
  sortOrder: number;
  /** How many tasks use it. */
  taskCount: number;
}

/** A teacher's lunch as the Planner plans it (FB-126): the length used, the parts, and whether a saved split no longer fits. */
export interface TeacherLunchPlan {
  /** Their own length, else the school's default (minutes). */
  minutes: number;
  /** The length is the school's default (they have none of their own). */
  usesDefault: boolean;
  /** Parts planned each working day (0 = no lunch break). */
  parts: number;
  partMinutes: number;
  /** The saved split no longer fits HR's length, so it's planned as one break (the saved choice is kept). */
  fellBack: boolean;
}

export interface PlannerTask {
  id: string;
  name: string;
  /** Its category (TaskCategory.id). */
  categoryId: string;
  /** Its category's colour — sent by the server, read-only (a task has no colour of its own). */
  color: string;
  defaultDuration: number;
  /** Times a week — per teacher when requiredForAll, else for the branch; null = no set number. */
  timesPerWeek?: number | null;
  /** Days it may be on (0 = Monday); null = any. */
  daysOfWeek?: number[] | null;
  requiredForAll?: boolean;
  /** False for e.g. a lunch break — doesn’t use up working time. */
  usesWorkTime?: boolean;
  /** Auto-plan plans it; false = by hand only. */
  autoPlanned?: boolean;
  /** Times on each of its days (per teacher when requiredForAll); null = no set number. */
  timesPerDay?: number | null;
  /** Its timetable icon (key from pages/planner/taskIcons.ts); null = the default. */
  icon?: string | null;
  /** When in the day it may be done (minutes); null = any time. */
  timeWindows?: { start: number; end: number }[] | null;
  /** At most this many doing it at the same time; null = no limit. */
  maxAtOnce?: number | null;
  /** The one task each teacher's lunch is planned as, in their own parts (FB-126; ADR 0053). */
  isLunch?: boolean;
  createdAt: string;
}

export interface ScheduleBlock {
  id: string;
  weekDate: string;
  dayOfWeek: number;
  startMinute: number;
  durationMinutes: number;
  teacherId: string | null;
  subjectId: string | null;
  taskId: string | null;
  classroomId: string | null;
  assignedTeacherIds: string[] | null;
  notes: string | null;
  /** Locked: Auto-plan keeps it as it is and plans around it. */
  isLocked?: boolean;
  /** The branch it's planned for. */
  branchId?: string | null;
  teacher: { id: string; name: string; color: string } | null;
  subject: { id: string; name: string; color: string } | null;
  /** usesWorkTime false = e.g. a lunch break: doesn’t use up the teacher’s hours. */
  /** color = its category's (from the server). */
  task: { id: string; name: string; color: string; usesWorkTime?: boolean; icon?: string | null } | null;
  classroom: { id: string; name: string } | null;
  conflicts?: Array<{ type: string; description: string }>;
}
