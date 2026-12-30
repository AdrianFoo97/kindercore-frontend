import { apiFetch, fetchPrivateFile, fileStem } from './client.js';
import type { HrRedemption, RewardSwitches } from './points.js';
import { formatMoney } from '../utils/money.js';

// Rewards used with a receipt, and paid back outside payroll (ADR 0073): the browser's copy of the server's limits and
// rules (backend rewardUse.logic.ts; parity tests keep them in step), the receipt files, and HR's pay actions. Money is
// whole sen; an RM value is the server's "15.00".

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

export const REWARD_RECEIPT_LIMITS = {
  /** 1 to 3 photos or PDFs (the kinds and sizes are medical claims' receipts', pages/medicalClaims/receiptFiles.ts). */
  maxFiles: 3,
  /** RM 99,999.99 (backend MAX_SEN). */
  spentMaxSen: 9_999_999,
  /** The owner's note with the receipt, and why HR marks a payment not paid. */
  noteMax: 500, reasonMax: 500,
  /** HR's payment reference (e.g. a bank transfer number). */
  referenceMax: 60,
} as const;

/** "15.00" → 1500. Read digit by digit, never through a float. */
export function rmToSen(rm: string): number {
  const [whole, cents = ''] = rm.trim().split('.');
  return Number(whole || '0') * 100 + Number(`${cents}00`.slice(0, 2));
}
/** '2027-03-12' → '12 Mar 2027': the server's dateText, so a refusal reads the same here and from the server. */
export const dateText = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** 1250 → "RM 12.50". */
export const senText = (sen: number): string => formatMoney(sen / 100);
/** A receipt reward's most, under its points: "Up to RM 15.00". Null for any other reward. */
export const upToText = (r: { needsReceipt?: boolean; upToRm?: string | null }): string | null =>
  r.needsReceipt && r.upToRm ? `Up to ${senText(rmToSen(r.upToRm))}` : null;
/** What's paid back: the lower of what was spent and the redemption's RM value (BR-PTS-316). */
export const payableSen = (spentSen: number, rmValue: string): number => Math.min(spentSen, rmToSen(rmValue));

// The refusals below are the server's, word for word (backend rewardUse.logic.ts receiptProblem / markPaidProblem).

/** What's wrong with the amount spent as typed, or null. Reads it; never changes it. */
export function spentProblem(text: string): string | null {
  const t = text.trim();
  if (t === '') return 'Enter the amount spent.';
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return 'Enter the amount spent in ringgit, with at most 2 decimals.';
  const sen = rmToSen(t);
  if (sen < 1) return 'The amount spent must be more than RM 0.00.';
  if (sen > REWARD_RECEIPT_LIMITS.spentMaxSen) return 'The amount spent can be at most RM 99,999.99.';
  return null;
}
/** Nothing yet, or "12." on the way to "12.50": said in grey, not as a mistake. */
export const spentUnfinished = (text: string): boolean => /^(\d+\.)?$/.test(text.trim());

/** The fact under a valid amount: "You’ll be paid RM 12.00." — or, over the reward's value, the most it pays. */
export function paidBackText(spentSen: number, upToRm: string): string {
  const pay = payableSen(spentSen, upToRm);
  return pay < spentSen ? `You’ll be paid ${senText(pay)}, the most this reward pays.` : `You’ll be paid ${senText(pay)}.`;
}

/**
 * What's wrong with the receipt's date, or null (BR-PTS-315): from the day the reward became theirs, not after today,
 * not after its last day. There's no extra time after the last day.
 */
export function receiptDateProblem(day: string, o: { theirsSince: string; lastDay: string | null; today: string }): string | null {
  if (!day) return 'Add the date on the receipt.';
  if (day < o.theirsSince) return `The receipt must be dated from ${dateText(o.theirsSince)}, when this reward became yours.`;
  if (day > o.today) return 'The date on the receipt can’t be in the future.';
  if (o.lastDay && day > o.lastDay) return `The receipt must be dated by ${dateText(o.lastDay)}, this reward’s last day.`;
  return null;
}

/**
 * Why a reward's switches can't be saved together, or null (the server's rewardSwitchProblem): ready at once and a receipt
 * each need HR's OK; a receipt needs an RM value above 0.
 */
export function rewardSwitchProblem(s: RewardSwitches, rmValue: string): string | null {
  if (!s.needsUseApproval && (s.readyAtOnce || s.needsReceipt)) return 'Turn on Needs HR’s OK to use first.';
  if (s.needsReceipt && !(/^\d+(\.\d{1,2})?$/.test(rmValue.trim()) && rmToSen(rmValue) > 0)) return 'Set an RM value above RM 0.00 to need a receipt.';
  return null;
}

/** What a date paid can't be (BR-PTS-320): in the future, or before the day it was approved. */
export function paidOnProblem(day: string, o: { approvedDay: string | null; today: string }): string | null {
  if (!day) return 'Add the date paid.';
  if (day > o.today) return 'The date paid can’t be in the future.';
  if (o.approvedDay && day < o.approvedDay) return `The date paid can’t be before ${dateText(o.approvedDay)}, when it was approved.`;
  return null;
}

// ── The receipt's files: its owner, whole-school HR and admins only (BR-PTS-325) ──
export const receiptFileKey = (receiptId: string) => ['reward-receipt-file', receiptId] as const;
export const fetchReceiptFile = (teacherId: string, redemptionId: string, receiptId: string, fileId: string) =>
  fetchPrivateFile(
    `${BASE_URL}/api/teachers/${encodeURIComponent(teacherId)}/rewards/${encodeURIComponent(redemptionId)}/receipts/${encodeURIComponent(receiptId)}/files/${encodeURIComponent(fileStem(fileId))}`,
    'Couldn’t load this receipt.',
  );

// ── HR: To pay (ADR 0073 §7) ─────────────────────────────────────────────
/** Paid outside KinderCore, then marked here: the date paid and an optional reference (never shown to staff). */
export const markRewardPaid = (id: string, body: { paidOn: string; reference: string | null }) =>
  apiFetch<HrRedemption>(`/api/redemptions/${encodeURIComponent(id)}/mark-paid`, { method: 'POST', body: JSON.stringify(body) });
/** Marked paid by mistake: back on To pay, with the reason; the owner is told. */
export const markRewardNotPaid = (id: string, reason: string) =>
  apiFetch<HrRedemption>(`/api/redemptions/${encodeURIComponent(id)}/mark-not-paid`, { method: 'POST', body: JSON.stringify({ reason }) });

/** One step of a receipt reward's payment record, oldest first: never anyone's account. */
export interface RewardPayment {
  id: string; kind: 'PAID' | 'NOT_PAID'; amountSen: number;
  /** The date set, or the one being undone. */
  paidOn: string | null; reference: string | null; reason: string | null; byName: string | null;
  /** UTC. */
  at: string;
}
export const paymentsKey = (redemptionId: string) => ['points-hr', 'payments', redemptionId] as const;
export const fetchRewardPayments = (redemptionId: string) =>
  apiFetch<RewardPayment[]>(`/api/redemptions/${encodeURIComponent(redemptionId)}/payments`);

// ── Settings: turning HR's OK off ────────────────────────────────────────
/** How many of the reward's redemptions turning HR's OK off would free (BR-PTS-335). Read when the question is asked, never cached. */
export const fetchFreedByUseApprovalOff = (rewardId: string) =>
  apiFetch<{ count: number }>(`/api/points/rewards/${encodeURIComponent(rewardId)}/freed-by-use-approval-off`);
