import { describe, it, expect, vi, afterEach } from 'vitest';
import { saveTimetable } from '../../api/planner';

// Planner → saving the week: the save made as the page closes must reach the server.

afterEach(() => { vi.unstubAllGlobals(); });

describe('Planner — saving the week', () => {
  it('sends the save so it survives the page closing (keepalive), signed in and from the app', async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ id: 'd1', name: 'Term 1', status: 'draft', blockCount: 3 }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    await expect(saveTimetable({ name: 'Term 1', weekDate: '2000-01-03', branchId: 'a', id: 'd1' })).resolves.toMatchObject({ id: 'd1' });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/planner\/timetables$/);
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'include' });
    expect(JSON.parse(init!.body as string)).toEqual({ name: 'Term 1', weekDate: '2000-01-03', branchId: 'a', id: 'd1' });
  });
});
