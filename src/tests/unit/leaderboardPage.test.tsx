import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BoardRow, Standings } from '../../api/points.js';

// Staff app → Leaderboard (points-rewards.md §6.5, BR-PTS-42 to 47; AC-PTS-37 to 39; ADR 0037; UI-CONVENTIONS §5). The
// page shows what the server sends — the top 5, the person's own place, the climbers — and never shames: the owner's
// own row is tinted and marked "You", their place shows under the list only when they're not in it, a viewer (a
// manager, HR) sees a band and the person's place, and someone not on the board is told so. Only the points requests
// are faked (no server here); the page renders for real.

const api = vi.hoisted(() => ({
  boards: {} as Record<'current' | 'previous', Promise<unknown> | unknown>,
  asked: [] as string[],
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchStandings: async (_id: string, period: 'current' | 'previous' = 'current') => { api.asked.push(period); return api.boards[period]; },
  fetchTeacherPoints: async () => ({
    balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, goal: null, pointsLastSeenAt: null, name: 'Amelia',
  }),
}));
const { default: TeacherLeaderboardPage } = await import('../../pages/TeacherLeaderboardPage.js');

const row = (teacherId: string, displayName: string, pts: number, rank: number, over: Partial<BoardRow> = {}): BoardRow =>
  ({ teacherId, displayName, color: '#7c3aed', pts, rank, isNew: false, movement: null, isMe: false, ...over });
const standings = (over: Partial<Standings> = {}): Standings => ({
  period: { start: '2026-12-01', end: '2026-12-31', label: 'December 2026', kind: 'current' },
  rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2), row('t-5', 'Eve', 30, 4)],
  me: null, onBoard: true, climbers: [], team: { totalPts: 160, vsPrevious: 20 }, ...over,
});
const WHO_IS_ON = 'Staff in the first three steps of each career path. Management isn’t included.';

const signedInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
/** Opens Amelia's (t-1's) Leaderboard. */
const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1/leaderboard']}>
      <Routes><Route path="/teachers/:id/leaderboard" element={<TeacherLeaderboardPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const region = (name: string | RegExp) => screen.getByRole('region', { name });

beforeEach(() => {
  api.boards = { current: standings(), previous: standings() };
  api.asked = [];
  signedInAs('t-1');
});

describe('Leaderboard — the owner', () => {
  it('tells someone not on the board that they aren’t, and leaves out the separate who’s-included line', async () => {
    api.boards.current = standings({ onBoard: false, me: null });
    open();
    expect(await screen.findByText('You’re not on the Leaderboard.')).toBeTruthy();
    expect(region('Your place').textContent).toContain('It’s for staff in the first three steps of each career path. Management isn’t included.');
    expect(screen.queryByText(WHO_IS_ON)).toBeNull();
  });

  it('tints the owner’s row in the top 5 and marks it “You”, with no “Your place” card — and says who is included', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-1', 'Amelia', 40, 2, { isMe: true }), row('t-3', 'Cal', 30, 3)] });
    open();
    const top = await screen.findByRole('region', { name: 'Top 5' });
    const mine = within(top).getAllByRole('listitem').find(li => li.textContent?.includes('Amelia'))!;
    expect(within(mine).getByText('You')).toBeTruthy();
    expect(mine.style.background).toBe('rgb(245, 243, 255)');
    const ben = within(top).getAllByRole('listitem').find(li => li.textContent?.includes('Ben'))!;
    expect(ben.style.background).toBe('');
    expect(within(ben).queryByText('You')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Your place' })).toBeNull();
    expect(screen.getByText(WHO_IS_ON)).toBeTruthy();
  });

  it('shows the owner’s place under the list when they’re outside the top 5, with their own drop', async () => {
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true, movement: -2 }) });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).toContain('7th');
    expect(place.textContent).toContain('Amelia');
    expect(place.textContent).toContain('You');
    expect(place.textContent).toContain('Down 2 places since the month before');
    expect(place.textContent).toContain('10 pts');
  });

  it('tells the owner with 0 points “No points yet this month.”, with no rank', async () => {
    api.boards.current = standings({ me: row('t-1', 'Amelia', 0, 0, { isMe: true }) });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).toBe('Your placeNo points yet this month.');
  });
});

describe('Leaderboard — someone looking at another person’s board', () => {
  it('shows the view-only band and “Amelia’s place” — even when Amelia is in the top 5 — with no “You”', async () => {
    signedInAs('t-boss');
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-1', 'Amelia', 40, 2, { isMe: true })] });
    open();
    // “they” until the person's name has loaded, then their name.
    await waitFor(() => expect(screen.getByRole('note').textContent).toBe('Viewing the Leaderboard as Amelia sees it.'));
    const place = await screen.findByRole('region', { name: 'Amelia’s place' });
    expect(place.textContent).toContain('2nd');
    expect(place.textContent).toContain('40 pts');
    expect(screen.queryByText('You')).toBeNull();
  });
});

describe('Leaderboard — the list', () => {
  it('says so when nobody has points yet this month, or none were granted last month', async () => {
    api.boards.current = standings({ rows: [], team: { totalPts: 0, vsPrevious: 0 } });
    api.boards.previous = standings({
      rows: [], period: { start: '2026-11-01', end: '2026-11-30', label: 'November 2026', kind: 'previous' }, team: { totalPts: 0, vsPrevious: 0 },
    });
    open();
    expect(await screen.findByText('No points granted yet this month.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Top 5' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Last month' }));
    expect(await screen.findByText('No points were granted in November.')).toBeTruthy();
  });

  it('gives ranks 1 to 3 a medal disc, and reads each rank out — “1st”, “Joint 2nd” for a shared one', async () => {
    open();
    const items = within(await screen.findByRole('region', { name: 'Top 5' })).getAllByRole('listitem');
    // The rank cell: the number on its disc (hidden from screen readers) and the words a screen reader reads.
    const ranks = items.map(li => {
      const cell = li.querySelector('span')!;
      const disc = cell.querySelector('[aria-hidden]') as HTMLElement;
      return [disc.textContent, disc.style.borderRadius === '999px', cell.textContent!.slice(disc.textContent!.length)];
    });
    expect(ranks).toEqual([['1', true, '1st'], ['2', true, 'Joint 2nd'], ['2', true, 'Joint 2nd'], ['4', false, '4th']]);
  });

  it('keeps the shown month on screen while the other one loads, then shows it', async () => {
    let arrive: (s: Standings) => void = () => {};
    api.boards.previous = new Promise<Standings>(done => { arrive = done; });
    open();
    await screen.findByText('Ben');
    fireEvent.click(screen.getByRole('tab', { name: 'Last month' }));
    expect(api.asked).toContain('previous');
    // Still December's board — no empty card, no spinner — until November arrives.
    expect(screen.getByText('Ben')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Last month' }).getAttribute('aria-selected')).toBe('true');
    await act(async () => {
      arrive(standings({ rows: [row('t-9', 'Zara', 70, 1)], period: { start: '2026-11-01', end: '2026-11-30', label: 'November 2026', kind: 'previous' } }));
    });
    expect(await screen.findByText('Zara')).toBeTruthy();
    expect(screen.queryByText('Ben')).toBeNull();
  });
});

describe('Leaderboard — tapping the Ranking tab again', () => {
  /** What the tab bar does on a second tap of Ranking: the same page again, with "start again" (focusNow) in its state. */
  function RankingTab() {
    const navigate = useNavigate();
    return <button type="button" onClick={() => navigate('/teachers/t-1/leaderboard', { state: { focusNow: Date.now() } })}>Ranking</button>;
  }
  /** Every scroll asked for, and on which box — watched from before the page first draws. */
  let scrolls: { box: HTMLElement; to: ScrollToOptions }[];
  const saved = HTMLElement.prototype.scrollTo;
  beforeEach(() => {
    scrolls = [];
    HTMLElement.prototype.scrollTo = function (this: HTMLElement, to?: ScrollToOptions | number) { scrolls.push({ box: this, to: to as ScrollToOptions }); };
  });
  afterEach(() => { HTMLElement.prototype.scrollTo = saved; });
  /** Amelia's board inside the box that scrolls, as the staff layout has it. */
  function openInScroller() {
    const r = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teachers/t-1/leaderboard']}>
          <div data-testid="scroller" style={{ overflowY: 'auto' }}>
            <Routes><Route path="/teachers/:id/leaderboard" element={<TeacherLeaderboardPage />} /></Routes>
          </div>
          <RankingTab />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    return r;
  }

  it('goes back to This month and scrolls to the top when Ranking is tapped again after picking Last month', async () => {
    openInScroller();
    await screen.findByText('Ben');
    fireEvent.click(screen.getByRole('tab', { name: 'Last month' }));
    expect(screen.getByRole('tab', { name: 'Last month' }).getAttribute('aria-selected')).toBe('true');
    expect(scrolls).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Ranking' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'This month' }).getAttribute('aria-selected')).toBe('true'));
    expect(screen.getByRole('tab', { name: 'Last month' }).getAttribute('aria-selected')).toBe('false');
    // Once, on the box that scrolls — the page itself scrolls inside the layout, not the window.
    expect(scrolls).toHaveLength(1);
    expect(scrolls[0].box).toBe(screen.getByTestId('scroller'));
    expect(scrolls[0].to).toMatchObject({ top: 0 });
  });

  it('doesn’t scroll or change the month on a plain open', async () => {
    openInScroller();
    await screen.findByText('Ben');
    expect(scrolls).toEqual([]);
    expect(screen.getByRole('tab', { name: 'This month' }).getAttribute('aria-selected')).toBe('true');
  });
});
