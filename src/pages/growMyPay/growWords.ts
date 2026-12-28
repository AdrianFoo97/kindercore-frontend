import { GROW_LIMITS, type CommissionTier } from '../../api/growMyPay.js';

// Settings → Grow my pay: the form's checks, in the server's words (backend services/growMyPay.logic.ts), so Save is
// off with the reason before anything is sent. What's typed is never cut or changed — it's flagged.

/** A card's words as typed. */
export interface TextDraft { description: string; note: string }

export function descriptionProblem(text: string): string | null {
  const t = text.trim();
  if (t === '') return 'Enter a description.';
  if (t.length > GROW_LIMITS.description) return `Keep the description to ${GROW_LIMITS.description} characters (${t.length} now).`;
  return null;
}

export function noteProblem(text: string): string | null {
  const n = text.trim().length;
  return n > GROW_LIMITS.note ? `Keep the note to ${GROW_LIMITS.note} characters (${n} now).` : null;
}

/** The words' problem, and whether it's only something still to fill in (grey, not red). */
export function textProblem(d: TextDraft): { problem: string | null; missing: boolean } {
  const description = descriptionProblem(d.description);
  return { problem: description ?? noteProblem(d.note), missing: !!description && d.description.trim() === '' };
}

export function appraisalProblem(text: string): string | null {
  const t = text.trim();
  if (t === '') return 'Enter the average appraisal needed.';
  if (!/^\d+$/.test(t) || Number(t) < GROW_LIMITS.appraisalMin || Number(t) > GROW_LIMITS.appraisalMax) {
    return 'The average appraisal needed must be a whole number from 1 to 100.';
  }
  return null;
}

export interface LineDraft { key: string; text: string }

export function conditionsProblem(lines: LineDraft[]): string | null {
  if (lines.length > GROW_LIMITS.conditions) return `Up to ${GROW_LIMITS.conditions} conditions.`;
  if (lines.some(l => l.text.trim() === '')) return 'Enter each condition, or remove the empty one.';
  const long = lines.find(l => l.text.trim().length > GROW_LIMITS.condition);
  if (long) return `Keep each condition to ${GROW_LIMITS.condition} characters (${long.text.trim().length} now).`;
  return null;
}

export const conditionTooLong = (text: string): boolean => text.trim().length > GROW_LIMITS.condition;

export interface TierDraft { key: string; enrolments: string; rate: string }

const wholeFromOne = (t: string) => /^\d+$/.test(t.trim()) && Number(t.trim()) >= 1;
const rateOk = (t: string) => /^\d+(\.\d{1,2})?$/.test(t.trim()) && Number(t.trim()) > 0 && Number(t.trim()) <= GROW_LIMITS.rateMax;

/** Which of a tier's boxes are wrong (the one above it decides whether its enrolments rise). */
export function tierFlags(tiers: TierDraft[], i: number): { enrolments: boolean; rate: boolean } {
  const t = tiers[i];
  const above = i > 0 ? tiers[i - 1] : null;
  const rises = !above || !wholeFromOne(above.enrolments) || !wholeFromOne(t.enrolments) || Number(t.enrolments) > Number(above.enrolments);
  return {
    enrolments: t.enrolments.trim() !== '' && (!wholeFromOne(t.enrolments) || !rises),
    rate: t.rate.trim() !== '' && !rateOk(t.rate),
  };
}

/** The tiers' problem in the order the designer gave; `missing` when it's only an empty box. Never re-sorted. */
export function tiersProblem(tiers: TierDraft[]): { problem: string | null; missing: boolean } {
  if (tiers.length === 0) return { problem: 'Add at least one tier.', missing: true };
  if (tiers.length > GROW_LIMITS.tiers) return { problem: `Up to ${GROW_LIMITS.tiers} tiers.`, missing: false };
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (!wholeFromOne(t.enrolments)) return { problem: 'Enrolments must be a whole number from 1.', missing: t.enrolments.trim() === '' };
    if (i > 0 && wholeFromOne(tiers[i - 1].enrolments) && Number(t.enrolments) <= Number(tiers[i - 1].enrolments)) {
      return { problem: 'Each tier needs more enrolments than the one above.', missing: false };
    }
    if (!rateOk(t.rate)) {
      const decimals = /^\d+\.\d{3,}$/.test(t.rate.trim()) && Number(t.rate) > 0 && Number(t.rate) <= GROW_LIMITS.rateMax;
      return {
        problem: decimals ? 'Use at most 2 decimal places for the commission.' : 'Commission must be more than 0% and at most 100%.',
        missing: t.rate.trim() === '',
      };
    }
  }
  return { problem: null, missing: false };
}

export const tiersOf = (tiers: TierDraft[]): CommissionTier[] =>
  tiers.map(t => ({ enrolments: Number(t.enrolments.trim()), ratePct: Number(t.rate.trim()) }));

/** "15" / "12.5" — a rate as the box shows it. */
export const rateInput = (pct: number): string => String(Math.round(pct * 100) / 100);
