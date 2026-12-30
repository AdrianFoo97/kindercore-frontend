import { describe, it, expect, vi } from 'vitest';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';

// The shared "Couldn’t load …" card's state (useFailedLoad.ts): the card is only for a load that left nothing to show.
// React Query 5 turns a query with no data back to pending with no error while it refetches, so "failed" is remembered by
// the error's time (errorUpdatedAt) until data arrives. A failed refresh of what is already on screen is never "failed":
// the rows (or the form someone is typing in) stay, and the page adds its own "Couldn’t refresh …" line (UI-CONVENTIONS
// §5; staff-noticeboard.md §15). Read here as a plain function of the query.

type Q = Parameters<typeof useFailedLoad>[0];
const query = (over: Partial<Q> & { isError?: boolean }): Q => ({
  data: undefined, errorUpdatedAt: 0, isFetching: false, refetch: vi.fn(async () => ({}) as never), ...over,
});

describe('A failed load and its Retry — the “Couldn’t load …” card', () => {
  it('shows the card when the first load failed, and keeps it saying “Trying again…” while Retry reads again', () => {
    expect(useFailedLoad(query({ errorUpdatedAt: 1, isError: true }))).toMatchObject({ failed: true, retrying: false });
    // During the retry React Query has cleared the error (no data yet): the card stays, busy.
    expect(useFailedLoad(query({ errorUpdatedAt: 1, isError: false, isFetching: true }))).toMatchObject({ failed: true, retrying: true });
  });

  it('never shows the card for a failed refresh of what is already on screen — the rows or the form stay', () => {
    const rows = [{ id: 'n1' }];
    expect(useFailedLoad(query({ data: rows, errorUpdatedAt: 1, isError: true }))).toMatchObject({ failed: false, retrying: false });
    expect(useFailedLoad(query({ data: rows, errorUpdatedAt: 1, isError: true, isFetching: true }))).toMatchObject({ failed: false, retrying: false });
    expect(useFailedLoad(query({ data: { title: 'Fire drill' }, errorUpdatedAt: 1, isError: true }))).toMatchObject({ failed: false });
  });

  it('is neither failed nor “Trying again…” while a first load or a refresh simply runs', () => {
    expect(useFailedLoad(query({ isFetching: true }))).toMatchObject({ failed: false, retrying: false });
    expect(useFailedLoad(query({ data: [], isFetching: true }))).toMatchObject({ failed: false, retrying: false });
  });

  it('reads it again once per Retry', () => {
    const q = query({ errorUpdatedAt: 1, isError: true });
    useFailedLoad(q).retry();
    expect(q.refetch).toHaveBeenCalledTimes(1);
  });

  it('for a page that needs two reads, reads again only the one that failed', () => {
    const came = query({ data: { balance: 500 } });
    const down = query({ errorUpdatedAt: 1, isError: true });
    const load = useFailedLoad(came, down);
    expect(load.failed).toBe(true);
    load.retry();
    expect([vi.mocked(came.refetch).mock.calls.length, vi.mocked(down.refetch).mock.calls.length]).toEqual([0, 1]);
  });
});
