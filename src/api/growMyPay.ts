import type { QueryClient } from '@tanstack/react-query';
import { apiFetch } from './client.js';

// Settings → Grow my pay (backend services/growMyPay.*): the six "Ways your earnings can grow" cards staff see in My pay —
// whether each shows, its words, and the numbers that aren't set elsewhere (user, 2026-12-28: "ensure all these are not
// hardcoded"). Any signed-in person reads it (staff draw the cards from it); HR with "See pay & salaries" changes it.
// Money is whole sen on the wire. A null description / note / conditions list means the default (in `defaults`).

export type GrowCardKey = 'promotion' | 'level' | 'trainingDay' | 'enrolment' | 'requiredTraining' | 'qualification';

/** The cards in the order staff see them. */
export const GROW_CARD_KEYS: readonly GrowCardKey[] = ['promotion', 'level', 'trainingDay', 'enrolment', 'requiredTraining', 'qualification'];

/** null = the default text. */
export interface GrowCardBase { enabled: boolean; description: string | null; note: string | null }
export interface CommissionTier { enrolments: number; ratePct: number }

export interface GrowCards {
  promotion: GrowCardBase & { appraisalRequired: number; needsSupervisorApproval: boolean };
  level: GrowCardBase;
  // perDaySen: the old allowance a day, no longer paid or shown; only a value saved before comes back.
  trainingDay: GrowCardBase & { perDaySen?: number; driveBonusSen: number; conditions: string[] | null };
  enrolment: GrowCardBase & { tiers: CommissionTier[]; conditions: string[] | null };
  requiredTraining: GrowCardBase;
  qualification: GrowCardBase;
}

export type GrowDefaults = { [K in GrowCardKey]: { description: string; note: string } } & {
  trainingDayConditions: string[]; enrolmentConditions: string[];
};

export interface GrowMyPay { cards: GrowCards; defaults: GrowDefaults }

/** The server's limits (backend services/growMyPay.logic.ts), so a form is stopped before it's sent. */
export const GROW_LIMITS = {
  description: 300, note: 150, condition: 120, conditions: 10, tiers: 10, appraisalMin: 1, appraisalMax: 100, rateMax: 100,
} as const;

export const growMyPayKey = ['grow-my-pay'] as const;
export const invalidateGrowMyPay = (qc: QueryClient) => qc.invalidateQueries({ queryKey: growMyPayKey });

export const fetchGrowMyPay = () => apiFetch<GrowMyPay>('/api/grow-my-pay');

/** Saves one card whole (its switch, words and numbers). */
export const saveGrowCard = <K extends GrowCardKey>(card: K, body: GrowCards[K]) =>
  apiFetch<GrowMyPay>(`/api/grow-my-pay/${encodeURIComponent(card)}`, { method: 'PUT', body: JSON.stringify(body) });
