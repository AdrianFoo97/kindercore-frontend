import { formatMoney } from '../../utils/money.js';
import { PAY_INCENTIVE_LIMITS, type PersonIncentives, type Semester, type Tier } from '../../api/payIncentives.js';
import type { CoursePositions } from '../../api/externalTraining.js';

// Pay incentives' words and rules (required training, qualification tiers). Pure: money, semesters, where a person is
// with this semester's training, and why a settings form can't be saved yet. The server checks the same (payIncentives.logic).

/** "RM 50" for whole ringgit, "RM 50.50" otherwise — as the Earn more cards show money. */
export function moneyText(sen: number): string {
  return sen % 100 === 0 ? `RM ${(sen / 100).toLocaleString('en-MY')}` : formatMoney(sen / 100);
}

/** "Jan – Jun 2026" / "Jul – Dec 2026" from `2026-S1` / `2026-S2`. */
export function semesterText(s: Semester): string {
  const m = /^(\d{4})-S([12])$/.exec(s);
  if (!m) return s;
  return `${m[2] === '1' ? 'Jan – Jun' : 'Jul – Dec'} ${m[1]}`;
}

export interface TrainingProgress {
  /** Nothing is required: no mandatory course and no optional minimum. */
  nothingRequired: boolean;
  mandatory: { id: string; name: string; done: boolean }[];
  optionalTotal: number;
  optionalDone: number;
  need: number;
  /** Requirements met / all requirements: each mandatory course, and the optional minimum when there is one. */
  met: number;
  total: number;
  eligible: boolean;
}

/** Where a person is with the semester's required training. Only courses still listed count. */
export function trainingProgress(p: Pick<PersonIncentives, 'courses' | 'completedCourseIds' | 'minOptional'>): TrainingProgress {
  const done = new Set(p.completedCourseIds);
  const listed = p.courses.filter(c => !c.removed);
  const mandatory = listed.filter(c => c.mandatory).map(c => ({ id: c.id, name: c.name, done: done.has(c.id) }));
  const optional = listed.filter(c => !c.mandatory);
  const optionalDone = optional.filter(c => done.has(c.id)).length;
  const need = p.minOptional;
  const optionalMet = optionalDone >= need;
  const total = mandatory.length + (need > 0 ? 1 : 0);
  const met = mandatory.filter(c => c.done).length + (need > 0 && optionalMet ? 1 : 0);
  return {
    nothingRequired: total === 0, mandatory, optionalTotal: optional.length, optionalDone, need, met, total,
    eligible: total > 0 && met === total,
  };
}

/** "At least 2 optional courses (1 done)". */
export const optionalLine = (t: Pick<TrainingProgress, 'optionalDone' | 'need'>): string =>
  `At least ${t.need} optional ${t.need === 1 ? 'course' : 'courses'} (${t.optionalDone} done)`;

/** "RM 100 – RM 500 / month · ongoing" (one tier, or all the same: "RM 100 / month · ongoing"); null with no tiers. */
export function tierRangeText(tiers: Pick<Tier, 'amountSen'>[]): string | null {
  if (tiers.length === 0) return null;
  const amounts = tiers.map(t => t.amountSen);
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  return `${low === high ? moneyText(low) : `${moneyText(low)} – ${moneyText(high)}`} / month · ongoing`;
}

/**
 * What picking a tier does to the person's Qualification Allowance, before it's saved — or null when nothing changes.
 * `currentSen`: the allowance now (null = none).
 */
export function tierPayChangeText(currentSen: number | null, next: Pick<Tier, 'amountSen'> | null, hadTier: boolean): string | null {
  if (next === null) {
    return hadTier && currentSen !== null ? `Their Qualification Allowance of ${moneyText(currentSen)} a month will be removed.` : null;
  }
  const nextSen = next.amountSen > 0 ? next.amountSen : null;
  if (nextSen === currentSen) return null;
  if (nextSen === null) return `Their Qualification Allowance of ${moneyText(currentSen!)} a month will be removed.`;
  return currentSen === null
    ? `Their Qualification Allowance will be ${moneyText(nextSen)} a month.`
    : `Their Qualification Allowance will change from ${moneyText(currentSen)} to ${moneyText(nextSen)} a month.`;
}

/** "Saving changes the Qualification Allowance of 3 staff members." — when held tiers' amounts change; null otherwise. */
export function repricedHoldersText(n: number): string | null {
  if (n === 0) return null;
  return `Saving changes the Qualification Allowance of ${n === 1 ? '1 staff member' : `${n} staff members`}.`;
}

// ── Settings forms ──────────────────────────────────────────────────────────────────────────────────────────────────

/** "200.00" — sen as the money box shows it. */
export const senInput = (sen: number): string => (sen / 100).toFixed(2);

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
function duplicateOf(names: string[]): string | null {
  for (let i = 0; i < names.length; i++) {
    if (names[i].trim() && names.slice(0, i).some(n => sameName(n, names[i]))) return names[i].trim();
  }
  return null;
}

export interface CourseDraft {
  key: string; id?: string; name: string; mandatory: boolean;
  /** All positions, or the ones chosen — none chosen yet is `[]`. */
  positionIds?: CoursePositions;
  /** Counts toward the training allowance (left out: counts, as before the tick). */
  countsToAllowance?: boolean;
}

/** "Choose the positions for “Phonics”, or All positions." — or "for course 4" while it has no name (the server's words). */
export const positionsMissingText = (name: string, index: number): string =>
  `Choose the positions for ${name.trim() ? `“${name.trim()}”` : `course ${index + 1}`}, or All positions.`;

/**
 * Why the course list can't be saved, or null (the server's checks, payIncentives.logic requiredTrainingProblem). `min` is
 * what's typed in "At least [N] optional" — null when the caller has no pay, so it isn't theirs to check.
 */
export function coursesProblem(courses: CourseDraft[], min: string | null): string | null {
  if (courses.length > PAY_INCENTIVE_LIMITS.courses) return `List at most ${PAY_INCENTIVE_LIMITS.courses} courses.`;
  if (courses.some(c => !c.name.trim())) return 'Give every course a name.';
  if (courses.some(c => c.name.trim().length > PAY_INCENTIVE_LIMITS.courseName)) return `Course names can be at most ${PAY_INCENTIVE_LIMITS.courseName} characters.`;
  const twice = duplicateOf(courses.map(c => c.name));
  if (twice) return `Two courses are called “${twice}”.`;
  const noPositions = courses.findIndex(c => Array.isArray(c.positionIds) && c.positionIds.length === 0);
  if (noPositions >= 0) return positionsMissingText(courses[noPositions].name, noPositions);
  if (min === null) return null;
  const optional = courses.filter(c => !c.mandatory);
  const counted = optional.filter(c => c.countsToAllowance !== false).length;
  if (!/^\d+$/.test(min.trim())) return 'Enter how many optional courses are needed, 0 or more.';
  if (Number(min.trim()) > counted) return tooManyOptionalText(counted, counted < optional.length);
  return null;
}

/** "There are only 2 optional courses, so at most 2 can be needed." — "…courses that count…" when some optional ones don't. */
export function tooManyOptionalText(counted: number, someDontCount: boolean): string {
  const that = someDontCount ? (counted === 1 ? ' that counts' : ' that count') : '';
  return counted === 1 ? `There’s only 1 optional course${that}, so at most 1 can be needed.`
    : `There are only ${counted} optional courses${that}, so at most ${counted} can be needed.`;
}

export interface TierDraft { key: string; id?: string; name: string; condition: string; amount: string }

/** The server's refusal, word for word (payIncentives.service saveTiers): a tier someone holds can't be removed. */
export const heldTierText = (name: string, n: number): string =>
  `${name} is given to ${n === 1 ? '1 staff member' : `${n} staff members`}. Choose another tier on their staff record before removing it.`;

export function tiersProblem(
  tiers: TierDraft[], amountProblem: (text: string) => string | null,
  /** The saved tiers and how many people hold each: removing a held one is refused before Save, as the server would. */
  held?: { saved: Pick<Tier, 'id' | 'name'>[]; holders: Record<string, number> },
): string | null {
  if (held) {
    const kept = new Set(tiers.map(t => t.id).filter(Boolean));
    const gone = held.saved.find(t => !kept.has(t.id) && (held.holders[t.id] ?? 0) > 0);
    if (gone) return heldTierText(gone.name, held.holders[gone.id]);
  }
  if (tiers.length > PAY_INCENTIVE_LIMITS.tiers) return `List at most ${PAY_INCENTIVE_LIMITS.tiers} tiers.`;
  if (tiers.some(t => !t.name.trim())) return 'Give every tier a qualification name.';
  if (tiers.some(t => t.name.trim().length > PAY_INCENTIVE_LIMITS.tierName)) return `Qualification names can be at most ${PAY_INCENTIVE_LIMITS.tierName} characters.`;
  if (tiers.some(t => t.condition.trim().length > PAY_INCENTIVE_LIMITS.tierCondition)) return `Conditions can be at most ${PAY_INCENTIVE_LIMITS.tierCondition} characters.`;
  for (const t of tiers) {
    const wrong = amountProblem(t.amount);
    if (wrong) return `${t.name.trim()}: ${wrong}`;
  }
  const twice = duplicateOf(tiers.map(t => t.name));
  if (twice) return `Two tiers are called “${twice}”.`;
  return null;
}

/** Moves the item at `from` one place up (-1) or down (+1). */
export function moved<T>(list: T[], from: number, by: -1 | 1): T[] {
  const to = from + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
