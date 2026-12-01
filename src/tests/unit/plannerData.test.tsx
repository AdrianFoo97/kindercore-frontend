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
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  ...api,
  fetchTeachers: async () => [], fetchPlaceholders: async () => [], fetchClassrooms: async () => [], fetchSubjects: async () => [],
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
    let leftOut: unknown = 'pending';
    await act(async () => { leftOut = await h.result.current.load('d2'); });
    expect(leftOut).toEqual([]);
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
    let leftOut: unknown = 'pending';
    await act(async () => { leftOut = await h.result.current.load('past-1'); });
    expect(leftOut).toEqual([{ name: 'Lunch duty', count: 2 }]);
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
