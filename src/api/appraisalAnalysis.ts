import { apiFetch } from './client.js';

// HRMS → Appraisal analysis — the Talent matrix (appraisal-analysis.md Part B; ADR 0028): Values across, Performance up,
// nine named boxes, for the staff you may see in Performance Management (your team, or everyone).

/** 'latest' = their most recent appraisal in the last 12 months; 'year' = the 12-month average; 'YYYY-MM' = that month's (ADR 0029). */
export type AnalysisPeriod = string;

/** A section's tag; NOT_COUNTED is saved too, so a name with no entry at all is new ("New, not counted yet"). */
export type MatrixAxis = 'PERFORMANCE' | 'VALUES' | 'NOT_COUNTED';
export interface CutOffs { low: number; high: number }

export interface MatrixPoint {
  teacherId: string; name: string; position: string | null; branchIds: string[];
  /** The form this place comes from — one place per person per ticked form, never mixed (BR-AA-59). */
  familyId: string;
  performance: number; values: number;
  /** 0–8, row by row from the top (high Performance), each row low → high Values. */
  box: number;
  /** The newest appraisal counted — a click opens it; its month is shown. */
  appraisalId: string; year: number; month: number;
  count: number;
}
export type NotPlacedReason = 'NOT_APPRAISED' | 'NOT_SCORED';
/** A form the matrix can show (set up on both axes): live ones first, then retired ones with appraisals (BR-AA-57). */
export interface MatrixFormOption { familyId: string; name: string; retired: boolean }
/** Someone on the ticked forms who has no place, and why — named so the staff filter can pick them. */
export interface NotPlaced { reason: NotPlacedReason; teacherId: string; name: string; position: string | null; branchIds: string[] }
export interface TalentMatrixData {
  setting: { performance: CutOffs; values: CutOffs; boxes: string[] };
  configured: boolean;
  /** Why it isn't set up yet (null once it is). */
  notSetUp: 'NO_NAMES' | 'NO_FORM_BOTH_AXES' | 'NO_NAMES_OR_FORM' | null;
  /** Whole-school HR: may open Settings → Talent matrix. */
  canEditSettings: boolean;
  /** The viewer is current staff in their own scope, so they were left out (BR-AA-36). */
  selfExcluded: boolean;
  /** Every form that can be ticked, and the ones actually shown (unknown ones dropped; none left → the first). */
  formList: MatrixFormOption[];
  forms: string[];
  /** The period actually shown ('latest' when the asked month isn't listed) and the months that can be picked, newest first ('YYYY-MM'). */
  period: AnalysisPeriod;
  months: string[];
  points: MatrixPoint[];
  notPlaced: NotPlaced[];
}

export interface MatrixSetting {
  performance: CutOffs; values: CutOffs; boxes: string[];
  sections: Record<string, Record<string, MatrixAxis>>;
  /** Who last saved the cut-offs and box names. */
  changedByName: string | null; changedAt: string | null;
  /** Who last saved each form's tags (familyId →) — each form page shows its own (ADR 0030). */
  formChanges: Record<string, { changedByName: string; changedAt: string }>;
}
export interface MatrixForm {
  familyId: string; name: string; status: 'ACTIVE' | 'DRAFT' | 'RETIRED';
  /** Every section name the form has had, newest version's order first. */
  sections: string[];
  /** Names the newest version no longer has ("Only in older versions"). */
  olderOnly: string[];
  /** Section name → its weight (%) in the newest version that has it. */
  weights: Record<string, number>;
}
export interface MatrixSettingView { setting: MatrixSetting; defaults: { performance: CutOffs; values: CutOffs }; forms: MatrixForm[] }

/** Every matrix grid (all forms / periods) — invalidated after any settings save. */
export const TALENT_MATRIX_GRID_KEY = ['talent-matrix', 'grid'];
/** `forms`: null = not chosen yet (the server shows the first form), [] = none ticked (nothing to show), else the ids. */
export const talentMatrixKey = (forms: string[] | null, period: AnalysisPeriod) => [...TALENT_MATRIX_GRID_KEY, forms === null ? 'first' : forms.join(',') || 'none', period];
export const MATRIX_SETTING_KEY = ['talent-matrix', 'setting'];

export const fetchTalentMatrix = (forms: string[] | null, period: AnalysisPeriod) =>
  apiFetch<TalentMatrixData>(`/api/appraisal-analysis/matrix?${new URLSearchParams({ period, ...(forms === null ? {} : { forms: forms.join(',') }) }).toString()}`);
export const fetchMatrixSetting = () => apiFetch<MatrixSettingView>('/api/appraisal-analysis/matrix-setting');
/** Save the cut-offs and box names (Settings → Talent matrix). */
export const saveMatrixGrid = (s: Pick<MatrixSetting, 'performance' | 'values' | 'boxes'>) =>
  apiFetch<MatrixSettingView>('/api/appraisal-analysis/matrix-setting', { method: 'PUT', body: JSON.stringify(s) });
/** Save one form's tags — every section name of the form, each tagged (409 if the form changed meanwhile). */
export const saveFormTags = (familyId: string, tags: Record<string, MatrixAxis>) =>
  apiFetch<MatrixSettingView>(`/api/appraisal-analysis/matrix-setting/forms/${encodeURIComponent(familyId)}`, { method: 'PUT', body: JSON.stringify({ tags }) });
