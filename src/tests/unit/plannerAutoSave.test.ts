import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { AUTOSAVE_DELAY_MS, draftName, saveTarget, useAutoSave } from '../../pages/planner/useAutoSave';
import { LOADED_MARK_MS, markLoaded, readSynced } from '../../pages/planner/openTimetable';
import { snapshotKey, snapshotOf } from '../../pages/planner/undoHistory';
import type { ScheduleBlock } from '../../types/index';

// Planner → every change is saved as a draft; the published timetable only changes by Publish.

describe('Planner — auto-save as a draft', () => {
  const now = new Date('2026-11-27T07:15:00Z');

  it('saves over the open draft, starts a new draft when nothing is open, and never changes the published one', () => {
    expect(saveTarget({ id: 'd1', name: 'Term 1' }, 'draft', now)).toEqual({ name: 'Term 1', id: 'd1' });
    expect(saveTarget(null, null, now)).toEqual({ name: draftName(now) });
    expect(saveTarget({ id: 'p1', name: 'Term 1' }, 'published', now)).toEqual({ name: 'Term 1 (draft)' });
  });

  it('names a new draft by when it was started', () => {
    expect(draftName(now)).toMatch(/^Draft · 27 Nov, /);
  });
});

describe('Planner — auto-save keeps the working copy in step', () => {
  const block = (id: string, startMinute = 540) => ({ id, dayOfWeek: 0, startMinute, durationMinutes: 60, teacherId: null, subjectId: null, classroomId: null, taskId: null } as unknown as ScheduleBlock);
  const week = [block('b1')];
  const changed = [block('b1', 600)];
  const keyOf = (blocks: ScheduleBlock[]) => snapshotKey(snapshotOf(blocks));
  const open = { id: 'd1', name: 'Term 1' };
  let save: ReturnType<typeof vi.fn<(name: string, id?: string) => Promise<{ id: string; name: string } | null>>>;
  /** As the editor does: mounted while the week is still loading, then ready with `blocks`. */
  const hook = (blocks: ScheduleBlock[]) => {
    const h = renderHook(p => useAutoSave({ branchId: 'a', ready: p.ready, blocks: p.blocks, open, status: 'draft', save, onNewDraft: () => {} }), { initialProps: { blocks: [] as ScheduleBlock[], ready: false } });
    h.rerender({ blocks, ready: true });
    return { ...h, rerender: (p: { blocks: ScheduleBlock[] }) => h.rerender({ ...p, ready: true }) };
  };

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    save = vi.fn(async (name: string, id?: string) => ({ id: id ?? 'new', name }));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('after starting from a given week (opened, or a fresh start), that week isn’t a change — and the very next change is saved', async () => {
    const h = hook(week);
    const loaded = [block('t1'), block('t2', 660)];
    // File → Open: the loaded week is already on screen when the editor starts from it (load waits for it)
    h.rerender({ blocks: loaded });
    let k = '';
    act(() => { k = h.result.current.startFrom(loaded); });
    expect(k).toBe(keyOf(loaded)); // the key the editor records as in step with the opened timetable
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS); });
    expect(save).not.toHaveBeenCalled(); // the opened week itself isn't saved back
    h.rerender({ blocks: [block('t1', 600), block('t2', 660)] }); // the first change after opening
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS); });
    expect(save).toHaveBeenCalledTimes(1);
    // Start new: the emptied week is on screen, then the first lesson placed is saved — never taken as the new starting point
    h.rerender({ blocks: [] });
    act(() => { h.result.current.startFrom([]); });
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS); });
    expect(save).toHaveBeenCalledTimes(1);
    h.rerender({ blocks: [block('n1')] });
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS); });
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('saves the first change even when the week was already there when the editor opened', async () => {
    const h = renderHook(p => useAutoSave({ branchId: 'a', ready: true, blocks: p.blocks, open, status: 'draft', save, onNewDraft: () => {} }), { initialProps: { blocks: week } });
    h.rerender({ blocks: changed });
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS); });
    expect(save).toHaveBeenCalledWith('Term 1', 'd1');
  });

  it('saves a change a moment later and records the working copy as exactly that saved draft', async () => {
    const h = hook(week);
    h.rerender({ blocks: changed });
    expect(save).not.toHaveBeenCalled(); // waits for the burst of changes to end
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS); });
    expect(save).toHaveBeenCalledWith('Term 1', 'd1');
    expect(readSynced('a')).toEqual({ id: 'd1', key: keyOf(changed) });
    expect(h.result.current.state).toBe('saved');
  });

  it('records nothing when the save fails — the home page will ask before replacing it', async () => {
    save.mockResolvedValue(null);
    const h = hook(week);
    h.rerender({ blocks: changed });
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS); });
    expect(readSynced('a')).toBeNull();
    expect(h.result.current.state).toBe('error');
  });

  it('just after a timetable is opened, records the loaded week as in step with it — without saving', () => {
    markLoaded('a', 'd1');
    hook(week);
    expect(readSynced('a')).toEqual({ id: 'd1', key: keyOf(week) });
    expect(localStorage.getItem('kc-planner-loaded:a')).toBeNull(); // the mark is used once
    expect(save).not.toHaveBeenCalled();
  });

  it('an old “just opened” mark (e.g. from a tab closed before the editor opened) never makes the week count as saved', () => {
    markLoaded('a', 'd1', Date.now() - LOADED_MARK_MS - 1);
    hook(week);
    expect(readSynced('a')).toBeNull();
    expect(localStorage.getItem('kc-planner-loaded:a')).toBeNull(); // cleared all the same
  });

  it('records nothing after a load when another timetable is open', () => {
    markLoaded('a', 'd2');
    hook(week);
    expect(readSynced('a')).toBeNull();
  });

  it('leaving the editor saves a change still waiting — it’s never dropped', async () => {
    const h = hook(week);
    h.rerender({ blocks: changed });
    await act(async () => { h.unmount(); await vi.advanceTimersByTimeAsync(0); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('Term 1', 'd1');
  });

  it('closing or leaving the page saves a change still waiting; with nothing waiting it saves nothing', async () => {
    const h = hook(week);
    await act(async () => { window.dispatchEvent(new Event('pagehide')); await vi.advanceTimersByTimeAsync(0); });
    expect(save).not.toHaveBeenCalled();
    h.rerender({ blocks: changed });
    await act(async () => { window.dispatchEvent(new Event('pagehide')); await vi.advanceTimersByTimeAsync(0); });
    expect(save).toHaveBeenCalledTimes(1);
  });
});
