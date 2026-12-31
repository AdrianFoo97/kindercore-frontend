import { describe, it, expect } from 'vitest';
import type { MissionWithProgress } from '../../api/career-missions.js';
import { ASSISTANT, JUNIOR, mission } from '../fixtures/myCareer.js';
import { groupMissions, sortMissions } from '../../pages/career/missionBoardGroups.js';

// The Mission board's one split, shared by the staff board and HR's (career/missionBoardGroups.ts; code review
// 2026-12-31): Required = their own rank's required missions not done; Optional = their rank's optional ones plus every
// later rank's (a head start, whatever their flag there), not done; Done = anything done, by title. The order: high
// priority required first, then required, then optional; done ones last; ties by the order HR set.

const m = (id: string, o: { optional?: boolean; later?: boolean; done?: boolean; high?: boolean; order?: number; title?: string } = {}): MissionWithProgress => ({
  ...mission(id, { done: o.done }), positionId: o.later ? JUNIOR.positionId : ASSISTANT.positionId, required: !o.optional,
  highPriority: !!o.high, displayOrder: o.order ?? 0, title: o.title ?? `Mission ${id}`,
});
const ids = (list: MissionWithProgress[]) => list.map(x => x.id);

describe('Mission board — the Required / Optional / Done split', () => {
  it('puts their rank’s required ones under Required, their optional ones and every later rank’s under Optional, and the done ones under Done', () => {
    const g = groupMissions([
      m('req'), m('opt', { optional: true }), m('laterReq', { later: true }), m('laterOpt', { later: true, optional: true }),
      m('doneReq', { done: true }), m('doneLater', { later: true, done: true }),
    ], ASSISTANT.positionId);
    expect(ids(g.required)).toEqual(['req']);
    expect(ids(g.optional)).toEqual(['opt', 'laterReq', 'laterOpt']);
    expect(ids(g.done).sort()).toEqual(['doneLater', 'doneReq']);
  });

  it('lists Done by title, A to Z', () => {
    const g = groupMissions([m('z', { done: true, title: 'Zoo trip' }), m('a', { done: true, title: 'Art corner' })], ASSISTANT.positionId);
    expect(g.done.map(x => x.title)).toEqual(['Art corner', 'Zoo trip']);
  });

  it('with no position, has no Required — every mission not done is a head start under Optional', () => {
    const g = groupMissions([m('req'), m('opt', { optional: true })], null);
    expect(g.required).toEqual([]);
    expect(ids(g.optional)).toEqual(['req', 'opt']);
  });
});

describe('Mission board — the order', () => {
  it('puts high-priority required first, then required, then optional, done ones last — ties in the order HR set', () => {
    const sorted = sortMissions([
      m('done', { done: true, high: true }), m('opt', { optional: true }), m('req2', { order: 2 }), m('req1', { order: 1 }), m('high', { high: true, order: 9 }),
    ]);
    expect(ids(sorted)).toEqual(['high', 'req1', 'req2', 'opt', 'done']);
  });

  it('leaves the list it was given as it was', () => {
    const list = [m('opt', { optional: true }), m('req')];
    sortMissions(list);
    expect(ids(list)).toEqual(['opt', 'req']);
  });
});
