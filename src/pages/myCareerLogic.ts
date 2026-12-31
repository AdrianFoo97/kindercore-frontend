import type { MissionWithProgress } from '../api/career-missions.js';
import { STAFF } from '../components/common/staffTheme.js';

// Staff app → My career (TeacherMyCareerPage): the page's pure rules, kept apart from its layout — which pinned missions
// show as quests, how far a quest is, where the trail's stepping stones sit, and the count of promotion missions done
// at the last visit (so a newly done one can pulse once).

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

// ─── The trail ───────────────────────────────────────────────────────────────

/** The scene the trail is drawn in, over the soft cover; it keeps this size at every width, centred in the card. */
export const SCENE = { width: 328, height: 168 } as const;
/** The trail: a quadratic curve from my badge's centre, dipping towards the bend, up to the next badge's centre. */
export const TRAIL = { from: { x: 52, y: 116 }, bend: { x: 164, y: 156 }, to: { x: 280, y: 52 } } as const;
export const BADGE = { current: 72, next: 56, alone: 88 } as const;
export const TRAIL_PATH = `M ${TRAIL.from.x} ${TRAIL.from.y} Q ${TRAIL.bend.x} ${TRAIL.bend.y} ${TRAIL.to.x} ${TRAIL.to.y}`;

export type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The point at `t` (0–1) along the trail's curve. */
export function pointOnTrail(t: number): Point {
  const { from, bend, to } = TRAIL;
  const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
  return { x: a * from.x + b * bend.x + c * to.x, y: a * from.y + b * bend.y + c * to.y };
}

/**
 * The part of the trail no badge covers, as points spaced evenly along it (the curve's own t bunches them at the bend),
 * from where it comes out from under my badge to where it goes in under the next one.
 */
const VISIBLE_TRAIL: Point[] = (() => {
  const SAMPLES = 400;
  return Array.from({ length: SAMPLES + 1 }, (_, i) => pointOnTrail(i / SAMPLES))
    .filter(p => distance(p, TRAIL.from) >= BADGE.current / 2 && distance(p, TRAIL.to) >= BADGE.next / 2);
})();
const VISIBLE_LENGTHS = VISIBLE_TRAIL.reduce<number[]>(
  (lengths, p, i) => [...lengths, i === 0 ? 0 : lengths[i - 1] + distance(VISIBLE_TRAIL[i - 1], p)], [],
);

/** Stone `i` of `total`: evenly spaced along the uncovered trail, with a gap before the first and after the last. */
export function stoneAt(i: number, total: number): Point {
  const target = (VISIBLE_LENGTHS[VISIBLE_LENGTHS.length - 1] * (i + 1)) / (total + 1);
  const index = VISIBLE_LENGTHS.findIndex(length => length >= target);
  return VISIBLE_TRAIL[Math.max(0, index)];
}

// ─── Missions seen at the last visit ─────────────────────────────────────────

const SEEN_KEY_PREFIX = 'kc-career-seen-';

/** The promotion missions done when this person last looked at their career on this device, or null if never. */
export function readSeenCount(teacherId: string): number | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY_PREFIX + teacherId);
    const count = raw == null ? NaN : Number(raw);
    return Number.isInteger(count) && count >= 0 ? count : null;
  } catch {
    return null;
  }
}

export function writeSeenCount(teacherId: string, count: number) {
  try {
    localStorage.setItem(SEEN_KEY_PREFIX + teacherId, String(count));
  } catch {
    // Private mode or a full store: the pulse just won't know what was seen.
  }
}
