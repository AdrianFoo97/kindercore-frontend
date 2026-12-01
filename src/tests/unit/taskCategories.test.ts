import { describe, it, expect, vi, afterEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { deleteTaskCategory, invalidateTaskData } from '../../api/taskCategories';
import { MAX_CATEGORY_NAME, categoryFormProblem, taskCountText } from '../../pages/settings/taskCategories';
import { dropped, moved } from '../../utils/listOrder';
import { nameKey } from '../../utils/nameKey';

// Settings → Task categories: the page's own rules — a name that's unique in the school (capitals and spaces don't
// count) and never cut, the task count, and moving a category up / down or by dragging.

const list = [{ id: 'teaching', name: 'Teaching' }, { id: 'duty', name: 'Duty' }, { id: 'break', name: 'Break' }];
const names = (l: { name: string }[] | null) => l?.map(c => c.name) ?? null;

describe('Settings → Task categories — the rules', () => {
  it('reads names the way people do: capitals and extra spaces don’t make a different name', () => {
    expect(nameKey('  Gate   Duty ')).toBe('gate duty');
    expect(nameKey('BREAK')).toBe(nameKey(' break '));
    expect(nameKey('Break time')).not.toBe(nameKey('Breaktime'));
  });

  it('keeps Save off with the reason for a blank name, a name another category has (“ break ”), or one over 60 characters — never changing what was typed', () => {
    expect(categoryFormProblem('', list, null)).toBe('Give the category a name.');
    expect(categoryFormProblem('   ', list, null)).toBe('Give the category a name.');
    expect(categoryFormProblem(' break ', list, null)).toBe('There’s already a category called Break.');
    expect(categoryFormProblem('x'.repeat(MAX_CATEGORY_NAME + 1), list, null)).toBe('Keep the name to 60 characters.');
    expect(categoryFormProblem('x'.repeat(MAX_CATEGORY_NAME), list, null)).toBeNull();
    expect(categoryFormProblem('Training', list, null)).toBeNull();
  });

  it('lets a category being edited keep (or re-case) its own name, but not take another’s', () => {
    expect(categoryFormProblem('BREAK', list, 'break')).toBeNull();
    expect(categoryFormProblem('Duty', list, 'break')).toBe('There’s already a category called Duty.');
  });

  it('says how many tasks use a category in words', () => {
    expect([0, 1, 3].map(taskCountText)).toEqual(['No tasks', '1 task', '3 tasks']);
  });

  it('moves a category one place up or down — not past either end — without changing the list it was given', () => {
    expect(names(moved(list, 'break', -1))).toEqual(['Teaching', 'Break', 'Duty']);
    expect(names(moved(list, 'teaching', 1))).toEqual(['Duty', 'Teaching', 'Break']);
    expect(moved(list, 'teaching', -1)).toBeNull();
    expect(moved(list, 'break', 1)).toBeNull();
    expect(moved(list, 'gone', 1)).toBeNull();
    expect(names(list)).toEqual(['Teaching', 'Duty', 'Break']);
  });

  it('drags a category onto another’s place — up or down the list; dropping it on itself moves nothing', () => {
    expect(names(dropped(list, 'break', 'teaching'))).toEqual(['Break', 'Teaching', 'Duty']);
    expect(names(dropped(list, 'teaching', 'break'))).toEqual(['Duty', 'Break', 'Teaching']);
    expect(dropped(list, 'duty', 'duty')).toBeNull();
    expect(dropped(list, 'gone', 'duty')).toBeNull();
    expect(names(list)).toEqual(['Teaching', 'Duty', 'Break']);
  });
});

describe('Task categories — talking to the server', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('deletes a category with the category its tasks move to — or none when no task uses it', async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ moved: 2 }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    await expect(deleteTaskCategory('duty', 'other cat')).resolves.toEqual({ moved: 2 });
    await deleteTaskCategory('break');
    expect(fetch.mock.calls.map(([url, init]) => [String(url).replace(/^.*\/api\//, '/api/'), init?.method])).toEqual([
      ['/api/planner/task-categories/duty?moveTo=other%20cat', 'DELETE'], ['/api/planner/task-categories/break', 'DELETE'],
    ]);
  });

  it('after a category or task change, refreshes everything that shows a task’s colour — the Planner, the staff timetables, saved timetables', async () => {
    const qc = new QueryClient();
    const refreshed = vi.spyOn(qc, 'invalidateQueries');
    await invalidateTaskData(qc);
    expect(refreshed.mock.calls.map(([f]) => (f as { queryKey: string[] }).queryKey[0]).sort()).toEqual(
      ['class-timetable', 'planner-blocks', 'planner-task-categories', 'planner-tasks', 'saved-timetables', 'staff-timetable'],
    );
  });
});
