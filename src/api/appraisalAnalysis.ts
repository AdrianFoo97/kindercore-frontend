import { apiFetch } from './client.js';

// HRMS → Appraisal analysis: two appraisal sections on an X–Y grid, for the
// staff you may see in Performance Management (your team, or everyone).

export type AnalysisPeriod = 'latest' | 'year';

export interface AnalysisForm { familyId: string; name: string; sections: string[] }

export interface AnalysisPoint {
  teacherId: string; name: string; position: string | null; branchIds: string[];
  x: number; y: number;
  /** The appraisal a click opens (their most recent one counted). */
  appraisalId: string;
  /** How many appraisals went into the dot. */
  count: number;
}

export const ANALYSIS_FORMS_KEY = ['appraisal-analysis-forms'];
export const analysisKey = (q: { familyId: string; x: string; y: string; period: AnalysisPeriod }) => ['appraisal-analysis', q.familyId, q.x, q.y, q.period];

export const fetchAnalysisForms = () => apiFetch<AnalysisForm[]>('/api/appraisal-analysis/forms');
export const fetchAppraisalXY = (q: { familyId: string; x: string; y: string; period: AnalysisPeriod }) =>
  apiFetch<{ points: AnalysisPoint[]; notPlaced: number }>(`/api/appraisal-analysis?${new URLSearchParams(q).toString()}`);
