import { describe, it, expect } from 'vitest';
import { ApiError } from '../../api/client.js';
import type { NotPlanned } from '../../api/planner.js';
import type { Teacher } from '../../types/index.js';
import {
  NOT_PLANNED_FIX, lastDayLine, lastDayText, notPlannedIn, notPlannedMessage, notPlannedRefusal, notPlannedRefusalOf, notPlannedToast,
  plannedTeachers, publishBlockedReason, shortReason,
} from '../../pages/planner/plannerStaff.js';

// Who the Planner plans, as the editor shows it (operations-planner.md BR-PLAN-60 to 63, 71; ADR 0039): the planned list,
// the red marker's words, the Load toast, the refused Publish, and the "Last day" note. Pure — no server.

const lea = { id: 'lea', name: 'Lea', reason: 'left' as const, count: 3 };
const kim = { id: 'kim', name: 'Kim', reason: 'position' as const, count: 2 };
const np = (...people: NotPlanned['people']): NotPlanned => ({ count: people.reduce((n, p) => n + p.count, 0), people });

describe('Planner staff (browser) — the words', () => {
  it('says why someone can’t be on a block exactly as the server does, with curly apostrophes', () => {
    expect(notPlannedMessage('Lea', 'left')).toBe('Lea has left.');
    expect(notPlannedMessage('Kim', 'position')).toBe('Kim’s position isn’t planned (Settings → Operations → Staff to plan).');
    expect(notPlannedMessage('Rex', 'removed')).toBe('That teacher isn’t available any more.');
  });

  it('shortens the reason for the block itself — no Settings path in a lane — and says the only two ways to fix it', () => {
    expect(shortReason('Kim', 'position')).toBe('Kim’s position isn’t planned.');
    expect(shortReason('Lea', 'left')).toBe('Lea has left.');
    expect(NOT_PLANNED_FIX).toBe('Give it to another teacher, or delete it.');
  });

  it('the Load heads-up names one person with their reason, or several by name — and nothing when nobody', () => {
    expect(notPlannedToast(np(lea))).toBe('3 blocks are on Lea, who has left.');
    expect(notPlannedToast(np({ ...kim, count: 1 }))).toBe('1 block is on Kim, whose position isn’t planned.');
    expect(notPlannedToast(np({ id: 'rex', name: 'Rex', reason: 'removed', count: 2 }))).toBe('2 blocks are on a teacher who isn’t available any more.');
    expect(notPlannedToast(np(lea, kim))).toBe('5 blocks are on staff who aren’t planned: Lea and Kim.');
    const five = ['Ann', 'Ben', 'Cy', 'Di', 'Ed'].map(name => ({ id: name, name, reason: 'left' as const, count: 1 }));
    expect(notPlannedToast(np(...five.slice(0, 3)))).toBe('3 blocks are on staff who aren’t planned: Ann, Ben and Cy.');
    expect(notPlannedToast(np(...five.slice(0, 4)))).toBe('4 blocks are on staff who aren’t planned: Ann, Ben, Cy and 1 other.');
    expect(notPlannedToast(np(...five))).toBe('5 blocks are on staff who aren’t planned: Ann, Ben, Cy and 2 others.');
    expect(notPlannedToast(null)).toBeNull();
    expect(notPlannedToast({ count: 0, people: [] })).toBeNull();
  });

  it('Publish’s reason while blocks are on them: who, with each one’s count, and what to do', () => {
    expect(publishBlockedReason(np(lea))).toBe('3 blocks are on Lea, who has left — give them to another teacher to publish');
    expect(publishBlockedReason(np(lea, kim))).toBe('5 blocks are on staff who aren’t planned (Lea 3 and Kim 2) — give them to other teachers to publish');
    const four = ['Ann', 'Ben', 'Cy', 'Di'].map(name => ({ id: name, name, reason: 'left' as const, count: 1 }));
    expect(publishBlockedReason(np(...four))).toBe('4 blocks are on staff who aren’t planned (Ann 1, Ben 1, Cy 1 and 1 more) — give them to other teachers to publish');
    expect(publishBlockedReason(null)).toBeNull();
  });

  it('the refused Publish / Schedule dialog: the title names the timetable; the message says who and why, then what to do — in the editor or from the Planner home', () => {
    expect(notPlannedRefusal(np(lea, kim), { name: 'Term 1', scheduling: false, inEditor: true })).toEqual({
      title: 'Can’t publish “Term 1” yet',
      message: '5 blocks are on staff who aren’t planned: Lea (3, has left) and Kim (2, position not planned). Give them to other teachers, then publish.',
    });
    expect(notPlannedRefusal(np(lea), { name: '2027', scheduling: true, inEditor: true })).toEqual({
      title: 'Can’t schedule “2027” yet', message: '3 blocks are on Lea, who has left. Give them to another teacher, then schedule it.',
    });
    expect(notPlannedRefusal(np(lea), { name: 'Term 1', scheduling: false, inEditor: false }).message).toBe('3 blocks are on Lea, who has left. Open it in the editor to move them.');
  });

  it('a “Last day” note: today, this year without the year, another year with it', () => {
    expect(lastDayText('2026-12-17', '2026-12-17')).toBe('Last day today');
    expect(lastDayText('2026-12-31', '2026-12-17')).toBe('Last day 31 Dec');
    expect(lastDayText('2027-01-02', '2026-12-17')).toBe('Last day 2 Jan 2027');
    expect(lastDayLine('2026-12-17', '2026-12-17')).toBe('Last day: today');
    expect(lastDayLine('2026-12-31', '2026-12-17')).toBe('Last day: Thu 31 Dec');
    expect(lastDayLine('2027-01-02', '2026-12-17')).toBe('Last day: Sat 2 Jan 2027');
  });
});

describe('Planner staff (browser) — who is listed and marked', () => {
  const t = (id: string, over: Partial<Teacher> = {}) => ({ id, isActive: true, branchIds: ['a'], ...over }) as Pick<Teacher, 'id' | 'isActive' | 'branchIds'>;

  it('lists only active, planned staff (or placeholders) who work at this branch — every branch when none is picked', () => {
    const all = [t('amy'), t('lea'), t('ben', { branchIds: ['b'] }), t('old', { isActive: false }), t('ph-1')];
    const planned = new Set(['amy', 'ben', 'old', 'ph-1']);
    expect(plannedTeachers(all, id => planned.has(id), 'a').map(x => x.id)).toEqual(['amy', 'ph-1']);
    expect(plannedTeachers(all, id => planned.has(id), null).map(x => x.id)).toEqual(['amy', 'ben', 'ph-1']);
    expect(plannedTeachers(all, () => false, 'a')).toEqual([]); // nothing known: nobody, never everyone
  });

  it('marks each block on someone not planned with the first such person and why, and sums them up — never a placeholder, never an id with no name and no reason', () => {
    const blocks = [
      { id: 'b1', teacherId: 'lea' }, { id: 'b2', teacherId: 'amy', assignedTeacherIds: ['kim'] }, { id: 'b3', teacherId: 'lea', assignedTeacherIds: ['kim'] },
      { id: 'b4', teacherId: 'ph-1' }, { id: 'b5', teacherId: 'ghost' }, { id: 'b6', teacherId: null },
    ];
    const reasons: Record<string, 'left' | 'position'> = { lea: 'left', kim: 'position' };
    const names: Record<string, string> = { amy: 'Amy', lea: 'Lea', kim: 'Kim' };
    const r = notPlannedIn(blocks, id => id === 'amy' || id === 'ph-1', id => reasons[id], id => names[id]);
    expect(Object.fromEntries(r.byBlock)).toEqual({ b1: { name: 'Lea', reason: 'left' }, b2: { name: 'Kim', reason: 'position' }, b3: { name: 'Lea', reason: 'left' } });
    // 3 blocks; Lea on 2, Kim on 2 — a tie goes by name.
    expect(r.summary).toEqual({ count: 3, people: [{ id: 'kim', name: 'Kim', reason: 'position', count: 2 }, { id: 'lea', name: 'Lea', reason: 'left', count: 2 }] });
  });

  it('counts a known person the server hasn’t given a reason for yet (just loaded) as removed until it does', () => {
    const r = notPlannedIn([{ id: 'b1', teacherId: 'zoe' }], () => false, () => undefined, id => (id === 'zoe' ? 'Zoe' : undefined));
    expect(Object.fromEntries(r.byBlock)).toEqual({ b1: { name: 'Zoe', reason: 'removed' } });
  });

  it('marks nothing when everyone is planned', () => {
    expect(notPlannedIn([{ id: 'b1', teacherId: 'amy' }], () => true, () => undefined, () => 'Amy')).toEqual({ byBlock: new Map(), summary: null });
  });
});

describe('Planner staff (browser) — the server’s refusal', () => {
  it('reads a NOT_PLANNED refusal of Publish into who and how many — and nothing else', () => {
    const body = { code: 'NOT_PLANNED', count: 3, people: [lea] };
    expect(notPlannedRefusalOf(new ApiError('3 blocks are on Lea, who has left.', 409, 'NOT_PLANNED', body))).toEqual({ count: 3, people: [lea] });
    expect(notPlannedRefusalOf(new ApiError('x', 409, undefined, body))).toEqual({ count: 3, people: [lea] }); // the code only in the body
    expect(notPlannedRefusalOf(new ApiError('Deleted task', 409))).toBeNull();
    expect(notPlannedRefusalOf(new ApiError('x', 409, 'CONFLICT', { code: 'CONFLICT', count: 3, people: [lea] }))).toBeNull(); // another 409, same shape
    expect(notPlannedRefusalOf(new ApiError('x', 400, 'NOT_PLANNED', body))).toBeNull();
    expect(notPlannedRefusalOf(new ApiError('x', 409, 'NOT_PLANNED', { code: 'NOT_PLANNED', count: 0, people: [] }))).toBeNull();
    expect(notPlannedRefusalOf(new Error('offline'))).toBeNull();
  });
});
