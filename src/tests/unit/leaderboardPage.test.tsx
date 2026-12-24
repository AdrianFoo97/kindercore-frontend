import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BoardPeriod, BoardRow, Standings } from '../../api/points.js';

// Staff app → Leaderboard (points-rewards.md BR-PTS-18, 42 to 47, 49, 52 to 56; AC-PTS-12, 37 to 39, 48, 49, 52;
// ADR 0037; UI-CONVENTIONS §5). The page shows what the server sends — the top 4 (the first three on a podium, 2nd left,
// 1st middle, 3rd right), the person's own place, this month's climbers, the team total — and never shames: the owner's
// own row is tinted and marked "You", their place shows under the list only when they're not in it, a viewer (a manager,
// HR) sees a band and the person's place, and someone not on the board is told so; no note says who the board is for
// (BR-PTS-47). Two periods: This month and All time (no movement, "New", climbers or team total — AC-PTS-48, 146). Only
// the points requests are faked (no server here); the page renders for real.

const api = vi.hoisted(() => ({
  boards: {} as Record<'current' | 'all', Promise<unknown> | unknown>,
  asked: [] as string[],
  /** The links asked for, and what each answers (a photo, or a failure). */
  photosAsked: [] as string[],
  photo: (_url: string): Promise<Blob> => Promise.reject(new Error('no photo in this test')),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchStandings: async (_id: string, period: BoardPeriod = 'current') => { api.asked.push(period); return api.boards[period]; },
  fetchBoardPhoto: (url: string) => { api.photosAsked.push(url); return api.photo(url); },
  fetchTeacherPoints: async () => ({
    balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia',
  }),
}));
const { default: TeacherLeaderboardPage } = await import('../../pages/TeacherLeaderboardPage.js');

/** A row whose real name is its display name unless the test says otherwise. */
const row = (teacherId: string, displayName: string, pts: number, rank: number, over: Partial<BoardRow> = {}): BoardRow =>
  ({ teacherId, displayName, realName: displayName, color: '#7c3aed', photo: null, pts, rank, isNew: false, movement: null, isMe: false, knownFor: null, ...over });
const DECEMBER = { start: '2026-12-01', end: '2026-12-31', label: 'December 2026', kind: 'current' } as const;
const ALL_TIME = { start: null, end: '2026-12-16', label: 'All time', kind: 'all' } as const;
const standings = (over: Partial<Standings> = {}): Standings => ({
  period: DECEMBER,
  rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2), row('t-5', 'Eve', 30, 4)],
  me: null, onBoard: true, toNext: null, climbers: [], team: { totalPts: 160, vsPrevious: 20 }, ...over,
});
const allTime = (over: Partial<Standings> = {}): Standings => standings({ period: ALL_TIME, team: { totalPts: 900, vsPrevious: null }, ...over });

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
const tab = (name: string) => screen.getByRole('tab', { name });

/** The podium's places in reading (DOM) order: what is read out, which column it stands in, avatar size, medal disc. */
async function podium() {
  const top = await screen.findByRole('region', { name: 'Top 4' });
  const items = [...top.querySelector('ol')!.children] as HTMLElement[];
  return items.map(li => {
    const art = li.children[1] as HTMLElement; // the avatar and its medal disc, hidden from screen readers
    const avatar = art.children[0] as HTMLElement;
    const disc = art.children[1] as HTMLElement | undefined;
    return {
      li, spoken: li.children[0].textContent, column: li.style.gridColumn, size: avatar.style.width,
      medal: disc ? `${disc.textContent} ${disc.style.borderColor}` : null, text: readOut(li),
    };
  });
}
/** What a screen reader reads out: the text, leaving out anything hidden from it (avatar initials, rank digits). */
const readOut = (el: Element): string => [...el.childNodes].map(n =>
  n.nodeType === Node.TEXT_NODE ? n.textContent : (n as Element).getAttribute('aria-hidden') === 'true' ? '' : readOut(n as Element)).join('');
/** The rows below the podium (4th — everyone tied at 4th — and podium overflow on a tie). */
const listedBelow = (top: HTMLElement) => [...(top.querySelector('ul')?.children ?? [])] as HTMLElement[];
const GOLD = 'rgb(252, 211, 77)';
const SILVER = 'rgb(203, 213, 225)';
const BRONZE = 'rgb(253, 186, 116)';

beforeEach(() => {
  api.boards = { current: standings(), all: allTime() };
  api.asked = [];
  api.photosAsked = [];
  signedInAs('t-1');
});

describe('Leaderboard — the periods', () => {
  it('opens on This month and offers only This month and All time — no Last month (AC-PTS-12)', async () => {
    open();
    await screen.findByText('Ben');
    expect(screen.getAllByRole('tab').map(t => [t.textContent, t.getAttribute('aria-selected')])).toEqual([
      ['This month', 'true'], ['All time', 'false'],
    ]);
    expect(screen.queryByText(/Last month/)).toBeNull();
    expect(api.asked).toEqual(['current']);
  });

  it('shows no rise, drop, “New”, climbers or team total on All time — medals still mark 1st to 3rd (AC-PTS-48)', async () => {
    // Even if a board came back with movement, climbers or a team total (the server still sends one), All time shows none.
    api.boards.all = allTime({
      rows: [row('t-2', 'Ben', 500, 1, { movement: 2 }), row('t-3', 'Cal', 400, 2, { isNew: true }), row('t-4', 'Dee', 300, 3),
        row('t-1', 'Amelia', 200, 4, { isMe: true, movement: -1 })],
      climbers: [{ teacherId: 't-2', displayName: 'Ben', realName: 'Ben', color: '#7c3aed', photo: null, movement: 2 }],
    });
    open();
    await screen.findByText('Ben');
    fireEvent.click(tab('All time'));
    expect(await screen.findByText('500 pts')).toBeTruthy();
    expect(screen.queryByText(/Up \d|Down \d|New this month/)).toBeNull();
    expect(screen.queryByRole('region', { name: 'Biggest climbers' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull();
    expect(screen.queryByText(/earned by the team/)).toBeNull();
    expect((await podium()).map(p => p.medal)).toEqual([`1 ${GOLD}`, `2 ${SILVER}`, `3 ${BRONZE}`]);
  });

  it('says so when nobody has points yet this month, or none have been granted at all on All time', async () => {
    api.boards.current = standings({ rows: [], team: { totalPts: 0, vsPrevious: 0 } });
    api.boards.all = allTime({ rows: [], team: { totalPts: 0, vsPrevious: null } });
    open();
    expect(await screen.findByText('No points granted yet this month.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Top 4' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull();
    fireEvent.click(tab('All time'));
    expect(await screen.findByText('No points granted yet.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull();
  });

  it('tells the owner with 0 points “No points yet.” on All time, and a viewer “Amelia has no points yet.” (AC-PTS-49)', async () => {
    api.boards.all = allTime({ me: row('t-1', 'Amelia', 0, 0, { isMe: true }) });
    const owner = open();
    await screen.findByText('Ben');
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(region('Your place').textContent).toBe('Your placeNo points yet.'));
    owner.unmount();

    signedInAs('t-boss');
    open();
    await screen.findByText('Ben');
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(region('Amelia’s place').textContent).toBe('Amelia’s placeAmelia has no points yet.'));
  });

  it('keeps the shown board on screen, marked busy, while the other period loads — its words still those of the board shown', async () => {
    let arrive: (s: Standings) => void = () => {};
    api.boards.all = new Promise<Standings>(done => { arrive = done; });
    open();
    await screen.findByText('Ben');
    expect(document.querySelector('[aria-busy]')).toBeNull();
    fireEvent.click(tab('All time'));
    expect(api.asked).toContain('all');
    // Still December's board — no empty card, no spinner — until All time arrives, and it says it is updating.
    expect(screen.getByText('Ben')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(tab('All time').getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('[aria-busy="true"]')?.textContent).toContain('Ben');
    expect(region('Team total').textContent).toContain('earned by the team in December · 20 more than November');
    await act(async () => { arrive(allTime({ rows: [row('t-9', 'Zara', 700, 1)] })); });
    expect(await screen.findByText('Zara')).toBeTruthy();
    expect(screen.queryByText('Ben')).toBeNull();
    expect(document.querySelector('[aria-busy]')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull();
  });
});

describe('Leaderboard — the podium', () => {
  it('stands the top 3 on a podium — 2nd on the left, 1st in the middle and bigger, 3rd on the right — read 1st, 2nd, 3rd, with everyone at 4th listed below (AC-PTS-52; user, 2026-12-24: only 1st to 4th)', async () => {
    api.boards.current = standings({
      rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 30, 3), row('t-5', 'Eve', 20, 4), row('t-6', 'Fay', 20, 4)],
    });
    open();
    const places = await podium();
    expect(places.map(p => [p.spoken, p.column, p.size, p.medal])).toEqual([
      ['1st', '2', '64px', `1 ${GOLD}`], ['2nd', '1', '48px', `2 ${SILVER}`], ['3rd', '3', '48px', `3 ${BRONZE}`],
    ]);
    expect(places.map(p => p.text)).toEqual(['1stBen50 pts', '2ndCal40 pts', '3rdDee30 pts']);
    const below = listedBelow(region('Top 4'));
    expect(below.map(readOut)).toEqual(['Joint 4thEve20 pts', 'Joint 4thFay20 pts']);
  });

  it('gives a shared 1st two big gold places, side by side, and moves the next one to 3rd', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 50, 1), row('t-4', 'Dee', 30, 3)] });
    open();
    expect((await podium()).map(p => [p.spoken, p.column, p.size, p.medal])).toEqual([
      ['Joint 1st', '2', '64px', `1 ${GOLD}`], ['Joint 1st', '1', '64px', `1 ${GOLD}`], ['3rd', '3', '48px', `3 ${BRONZE}`],
    ]);
    expect(listedBelow(region('Top 4'))).toEqual([]);
  });

  it('lists a fourth person tied with the podium below it, with their medal and “Joint” read out', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2), row('t-5', 'Eve', 40, 2)] });
    open();
    expect((await podium()).map(p => p.spoken)).toEqual(['1st', 'Joint 2nd', 'Joint 2nd']);
    const [eve] = listedBelow(region('Top 4'));
    expect(readOut(eve)).toBe('Joint 2ndEve40 pts');
    expect((eve.querySelector('[aria-hidden]') as HTMLElement).style.borderColor).toBe(SILVER);
  });

  it('puts one person in the middle and leaves the other steps empty; two people stand in the middle and on the left', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1)] });
    const one = open();
    expect((await podium()).map(p => [p.spoken, p.column])).toEqual([['1st', '2']]);
    expect(region('Top 4').querySelector('ul')).toBeNull();
    one.unmount();

    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2)] });
    open();
    expect((await podium()).map(p => [p.spoken, p.column])).toEqual([['1st', '2'], ['2nd', '1']]);
  });

  it('shows rises and “New” under the podium names on This month', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1, { movement: 2 }), row('t-3', 'Cal', 40, 2, { isNew: true })] });
    open();
    const [ben, cal] = await podium();
    expect(ben.text).toContain('Up 2 places since the month before');
    expect(cal.text).toContain('New this month');
  });

  it('rings each podium avatar in its medal’s colour, its letter lifted clear of the medal', async () => {
    open();
    const [first, second] = await podium();
    const avatar = (p: { li: HTMLElement }) => p.li.children[1].children[0] as HTMLElement;
    expect(avatar(first).style.boxShadow).toBe('0 0 0 2px #fff, 0 0 0 4px #fcd34d');
    expect(avatar(second).style.boxShadow).toBe('0 0 0 2px #fff, 0 0 0 4px #cbd5e1');
    expect([avatar(first).textContent, avatar(first).style.paddingBottom]).toEqual(['B', '8px']);
  });
});

describe('Leaderboard — photos (AC-PTS-53)', () => {
  // jsdom has no blob URLs: each photo gets an address naming whose it is.
  const real = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  beforeAll(() => { URL.createObjectURL = vi.fn((b: Blob | MediaSource) => `blob:${(b as Blob).type}`); URL.revokeObjectURL = vi.fn(); });
  afterAll(() => { URL.createObjectURL = real.create; URL.revokeObjectURL = real.revoke; });
  beforeEach(() => { api.photo = async url => new Blob(['x'], { type: url.split('/')[1] }); });

  /** Their photo: `version` is the upload, `link` the address this viewer was given for it. */
  const photoOf = (who: string, link = 'l1', version = 'v1') => ({ id: `${who}-${version}`, url: `/${who}/${link}` });
  const pictures = (el: Element) => [...el.querySelectorAll('img')].map(i => i.getAttribute('src'));
  const withPhotos = (link = 'l1'): Standings => standings({
    rows: [row('t-2', 'Ben', 50, 1, { photo: photoOf('ben', link) }), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 30, 3), row('t-5', 'Eve', 20, 4, { photo: photoOf('eve', link) }), row('t-6', 'Fay', 20, 4)],
    me: row('t-1', 'Amelia', 5, 6, { isMe: true, photo: photoOf('amelia', link) }),
    climbers: [{ teacherId: 't-7', displayName: 'Gus', realName: 'Gus', color: '#7c3aed', photo: photoOf('gus', link), movement: 1 }, { teacherId: 't-8', displayName: 'Hal', realName: 'Hal', color: '#7c3aed', photo: null, movement: 1 }],
  });

  it('shows each person’s own photo on the podium, in the list, in your place and among the climbers — and the initial of anyone without one', async () => {
    api.boards.current = withPhotos();
    open();
    const places = await podium();
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(4));
    expect(places.map(p => pictures(p.li))).toEqual([['blob:ben'], [], []]);
    expect(places[1].li.children[1].children[0].textContent).toBe('C'); // Cal has no photo
    expect(listedBelow(region('Top 4')).map(pictures)).toEqual([['blob:eve'], []]);
    expect(pictures(region('Your place'))).toEqual(['blob:amelia']);
    expect(pictures(region('Biggest climbers'))).toEqual(['blob:gus']);
    expect(api.photosAsked.sort()).toEqual(['/amelia/l1', '/ben/l1', '/eve/l1', '/gus/l1']); // nothing asked for Cal, Dee, Fay or Hal
  });

  it('shows the initial, never an error, when a photo can’t be loaded', async () => {
    api.boards.current = withPhotos();
    api.photo = async url => { if (url.startsWith('/ben')) throw new Error('403'); return new Blob(['x'], { type: url.split('/')[1] }); };
    open();
    const [ben] = await podium();
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(3));
    expect(pictures(ben.li)).toEqual([]);
    expect(ben.li.children[1].children[0].textContent).toBe('B');
    expect(screen.queryByText(/Couldn’t load/)).toBeNull();
  });

  it('doesn’t download the photos again when the other period gives a new link to the same ones', async () => {
    api.boards.current = withPhotos('l1');
    api.boards.all = { ...withPhotos('l2'), period: ALL_TIME, climbers: [], team: null };
    open();
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(4));
    const asked = [...api.photosAsked];
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Biggest climbers' })).toBeNull());
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(3));
    expect(api.photosAsked).toEqual(asked);
  });
});

describe('Leaderboard — names', () => {
  it('shows the display name, with the real name smaller below it only when they differ — on the podium, the list, the climbers and your place', async () => {
    api.boards.current = standings({
      rows: [
        row('t-2', 'Annie', 50, 1, { realName: 'Ann Tan' }), row('t-3', 'Ben Lim', 40, 2), row('t-4', ' ben lee', 30, 3, { realName: 'Ben Lee ' }),
        row('t-5', 'Cee', 20, 4, { realName: 'Cal Ng' }),
      ],
      climbers: [{ teacherId: 't-6', displayName: 'Dee', realName: 'Deepa Rao', color: '#7c3aed', photo: null, movement: 3 }],
      me: row('t-1', 'Mel', 10, 7, { isMe: true, realName: 'Amelia Lim' }),
    });
    open();
    const [annie, ben, benLee] = await podium();
    expect(within(annie.li).getByText('Annie')).toBeTruthy();
    const real = within(annie.li).getByText('Ann Tan');
    expect(real.style.fontSize).toBe('13px');
    // The same name — even in other letter case or with spaces around it — shows once.
    expect(ben.text).toBe('2ndBen Lim40 pts');
    expect(within(benLee.li).queryByText('Ben Lee')).toBeNull();
    expect(listedBelow(region('Top 4'))[0].textContent).toContain('CeeCal Ng');
    expect(region('Biggest climbers').textContent).toContain('DeeDeepa Rao');
    expect(region('Your place').textContent).toContain('MelYouAmelia Lim');
  });
});

describe('Leaderboard — climbers and the team total', () => {
  const CLIMBERS = [
    { teacherId: 't-1', displayName: 'Amelia', realName: 'Amelia', color: '#7c3aed', photo: null, movement: 3 },
    { teacherId: 't-7', displayName: 'Gus', realName: 'Gus', color: '#7c3aed', photo: null, movement: 1 },
  ];

  it('lists this month’s climbers — “Up 3 places”, “Up 1 place” — marking the owner’s own “You”, then the team total', async () => {
    api.boards.current = standings({ climbers: CLIMBERS });
    open();
    const climbers = await screen.findByRole('region', { name: 'Biggest climbers' });
    const items = within(climbers).getAllByRole('listitem');
    expect(items.map(readOut)).toEqual(['AmeliaYou Up 3 places', 'Gus Up 1 place']);
    // Order on the page: the top 4, the climbers, then the team card.
    const team = region('Team total');
    expect(region('Top 4').compareDocumentPosition(climbers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(climbers.compareDocumentPosition(team) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(team.textContent).toBe('160 ptsearned by the team in December · 20 more than November');
  });

  it('shows the team total on This month against last month, and none on All time even though the server still sends one — back again on This month (AC-PTS-146)', async () => {
    open();
    expect((await screen.findByRole('region', { name: 'Team total' })).textContent).toBe('160 ptsearned by the team in December · 20 more than November');
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull());
    expect(screen.queryByText('900 pts')).toBeNull(); // the server's All time total (900) is in the reply, never on screen
    fireEvent.click(tab('This month'));
    expect((await screen.findByRole('region', { name: 'Team total' })).textContent).toBe('160 ptsearned by the team in December · 20 more than November');
  });

  it('compares the team total with last month in words — more, fewer or the same', async () => {
    for (const [vsPrevious, words] of [
      [1500, '1,500 more than November'], [-20, '20 fewer than November'], [0, 'Same as November'],
    ] as const) {
      api.boards.current = standings({ team: { totalPts: 160, vsPrevious } });
      const page = open();
      expect((await screen.findByRole('region', { name: 'Team total' })).textContent, words).toBe(`160 ptsearned by the team in December · ${words}`);
      page.unmount();
    }
  });

  it('says “earned by the team in December” with no comparison when there is none — “this month” if the month isn’t known', async () => {
    api.boards.current = standings({ team: { totalPts: 160, vsPrevious: null } });
    const page = open();
    expect((await screen.findByRole('region', { name: 'Team total' })).textContent).toBe('160 ptsearned by the team in December');
    page.unmount();

    api.boards.current = standings({ period: { ...DECEMBER, start: null }, team: { totalPts: 160, vsPrevious: 20 } });
    open();
    expect((await screen.findByRole('region', { name: 'Team total' })).textContent).toBe('160 ptsearned by the team this month');
  });

  it('never marks a climber “You” for someone looking at another person’s board', async () => {
    signedInAs('t-boss');
    api.boards.current = standings({ climbers: CLIMBERS });
    open();
    const climbers = await screen.findByRole('region', { name: 'Biggest climbers' });
    expect(within(climbers).queryByText('You')).toBeNull();
    expect(within(climbers).getByText('Amelia')).toBeTruthy();
  });
});

describe('Leaderboard — the owner', () => {
  it('tells someone not on the board that they aren’t, with no note under the board about who is included (BR-PTS-47)', async () => {
    api.boards.current = standings({ onBoard: false, me: null });
    open();
    expect(await screen.findByText('You’re not on the Leaderboard.')).toBeTruthy();
    // Outside their place card, nothing says who the board is for.
    const rest = document.body.textContent!.replace(region('Your place').textContent!, '');
    expect(rest).not.toMatch(/career path|Management/);
  });

  it('tints the owner’s row in the top 4 and marks it “You”, with no “Your place” card — and says nothing about who is included (BR-PTS-47)', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-1', 'Amelia', 40, 2, { isMe: true }), row('t-3', 'Cal', 30, 3)] });
    open();
    const [ben, mine] = await podium();
    expect(within(mine.li).getByText('You')).toBeTruthy();
    expect(mine.li.style.background).toBe('rgb(245, 243, 255)');
    expect(ben.li.style.background).not.toBe('rgb(245, 243, 255)');
    expect(within(ben.li).queryByText('You')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Your place' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/career path|Management/);
  });

  it('tints the owner’s row when it is 4th, below the podium, and keeps its divider inset', async () => {
    api.boards.current = standings({ rows: [...standings().rows.slice(0, 3), row('t-1', 'Amelia', 30, 4, { isMe: true }), row('t-5', 'Eve', 30, 4)] });
    open();
    await podium();
    const [mine, eve] = listedBelow(region('Top 4'));
    expect(mine.style.background).toBe('rgb(245, 243, 255)');
    expect(within(mine).getByText('You')).toBeTruthy();
    expect(eve.style.background).toBe('');
    // The divider is on the row inside the tint, not across it.
    expect(mine.style.borderTop).toBe('');
    const divider = (li: HTMLElement) => (li.firstElementChild as HTMLElement).style.borderTop;
    expect(divider(mine)).toMatch(/^1px solid /);
    expect(divider(mine)).toBe(divider(eve));
  });

  it('shows the owner’s place under the list when they’re outside the top 4, with their own drop', async () => {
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

  it('labels the list “Top 4”', async () => {
    open();
    expect(await screen.findByRole('region', { name: 'Top 4' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Top 5' })).toBeNull();
  });

  it('says under the owner’s place how many more points move them up, and to which place — the number in bold (user, 2026-12-24)', async () => {
    // Tied 4ths on 200 and Amelia on 130, 6th: 71 more puts her ahead of both.
    api.boards.current = standings({ me: row('t-1', 'Amelia', 130, 6, { isMe: true }), toNext: { pts: 71, rank: 4 } });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).toContain('71 more pts to move up to 4th');
    const strong = within(place).getByText('71 more pts');
    expect(strong.tagName).toBe('STRONG');
    expect(strong.style.color).toBe('rgb(109, 40, 217)');
  });

  it('says nothing about moving up when the server sends no gap — 1st, or no points', async () => {
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true }), toNext: null });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).not.toMatch(/more pts|move up/);
    cleanup();
    api.boards.current = standings({ me: row('t-1', 'Amelia', 0, 0, { isMe: true }), toNext: { pts: 5, rank: 3 } });
    open();
    // With no points there's no row, so no gap line either, whatever is sent.
    const none = await screen.findByRole('region', { name: 'Your place' });
    expect(none.textContent).toBe('Your placeNo points yet this month.');
  });
});

describe('Leaderboard — someone looking at another person’s board', () => {
  it('shows a viewer the person’s own gap under “Amelia’s place”: how many more points move Amelia up', async () => {
    signedInAs('t-boss');
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true }), toNext: { pts: 11, rank: 5 } });
    open();
    const place = await screen.findByRole('region', { name: 'Amelia’s place' });
    expect(place.textContent).toContain('11 more pts to move up to 5th');
  });

  it('shows the view-only band and “Amelia’s place” — even when Amelia is in the top 4 — with no “You”', async () => {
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
  it('gives ranks 1 to 3 a medal disc, and reads each rank out — “1st”, “Joint 2nd” for a shared one', async () => {
    open();
    // The podium: 1st, then the two sharing 2nd, each with its disc.
    expect((await podium()).map(p => [p.medal, p.spoken])).toEqual([[`1 ${GOLD}`, '1st'], [`2 ${SILVER}`, 'Joint 2nd'], [`2 ${SILVER}`, 'Joint 2nd']]);
    // Below it, the rank cell: the number (hidden from screen readers) and the words a screen reader reads — 4th has no disc.
    const [fourth] = listedBelow(region('Top 4'));
    const cell = fourth.querySelector('span')!;
    const shown = cell.querySelector('[aria-hidden]') as HTMLElement;
    expect([shown.textContent, shown.style.borderRadius, cell.textContent!.slice(shown.textContent!.length)]).toEqual(['4', '', '4th']);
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

  it('goes back to This month and scrolls to the top when Ranking is tapped again after picking All time', async () => {
    openInScroller();
    await screen.findByText('Ben');
    fireEvent.click(tab('All time'));
    expect(tab('All time').getAttribute('aria-selected')).toBe('true');
    expect(scrolls).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Ranking' }));
    await waitFor(() => expect(tab('This month').getAttribute('aria-selected')).toBe('true'));
    expect(tab('All time').getAttribute('aria-selected')).toBe('false');
    // Once, on the box that scrolls — the page itself scrolls inside the layout, not the window.
    expect(scrolls).toHaveLength(1);
    expect(scrolls[0].box).toBe(screen.getByTestId('scroller'));
    expect(scrolls[0].to).toMatchObject({ top: 0 });
  });

  it('doesn’t scroll or change the month on a plain open', async () => {
    openInScroller();
    await screen.findByText('Ben');
    expect(scrolls).toEqual([]);
    expect(tab('This month').getAttribute('aria-selected')).toBe('true');
  });
});

describe('Leaderboard — who is on it is HR’s tick, and the page never names a rule (BR-PTS-124, 130; AC-PTS-141, 147)', () => {
  const NOT_ON = 'You’re not on the Leaderboard. HR chooses who’s on it. Your points and rewards work as usual.';

  it('tells someone ticked off “You’re not on the Leaderboard. HR chooses who’s on it. Your points and rewards work as usual.” on both periods — never the old “first three steps” sentence', async () => {
    api.boards.current = standings({ onBoard: false, me: null });
    api.boards.all = allTime({ onBoard: false, me: null });
    open();
    expect((await screen.findByRole('region', { name: 'Your place' })).textContent).toBe(`Your place${NOT_ON}`);
    expect(document.body.textContent).not.toMatch(/first three|career|Management/);
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(api.asked).toContain('all'));
    await waitFor(() => expect(document.querySelector('[aria-busy]')).toBeNull());
    expect(region('Your place').textContent).toBe(`Your place${NOT_ON}`);
    expect(document.body.textContent).not.toMatch(/first three|career|Management/);
  });

  it('tells a manager looking at Amelia’s board “Amelia isn’t on the Leaderboard. HR chooses who’s on it.” — without the owner’s line about her points', async () => {
    signedInAs('t-boss');
    api.boards.current = standings({ onBoard: false, me: null });
    open();
    const place = await screen.findByRole('region', { name: 'Amelia’s place' });
    await waitFor(() => expect(place.textContent).toBe('Amelia’s placeAmelia isn’t on the Leaderboard. HR chooses who’s on it.'));
    expect(document.body.textContent).not.toMatch(/Your points and rewards|first three|career|Management/);
  });

  it('says nothing about who is included to someone on the board, on This month or All time (AC-PTS-147)', async () => {
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true }) });
    api.boards.all = allTime({ me: row('t-1', 'Amelia', 10, 7, { isMe: true }) });
    open();
    await screen.findByRole('region', { name: 'Your place' });
    expect(document.body.textContent).not.toMatch(/first three|career|Management|HR chooses|included/);
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(api.asked).toContain('all'));
    await waitFor(() => expect(document.querySelector('[aria-busy]')).toBeNull());
    expect(document.body.textContent).not.toMatch(/first three|career|Management|HR chooses|included/);
  });
});

describe('Leaderboard — what each person is known for (FB-116; ADR 0052; BR-PTS-196)', () => {
  it('shows their top core value’s name, read as “Known for …”, on the podium and in the list — and nothing for someone without one', async () => {
    api.boards.current = standings({
      rows: [
        row('t-2', 'Ben', 50, 1, { knownFor: { name: 'Care', icon: 'hand-heart' } }), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2),
        row('t-5', 'Eve', 30, 4, { knownFor: { name: 'Teamwork', icon: 'retired-icon' } }),
      ],
    });
    open();
    const places = await podium();
    const ben = places.find(p => p.text.includes('Ben'))!;
    expect(ben.text).toContain('Known for Care');
    expect(places.find(p => p.text.includes('Cal'))!.text).not.toContain('Known for');
    const eve = listedBelow(region('Top 4')).find(li => li.textContent!.includes('Eve'))!;
    expect(readOut(eve)).toContain('Known for Teamwork');
    // Only the name — no count or level.
    expect(eve.textContent).not.toMatch(/×|level|moments/i);
    expect(screen.getAllByText(/^Known for$/)).toHaveLength(2);
  });

  it('draws each person’s top value with its own icon beside the name, hidden from screen readers, and the heart for an icon no longer in the set (BR-PTS-275, 277, 278)', async () => {
    api.boards.current = standings({
      rows: [
        row('t-2', 'Ben', 50, 1, { knownFor: { name: 'Care', icon: 'hand-heart' } }), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2),
        row('t-5', 'Eve', 30, 4, { knownFor: { name: 'Teamwork', icon: 'retired-icon' } }),
      ],
    });
    open();
    const places = await podium();
    expect(places).toBeTruthy();
    const benIcon = screen.getByText('Care').parentElement!.querySelector('svg')!;
    expect(benIcon.getAttribute('data-icon')).toBe('hand-holding-heart');
    expect(benIcon.getAttribute('aria-hidden')).toBe('true');
    const eveIcon = screen.getByText('Teamwork').parentElement!.querySelector('svg')!;
    expect(eveIcon.getAttribute('data-icon')).toBe('heart');
  });
});
