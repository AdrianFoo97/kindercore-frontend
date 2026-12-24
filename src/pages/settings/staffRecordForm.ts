import type { Teacher } from '../../types/index.js';
import { leftBy } from './orgStructure.js';
import { PRESET_COLORS } from './staffColours.js';

// The staff record's Edit page (EditTeacherPage → StaffEditForm): what the form holds while someone types, how it is
// read from a saved record, and what Save sends. Pure — no React — so the rules can be unit-tested.

export type SalaryType = 'formula' | 'fixed' | 'hourly';

/** Everything the Edit page holds, kept as typed (never clamped); Save sends it through `staffPayload`. */
export interface StaffDraft {
  name: string; phone: string; dob: string; color: string;
  employmentType: string; joinedAt: string; confirmedAt: string; resignedAt: string;
  onLeaderboard: boolean;
  /** '' = not answered yet; the NOBODY marker or an id once chosen (see orgStructure). */
  reportsToTeacherId: string;
  workStartMinute: number | ''; workEndMinute: number | ''; workDays: number[];
  /** Their own lunch length; off = the school's default. */
  ownLunch: boolean; lunchText: string;
  /** null = never chosen here (a new record) — left out of the save. */
  branchIds: string[] | null;
  /** Not on the form: set by Career History, sent with the save as before. */
  positionId: string; level: number;
  salaryType: SalaryType; fixedSalaryAmount: number; hourlyRate: number;
  hasEpf: boolean; hasSocso: boolean; hasEis: boolean;
  excludeFromProfitShare: boolean; excludeFromStaffCost: boolean;
  /** A weight of their own instead of the formula's. */
  ownWeight: boolean; weightText: string;
}

/** Monday to Friday — a new staff member's working days. */
export const WEEKDAYS = [0, 1, 2, 3, 4];

const dayOf = (v: string | null | undefined) => (v ? v.slice(0, 10) : '');

function salaryTypeOf(t: Teacher): SalaryType {
  if (t.salaryType === 'fixed' || t.salaryType === 'hourly' || t.salaryType === 'formula') return t.salaryType;
  return t.isFixedSalary ? 'fixed' : 'formula';
}

/** The form as the saved record stands. */
export function draftOf(t: Teacher): StaffDraft {
  return {
    name: t.name, phone: t.phone ?? '', dob: dayOf(t.dob), color: t.color || PRESET_COLORS[0],
    employmentType: t.employmentType ?? 'full-time', joinedAt: dayOf(t.createdAt), confirmedAt: dayOf(t.confirmedAt), resignedAt: dayOf(t.resignedAt),
    onLeaderboard: t.onLeaderboard ?? true,
    reportsToTeacherId: t.reportsToTeacherId ?? '',
    workStartMinute: t.workStartMinute ?? '', workEndMinute: t.workEndMinute ?? '', workDays: t.workDays ?? WEEKDAYS,
    ownLunch: t.lunchBreakMinutes != null, lunchText: t.lunchBreakMinutes != null ? String(t.lunchBreakMinutes) : '',
    branchIds: t.branchIds ?? [],
    positionId: t.positionId ?? '', level: t.level ?? 0,
    salaryType: salaryTypeOf(t), fixedSalaryAmount: t.fixedSalaryAmount ?? 0, hourlyRate: t.hourlyRate ?? 0,
    hasEpf: t.hasEpf ?? true, hasSocso: t.hasSocso ?? true, hasEis: t.hasEis ?? true,
    excludeFromProfitShare: t.excludeFromProfitShare ?? false, excludeFromStaffCost: t.excludeFromStaffCost ?? false,
    ownWeight: t.overrideProfitShareWeight ?? false, weightText: t.customProfitShareWeight != null ? String(t.customProfitShareWeight) : '',
  };
}

/** A new staff member: on the Leaderboard (ADR 0042), Monday to Friday, the school's lunch, pay by the formula. */
export function newStaffDraft(color: string): StaffDraft {
  return {
    name: '', phone: '', dob: '', color,
    employmentType: 'full-time', joinedAt: '', confirmedAt: '', resignedAt: '',
    onLeaderboard: true, reportsToTeacherId: '',
    workStartMinute: '', workEndMinute: '', workDays: WEEKDAYS,
    ownLunch: false, lunchText: '', branchIds: null,
    positionId: '', level: 0,
    salaryType: 'formula', fixedSalaryAmount: 0, hourlyRate: 0,
    hasEpf: true, hasSocso: true, hasEis: true,
    excludeFromProfitShare: false, excludeFromStaffCost: false,
    ownWeight: false, weightText: '',
  };
}

/** Why their own profit-share weight can't be saved, or null. */
export function weightProblem(text: string): string | null {
  if (text.trim() === '') return 'Enter a weight.';
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return 'Use a number of 0 or more.';
  return null;
}

/** What Save sends, and who may send what (the server refuses the rest). */
export interface PayloadRules {
  /** The Reports to value as the server takes it: '' = not answered (left out), else via `reportsToAnswer`. */
  reportsTo: string | null | undefined;
  /** May change working days, hours and the lunch break (the server's canEditRecord). */
  sendTerms: boolean;
  /** May change the Leaderboard tick (no refusal from the server). */
  sendTick: boolean;
  /** Has "See pay & salaries" — the record they loaded has pay. */
  seesPay: boolean;
}

/** The save's body, from named fields only (the server's schema is strict). */
export function staffPayload(d: StaffDraft, rules: PayloadRules) {
  return {
    name: d.name.trim(), color: d.color, phone: d.phone.trim() || null,
    dob: d.dob || null,
    employmentType: d.employmentType,
    // isActive is for soft-delete; whether they're still here follows the last working day.
    resignedAt: d.resignedAt || null,
    createdAt: d.joinedAt || null,
    confirmedAt: d.confirmedAt || null,
    ...(d.branchIds !== null ? { branchIds: d.branchIds } : {}),
    workStartMinute: d.workStartMinute !== '' ? d.workStartMinute : undefined,
    workEndMinute: d.workEndMinute !== '' ? d.workEndMinute : undefined,
    workDays: d.workDays.length > 0 ? d.workDays : undefined,
    ...(rules.sendTerms ? { lunchBreakMinutes: d.ownLunch ? Number(d.lunchText) : null } : {}),
    // Not answered isn't sent (Save waits for it); Nobody goes as null.
    ...(rules.reportsTo === undefined ? {} : { reportsToTeacherId: rules.reportsTo }),
    ...(rules.sendTick ? { onLeaderboard: d.onLeaderboard } : {}),
    ...(rules.seesPay ? {
      positionId: d.positionId || null, level: d.level,
      salaryType: d.salaryType,
      isFixedSalary: d.salaryType === 'fixed',
      fixedSalaryAmount: d.salaryType === 'fixed' ? d.fixedSalaryAmount : null,
      hourlyRate: d.salaryType === 'hourly' ? d.hourlyRate : null,
      excludeFromProfitShare: d.excludeFromProfitShare,
      excludeFromStaffCost: d.excludeFromStaffCost,
      overrideProfitShareWeight: d.ownWeight,
      customProfitShareWeight: d.ownWeight ? Number(d.weightText) : null,
      hasEpf: d.hasEpf, hasSocso: d.hasSocso, hasEis: d.hasEis,
    } : {}),
  };
}

/** The title's chip, from the last working day as typed: none while they're staying. */
export type LeavingChip = { tone: 'leaving'; label: string } | { tone: 'left'; label: string } | null;

const WHOLE_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function leavingChip(resignedAt: string, today: string): LeavingChip {
  if (!WHOLE_DAY.test(resignedAt)) return null;
  // Signed in until the end of the last day (leftBy), so that day still reads "Leaving".
  if (leftBy(resignedAt, today)) return { tone: 'left', label: 'Resigned' };
  const day = new Date(`${resignedAt}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return { tone: 'leaving', label: `Leaving ${day}` };
}

export interface CareerStep { positionId: string; level: number; effectiveDate: string }

/** The career record in effect on `now` (the newest started one) — the rule payroll and My Pay use. */
export function careerInEffect<T extends CareerStep>(history: T[], now: Date): T | undefined {
  return [...history]
    .sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime())
    .find(r => new Date(r.effectiveDate) <= now);
}

interface WeightPosition { positionId: string; titleWeight: number; maxLevel: number }

/**
 * The profit-share weight the formula gives: the position's title weight plus the level's share of the gap to the next
 * title up, halved for part-time. 0 with no position (or a weightless one).
 */
export function formulaWeight(o: {
  positionId: string; level: number; employmentType: string; history: CareerStep[]; positions: WeightPosition[]; now: Date;
}): number {
  const step = careerInEffect(o.history, o.now);
  const posId = step?.positionId ?? o.positionId;
  const level = step?.level ?? o.level;
  const pos = o.positions.find(p => p.positionId === posId);
  if (!pos || pos.titleWeight === 0) return 0;
  const next = [...o.positions].sort((a, b) => a.titleWeight - b.titleWeight).find(p => p.titleWeight > pos.titleWeight);
  const gap = next ? next.titleWeight - pos.titleWeight : 1;
  const levelWeight = pos.maxLevel > 0 ? (level / pos.maxLevel) * gap : 0;
  const w = pos.titleWeight + levelWeight;
  return o.employmentType === 'part-time' ? w / 2 : w;
}
