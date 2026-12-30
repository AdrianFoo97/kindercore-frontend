// UI-facing constants for the Points & Rewards feature — icon name<->object
// registries and stock labels. The real backend stores icon
// as a NAME string (varchar(40)); these registries resolve that name to a
// FontAwesome icon object for display, and back to a name when saving from
// an icon picker. Data-only (no fetching) so it stays reusable from both
// api/points.ts consumers and the admin add/edit forms.

import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import type { PointTransaction, RedemptionStatus, RewardRedemption } from '../api/points.js';
import {
  faRoad, faCalendarCheck, faStar, faGraduationCap, faUserPlus,
  faMugSaucer, faUtensils, faGift, faBriefcaseMedical, faLeaf,
  faBusinessTime, faTrophy, faMedal, faHandshake, faBookOpen,
  faClock, faHourglassHalf, faCircleCheck, faBan, faCheckDouble, faCalendarXmark, faReceipt,
} from '@fortawesome/free-solid-svg-icons';

export const STOCK_LABEL: Record<'in' | 'limited' | 'out', string> = { in: 'In stock', limited: 'Limited', out: 'Out of stock' };

/** `name` is what's stored; `label` is what it shows, in words, for the picker. */
export interface PointsIconOption { name: string; icon: IconDefinition; label: string }

// Curated icon palettes for the pickers. Rule icons lean activity/effort,
// reward icons lean perks/experience. Names must match what real seed data
// and any admin-created rows use in the `icon` column.
export const RULE_ICON_OPTIONS: PointsIconOption[] = [
  { name: 'mission',     icon: faRoad, label: 'Road' },
  { name: 'attendance',  icon: faCalendarCheck, label: 'Calendar' },
  { name: 'excellence',  icon: faStar, label: 'Star' },
  { name: 'training',    icon: faGraduationCap, label: 'Graduation cap' },
  { name: 'referral',    icon: faUserPlus, label: 'New person' },
  { name: 'trophy',      icon: faTrophy, label: 'Trophy' },
  { name: 'medal',       icon: faMedal, label: 'Medal' },
  { name: 'partnership', icon: faHandshake, label: 'Handshake' },
  { name: 'study',       icon: faBookOpen, label: 'Open book' },
];
export const REWARD_ICON_OPTIONS: PointsIconOption[] = [
  { name: 'coffee',     icon: faMugSaucer, label: 'Coffee cup' },
  { name: 'food',       icon: faUtensils, label: 'Fork and knife' },
  { name: 'gift',       icon: faGift, label: 'Gift' },
  { name: 'health',     icon: faBriefcaseMedical, label: 'First-aid case' },
  { name: 'leave',      icon: faLeaf, label: 'Leaf' },
  { name: 'time',       icon: faBusinessTime, label: 'Briefcase and clock' },
  { name: 'training',   icon: faGraduationCap, label: 'Graduation cap' },
  { name: 'milestone',  icon: faStar, label: 'Star' },
  { name: 'attendance', icon: faCalendarCheck, label: 'Calendar' },
];

export function resolveRuleIcon(name: string): IconDefinition {
  return RULE_ICON_OPTIONS.find(o => o.name === name)?.icon ?? faStar;
}
export function resolveRewardIcon(name: string): IconDefinition {
  return REWARD_ICON_OPTIONS.find(o => o.name === name)?.icon ?? faGift;
}

/**
 * What staff read for a reward they redeemed (UI-CONVENTIONS §5): sentence case, an icon beside the word — never colour
 * alone. HR's list uses its own words for the same states.
 */
export const STAFF_REWARD_STATUS: Record<RedemptionStatus, { label: string; color: string; bg: string; icon: IconDefinition }> = {
  redeemed:  { label: 'Requested',      color: '#b45309', bg: '#fffbeb', icon: faClock },
  pending:   { label: 'Being arranged', color: '#b45309', bg: '#fffbeb', icon: faHourglassHalf },
  delivered: { label: 'Received',       color: '#047857', bg: '#ecfdf5', icon: faCircleCheck },
  use_requested: { label: 'Waiting for approval to use', color: '#b45309', bg: '#fffbeb', icon: faHourglassHalf },
  used:      { label: 'Used',           color: '#475569', bg: '#f1f5f9', icon: faCheckDouble },
  cancelled: { label: 'Cancelled',      color: '#b91c1c', bg: '#fef2f2', icon: faBan },
};

/** A received reward past its last day, never asked to use (worked out from the date, not a status). */
export const EXPIRED_REWARD = { label: 'Expired', color: '#475569', bg: '#f1f5f9', icon: faCalendarXmark };

/** A receipt reward approved and not yet paid (stays with the active rewards), and one paid (ADR 0073 §3; UI-CONVENTIONS §5). */
export const BEING_PAID_REWARD = { label: 'Being paid', color: '#b45309', bg: '#fffbeb', icon: faHourglassHalf };
export const PAID_REWARD = { label: 'Paid', color: '#475569', bg: '#f1f5f9', icon: faCheckDouble };

/** The pill staff see for a redeemed reward: its status, or expired, being paid or paid. */
export function staffRewardStatus(r: Pick<RewardRedemption, 'status' | 'expired' | 'receiptState'>) {
  if (r.expired) return EXPIRED_REWARD;
  if (r.receiptState === 'approved') return BEING_PAID_REWARD;
  if (r.receiptState === 'paid') return PAID_REWARD;
  return STAFF_REWARD_STATUS[r.status];
}

/** HR's words for a reward still to deliver (FB-102 F2): both amber (waiting), told apart by word and icon. */
export const HR_REWARD_STATUS: Record<'redeemed' | 'pending', { label: string; color: string; bg: string; icon: IconDefinition }> = {
  redeemed: { label: 'New',     color: '#b45309', bg: '#fffbeb', icon: faClock },
  pending:  { label: 'Pending', color: '#b45309', bg: '#fffbeb', icon: faHourglassHalf },
};

/** HR's words for a delivered reward's use: asked (amber, waiting for HR's answer) or used. */
export const HR_USE_STATUS: Record<'use_requested' | 'used', { label: string; color: string; bg: string; icon: IconDefinition }> = {
  use_requested: { label: 'Asked to use', color: '#b45309', bg: '#fffbeb', icon: faHourglassHalf },
  used:          { label: 'Used',         color: '#475569', bg: '#f1f5f9', icon: faCheckDouble },
};

/** HR's words for a receipt reward's money: sent (waiting for an answer), approved and still to pay, or paid. */
export const HR_RECEIPT_STATUS: Record<'sent' | 'approved' | 'paid', { label: string; color: string; bg: string; icon: IconDefinition }> = {
  sent:     { label: 'Receipt sent', color: '#b45309', bg: '#fffbeb', icon: faReceipt },
  approved: { label: 'To pay',       color: '#b45309', bg: '#fffbeb', icon: faHourglassHalf },
  paid:     { label: 'Paid',         color: '#475569', bg: '#f1f5f9', icon: faCheckDouble },
};

/** The word a history row leads with when it isn't a grant (a grant just shows its reason). */
export const LEDGER_KIND_WORD: Partial<Record<PointTransaction['kind'], string>> = {
  deducted: 'Deduction',
  redeemed: 'Redeemed',
  refunded: 'Redemption cancelled',
  lapsed: 'Happiness points lapsed',
};
