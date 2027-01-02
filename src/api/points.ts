import type { QueryClient } from '@tanstack/react-query';
import type { CoreValue, ShownCoreValue } from '../types/index.js';
import { apiFetch, fetchPrivateFile, sendForm } from './client.js';
import type { SentFile } from './pointsRequestFiles.js';
import { formatMoney } from '../utils/money.js';

/** A core value as the points replies carry it: with its Chinese name when it has one (BR-PTS-282); missing = none. */
export type ShownValue = ShownCoreValue & { nameZh?: string | null };
/** The same, with its id (a rule's or a grant's values). */
export type PointsCoreValue = CoreValue & { nameZh?: string | null };

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

export interface PointsBalance { current: number; earnedThisMonth: number; lifetimeEarned: number; }
export interface TeacherPoints {
  balance: PointsBalance;
  pointsLastSeenAt: string | null;
  /** Whose points: their display name, else full name — for the view-only band (ADR 0037). */
  name?: string | null;
  /** HR's page of one person (FB-102 B10): their real name, position, branches and Last Working Day (Malaysian date). */
  fullName?: string | null;
  positionName?: string | null;
  branchNames?: string[];
  lastWorkingDay?: string | null;
  hasLeft?: boolean;
  /** Why the reader may not grant, deduct or correct these points, or null when they may — the server's one rule. */
  viewer?: { changeRefusal: PointsRefusal | null };
}

/**
 * Why a reader may not change someone's points, first that applies (BR-PTS-121; ADR 0042): their own, they've left, no
 * "Grant points", nobody is set above them (only an admin may), or they're not below the reader in the reporting line.
 */
export type PointsRefusal = 'own' | 'left' | 'noGrant' | 'noManager' | 'notInLine';

/** Someone's latest grant: its Malaysian day and what it was for. */
export interface LastGrant { date: string; label: string }
/** One person on HR's staff points list (FB-102 B10). */
export interface StaffPointsRow {
  teacherId: string;
  /** Their real name. */
  name: string;
  positionName: string | null;
  balance: number;
  earnedThisMonth: number;
  lastGrant: LastGrant | null;
  /** Their Last Working Day (Malaysian date) when one is saved — coming or passed. */
  lastWorkingDay: string | null;
  /** Worked out on the server, in Malaysia time. */
  hasLeft: boolean;
  /** Why the reader may not grant, deduct or correct their points, or null when they may — the server's one rule. */
  changeRefusal: PointsRefusal | null;
}
/** Whose points the list holds (their team, or everyone); canGrant = holds "Grant points" — each row's changeRefusal says whose. */
export interface StaffPointsViewer { canGrant: boolean; scope: 'team' | 'all'; onStaff: boolean }
export interface StaffPointsList { staff: StaffPointsRow[]; leftCount: number; viewer: StaffPointsViewer }

export interface PointTransaction {
  id: string;
  teacherId: string;
  // Only 'earned' is a grant; a deduction, refund or lapse just moves the balance (backend points.logic.ts).
  kind: 'earned' | 'redeemed' | 'deducted' | 'refunded' | 'lapsed';
  label: string;
  delta: number;
  balanceAfter: number;
  date: string;
  ruleId: string | null;
  redemptionId: string | null;
  note: string | null;
  // Who wrote it, by name (never an email). Null to the person themselves, for a lapse, or when they had no name.
  createdByName: string | null;
  /** The rule's core values as they were when it was granted (BR-PTS-159); null or missing: none. */
  coreValues?: PointsCoreValue[] | null;
  /** Who nominated them, when it came from a colleague's nomination (ADR 0045); everyone reading the history sees it. */
  suggestedByName?: string | null;
  /** It came from the person's own nomination (ADR 0055): "Your nomination" to them, "Self-nominated" to others. */
  selfRequested?: boolean;
  // What a corrected grant or deduction said before its first correction — on the history list, to whole-school HR and
  // admins only (BR-PTS-73). The grant and correct replies leave it out.
  was: { delta: number; label: string } | null;
  createdAt: string;
}

// Redeemed (in wallet) → Pending → Delivered, or Cancelled by HR from the first two (BR-PTS-14, 25). A delivered one is
// used: the owner asks (use_requested), HR approves (used, final) or declines (back to delivered).
export type RedemptionStatus = 'redeemed' | 'pending' | 'delivered' | 'use_requested' | 'used' | 'cancelled';

/**
 * How a reward is used (ADR 0073): needs HR's OK to use it (on by default), ready to use at once (no deliver step), needs a
 * receipt (paid back what was spent, up to its RM value). Copied onto each redemption when it's redeemed. Missing from an
 * older server: read them through `switchesOf`.
 */
export interface RewardSwitches { needsUseApproval: boolean; readyAtOnce: boolean; needsReceipt: boolean }
/** The switches with an older server's defaults: HR's OK on, the other two off. */
export const switchesOf = (x: Partial<RewardSwitches>): RewardSwitches => ({
  needsUseApproval: x.needsUseApproval ?? true, readyAtOnce: x.readyAtOnce ?? false, needsReceipt: x.needsReceipt ?? false,
});

/** Where a receipt reward's money stands (ADR 0073 §3): sent, approved to pay, paid, or declined (ask again). */
export type ReceiptState = 'sent' | 'approved' | 'paid' | 'declined';
/** A receipt file as the replies send it. */
export interface ReceiptFile { id: string; kind: 'image' | 'pdf'; name: string; size: number }
/** The owner's own latest receipt (never to anyone else on a staff screen). Money in whole sen. */
export interface StaffReceipt {
  id: string; spentSen: number; receiptDate: string;
  /** Fixed at approval: the lower of what was spent and the RM value. */
  payableSen: number | null;
  paidOn: string | null; declineReason: string | null; files: ReceiptFile[];
}
/** The receipt as whole-school HR gets it: with who decided and paid, by name, and the payment reference. */
export interface HrReceipt {
  id: string; status: 'SUBMITTED' | 'APPROVED' | 'DECLINED'; spentSen: number; receiptDate: string; payableSen: number | null;
  note: string | null; declineReason: string | null; decidedAt: string | null; decidedByName: string | null;
  paidOn: string | null; paidReference: string | null; paidAt: string | null; paidByName: string | null;
  files: ReceiptFile[];
}

/** Using a received reward and its expiry, as both staff and HR get them. */
interface RedemptionUse extends Partial<RewardSwitches> {
  /** Its last day to be asked to use (Malaysian YYYY-MM-DD), copied from the reward when delivered; null = no limit. */
  expiresOn: string | null;
  /** Delivered, past expiresOn and never asked to use — worked out by the server from today. */
  expired: boolean;
  /** The owner's ask while it waits: the day they want (optional), their note, and when they asked (UTC). */
  useOn: string | null;
  useNote: string | null;
  useRequestedAt: string | null;
  /** Why HR declined the last ask (it went back to delivered). */
  useDeclineReason: string | null;
  /** When the use was approved — a UTC timestamp. */
  usedAt: string | null;
}

export interface RewardRedemption extends RedemptionUse {
  id: string;
  teacherId: string;
  rewardId: string;
  label: string;
  icon: string;
  pointsSpent: number;
  status: RedemptionStatus;
  voucherCode: string | null;
  redemptionCode: string;
  instructions: string | null;
  redeemedDate: string;
  createdAt: string;
  updatedAt: string;
  /** Why HR cancelled it (BR-PTS-25). */
  cancelReason: string | null;
  /** When it was cancelled — a UTC timestamp, not a Malaysian day (use `cancelledDay`). */
  cancelledAt: string | null;
  /** When it was received — a UTC timestamp (use `deliveredDay`). */
  deliveredAt: string | null;
  /** A receipt reward's most it pays, "15.00" — to its owner only. */
  upToRm?: string | null;
  /** A receipt reward's money state; null before any receipt. */
  receiptState?: ReceiptState | null;
  /** The owner's own latest receipt; anyone else gets none. */
  receipt?: StaffReceipt | null;
}

/**
 * A redemption on HR's Rewards to deliver (FB-102 B11): the person by real name, the RM value, their Last Working Day,
 * and who delivered or cancelled it — by name, never their account.
 */
export interface HrRedemption extends RedemptionUse {
  id: string;
  teacherId: string;
  /** Their real name; null only if their record is gone. */
  teacherName: string | null;
  rewardId: string;
  label: string;
  icon: string;
  pointsSpent: number;
  /** "15.00", or null when it was redeemed before the reward had an RM value (BR-PTS-26). */
  rmValue: string | null;
  status: RedemptionStatus;
  voucherCode: string | null;
  redemptionCode: string;
  instructions: string | null;
  redeemedDate: string;
  createdAt: string;
  /** UTC timestamps; the names as they were. */
  deliveredAt: string | null;
  deliveredByName: string | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
  /** Who approved its use, by name as it was. */
  usedByName: string | null;
  /** Malaysian date, when one is saved — coming or passed. */
  lastWorkingDay: string | null;
  hasLeft: boolean;
  /** The reader's own — they may not deliver or cancel it (BR-PTS-39). */
  isOwn: boolean;
  /** A receipt reward's money state (as staff get it); null before any receipt. */
  receiptState?: ReceiptState | null;
  /** A receipt reward's latest receipt. */
  receipt?: HrReceipt | null;
}
/**
 * Open = New and Pending, oldest first, all of it; use = Asked to use, oldest ask first, all of it; Delivered (with the
 * ones asked to use or used since) and Cancelled come newest first, 50 at a time.
 */
export type HrRedemptionView = 'open' | 'use' | 'pay' | 'delivered' | 'cancelled';
/** `totalSen`: To pay's Unpaid list only — what's still to pay, all of it. */
export interface HrRedemptionPage { rows: HrRedemption[]; nextOffset: number | null; totalSen?: number }
/** `askedToUse` and `toPay` are missing from a server older than this page. */
export interface RedemptionSummary { toDeliver: number; oldestRedeemedDate: string | null; forLeavers: number; askedToUse?: number; toPay?: number }

export interface PointsRewardItem extends Partial<RewardSwitches> {
  id: string;
  icon: string;
  label: string;
  sub: string | null;
  cost: number;
  stock: 'in' | 'limited' | 'out';
  category: string;
  /** Days a received one may be used within, from delivery; null = no limit (missing from an older server). */
  useWithinDays?: number | null;
  /** A receipt reward's most it pays, "15.00" (BR-PTS-313): sent to staff only for those. */
  upToRm?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Not sent by a server older than this page (the two are released apart): the lists then show "—".
 * How often a rule or a reward is used, ever and in the last 12 months; `lastOn` is null when it never was (BR-PTS-208).
 */
export interface PointsUsage { last12Months: number; total: number; lastOn: string | null }

/**
 * A reward as Settings gets it (whole-school HR and admins): with its RM value, "15.00" as the server keeps it, or null on
 * a reward made before it was asked for (BR-PTS-26), its uses, and how many redeemed ones still need delivering. Staff
 * screens use PointsRewardItem, which has none of these.
 */
export type ManagedRewardItem = PointsRewardItem & { rmValue: string | null; usage?: PointsUsage; waiting?: number };

export interface PointsEarningRule {
  id: string;
  icon: string;
  label: string;
  description: string | null;
  amount: number;
  /** The company's core values it's linked to, in the company's order (BR-PTS-152). */
  coreValues: PointsCoreValue[];
  active: boolean;
  /** Staff may nominate a colleague under it; someone who can grant them points approves (ADR 0045). */
  staffCanRequest?: boolean;
  /** Staff may nominate themselves under it (ADR 0055). */
  staffCanRequestSelf?: boolean;
  /** How often one person may be given it each month; null = no limit (ADR 0071). Staff get it too (How to earn's "Earn it
   *  up to 3 times a month"); absent from an older server. */
  receiveLimit?: number | null;
  /** A nomination under it needs a photo, video or PDF (ADR 0081). Absent from an older server or a staff reply = Optional. */
  evidenceRequired?: boolean;
  createdAt: string;
  updatedAt: string;
}
/** An earning rule as Settings gets it: with its uses, which staff are never sent (BR-PTS-217), and its request limit. */
export type ManagedEarningRule = PointsEarningRule & {
  usage?: PointsUsage;
  /** The activity's name in Chinese (FB-165, BR-PTS-386): HR only; staff see the English name. */
  labelZh?: string | null;
  /** How often one person may ask for the same colleague under it each month; null = no limit (ADR 0049). Absent = 1 (an older server). */
  requestLimit?: number | null;
  /** How often one person may nominate themselves under it each month; null = no limit (ADR 0055). Absent = 1. */
  selfRequestLimit?: number | null;
};

/** Someone's photo on the Leaderboard: `id` changes with every upload, `url` is this viewer's short-lived link (ADR 0038). */
export interface BoardPhoto { id: string; url: string }
/** A row on the Leaderboard (backend services/pointsStandings.logic.ts; BR-PTS-42 to 45). */
export interface BoardRow {
  teacherId: string;
  /** The name they set on My Profile, or their real name (BR-PTS-49). */
  displayName: string;
  /** Their real name — shown smaller under a different display name. */
  realName: string;
  color: string;
  /** Null: no photo, or they've left — their initial shows (BR-PTS-57, 60). */
  photo: BoardPhoto | null;
  pts: number;
  /** Shared ranks (1, 2, 2, 4); 0 = no points in the period. */
  rank: number;
  /** Joined this month (This month only). */
  isNew: boolean;
  /** Places moved since the month before (+ up). Someone else's row only ever rises; null = nothing to show. */
  movement: number | null;
  isMe: boolean;
  /** Their top core value, name and icon (My strengths, BR-PTS-196; ADR 0056) — none until Starter. Never affects the order. */
  knownFor: ShownValue | null;
}
/** This Malaysian month, or every point ever granted (BR-PTS-18, 52). */
export type BoardPeriod = 'current' | 'all';
export interface Standings {
  /** All time has no start; `end` is today. */
  period: { start: string | null; end: string; label: string; kind: BoardPeriod };
  /**
   * What movement and the biggest climber compare with (ADR 0082): This month since the end of last week ('week'), All
   * time since the end of last month ('month'); `since` is the last day that board covers, null when there's none yet.
   */
  climbWindow: { kind: 'week' | 'month'; since: string | null };
  /** The top 4 with points (more when people tie at 4th). */
  rows: BoardRow[];
  /** The person's own row when it isn't in `rows`. */
  me: BoardRow | null;
  /** Whether the person is on the board at all (BR-PTS-47). */
  onBoard: boolean;
  /** `pts` more points puts them ahead of everyone at `rank`; null when 1st, no points, or not on the board. */
  toNext?: { pts: number; rank: number } | null;
  /** This month only (empty on All time). */
  climbers: { teacherId: string; displayName: string; realName: string; color: string; photo: BoardPhoto | null; movement: number }[];
  /** Points granted in the period to the people on the board; the change from last month (null on All time). */
  /** This month's team total and the change on last month; null on All time (BR-PTS-46, 54). */
  team: { totalPts: number; vsPrevious: number } | null;
}

/**
 * The server's limits (backend services/points.logic.ts), so the forms keep Save off with the reason instead of
 * failing on save. A reward costs at least 1 point here (the server would take 0).
 */
export const POINTS_LIMITS = {
  grantMax: 10_000, ruleMin: 1, ruleMax: 10_000, costMin: 1, costMax: 100_000,
  /** A ledger row's label (what it's for), its private note, and why a correction, removal or cancel happened. */
  labelMax: 191, noteMax: 2000, reasonMax: 500,
  /** An earning rule's or a reward's name, and what staff read under it. */
  itemLabelMax: 191, labelZhMax: 191, ruleDescriptionMax: 2000, rewardDescriptionMax: 191,
  /** What HR gives with a delivered reward (backend redemptions fulfilSchema). */
  voucherCodeMax: 60, instructionsMax: 2000,
  /** What someone saw, when asking for points for a colleague (backend REQUEST_NOTE_MAX). */
  requestNoteMax: 500,
  /** An earning rule's request limit, a month (backend REQUEST_LIMIT_MIN / MAX; ADR 0049). */
  requestLimitMin: 1, requestLimitMax: 31,
  /** A reward's "Use within" days, and the note with an ask to use one (backend rewardSchema, askToUseSchema). */
  useWithinMin: 1, useWithinMax: 3650, useNoteMax: 500,
} as const;

/** What's wrong with a typed request limit, or null. Reads what was typed; never changes it. */
export function requestLimitProblem(text: string): string | null {
  const t = text.trim();
  if (t === '') return 'Enter the limit.';
  if (!/^\d+$/.test(t)) return 'Use a whole number.';
  const n = Number(t);
  return n < POINTS_LIMITS.requestLimitMin || n > POINTS_LIMITS.requestLimitMax ? `Use ${POINTS_LIMITS.requestLimitMin} to ${POINTS_LIMITS.requestLimitMax}.` : null;
}

/**
 * The rules list's last line (UI-CONVENTIONS §5 rule form, List): the limit per person first, then the nominations —
 * "Up to 3 a month per person · Nominate a colleague (3 a month) · Themselves (once a month)", one kind alone "Nominate
 * themselves (once a month)", "once a month per person" at 1, nothing at all → null.
 */
export function nominationsLine(r: Pick<ManagedEarningRule, 'staffCanRequest' | 'requestLimit' | 'staffCanRequestSelf' | 'selfRequestLimit' | 'receiveLimit' | 'evidenceRequired'>): string | null {
  const often = (limit: number | null | undefined) => (limit === null ? 'no limit' : (limit ?? 1) === 1 ? 'once a month' : `${limit} a month`);
  const perPerson = typeof r.receiveLimit === 'number' ? (r.receiveLimit === 1 ? 'Once a month per person' : `Up to ${r.receiveLimit} a month per person`) : null;
  const colleague = r.staffCanRequest ? `a colleague (${often(r.requestLimit)})` : null;
  const self = r.staffCanRequestSelf ? `themselves (${often(r.selfRequestLimit)})` : null;
  const nominate = colleague && self ? `Nominate ${colleague} · Themselves (${often(r.selfRequestLimit)})` : colleague || self ? `Nominate ${colleague ?? self}` : null;
  // Only where someone can nominate: with nobody, the choice has no effect (BR-PTS-362).
  const evidence = nominate && r.evidenceRequired ? 'Evidence needed' : null;
  return [perPerson, nominate, evidence].filter(Boolean).join(' · ') || null;
}

/** What's wrong with a typed number of points, or null when it's fine. Reads what was typed; never changes it. */
export function pointsProblem(text: string, min: number, max: number): string | null {
  const t = text.trim();
  if (t === '') return 'Enter the happiness points.';
  if (!/^-?\d+$/.test(t)) return 'Use a whole number.';
  const n = Number(t);
  if (n < min || n > max) return `Use ${min.toLocaleString('en-MY')} to ${max.toLocaleString('en-MY')} points.`;
  return null;
}

/** The largest RM value the server keeps (backend points.logic.ts RM_VALUE_MAX). */
export const RM_VALUE_MAX = 99_999_999.99;

/**
 * What's wrong with a typed RM value, or null when it's fine (BR-PTS-26): RM 0.00 or more, at most 2 decimals, digits
 * and one point only. Reads what was typed; never changes it. An empty value is 'Enter the RM value.' — whether that
 * blocks Save is the form's call (a reward made before release may stay without one).
 */
export function rmValueProblem(text: string): string | null {
  const t = text.trim();
  if (t === '') return 'Enter the RM value.';
  if (t.includes('-')) return 'The RM value can’t be below 0.';
  if (/^\d+\.$/.test(t)) return 'Add the cents, e.g. 15.50.';
  if (/^\d+\.\d{3,}$/.test(t)) return 'Use at most 2 decimal places.';
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return 'Use numbers only, e.g. 15.00.';
  if (Number(t) > RM_VALUE_MAX) return `Use ${formatMoney(RM_VALUE_MAX)} or less.`;
  return null;
}

/** Still being typed — nothing yet, or "15." on the way to "15.50": the form says so in grey, not as an error. */
export const rmValueUnfinished = (text: string): boolean => /^(\d+\.)?$/.test(text.trim());

// ── Teacher-scoped points ────────────────────────────────────────────────
export const fetchTeacherPoints = (teacherId: string) =>
  apiFetch<TeacherPoints>(`/api/teachers/${teacherId}/points`);

export const fetchStandings = (teacherId: string, period: BoardPeriod = 'current') =>
  apiFetch<Standings>(`/api/teachers/${teacherId}/points/standings?period=${period}`);

export const fetchBoardPhoto = (url: string) => fetchPrivateFile(`${BASE_URL}${url}`, 'Couldn’t load this photo.');

export const fetchTransactions = (teacherId: string) =>
  apiFetch<PointTransaction[]>(`/api/teachers/${teacherId}/points/transactions`);

/** A rule with a limit per person, as far as one person has got this month (ADR 0071): only rules with a limit. */
export interface ReceivedThisMonth { ruleId: string; count: number; limit: number }
export const receivedThisMonthKey = (teacherId: string) => ['points-received', teacherId] as const;
/** For whoever may grant them points: where each limited rule stands for them this Malaysian month. */
export const fetchReceivedThisMonth = (teacherId: string) =>
  apiFetch<ReceivedThisMonth[]>(`/api/teachers/${teacherId}/points/received-this-month`);
/** One rule this month, for the grant pop-up (ADR 0071): its limit (null: none, or the rule is off) and how often each person
 *  the reader may grant to has been given it — only those given it at least once. */
export interface ReceivedOfRule { limit: number | null; counts: { teacherId: string; count: number }[] }
export const receivedOfRuleKey = (ruleId: string) => ['points-received', 'rule', ruleId] as const;
export const fetchReceivedOfRule = (ruleId: string) =>
  apiFetch<ReceivedOfRule>(`/api/points/received-this-month?ruleId=${encodeURIComponent(ruleId)}`);
/** The server refused a grant or an approval past a rule's limit per person (409 RECEIVE_LIMIT). */
export const RECEIVE_LIMIT = 'RECEIVE_LIMIT';
/** Full for this rule: given it as often as its limit allows this month. */
export const isFull = (received: ReceivedThisMonth[] | undefined, ruleId: string | null | undefined): ReceivedThisMonth | null => {
  const r = ruleId ? received?.find(x => x.ruleId === ruleId) : undefined;
  return r && r.count >= r.limit ? r : null;
};
/**
 * For whoever grants or approves (they may see the count, BR-PTS-289, 294): "Ali has received “Help a colleague” 3 times
 * in December, the most this rule allows." — or, the limit lowered below that, "…2 times in December; this rule now
 * allows 1." `name`: their first name; `month`: the month's name.
 */
export const receivedLimitText = (name: string, rule: string, r: Pick<ReceivedThisMonth, 'count' | 'limit'>, month: string): string =>
  `${name} has received “${rule}” ${r.count} time${r.count === 1 ? '' : 's'} in ${month}${r.count > r.limit ? `; this rule now allows ${r.limit}` : ', the most this rule allows'}.`;
/** Where they stand under the limit, grey, for whoever grants or approves (BR-PTS-294): "Ali has received this 3 of 4 times
 *  in December." */
export const receivedSoFarText = (name: string, r: Pick<ReceivedThisMonth, 'count' | 'limit'>, month: string): string =>
  `${name} has received this ${r.count} of ${r.limit} time${r.limit === 1 ? '' : 's'} in ${month}.`;
/** Refused meanwhile at the limit (409 RECEIVE_LIMIT), after "Couldn’t grant: " or "Not granted: ": "Ali has reached this
 *  rule’s limit for December." `names`: first names, already joined. */
export const reachedLimitText = (names: string, several: boolean, month: string): string =>
  `${names} ${several ? 'have' : 'has'} reached this rule’s limit for ${month}.`;
/** The month a 409 RECEIVE_LIMIT names ('YYYY-MM'), else `fallback`. */
export const refusedMonth = (body: unknown, fallback: string): string => {
  const month = (body as { month?: unknown } | undefined)?.month;
  return typeof month === 'string' && /^\d{4}-\d{2}$/.test(month) ? month : fallback;
};

/**
 * From a rule, `amount` is the points the granter saw, and the server uses the rule's own name, not `label` (BR-PTS-161).
 * `requestId` (utils/requestIds): sent again after a lost answer, the server gives the first one back with `repeated` (ADR 0047).
 */
export const grantPoints = (teacherId: string, body: { amount: number; label: string; ruleId?: string | null; note?: string | null; requestId?: string }) =>
  apiFetch<Omit<PointTransaction, 'was'> & { repeated?: true }>(`/api/teachers/${teacherId}/points/grant`, {
    method: 'POST', body: JSON.stringify(body),
  });

/** Take points away: sent through the grant endpoint as a negative amount, so no screen negates by hand (BR-PTS-35). */
export const deductPoints = (teacherId: string, body: { amount: number; reason: string; note?: string | null; requestId?: string }) =>
  grantPoints(teacherId, { amount: -body.amount, label: body.reason, note: body.note ?? null, requestId: body.requestId });

// ── HR's points screens (FB-102 F1) ──────────────────────────────────────
/** HR's staff points list: current staff, or (`left`) those who have left. The leaver count comes either way. */
export const fetchStaffPoints = (left = false) =>
  apiFetch<StaffPointsList>(`/api/points/staff${left ? '?left=1' : ''}`);
export const staffPointsKey = (left: boolean) => ['points-hr', 'staff', left ? 'left' : 'current'] as const;

/** After points change: HR's staff lists, and each person's balance, history, corrections, board and limits reached. */
export function invalidatePoints(qc: QueryClient, teacherIds: string[] = []): void {
  void qc.invalidateQueries({ queryKey: ['points-hr', 'staff'] });
  // Every count of a rule's limit per person: each person's, and each rule's (the grant pop-up's).
  void qc.invalidateQueries({ queryKey: ['points-received'] });
  for (const id of teacherIds) {
    for (const key of ['points-teacher', 'points-tx', 'points-changes', 'points-standings', 'points-strengths']) void qc.invalidateQueries({ queryKey: [key, id] });
  }
}

export const markPointsSeen = (teacherId: string) =>
  apiFetch<{ pointsLastSeenAt: string }>(`/api/teachers/${teacherId}/points/seen`, { method: 'POST' });

/** Correct a grant or deduction; the reason is required and logged (BR-PTS-8, 36). */
export const updateTransaction = (id: string, body: Partial<{ amount: number; label: string; note: string | null }> & { reason: string }) =>
  apiFetch<Omit<PointTransaction, 'was'>>(`/api/transactions/${id}`, { method: 'PATCH', body: JSON.stringify(body) });

// ── HR's Rewards to deliver (FB-102 F2) ──────────────────────────────────
/** `paid`: To pay's Unpaid (false) or Paid (true) list. */
export const fetchRedemptions = (view: HrRedemptionView, offset = 0, paid?: boolean) =>
  apiFetch<HrRedemptionPage>(`/api/redemptions?view=${view}${paid === undefined ? '' : `&paid=${paid ? 1 : 0}`}${offset ? `&offset=${offset}` : ''}`);
export const redemptionsKey = (view: HrRedemptionView, paid?: boolean) =>
  (paid === undefined ? ['points-hr', 'redemptions', view] : ['points-hr', 'redemptions', view, paid]) as readonly unknown[];
export const fetchRedemptionSummary = () => apiFetch<RedemptionSummary>('/api/redemptions/summary');
export const REDEMPTION_SUMMARY_KEY = ['points-hr', 'redemption-summary'] as const;
/** Move a reward forward (New → Pending → Delivered), with the voucher code and instructions the person sees. */
export const updateRedemption = (id: string, body: { status?: 'pending' | 'delivered'; voucherCode?: string | null; instructions?: string | null }) =>
  apiFetch<HrRedemption>(`/api/redemptions/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
/** Cancel a reward not yet delivered: its points go back, and the person is told the reason (BR-PTS-25). */
export const cancelRedemption = (id: string, reason: string) =>
  apiFetch<HrRedemption>(`/api/redemptions/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) });

/** Approve an ask to use a received reward (it's used), or decline it with a reason (back to delivered). Never one's own. */
export const approveRewardUse = (id: string) =>
  apiFetch<HrRedemption>(`/api/redemptions/${id}/approve-use`, { method: 'POST' });
export const declineRewardUse = (id: string, reason: string) =>
  apiFetch<HrRedemption>(`/api/redemptions/${id}/decline-use`, { method: 'POST', body: JSON.stringify({ reason }) });

/** Remove a grant or deduction; the reason is required and logged (BR-PTS-8, 36). */
export const removeTransaction = (id: string, reason: string) =>
  apiFetch<{ ok: true }>(`/api/transactions/${id}/remove`, { method: 'POST', body: JSON.stringify({ reason }) });

/** One correction or removal in a person's log (BR-PTS-36): what it was, what it became (null when removed), and why. */
export interface PointChange {
  id: string;
  action: 'corrected' | 'removed';
  oldDelta: number;
  newDelta: number | null;
  oldLabel: string;
  newLabel: string | null;
  reason: string;
  /** Their name at the time; null when they had none. */
  changedByName: string | null;
  /** A UTC timestamp. */
  changedAt: string;
}
/** A person's correction log, newest first — whole-school HR and admins only. */
export const fetchPointChanges = (teacherId: string) => apiFetch<PointChange[]>(`/api/teachers/${teacherId}/points/changes`);

// ── Teacher-scoped rewards / redemptions ─────────────────────────────────
export const fetchMyRewards = (teacherId: string) =>
  apiFetch<RewardRedemption[]>(`/api/teachers/${teacherId}/rewards`);

/**
 * `cost` is the price the person agreed to: the server refuses if it has changed (BR-PTS-204). `requestId`: sent again
 * after a lost answer, the server gives the first redemption back, as it is now, with `repeated` (ADR 0047).
 */
export const redeemReward = (teacherId: string, rewardId: string, cost: number, requestId?: string) =>
  apiFetch<RewardRedemption & { repeated?: true }>(`/api/teachers/${teacherId}/rewards/redeem`, {
    method: 'POST', body: JSON.stringify({ rewardId, cost, ...(requestId ? { requestId } : {}) }),
  });

/**
 * The owner asks to use a received reward: the day they want (optional, today or later) and a note (optional). A receipt
 * reward sends what was spent as typed ("12.50"), the receipt's date and a note, with its 1–3 files in one multipart send
 * (all or nothing, BR-PTS-317), reporting the upload's progress (0–1).
 */
export function askToUseReward(
  teacherId: string, id: string, body: { useOn: string | null; note: string | null } | { spent: string; receiptDate: string; note: string | null },
  files: File[] = [], onProgress?: (fraction: number) => void,
): Promise<RewardRedemption> {
  const path = `/api/teachers/${teacherId}/rewards/${encodeURIComponent(id)}/use`;
  if (!files.length) return apiFetch<RewardRedemption>(path, { method: 'POST', body: JSON.stringify(body) });
  return sendForm<RewardRedemption>('POST', path, body, files, { field: 'files', fallback: 'Couldn’t send the receipt.', onProgress });
}
/** The owner takes back their ask while it waits. */
export const withdrawRewardUse = (teacherId: string, id: string) =>
  apiFetch<RewardRedemption>(`/api/teachers/${teacherId}/rewards/${encodeURIComponent(id)}/withdraw-use`, { method: 'POST' });

// ── Points requests for a colleague (ADR 0045): the person asking ─────────
/** Why a colleague can't be picked: you may grant them yourself, or nobody can approve (BR-PTS-167, 169). */
export type RequestPickBlock = 'canGrant' | 'noDecider';
export interface RequestColleague {
  teacherId: string; name: string;
  /** Only for two people with the same name: their branch, and position when the branch is the same too. */
  branch?: string; position?: string;
  /** Their staff colour, for the avatar. */
  color?: string | null;
  /** Their photo, loaded as the Leaderboard loads it (StaffAvatar); none, or missing from an older server: their initial. */
  photo?: BoardPhoto | null;
  blocked: RequestPickBlock | null;
}
export interface RequestableRule {
  id: string; icon: string; label: string; amount: number; coreValues: PointsCoreValue[];
  /** Which kinds of nomination it allows (ADR 0055): for a colleague, for yourself, or both. */
  forColleague: boolean; forSelf: boolean;
  /** A month, per colleague; null = no limit (ADR 0049). */
  requestLimit: number | null;
  /** A month, for yourself; null = no limit (ADR 0055). */
  selfRequestLimit: number | null;
  /** A nomination needs a photo, video or PDF (ADR 0081); missing from an older server = Optional. */
  evidenceRequired?: boolean;
}
export interface RequestOptions {
  rules: RequestableRule[];
  colleagues: RequestColleague[];
  /** Nominating yourself: 'noDecider' when nobody can decide points for you now (ADR 0055). */
  self: { blocked: 'noDecider' | null };
  /** How many this person has asked this month for each colleague and rule (counted ones only); pairs above 0. Their own
   *  teacherId is the count for themselves. */
  askedThisMonth: { teacherId: string; ruleId: string; count: number }[];
  /** The server's Malaysian month, 'YYYY-MM'. */
  month: string;
  /** Who can't be given each rule again this month (its limit per person, ADR 0071): never how many times (BR-PTS-290).
   *  Their own teacherId when it's the person asking. Missing from an older server. */
  receiveFull?: Record<string, string[]>;
}
export type PointsRequestStatus = 'WAITING' | 'APPROVED' | 'DECLINED' | 'WITHDRAWN' | 'CLOSED';
/** One of the person's own requests. Never who decided (BR-PTS-172). */
export interface MyPointsRequest {
  id: string; teacherId: string; colleagueName: string; ruleId: string; ruleLabel: string; note: string;
  status: PointsRequestStatus;
  /** A nomination for yourself (ADR 0055). */
  self?: boolean;
  /** A decline's reason. */
  reason: string | null;
  /** The points given, once approved. */
  amount: number | null;
  createdAt: string; endedAt: string | null;
  /** Its photos and videos while the request holds them (waiting: the files; declined or closed: each gone). None once
   *  approved (they're the moment's) or withdrawn (ADR 0054 E, F). */
  files?: SentFile[];
}
/** A refusal's code, so the form can say it beside the field it is about. */
export type SendRequestRefusal = 'CAN_GRANT' | 'NO_DECIDER' | 'COLLEAGUE_GONE' | 'RULE_OFF' | 'REQUEST_LIMIT' | 'RECEIVE_LIMIT' | 'FILE_PROBLEM' | 'EVIDENCE_REQUIRED';

export const fetchRequestOptions = (teacherId: string) =>
  apiFetch<RequestOptions>(`/api/teachers/${teacherId}/points/requests/options`);
export const fetchMyPointsRequests = (teacherId: string) =>
  apiFetch<MyPointsRequest[]>(`/api/teachers/${teacherId}/points/requests`);
/**
 * Sends a request; with files, as one multipart send (all or nothing, BR-PTS-231), reporting the upload's progress (0–1).
 * Refusals keep their codes and bodies either way.
 */
export function sendPointsRequest(
  teacherId: string, body: { teacherId: string; ruleId: string; note: string; receiverToldNote?: boolean }, files: File[] = [], onProgress?: (fraction: number) => void,
): Promise<{ id: string }> {
  const path = `/api/teachers/${teacherId}/points/requests`;
  if (!files.length) return apiFetch<{ id: string }>(path, { method: 'POST', body: JSON.stringify(body) });
  return sendForm<{ id: string }>('POST', path, body, files, { field: 'files', fallback: 'Couldn’t send the request.', onProgress });
}
export const withdrawPointsRequest = (teacherId: string, id: string) =>
  apiFetch<{ ok: true }>(`/api/teachers/${teacherId}/points/requests/${id}/withdraw`, { method: 'POST' });

// ── Deciding colleagues' requests (ADR 0045 piece 6) ──────────────────────
/** A waiting request as a decider sees it: never one about the reader, nor one they sent. */
export interface WaitingPointsRequest {
  id: string;
  /** position: null when they have none (or an older server). */
  colleague: { teacherId: string; name: string; position?: string | null };
  requesterName: string;
  ruleId: string; ruleLabel: string; note: string; createdAt: string;
  /** The rule as it is now; null once deleted (BR-PTS-171, 177). */
  rule: { amount: number; active: boolean; coreValues: CoreValue[] } | null;
  /** Others waiting for the same colleague and rule. */
  othersWaiting: number;
  /** A self-nomination (ADR 0055): the requester is the person. */
  self?: boolean;
  /** Approved between the two this Malaysian year: from the requester to the colleague, and back; null for a self-nomination. */
  approvedThisYear: { toThem: number; fromThem: number } | null;
  /** A self-nomination only: how many times they were given points under the rule in the month it was sent (BR-PTS-251). */
  givenThisMonth?: number;
  /** Which of the requester's requests for this colleague and rule it is, in the month it was sent (BR-PTS-226). */
  ordinal: number;
  /** 'YYYY-MM', the Malaysian month it was sent. */
  sentMonth: string;
  /** This reader may decide it; else `why`, the server's words. */
  canDecide: boolean;
  why: string | null;
  /** Its photos and videos (a gone one keeps its place); may be missing from an older server. */
  files?: SentFile[];
  /** Whole-school HR and admins may take a file down (ADR 0054 C) — the server's answer, never worked out here. */
  canRemoveFiles?: boolean;
}
export const waitingRequestsKey = ['points-hr', 'requests'] as const;
export const fetchWaitingRequests = () => apiFetch<WaitingPointsRequest[]>('/api/points/requests');
/** Approve: `amount` is the points shown, so a rule changed meanwhile is refused (RULE_CHANGED), never granted unseen. */
export const approvePointsRequest = (id: string, amount: number) =>
  apiFetch<{ ok: true; transactionId: string }>(`/api/points/requests/${id}/approve`, { method: 'POST', body: JSON.stringify({ amount }) });
export const declinePointsRequest = (id: string, reason: string) =>
  apiFetch<{ ok: true }>(`/api/points/requests/${id}/decline`, { method: 'POST', body: JSON.stringify({ reason }) });
export type DecideRefusal = 'RULE_CHANGED' | 'RULE_OFF' | 'ALREADY_DECIDED';

// ── Global catalog / rules (read: everyone; write: admin CRUD) ──────────
export const fetchRewardCatalog = () => apiFetch<PointsRewardItem[]>('/api/points/rewards');
export const fetchEarningRules = () => apiFetch<PointsEarningRule[]>('/api/points/rules');
/** Settings (whole-school HR): every rule and reward, live or not. Staff screens read only the live ones above. */
export const fetchAllEarningRules = () => apiFetch<ManagedEarningRule[]>('/api/points/manage/rules');
export const fetchAllRewards = () => apiFetch<ManagedRewardItem[]>('/api/points/manage/rewards');

export interface RuleBody {
  icon: string; label: string; description: string | null; amount: number; coreValueIds: string[]; active: boolean;
  /** The Chinese name; null clears it. A new rule with none leaves it out. */
  labelZh?: string | null;
  /** How often one person may be given it each month; null = no limit (ADR 0071). */
  receiveLimit: number | null;
  staffCanRequest: boolean;
  /** Null = no limit. */
  requestLimit: number | null;
  staffCanRequestSelf: boolean;
  /** Null = no limit. */
  selfRequestLimit: number | null;
  /** A nomination under it needs a file (ADR 0081). */
  evidenceRequired: boolean;
}
export const createRule = (body: RuleBody) =>
  apiFetch<ManagedEarningRule>('/api/points/rules', { method: 'POST', body: JSON.stringify(body) });
/** Only the fields sent change. */
export const updateRule = (id: string, body: Partial<RuleBody>) =>
  apiFetch<ManagedEarningRule>(`/api/points/rules/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const deleteRule = (id: string) =>
  apiFetch<{ ok: true }>(`/api/points/rules/${id}`, { method: 'DELETE' });

export interface RewardBody extends RewardSwitches {
  icon: string; label: string; sub: string | null; cost: number; rmValue: string; stock: PointsRewardItem['stock']; active: boolean;
  /** Days a received one may be used within; null = no limit. Kept while HR's OK is off, applied only while it's on. */
  useWithinDays: number | null;
}
export const createReward = (body: RewardBody) =>
  apiFetch<ManagedRewardItem>('/api/points/rewards', { method: 'POST', body: JSON.stringify(body) });
/**
 * Only the fields sent change. Turning HR's OK off carries `expectedFreed`, the count the person confirmed: a different
 * count now is a 409 FREED_COUNT_CHANGED with `{ count }` (ADR 0073 §2).
 */
export const updateReward = (id: string, body: Partial<RewardBody> & { expectedFreed?: number }) =>
  apiFetch<ManagedRewardItem>(`/api/points/rewards/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
/**
 * Give rewards with no RM value one, all together. `kept` weren't saved: they had one by then, or (rmValue null) were
 * marked No money value since (ADR 0098 §5). `gone` no longer exist.
 */
export const setMissingRmValues = (values: { id: string; rmValue: string }[]) =>
  apiFetch<{ set: string[]; kept: { id: string; label: string; rmValue: string | null }[]; gone: string[] }>('/api/points/manage/rewards/rm-values', {
    method: 'POST', body: JSON.stringify({ values }),
  });
export const deleteReward = (id: string) =>
  apiFetch<{ ok: true }>(`/api/points/rewards/${id}`, { method: 'DELETE' });
