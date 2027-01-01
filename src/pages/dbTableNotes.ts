// Plain-English notes for the Admin → Database Design page.
//
// The STRUCTURE on that page (tables, columns, links) is read live from the
// database, so it never needs updating by hand. These notes only add what
// the database can't say: which area a table belongs to and what it's for.
// A table missing from here still appears on the page — under "Other",
// flagged "No description yet" — so add a line when you add a table.

export type Domain =
  | 'Accounts & access'
  | 'Leads & marketing'
  | 'Students'
  | 'Staff & HR'
  | 'Recruitment'
  | 'Pay & allowances'
  | 'Career & appraisals'
  | 'Points & rewards'
  | 'How-to guides (SOPs)'
  | 'Finance'
  | 'Planner & timetable'
  | 'System'
  | 'Other';

export const DOMAIN_ORDER: Domain[] = [
  'Leads & marketing', 'Students', 'Staff & HR', 'Recruitment', 'Pay & allowances',
  'Career & appraisals', 'Points & rewards', 'How-to guides (SOPs)', 'Finance',
  'Planner & timetable', 'Accounts & access', 'System', 'Other',
];

export const TABLE_NOTES: Record<string, { domain: Domain; about: string }> = {
  // Accounts & access
  User: { domain: 'Accounts & access', about: 'A login account (email + hashed password, role). Can be linked to a Teacher and given an access role.' },
  AuthRole: { domain: 'Accounts & access', about: 'An access role — a named bundle of what a non-admin user may open (e.g. "Class Teacher").' },
  AuthRoleModule: { domain: 'Accounts & access', about: 'Which top-level modules (Marketing, HR, Finance…) each access role has switched on.' },
  AuthRoleView: { domain: 'Accounts & access', about: 'Which individual views/permissions each access role has been granted.' },
  Notification: { domain: 'Accounts & access', about: 'The bell — one row per person per event (new lead, new student, incident, item bought, your request approved…), with where it opens and when it was read.' },
  NotificationMute: { domain: 'Accounts & access', about: 'Which notifications each person has switched off in their notification settings.' },
  StoredImage: { domain: 'System', about: 'Images kept in the database so a deploy can’t lose them, by kind — profile photos, How-To Guide step photos, the vision banner photo (Settings → Company; its id is the company_vision_banner setting, ADR 0077) and position badges (shown at /uploads/badges/…).' },
  UserAuthRole: { domain: 'Accounts & access', about: 'The access roles each person holds — any number (e.g. Principal + HR Manager), on top of their position’s role.' },
  AuthView: { domain: 'Accounts & access', about: 'The catalog of grantable views — the permission keys checked in code.' },
  AuthViewModule: { domain: 'Accounts & access', about: 'Which module(s) each view belongs to, so it is offered under the right module.' },
  GoogleConnection: { domain: 'Accounts & access', about: 'A connected Google account (tokens) used to create calendar events for visits and interviews.' },

  // Leads & marketing
  Lead: { domain: 'Leads & marketing', about: 'A parent enquiry — child details, contact, pipeline status, visit appointment and outcome.' },
  LeadLabel: { domain: 'Leads & marketing', about: 'An admin-named tag (e.g. VIP, Needs Callback) that can be put on leads.' },
  LeadLabelAssignment: { domain: 'Leads & marketing', about: 'Which labels are on which lead (a lead can carry several).' },
  MarketingCampaign: { domain: 'Leads & marketing', about: 'A campaign with a promo code parents can enter on the enquiry form, valid between its start and end dates.' },

  // Students
  Student: { domain: 'Students', about: 'An enrolled child — profile, class details, current package and monthly fee.' },
  StudentEnrollment: { domain: 'Students', about: 'Enrolment history per student (package + fee over time). The source of truth for fees.' },
  StudentAttendance: { domain: 'Students', about: 'Attendance log — one row per RFID card tap at the reader.' },
  IncidentReport: { domain: 'Students', about: 'An incident report filed by staff (what, when, where, actions taken), followed up Open → Parent informed → Resolved in Operation → Incidents.' },
  IncidentReportLog: { domain: 'Students', about: 'The follow-up log of an incident — every supervisor comment (optionally tagged with how satisfied the parent was: Satisfied / Neutral / Concerned / Upset), status move and correction, with who and when. Never edited or deleted.' },
  IncidentReportStudent: { domain: 'Students', about: 'Which students an incident involved, with each child\'s name as it was when reported.' },
  SpeechClip: { domain: 'Students', about: 'The spoken greeting clip played when a student taps in (one per student).' },
  Package: { domain: 'Students', about: 'A fee package (programme + price) a student can be enrolled on.' },

  // Staff & HR
  Teacher: { domain: 'Staff & HR', about: 'A staff member — personal details, position, salary and employment dates, and for the Planner the branches they work at (branchIds), what they may teach, their working hours, and whether the Planner plans them (excludeFromPlanner — Staff to plan).' },
  StaffJoinRequest: { domain: 'Staff & HR', about: 'A new staff member\'s details from the public New staff form (for people who did not apply through Recruitment), waiting for HR to approve onto the staff list or reject. Links to the staff record it became.' },
  Department: { domain: 'Staff & HR', about: 'A department staff positions belong to.' },
  Position: { domain: 'Staff & HR', about: 'A job position (e.g. Assistant Teacher) — its department, salary band and default access role.' },
  SopObservation: { domain: 'Staff & HR', about: 'One observation of a teacher performing a how-to guide, through trainer and assessor sign-off.' },
  SopObservationStepResult: { domain: 'Staff & HR', about: 'Per-step pass/fail results for one practice observation.' },

  // Recruitment
  Candidate: { domain: 'Recruitment', about: 'A job applicant — application details, pipeline status, interview slot and outcome.' },

  // Pay & allowances
  AllowanceType: { domain: 'Pay & allowances', about: 'A kind of allowance (can be grouped under a parent type).' },
  TeacherAllowance: { domain: 'Pay & allowances', about: 'An allowance amount a specific teacher receives.' },
  LevelIncentive: { domain: 'Pay & allowances', about: 'Incentive amounts per position level.' },
  MedicalClaim: { domain: 'Pay & allowances', about: 'A staff member’s medical claim, recorded by HR: date of visit, clinic, amount claimed and what was approved against their limit for the period (fixed when saved), and when it was paid — outside payroll. Amounts in sen. No diagnosis is kept.' },
  MedicalClaimFile: { domain: 'Pay & allowances', about: 'A receipt (photo or PDF) on a medical claim — up to 3, private, opened only by the staff member and HR with pay access. Removed with the claim.' },
  MedicalClaimLimit: { domain: 'Pay & allowances', about: 'A staff member’s own medical claim limit, replacing the school’s (Settings → Medical claims) with the school’s period. 0 = not covered.' },
  MedicalClaimHistory: { domain: 'Pay & allowances', about: 'Every step of a medical claim (recorded, edited, paid, not paid, deleted) and every change to the school’s or a person’s limit: before, after, reason and who. Never changed; outlives a deleted claim.' },
  TrainingCompletion: { domain: 'Pay & allowances', about: 'An external training course a staff member has Done, in a semester — ticked by whoever records their training, or from an approved proof (with the date attended). Counted courses decide the training allowance.' },
  TrainingProof: { domain: 'Pay & allowances', about: 'A staff member’s proof that they attended an external training course: the date attended (which decides the semester), a note, and whether it waits, was approved or was rejected (with the reason), by whom and when. Withdrawn while waiting, it is removed.' },
  TrainingProofFile: { domain: 'Pay & allowances', about: 'A photo or PDF on a training proof — up to 3, private, opened only by the staff member, whoever records their training and admins. Removed with a withdrawn proof.' },
  TrainingHistory: { domain: 'Pay & allowances', about: 'Every step of a staff member’s external training: a course ticked or unticked, a proof sent, withdrawn, approved or rejected (with the reason), and who did it. Never changed; outlives a withdrawn proof.' },

  // Career & appraisals
  CareerRecord: { domain: 'Career & appraisals', about: 'A teacher\'s position history — each move, promotion or start date.' },
  CareerMission: { domain: 'Career & appraisals', about: 'A career mission teachers complete towards promotion, per position.' },
  MissionCategory: { domain: 'Career & appraisals', about: 'Categories that group career missions and drive the achievement badges.' },
  TeacherMissionProgress: { domain: 'Career & appraisals', about: 'A teacher\'s progress on one mission (kept even if the mission is later removed).' },
  TeacherMissionFocus: { domain: 'Career & appraisals', about: 'Not used by the app — no code reads or writes it (not even in schema.ts). Likely left over from a removed feature; candidate for clean-up.' },
  TeacherAppraisal: { domain: 'Career & appraisals', about: 'Monthly appraisal score per teacher; the recent average feeds the promotion gate.' },
  AppraisalTemplate: { domain: 'Career & appraisals', about: 'An appraisal form (e.g. 50% core values, 50% KPI): how often, draft/active/retired, versioned per family.' },
  AppraisalSection: { domain: 'Career & appraisals', about: 'A weighted part of an appraisal template, such as "Core values" or "KPI".' },
  AppraisalCriterion: { domain: 'Career & appraisals', about: 'One thing scored inside a section (e.g. Love, SOP compliance): its weight, input type and scale.' },
  SensitiveAccessLog: { domain: 'Accounts & access', about: 'Who opened pay, finance, appraisal or job-applicant records, and when (Admin → Access Log). Kept for a year.' },
  AppraisalScoringForm: { domain: 'Career & appraisals', about: 'Reusable sets of points (each scored its own way) that an appraisal criterion can copy, e.g. "Classroom care".' },
  AppraisalRatingScale: { domain: 'Career & appraisals', about: 'Named rating scales (a word and "what it looks like" per level) that a criterion copies when it is scored on a rating; one is the default.' },
  AppraisalCriterionPoint: { domain: 'Career & appraisals', about: 'Optional points a criterion is judged on (e.g. Love and patience → Speaks calmly); its score is their average.' },
  AppraisalStage: { domain: 'Career & appraisals', about: 'A step in a template\'s approval chain — assess, sign off or acknowledge — in order.' },
  AppraisalStagePosition: { domain: 'Career & appraisals', about: 'Which positions may act on each appraisal step (so new positions can be given the job).' },
  AppraisalAssignment: { domain: 'Career & appraisals', about: 'Which template applies to which position or individual staff member.' },
  Appraisal: { domain: 'Career & appraisals', about: 'One staff member\'s appraisal for one period on a template: its step, status and total.' },
  AppraisalScore: { domain: 'Career & appraisals', about: 'The score given (or calculated) for one criterion on one appraisal, with any override reason.' },
  AppraisalSchedule: { domain: 'Career & appraisals', about: 'Who is appraised on which form and when — every month / quarter / year on a day, or once; the scheduler creates each appraisal on its day.' },
  AppraisalLog: { domain: 'Career & appraisals', about: 'History of an appraisal — who scored, signed off, sent back or acknowledged it, and when.' },

  // Points & rewards
  PointsEarningRule: { domain: 'Points & rewards', about: 'A grant template ("Perfect attendance month = 50 pts") supervisors pick from. `receiveLimit`: the most times one person may be given it in a Malaysian month, however it happens (null = no limit; ADR 0071). `evidenceRequired`: a nomination under it needs at least one photo, video or PDF (ADR 0081).' },
  PointsRewardItem: { domain: 'Points & rewards', about: 'A reward in the catalog teachers can redeem points for.' },
  PointsRequestFile: { domain: 'Points & rewards', about: 'A photo, video or PDF sent with a nomination (points request). The request owns it until it’s approved, then the grant does; the row stays after the file is gone so screens can say it’s no longer available.' },
  PointsRequest: { domain: 'Points & rewards', about: 'A nomination — of a colleague, or of yourself — for points under an earning rule, waiting for their manager (or an admin) to approve or decline. Counted against the rule’s request limit, per person, colleague (or themselves) and month; ended ones are deleted after 12 months. Once approved, its words show in the moment’s sheet to managers and HR, and to the person only when it was sent after the form said so (receiverSeesNote).' },
  PointsTransaction: { domain: 'Points & rewards', about: 'The points ledger — every grant (+) and redemption/adjustment (−) with the running balance. A grant keeps its rule’s core values as they were that day, and who gave it.' },
  PointsTransactionChange: { domain: 'Points & rewards', about: 'The correction log — every grant or deduction corrected or removed: before, after, reason and who. Never changed.' },
  RewardRedemption: { domain: 'Points & rewards', about: 'A reward a teacher has claimed: redeemed → pending → delivered → asked to use → used. Keeps the reward’s three switches as they were when redeemed (needs HR’s OK to use, ready to use at once, needs a receipt; ADR 0073).' },
  RewardReceipt: { domain: 'Points & rewards', about: 'A receipt sent to use a receipt reward: what was spent and the receipt’s date, HR’s answer, what is paid back (the lower of spent and the RM value) and when it was paid outside payroll. Private to its owner and whole-school HR.' },
  RewardReceiptFile: { domain: 'Points & rewards', about: 'A photo or PDF of a reward receipt, 1 to 3 per receipt. Deleted with a withdrawn receipt, and 30 days after one is declined.' },
  RewardPayment: { domain: 'Points & rewards', about: 'The payment record of a receipt reward: each time it was marked paid or not paid — amount, date, reference or reason, and who. Never changed.' },

  // How-to guides (SOPs)
  SopTemplate: { domain: 'How-to guides (SOPs)', about: 'A how-to guide (standard operating procedure) in the shared library.' },
  SopStep: { domain: 'How-to guides (SOPs)', about: 'The steps of one how-to guide.' },
  SopSection: { domain: 'How-to guides (SOPs)', about: 'Section names steps can be grouped under (e.g. Pre-shift Preparation).' },
  SopCategory: { domain: 'How-to guides (SOPs)', about: 'Shared labels for organising how-to guides; `allPositions` opens one to every position, now and later.' },
  SopCategoryPosition: { domain: 'How-to guides (SOPs)', about: 'Which positions may see a guide category (ADR 0076). None = hidden from staff; guide managers and admins see all.' },
  SopTemplateCategory: { domain: 'How-to guides (SOPs)', about: 'Which labels are on which guide.' },
  SopFavorite: { domain: 'How-to guides (SOPs)', about: 'Each person\'s starred guides — the Guides page opens on them.' },
  SopTemplateRevision: { domain: 'How-to guides (SOPs)', about: 'A proposed change or new guide, awaiting review in the Improvement Inbox.' },

  // Finance
  OperatingCost: { domain: 'Finance', about: 'One recorded operating cost — a category\'s spend for one month.' },
  OperatingCostCategory: { domain: 'Finance', about: 'A cost category (e.g. Rental, Petrol) with its preset amount and monthly budget.' },
  OperatingCostCategoryGroup: { domain: 'Finance', about: 'A group of cost categories; can be excluded from the operating cost total.' },
  OperatingCostImport: { domain: 'Finance', about: 'Each P&L imported into Operating Costs — who, which month, which AI reader, and every line left out with its amount and why.' },
  AiRequest: { domain: 'Accounts & access', about: 'Every AI request from every feature (e.g. reading a P&L) — provider, model, tokens, whether it passed the feature’s checks. Drives the monthly limit and usage in Settings → AI.' },
  OperatingCostImportRule: { domain: 'Finance', about: 'Remembered P&L import choices by line name — record into a category, or always skip (payroll lines start as skip).' },

  // Planner & timetable
  PlannerTask: { domain: 'Planner & timetable', about: 'A task in the operations planner (its colour is its category’s).' },
  PlannerTaskCategory: { domain: 'Planner & timetable', about: 'A task category — the school’s own list (Settings → Task categories): name, colour, whether new tasks count as working time.' },
  PlaceholderTeacher: { domain: 'Planner & timetable', about: 'A stand-in teacher for planning ahead (not hired yet) — planner only; replaced by a real teacher later. Never in HR or payroll.' },
  PersonalTask: { domain: 'Planner & timetable', about: 'A staff member’s own plan on their Timetable (prep, marking, a call) — a weekday and a time, every week, inside their working hours. Only they change it; the people above them in the reporting line can see it. Never part of the school timetable or the planner. Deleted when the person leaves.' },
  StaffShadow: { domain: 'Planner & timetable', about: 'Who shadows whom (ADR 0079): one row per pair — the staff member who shadows sees the other’s published lessons (only lessons) beside their own day on the Timetable. Set by planners and whole-school HR, at most 3 per person, who added it and when kept. A link is skipped while either person has left, and comes back if the leaving is undone.' },
  ScheduleBlock: { domain: 'Planner & timetable', about: 'A block on the timetable — who teaches what, where, when — at one branch (branchId). The server refuses one that breaks a teacher’s rules or double-books a teacher (across branches) or class.' },
  Classroom: { domain: 'Planner & timetable', about: 'A class timetable blocks can be placed in — at one branch (branchId → Settings → Company → Branches).' },
  Subject: { domain: 'Planner & timetable', about: 'A subject that can be scheduled — at one branch (branchId), with weekly lessons per class of that branch, and an optional allowed time (allowedStartMinute–allowedEndMinute, minutes of the day) its lessons must sit inside.' },
  SavedTimetable: { domain: 'Planner & timetable', about: 'A saved snapshot of one branch’s timetable (branchId); loading it replaces only that branch’s week.' },
  PurchaseRequest: { domain: 'Planner & timetable', about: 'Something staff asked to be bought (item, how many, what for). Sits on the weekly Shopping List until ticked Bought (optional cost + receipt photo) or Not buying (with a reason the requester sees).' },
  FacilityIssue: { domain: 'Planner & timetable', about: 'Something broken or unsafe in the building (door, leak, aircon…) reported by staff, moved Open → In progress → Resolved in Operation → Facilities, with a note the reporter sees.' },

  // System
  SystemSetting: { domain: 'System', about: 'App-wide settings as key/value pairs — thresholds, finance ratios, message templates, etc.' },
  BugReport: { domain: 'System', about: 'A bug report submitted from the app, triaged by an admin.' },
  SchoolNews: { domain: 'Students', about: 'School news on every staff member’s Home and Notices board — first kind: a new child enrols (a package assigned). Shares only the class and start date, never the child’s name; one post per child (unique kind + sourceId); Students staff can hide a post. Once off the board a post moves to Past notices. On/off in Settings → Staff notices.' },
  StaffNotice: { domain: 'Staff & HR', about: 'Staff noticeboard — a notice from management (draft / posted / withdrawn): title, text, photos and PDFs, who it’s for (everyone, or branches and/or departments, worked out live), pin, “ask staff to confirm”, Show until, an optional Effective from day (display only — it moves nothing, BR-NB-143, 147). `version` stops two people’s edits overwriting each other (ADR 0018). Posted by anyone with “Post staff notices” (HR). Every notice is an Announcement (ADR 0075): `categoryId` is unused now, no longer read or written, and is dropped next release.' },
  SchoolEvent: { domain: 'Staff & HR', about: 'School events (Operation → School Events): planned privately, then confirmed to an audience of staff (Everyone, or branches / departments, worked out live). `announced` / `changedFrom` hold what staff were told and the "Was …" note; past is worked out on read; `remindedWeekFor` / `remindedDayFor` claim the 7-day and 1-day reminders (ADR 0022, 0023).' },
  SchoolEventStage: { domain: 'Staff & HR', about: 'The school’s preparation stages for events, in order (Settings → Event stages) — every live event is on one; “Completed” isn’t a row, a past event shows it (ADR 0024).' },
  SchoolEventHistory: { domain: 'Staff & HR', about: 'An event’s history — added, changed (before and after), confirmed, cancelled, reminded (older rows: shared, postponed, back on, status updated — ADR 0025). Append-only; managers read it (ADR 0022).' },
  StaffNoticeCategory: { domain: 'Staff & HR', about: 'Unused — drop next release. Was the school’s list of notice categories (Settings → Notice categories, now gone). The board’s kinds (Announcement, Events, School visits, New students, Team pool) are fixed in the server’s code since ADR 0075; nothing reads or writes this table.' },
  StaffNoticeSeen: { domain: 'Staff & HR', about: 'Who has seen / confirmed a staff notice, and seen a school-news post — one row per person per item (the first time is kept). Drives the Notices tab’s unread count and the read list.' },
  StaffNoticeEvent: { domain: 'Staff & HR', about: 'A staff notice’s history, append-only: posted, edited, asked everyone again (with the earlier words and records), pinned, reminded, withdrawn, put back.' },
  StaffNoticeDeletion: { domain: 'Staff & HR', about: 'What’s left of a deleted staff notice: its title, who posted and deleted it and when, and how many had seen / confirmed it — no text, no reader names (BR-NB-31).' },
  ProfitSharePublication: { domain: 'Finance', about: 'Each publish / take-back of one month’s team pool (Analysis → Profit Sharing, "Publish profit sharing"). The latest row for a month is its state: staff see that month on Pay only while it’s published, at what was published then. A publish keeps the target result and amount Finance chose beside the server’s suggestion (suggested… columns, ADR 0069); a reason is kept when they differ, and on every take-back. Rows from before the annual bonus was split off (ADR 0090) also hold that month’s bonus; newer rows leave the bonus columns empty.' },
  AnnualBonusPublication: { domain: 'Finance', about: 'Each publish / take-back of one month’s annual bonus (Analysis → Annual Bonus, "Publish the annual bonus"; ADR 0090), apart from the team pool. The latest row for a month is its state: staff see that month’s bonus on Pay only while it’s published. Keeps the target result and amount chosen beside the suggestion, and a reason when they differ and on every take-back. Rows copied from the joint profit-sharing publishes at the split name the row they came from (copiedFromId).' },
  FeatureRequest: { domain: 'System', about: 'An idea for the app sent by staff from the ⋯ menu (Request a Feature). Admins mark it reviewed in Tools → Feature Requests; the sender doesn’t follow it.' },
};
