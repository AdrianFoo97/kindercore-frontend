import type { MissionWithProgress } from '../api/career-missions.js';
import { STAFF } from '../components/common/staffTheme.js';

// Staff app → My career (TeacherMyCareerPage): the page's pure rules, kept apart from its layout — which pinned missions
// show as quests, how far a quest is, and the count of promotion missions done at the last visit (so a newly done
// stone can pulse once).

export const DONE_FILL = '#16A34A';
export const REVIEW_FILL = '#D97706';
/** At most this many pinned missions show as Active quests. */
export const FOCUS_LIMIT = 3;

// ─── Quests ──────────────────────────────────────────────────────────────────

/** Pinned missions first by what's still to do, then high priority and required, then the board's order. */
export function pickFocusMissions(missions: MissionWithProgress[], isTargeted: (id: string) => boolean) {
  const rank = (m: MissionWithProgress) => (m.highPriority ? 0 : 1) + (m.required ? 0 : 2);
  const done = (m: MissionWithProgress) => (m.progress?.status === 'COMPLETED' ? 1 : 0);
  return missions
    .filter(m => isTargeted(m.id))
    .sort((a, b) => done(a) - done(b) || rank(a) - rank(b) || a.displayOrder - b.displayOrder)
    .slice(0, FOCUS_LIMIT);
}

export type QuestState = 'progress' | 'review' | 'done';

/** How far a mission is: its evidence filled out of what it asks for (a done mission counts as full). */
export function questProgress(mission: MissionWithProgress) {
  const status = mission.progress?.status;
  const state: QuestState = status === 'COMPLETED' ? 'done' : status === 'UNDER_REVIEW' ? 'review' : 'progress';
  const total = Math.max(1, mission.progress?.evidenceTotal ?? 1);
  const filled = state === 'done' ? total : (mission.progress?.evidenceCount ?? 0);
  const fill = state === 'done' ? DONE_FILL : state === 'review' ? REVIEW_FILL : STAFF.violet;
  return { state, filled, total, pct: (filled / total) * 100, fill, count: `${filled} of ${total}` };
}

// The seen count at the last visit lives in utils/careerSeen (signing out forgets it); kept importable from here.
export { readSeenCount, writeSeenCount } from '../utils/careerSeen.js';
