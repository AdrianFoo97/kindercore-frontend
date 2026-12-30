import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TestToolsPage from '../../pages/TestToolsPage';
import { SETTINGS_GROUPS, itemForPath, searchSettings, visibleGroups } from '../../pages/settings/settingsNav';

// Settings → Test → Seed dummy points (FB-102): the page that runs the backend's dummy-points seed on dev and the test
// site. The real page and the real apiFetch run; only the server is faked (fetch). What the server does: the backend's
// hr.pointsDummy.test.ts.

const OK_MESSAGE = 'Dummy points for 3 staff: 5 grants, 1 deduction, 2 redemptions.';
const NO_STAFF = 'No current staff to give points to. Add staff first.';
const NO_REWARDS = 'No rewards on offer (active and in stock), so no redemptions.';
/** Seeding loses nothing real, so it asks calmly — not the delete tools' warning. */
const CALM_CONFIRM = 'Replace the dummy happiness points? Real happiness points stay as they are.';
const DELETE_WARNING = 'Are you sure? This action is irreversible.';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type Reply = () => Promise<Response>;
let testServer = true;
const okReply: Reply = async () => json(200, { message: OK_MESSAGE, people: 3, grants: 5, deductions: 1, redemptions: 2, openings: 0 });
let seedReply: Reply = okReply;
const calls: { url: string; method: string }[] = [];

beforeEach(() => {
  testServer = true;
  seedReply = okReply;
  calls.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET' });
    if (url.endsWith('/api/admin/test-runner')) return testServer ? json(200, { enabled: true, files: [], run: null }) : json(404, { message: 'Not found' });
    if (url.endsWith('/api/points/seed-dummy')) return seedReply();
    return new Promise<Response>(() => {});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // What the points screens have cached, and something that isn't points.
  client.setQueryData(['points-standings', 'month'], { rows: [] });
  client.setQueryData(['points-teacher', 't-1'], { balance: 0 });
  client.setQueryData(['leads'], []);
  render(<QueryClientProvider client={client}><TestToolsPage tool="seed-points" /></QueryClientProvider>);
  return client;
}
const seedButton = () => screen.findByRole('button', { name: 'Seed dummy happiness points' });
async function confirm() {
  fireEvent.click(await seedButton());
  expect(screen.getByText(CALM_CONFIRM)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Yes, seed dummy happiness points' }));
}

describe('Settings → Test → Seed dummy points', () => {
  it('says what it does, and asks calmly before seeding — not the delete warning — and Cancel sends nothing', async () => {
    open();
    expect(screen.getByRole('heading', { name: 'Seed dummy happiness points' })).toBeTruthy();
    expect(screen.getByText('Gives everyone who hasn’t left happiness points for last month and this month, a few deductions and up to 4 reward redemptions. Earlier dummy happiness points are replaced; real happiness points stay as they are.')).toBeTruthy();
    fireEvent.click(await seedButton());
    expect(screen.getByText(CALM_CONFIRM)).toBeTruthy();
    expect(screen.queryByText(DELETE_WARNING)).toBeNull();
    expect(screen.getByRole('button', { name: 'Yes, seed dummy happiness points' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await seedButton()).toBeTruthy();
    expect(calls.some(c => c.url.endsWith('/api/points/seed-dummy'))).toBe(false);
  });

  it('shows “Seeding…” while it runs, then the server’s message', async () => {
    let finish!: (r: Response) => void;
    seedReply = () => new Promise<Response>(resolve => { finish = resolve; });
    open();
    await confirm();
    expect(await screen.findByText('Seeding…')).toBeTruthy();
    expect(screen.queryByText('Deleting…')).toBeNull();
    finish(json(200, { message: OK_MESSAGE, people: 3, grants: 5, deductions: 1, redemptions: 2, openings: 0 }));
    expect(await screen.findByText(OK_MESSAGE)).toBeTruthy();
    expect(screen.queryByText('Seeding…')).toBeNull();
    expect(calls.filter(c => c.url.endsWith('/api/points/seed-dummy')).map(c => c.method)).toEqual(['POST']);
  });

  it('offers “Seed again” afterwards, which asks again before running a second time', async () => {
    open();
    await confirm();
    await screen.findByText(OK_MESSAGE);
    fireEvent.click(screen.getByRole('button', { name: 'Seed again' }));
    expect(screen.getByText(CALM_CONFIRM)).toBeTruthy();
    expect(calls.filter(c => c.url.endsWith('/api/points/seed-dummy'))).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, seed dummy happiness points' }));
    await waitFor(() => expect(calls.filter(c => c.url.endsWith('/api/points/seed-dummy'))).toHaveLength(2));
    expect(await screen.findByText(OK_MESSAGE)).toBeTruthy();
  });

  it('keeps the delete tools as they were: the warning, “Deleting…”, and no “run again”', async () => {
    let finish!: (r: Response) => void;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('/api/admin/test-runner')) return json(200, { enabled: true, files: [], run: null });
      return new Promise<Response>(resolve => { finish = resolve; });
    }));
    render(<QueryClientProvider client={new QueryClient()}><TestToolsPage tool="reset-leads" /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Reset All Leads' }));
    expect(screen.getByText(DELETE_WARNING)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete all leads' }));
    expect(await screen.findByText('Deleting…')).toBeTruthy();
    finish(new Response(null, { status: 204 }));
    expect(await screen.findByText('All leads have been deleted.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it('shows the server’s note under the message, in a line of its own, when no reward is on offer', async () => {
    seedReply = async () => json(200, { message: OK_MESSAGE, note: NO_REWARDS, people: 3, grants: 5, deductions: 1, redemptions: 0, openings: 0 });
    open();
    await confirm();
    const note = await screen.findByText(NO_REWARDS);
    const message = screen.getByText(OK_MESSAGE);
    expect(note.tagName).toBe('P');
    expect(message.tagName).toBe('P');
    expect(note).not.toBe(message);
    expect(message.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the server’s reason when there is nobody to give points to', async () => {
    seedReply = async () => json(400, { message: NO_STAFF });
    open();
    await confirm();
    expect(await screen.findByText(NO_STAFF)).toBeTruthy();
  });

  it('refreshes every points screen afterwards — and nothing else', async () => {
    seedReply = async () => json(200, { message: OK_MESSAGE, people: 3, grants: 5, deductions: 1, redemptions: 2, openings: 0 });
    const client = open();
    await confirm();
    await screen.findByText(OK_MESSAGE);
    expect(client.getQueryState(['points-standings', 'month'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['points-teacher', 't-1'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['leads'])?.isInvalidated).toBe(false);
  });

  it('refreshes nothing when the seed is refused', async () => {
    seedReply = async () => json(400, { message: NO_STAFF });
    const client = open();
    await confirm();
    await screen.findByText(NO_STAFF);
    expect(client.getQueryState(['points-standings', 'month'])?.isInvalidated).toBe(false);
  });

  it('offers no button on a server without the test tools (production) — only the notice', async () => {
    testServer = false;
    open();
    expect(await screen.findByText('This tool is only available on the test server, so live data can\'t be wiped by mistake.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });

  it('is listed in Settings only on the test server, found by “leaderboard” or “redemptions”', () => {
    const item = SETTINGS_GROUPS.flatMap(g => g.items).find(i => i.key === 'seed-points')!;
    expect(item).toMatchObject({ label: 'Seed dummy happiness points', to: '/settings/test/seed-points', testServerOnly: true });
    expect(item.danger).toBeFalsy();
    expect(visibleGroups(false).flatMap(g => g.items).some(i => i.key === 'seed-points')).toBe(false);
    expect(visibleGroups(true).flatMap(g => g.items).some(i => i.key === 'seed-points')).toBe(true);
    expect(itemForPath('/settings/test/seed-points')?.key).toBe('seed-points');
    expect(searchSettings('leaderboard', visibleGroups(true)).map(r => r.item.key)).toContain('seed-points');
    expect(searchSettings('redemptions', visibleGroups(true)).map(r => r.item.key)).toContain('seed-points');
    expect(searchSettings('redemptions', visibleGroups(false)).map(r => r.item.key)).not.toContain('seed-points');
  });
});
