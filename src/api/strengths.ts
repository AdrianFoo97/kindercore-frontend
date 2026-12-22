import { apiFetch } from './client.js';

// My strengths (FB-116; ADR 0052): what others recognise a person for, counted from the points given to them.
// Never points, who granted, or what anyone wrote (BR-PTS-193).

export type StrengthLevel = 'Starter' | 'Role Model' | 'Champion';

export interface Strength {
  id: string;
  name: string;
  /** Times recognised for it. */
  count: number;
  level: StrengthLevel | null;
  /** The next level and how many more times to reach it; null at Champion. */
  next: { level: StrengthLevel; more: number } | null;
  /** No longer one of the company's core values. */
  removed: boolean;
}

export interface Strengths {
  /** Whose strengths: the name they go by in the app, else their full name. */
  name: string | null;
  coreValuesSetUp: boolean;
  /** The value they're known for: recognised most, at Starter or above, still a core value. */
  top: Strength | null;
  values: Strength[];
}

export interface StrengthMoment {
  id: string;
  /** Malaysian 'YYYY-MM-DD'. */
  date: string;
  /** The earning rule's name. */
  rule: string;
  values: string[];
  suggestedByName: string | null;
}

/** Both refresh with the person's points: invalidatePoints clears ['points-strengths', id]. */
export const strengthsKey = (teacherId: string) => ['points-strengths', teacherId] as const;
export const momentsKey = (teacherId: string) => ['points-strengths', teacherId, 'moments'] as const;

export const fetchStrengths = (teacherId: string) => apiFetch<Strengths>(`/api/teachers/${teacherId}/strengths`);
export const fetchStrengthMoments = (teacherId: string) => apiFetch<StrengthMoment[]>(`/api/teachers/${teacherId}/strengths/moments`);

/** "1 time", "12 times". */
export const timesLabel = (n: number) => `${n.toLocaleString('en-MY')} ${n === 1 ? 'time' : 'times'}`;

/** "Starter · 3 more to Role Model", "Champion", "Role Model · No longer a core value", "2 more to Starter". */
export function strengthLine(s: Strength): string {
  const ahead = s.next ? `${s.next.more} more to ${s.next.level}` : null;
  return [s.level, s.removed ? 'No longer a core value' : ahead].filter(Boolean).join(' · ');
}
