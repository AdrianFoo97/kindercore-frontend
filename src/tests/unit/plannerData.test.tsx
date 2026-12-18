import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ScheduleBlock } from '../../types/index.js';

// Planner → the editor's data: saving the week and loading a saved timetable into
// the working copy. The server calls are faked (no server in frontend tests); the
// hook's own handling of answers and failures runs for real.

const api = vi.hoisted(() => ({
  fetchBlocks: vi.fn(async (_week: string, _branch?: string | null): Promise<unknown[]> => []),
  saveTimetable: vi.fn(async (_p: { name: string; id?: string }): Promise<unknown> => ({ id: 'd1', name: 'Term 1', status: 'draft' })),
  loadSavedTimetable: vi.fn(async (_id: string, _week: string): Promise<unknown> => ({})),
  fetchSavedTimetables: vi.fn(async (_branch?: string | null, _week?: string): Promise<unknown[]> => []),
  replaceBlocks: vi.fn(async (_week: string, _branch: string, _blocks: unknown[]): Promise<unknown> => ({})),
  fetchTasks: vi.fn(async (): Promise<unknown[]> => []),
  fetchPlannerStaff: vi.fn(async (): Promise<unknown> => ({ plannedIds: [], lastDays: {}, notPlanned: [] })),
  fetchTeachers: vi.fn(async (): Promise<unknown[]> => []),
  fetchPlaceholders: vi.fn(async (): Promise<unknown[]> => []),
  publishTimetable: vi.fn(async (_id: string, _at?: Date | null): Promise<unknown> => ({})),
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  ...api,
  fetchClassrooms: async () => [], fetchSubjects: async () => [],
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
const { usePlannerData } = await import('../../pages/planner/usePlannerData.js');

const block = (id: string) => ({ id, dayOfWeek: 0, startMinute: 540, durationMinutes: 60, teacherId: null, subjectId: null, classroomId: null, taskId: null } as unknown as ScheduleBlock);
const onError = vi.fn();
const mount = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return renderHook(() => usePlannerData('a', onError), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
};

beforeEach(() => {
  Object.values(api).forEach(f => f.mockClear());
  onError.mockClear();
  api.fetchBlocks.mockImplementation(async () => [block('b1')]);
  api.fetchPlannerStaff.mockImplementation(async () => ({ plannedIds: [], lastDays: {}, notPlanned: [] }));
  api.fetchTeachers.mockImplementation(async () => []);
  api.fetchPlaceholders.mockImplementation(async () => []);
});

describe('Planner — saving and loading the week', () => {
  it('a save resolves to the saved timetable — even when the editor has already gone (the save made on leaving)', async () => {
    const h = mount();
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    const saving = h.result.current.save('Term 1', 'd1');
    h.unmount();
    await expect(saving).resolves.toEqual({ id: 'd1', name: 'Term 1', status: 'draft' });
    expect(api.saveTimetable).toHaveBeenCalledWith(expect.objectContaining({ name: 'Term 1', id: 'd1', branchId: 'a' }));
  });

  it('a failed save resolves to nothing and says why — never left hanging', async () => {
    api.saveTimetable.mockRejectedValueOnce(new Error('Name already used'));
    const h = mount();
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    let r: unknown = 'pending';
    await act(async () => { r = await h.result.current.save('Term 1'); });
    expect(r).toBeNull();
    expect(onError).toHaveBeenCalledWith('Name already used');
  });

  it('loading a timetable resolves once its week is fetched — with nothing left out — and the editor then reads exactly that week', async () => {
    const h = mount();
    await waitFor(() => expect(h.result.current.currentBlocks().map(b => b.id)).toEqual(['b1']));
    api.fetchBlocks.mockImplementation(async () => [block('t1'), block('t2')]); // the server now holds the loaded timetable
    api.loadSavedTimetable.mockResolvedValueOnce({ message: 'Timetable loaded', blockCount: 2, leftOut: [] });
    let loaded: unknown = 'pending';
    await act(async () => { loaded = await h.result.current.load('d2'); });
    expect(loaded).toEqual({ leftOut: [], notPlanned: null });
    expect(api.loadSavedTimetable).toHaveBeenCalledWith('d2', expect.anything());
    expect(h.result.current.currentBlocks().map(b => b.id)).toEqual(['t1', 't2']); // already fetched when load resolves
    // The saved timetables are asked for this week (so each says whether it matches the working copy) — and asked again after the load
    expect(api.fetchSavedTimetables).toHaveBeenCalledWith('a', '2000-01-03');
    expect(api.fetchSavedTimetables.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('loading a timetable that held a deleted task resolves to what was left out, by name and count (BR-PLAN-35)', async () => {
    const h = mount();
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    api.loadSavedTimetable.mockResolvedValueOnce({ message: 'Timetable loaded', blockCount: 3, leftOut: [{ name: 'Lunch duty', count: 2 }] });
    let loaded: unknown = 'pending';
    await act(async () => { loaded = await h.result.current.load('past-1'); });
    expect(loaded).toEqual({ leftOut: [{ name: 'Lunch duty', count: 2 }], notPlanned: null });
    expect(onError).not.toHaveBeenCalled();
  });

  it('a failed load resolves to nothing (not an empty list) and says why', async () => {
    api.loadSavedTimetable.mockRejectedValueOnce(new Error('That timetable is gone'));
    const h = mount();
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    let leftOut: unknown = 'pending';
    await act(async () => { leftOut = await h.result.current.load('nope'); });
    expect(leftOut).toBeNull();
    expect(onError).toHaveBeenCalledWith('That timetable is gone');
    expect(h.result.current.currentBlocks().map(b => b.id)).toEqual(['b1']);
  });

  it('clearing the week resolves true once the empty week is fetched — false (with the reason) when it fails, so Start new stops', async () => {
    const h = mount();
    await waitFor(() => expect(h.result.current.blocksFetching).toBe(false));
    api.fetchBlocks.mockImplementation(async () => []);
    let ok: boolean | undefined;
    await act(async () => { ok = await h.result.current.clearAll(); });
    expect(ok).toBe(true);
    expect(api.replaceBlocks).toHaveBeenCalledWith(expect.anything(), 'a', []);
    expect(h.result.current.currentBlocks()).toEqual([]);
    api.replaceBlocks.mockRejectedValueOnce(new Error('Couldn’t clear the week'));
    await act(async () => { ok = await h.result.current.clearAll(); });
    expect(ok).toBe(false);
    expect(onError).toHaveBeenCalledWith('Couldn’t clear the week');
  });

  it('says while the week is being fetched, so the editor waits for it before deciding anything', async () => {
    const waiting: ((b: unknown[]) => void)[] = []; // this branch's week and every branch's
    api.fetchBlocks.mockImplementation(() => new Promise(res => { waiting.push(res); }));
    const h = mount();
    await waitFor(() => expect(h.result.current.blocksFetching).toBe(true));
    await act(async () => { waiting.forEach(arrive => arrive([block('b1')])); });
    await waitFor(() => expect(h.result.current.blocksFetching).toBe(false));
    expect(h.result.current.blocks.map(b => b.id)).toEqual(['b1']);
  });
});

describe('Planner — waiting for the saved timetables', () => {
  it('says while the saved timetables (and whether each matches the working copy) are being fetched', async () => {
    let arrive: (rows: unknown[]) => void = () => {};
    api.fetchSavedTimetables.mockImplementationOnce(() => new Promise(res => { arrive = res; }));
    const h = mount();
    await waitFor(() => expect(h.result.current.savedFetching).toBe(true));
    expect(h.result.current.savedLoaded).toBe(false);
    await act(async () => { arrive([{ id: 'd1', name: 'Term 1', status: 'draft', matchesWorkingCopy: true }]); });
    await waitFor(() => expect(h.result.current.savedFetching).toBe(false));
    expect(h.result.current.savedTimetables.map(t => [t.id, t.matchesWorkingCopy])).toEqual([['d1', true]]);
  });
});

describe('Planner — waiting for the task list', () => {
  it('says the task list is in only once it has arrived — never when it failed to load', async () => {
    let arrive: (rows: unknown[]) => void = () => {};
    api.fetchTasks.mockImplementationOnce(() => new Promise(res => { arrive = res; }));
    const h = mount();
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    expect(h.result.current.tasksLoaded).toBe(false);
    await act(async () => { arrive([{ id: 'lunch', name: 'Lunch duty' }]); });
    await waitFor(() => expect(h.result.current.tasksLoaded).toBe(true));
    h.unmount();

    api.fetchTasks.mockRejectedValueOnce(new Error('offline'));
    const failed = mount();
    await waitFor(() => expect(failed.result.current.loading).toBe(false));
    await waitFor(() => expect(api.fetchTasks).toHaveBeenCalledTimes(2));
    await act(async () => { await new Promise(r => setTimeout(r, 20)); }); // the refusal has settled
    expect(failed.result.current.tasksLoaded).toBe(false);
  });
});

describe('Planner — who is planned (BR-PLAN-60 to 63; ADR 0039)', () => {
  const person = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id[0].toUpperCase() + id.slice(1), color: '#7c3aed', isActive: true, branchIds: ['a'], ...over });
  const at = (id: string, teacherId: string | null, assignedTeacherIds: string[] | null = null) => ({ ...block(id), teacherId, assignedTeacherIds } as unknown as ScheduleBlock);
  beforeEach(() => {
    api.fetchTeachers.mockImplementation(async () => [person('amy'), person('lea'), person('kim'), person('ben', { branchIds: ['b'] }), person('old', { isActive: false })]);
    api.fetchPlaceholders.mockImplementation(async () => [{ id: 'ph-1', name: 'Teacher A', color: '#64748b', branchIds: ['a'] }]);
    api.fetchPlannerStaff.mockImplementation(async () => ({ plannedIds: ['amy', 'ben'], lastDays: { amy: '2026-12-31' }, notPlanned: [{ id: 'lea', reason: 'left' }, { id: 'kim', reason: 'excluded' }] }));
  });

  it('lists only planned staff working at this branch, plus placeholders — leavers, staff switched off and removed records out', async () => {
    const h = mount();
    await waitFor(() => expect(h.result.current.teachers.map(t => t.id).sort()).toEqual(['amy', 'ph-1']));
    expect(h.result.current.lastDays).toEqual({ amy: '2026-12-31' });
    expect(h.result.current.isPlanned('ph-1')).toBe(true);
    expect(h.result.current.isPlanned('lea')).toBe(false);
  });

  it('lists no staff — never everyone — while who is planned can’t be loaded, keeps the placeholders, and says it failed', async () => {
    api.fetchPlannerStaff.mockRejectedValue(new Error('offline'));
    const h = mount();
    await waitFor(() => expect(h.result.current.staffError).toBe(true));
    await waitFor(() => expect(h.result.current.teachers.map(t => t.id)).toEqual(['ph-1']));
    expect(h.result.current.notPlanned.summary).toBeNull(); // no marks from a list it doesn't have
  });

  it('the week counts as loaded only once who is planned is in — so nobody is drawn under “No teacher” for a moment', async () => {
    let arrive: (v: unknown) => void = () => {};
    api.fetchPlannerStaff.mockImplementation(() => new Promise(res => { arrive = res; }));
    const h = mount();
    await waitFor(() => expect(api.fetchBlocks).toHaveBeenCalled());
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    expect(h.result.current.loading).toBe(true);
    await act(async () => { arrive({ plannedIds: ['amy'], lastDays: {}, notPlanned: [] }); });
    await waitFor(() => expect(h.result.current.loading).toBe(false));
  });

  it('marks each block on someone who isn’t planned with who and why — as main teacher or added to a task — never a placeholder’s or an unknown id’s', async () => {
    api.fetchBlocks.mockImplementation(async () => [at('b1', 'lea'), at('b2', 'amy', ['kim']), at('b3', 'ph-1'), at('b4', 'ghost'), at('b5', 'amy'), at('b6', 'lea')]);
    const h = mount();
    await waitFor(() => expect(h.result.current.notPlanned.summary).not.toBeNull());
    expect(Object.fromEntries(h.result.current.notPlanned.byBlock)).toEqual({
      b1: { name: 'Lea', reason: 'left' }, b2: { name: 'Kim', reason: 'excluded' }, b6: { name: 'Lea', reason: 'left' },
    });
    expect(h.result.current.notPlanned.summary).toEqual({ count: 3, people: [
      { id: 'lea', name: 'Lea', reason: 'left', count: 2 }, { id: 'kim', name: 'Kim', reason: 'excluded', count: 1 },
    ] });
  });

  it('marks nothing until the staff list is in too — so a leaver never shows for a moment as “A removed teacher”', async () => {
    let arrive: (v: unknown[]) => void = () => {};
    api.fetchTeachers.mockImplementation(() => new Promise(res => { arrive = res; }));
    api.fetchBlocks.mockImplementation(async () => [at('b1', 'lea')]);
    const h = mount();
    await waitFor(() => expect(api.fetchPlannerStaff).toHaveBeenCalled());
    await act(async () => { await new Promise(r => setTimeout(r, 20)); }); // who is planned and the blocks are in
    expect(h.result.current.notPlanned.byBlock.size).toBe(0);
    await act(async () => { arrive([person('amy'), person('lea')]); });
    await waitFor(() => expect(Object.fromEntries(h.result.current.notPlanned.byBlock)).toEqual({ b1: { name: 'Lea', reason: 'left' } }));
  });

  it('opening a timetable that still has them resolves to who and how many, and asks again who is planned (for the new blocks’ marks)', async () => {
    const h = mount();
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    const before = api.fetchPlannerStaff.mock.calls.length;
    api.loadSavedTimetable.mockResolvedValueOnce({ message: 'Timetable loaded', blockCount: 3, leftOut: [], notPlanned: { count: 2, people: [{ id: 'lea', name: 'Lea', reason: 'left', count: 2 }] } });
    let loaded: unknown;
    await act(async () => { loaded = await h.result.current.load('tt-1'); });
    expect(loaded).toEqual({ leftOut: [], notPlanned: { count: 2, people: [{ id: 'lea', name: 'Lea', reason: 'left', count: 2 }] } });
    await waitFor(() => expect(api.fetchPlannerStaff.mock.calls.length).toBeGreaterThan(before));
  });

  it('a Publish refused for them comes back as who and how many (for its dialog), not as an error — any other failure still says why', async () => {
    const { ApiError } = await import('../../api/client.js');
    const h = mount();
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    const people = [{ id: 'lea', name: 'Lea', reason: 'left', count: 3 }];
    api.publishTimetable.mockRejectedValueOnce(new ApiError('3 blocks are on Lea, who has left.', 409, 'NOT_PLANNED', { code: 'NOT_PLANNED', count: 3, people }));
    let r: unknown;
    await act(async () => { r = await h.result.current.publish('tt-1'); });
    expect(r).toEqual({ notPlanned: { count: 3, people } });
    expect(onError).not.toHaveBeenCalled();
    // A different 409 (a deleted task) is an ordinary refusal.
    api.publishTimetable.mockRejectedValueOnce(new ApiError('This timetable still has “Gate”, which was deleted.', 409));
    await act(async () => { r = await h.result.current.publish('tt-1'); });
    expect(r).toBe(false);
    expect(onError).toHaveBeenCalledWith('This timetable still has “Gate”, which was deleted.');
  });
});
