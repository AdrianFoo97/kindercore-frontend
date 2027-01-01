import type { QueryKey } from '@tanstack/react-query';

// How fresh a screen keeps itself (ARCHITECTURE §8 "How fresh a screen keeps itself"). One place for the numbers, so
// screens don't each pick their own. Timers pause while the app is in the background (React Query's default), and
// "on return" also fires when a phone comes back to the app. Never on editors, big lists or reference data — a refetch
// there can overwrite what someone is typing or cost a lot for nothing.

/** Changes by the minute and matters now (a student's attendance scans, the leads list). */
export const LIVE = { refetchInterval: 30_000, refetchOnWindowFocus: true } as const;
/** Others act on it through the day (incidents, facility issues, the shopping list, the bell, the Notices badge). */
export const FRESH = { refetchInterval: 60_000, refetchOnWindowFocus: true } as const;
/** Changes now and then; the bell brings the urgent part sooner (Home cards, managers' lists). */
export const CALM = { refetchInterval: 5 * 60_000, refetchOnWindowFocus: true } as const;
/** No timer — fresh each time the screen opens or the app comes back (my own requests and reports). */
export const ON_RETURN = { refetchOnMount: 'always', refetchOnWindowFocus: 'always' } as const;

/**
 * A new notification of this kind means these screens are out of date — the bell refreshes them when one arrives
 * (NotificationBell). Prefixes: ['incidents'] covers every incidents query. Check every screen that reads a key before
 * adding it: never an editor that copies its data into the form on each change (a refetch wipes what's typed) — so not
 * COSTS_RECORDED (['operating-cost-entries'], the Operating costs editor) — and never the Notices board itself
 * (['staff-notices', 'board']): refetching it while open clears the school-news dots meant to last the visit.
 */
export const NOTIFICATION_REFRESHES: Record<string, QueryKey[]> = {
  SCHOOL_NEWS: [['school-news'], ['staff-notices', 'unread'], ['staff-notices', 'manage']],
  STAFF_NOTICE: [['staff-notices', 'unread'], ['staff-notices', 'manage']],
  SCHOOL_EVENT: [['school-events', 'staff'], ['school-events', 'manage'], ['staff-notices', 'unread']],
  TIMETABLE_PUBLISHED: [['staff-timetable'], ['class-timetable']],
  // You were set to shadow a colleague (ADR 0079): your Timetable's shadowing read sits under ['staff-timetable'].
  SHADOW_ADDED: [['staff-timetable']],
  INCIDENT_REPORTED: [['incidents']],
  FACILITY_REPORTED: [['facility-issues']],
  ITEM_REQUESTED: [['shopping-list']],
  ITEM_BOUGHT: [['shopping-list']],
  MY_REQUEST_UPDATE: [['my-purchase-requests']],
  MY_REPORT_UPDATE: [['my-incidents'], ['my-facility-issues']],
  APPRAISAL_SIGN_OFF: [['appraisal-tasks'], ['teacher-appraisals']],
  MY_APPRAISAL_READY: [['appraisal-tasks'], ['teacher-appraisals']],
  // Also My nominations and the moments: approving your own nomination sends only this bell (ADR 0055).
  MY_POINTS: [['points-teacher'], ['points-tx'], ['points-standings'], ['points-requests'], ['points-strengths']],
  // A colleague's points request (ADR 0045): the To approve list and its count; the asker's My requests and its count.
  POINTS_REQUESTED: [['points-hr', 'requests']],
  MY_POINTS_REQUEST: [['points-requests'], ['points-request-options']],
  // A cancel also gives the points back (BR-PTS-25).
  MY_REWARD_DELIVERED: [['points-redemptions'], ['points-teacher'], ['points-tx']],
  // Someone redeemed a reward for whole-school HR to deliver (FB-102 F2).
  REWARD_REDEEMED: [['points-hr', 'redemptions'], ['points-hr', 'redemption-summary']],
  // A proof of training to decide (ADR 0095): the staff record's Training section; its outcome, the person's own pages
  // and Grow my pay's training card (an approval makes a course Done).
  TRAINING_PROOF_SENT: [['training-records']],
  MY_TRAINING_PROOF: [['external-training'], ['pay-incentives']],
  NEW_STAFF_JOIN: [['staff-joins']],
  ONBOARDING_SELF_DONE: [['staff-onboarding']],
  GUIDE_SUGGESTED: [['sop-revisions']],
  NEW_STUDENT: [['students']],
  STUDENT_WITHDRAWN: [['students']],
  NEW_APPLICATION: [['candidates'], ['candidate-stats']],
  PROFIT_SHARE_PUBLISHED: [['teacher-pay-pools']],
  ANNUAL_BONUS_PUBLISHED: [['teacher-pay-pools']],
  BUG_REPORTED: [['bug-reports']],
  FEATURE_REQUESTED: [['feature-requests']],
};

/** The kinds of notifications in `latest` that weren't in `earlier` — what just arrived. */
export function arrivedKinds(earlier: { id: string }[], latest: { id: string; kind: string }[]): string[] {
  const seen = new Set(earlier.map(n => n.id));
  return [...new Set(latest.filter(n => !seen.has(n.id)).map(n => n.kind))];
}
