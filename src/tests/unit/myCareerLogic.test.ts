import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  BADGE, DONE_FILL, FOCUS_LIMIT, REVIEW_FILL, TRAIL, pickFocusMissions, pointOnTrail, questProgress, readSeenCount, stoneAt, writeSeenCount,
} from '../../pages/myCareerLogic';
import { STAFF } from '../../components/common/staffTheme';
import { mission } from '../fixtures/myCareer';

// Staff app → My career — the page's pure rules (pages/myCareerLogic.ts): which pinned missions show as Active quests,
// how full each quest's bar is, where the trail's stepping stones sit, and the count of promotion missions done at the
// last visit (so a newly done one pulses once). Made-up missions.

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('My career — the Active quests', () => {
  it('shows only pinned missions, at most 3 — those still to do first, then high priority and required, then the board’s order', () => {
    const m = (id: string, o: { done?: boolean; highPriority?: boolean; required?: boolean; displayOrder?: number }) =>
      ({ ...mission(id, { done: o.done }), highPriority: !!o.highPriority, required: o.required ?? false, displayOrder: o.displayOrder ?? 0 });
    const all = [
      m('done-top', { done: true, highPriority: true, required: true }),
      m('plain', { displayOrder: 1 }),
      m('high-only', { highPriority: true }),
      m('required-b', { required: true, displayOrder: 5 }),
      m('required-a', { required: true, displayOrder: 2 }),
      m('both', { highPriority: true, required: true }),
      m('not-pinned', { highPriority: true, required: true }),
    ];
    const pinned = (id: string) => id !== 'not-pinned';
    expect(FOCUS_LIMIT).toBe(3);
    expect(pickFocusMissions(all, pinned).map(x => x.id)).toEqual(['both', 'required-a', 'required-b']);
    // With room for all: required before high priority alone, then neither, and a done one last.
    const few = all.filter(x => ['done-top', 'plain', 'high-only', 'required-a'].includes(x.id));
    expect(pickFocusMissions(few, () => true).map(x => x.id)).toEqual(['required-a', 'high-only', 'plain']);
    expect(pickFocusMissions([few[0], few[1]], () => true).map(x => x.id)).toEqual(['plain', 'done-top']);
    expect(pickFocusMissions(all, () => false)).toEqual([]);
  });

  it('fills a done quest whole in green, one under review in amber to its evidence, and one to do in violet — “2 of 5”, never dividing by nothing', () => {
    expect(questProgress(mission('d', { done: true, steps: [1, 4] }))).toMatchObject({ state: 'done', filled: 4, total: 4, pct: 100, fill: DONE_FILL, count: '4 of 4' });
    expect(questProgress(mission('r', { status: 'UNDER_REVIEW', steps: [2, 5] }))).toMatchObject({ state: 'review', filled: 2, total: 5, pct: 40, fill: REVIEW_FILL, count: '2 of 5' });
    expect(questProgress(mission('p', { steps: [1, 4] }))).toMatchObject({ state: 'progress', filled: 1, total: 4, pct: 25, fill: STAFF.violet, count: '1 of 4' });
    // Not started (no progress) or asking for no evidence: an empty bar of 1, not NaN.
    expect(questProgress(mission('n'))).toMatchObject({ state: 'progress', filled: 0, total: 1, pct: 0, count: '0 of 1' });
    expect(questProgress(mission('z', { steps: [0, 0] }))).toMatchObject({ filled: 0, total: 1, pct: 0 });
  });
});

describe('My career — the trail’s stepping stones', () => {
  it('runs the trail from my badge’s centre, through the bend, to the next badge’s centre', () => {
    expect(pointOnTrail(0)).toEqual(TRAIL.from);
    expect(pointOnTrail(1)).toEqual(TRAIL.to);
    expect(pointOnTrail(0.5)).toEqual({ x: 165, y: 120 });
  });

  it('lays 7 stones evenly along the trail no badge covers — about 23 px apart, in order from my badge to the next, none under either badge', () => {
    const stones = Array.from({ length: 7 }, (_, i) => stoneAt(i, 7));
    const curve = Array.from({ length: 2001 }, (_, i) => pointOnTrail(i / 2000));
    for (const [i, s] of stones.entries()) {
      // On the trail itself…
      expect(Math.min(...curve.map(p => distance(p, s))), `stone ${i}`).toBeLessThan(0.5);
      // …and out from under both badges.
      expect(distance(s, TRAIL.from), `stone ${i}`).toBeGreaterThan(BADGE.current / 2);
      expect(distance(s, TRAIL.to), `stone ${i}`).toBeGreaterThan(BADGE.next / 2);
    }
    const gaps = stones.slice(1).map((s, i) => distance(stones[i], s));
    for (const gap of gaps) {
      expect(gap).toBeGreaterThan(22);
      expect(gap).toBeLessThan(24);
    }
    // Each one further from my badge than the one before: the stones walk towards the next badge.
    const fromMine = stones.map(s => distance(s, TRAIL.from));
    expect([...fromMine].sort((a, b) => a - b)).toEqual(fromMine);
  });
});

describe('My career — what was done at the last visit', () => {
  afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

  it('keeps the count as a plain number under “kc-career-seen-⟨id⟩”, one per person, and reads null for someone never seen', () => {
    writeSeenCount('t-1', 3);
    expect(localStorage.getItem('kc-career-seen-t-1')).toBe('3');
    expect(readSeenCount('t-1')).toBe(3);
    writeSeenCount('t-1', 0);
    expect(readSeenCount('t-1')).toBe(0);
    expect(readSeenCount('t-2')).toBeNull();
  });

  it('ignores a stored value that isn’t a whole count — negative, a fraction or words read as never seen', () => {
    for (const bad of ['-1', '2.5', 'three', 'NaN', '{"n":3}']) {
      localStorage.setItem('kc-career-seen-t-1', bad);
      expect(readSeenCount('t-1'), bad).toBeNull();
    }
  });

  it('carries on when the browser’s storage refuses — private mode or a full store — reading null and saving nothing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    expect(readSeenCount('t-1')).toBeNull();
    expect(() => writeSeenCount('t-1', 2)).not.toThrow();
  });
});
