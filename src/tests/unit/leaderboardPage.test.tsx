import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { BoardPeriod, BoardRow, Standings } from '../../api/points.js';

// Staff app → Leaderboard (points-rewards.md BR-PTS-18, 42 to 47, 49, 52 to 56; AC-PTS-12, 37 to 39, 48, 49, 52;
// ADR 0037; UI-CONVENTIONS §5). The page shows what the server sends — the top 4 (the first three on a podium, 2nd left,
// 1st middle, 3rd right), the person's own place, this month's climbers, the team total — and never shames: the owner's
// own row is tinted and marked "You", their place shows under the list only when they're not in it, a viewer (a manager,
// HR) sees a band and the person's place, and someone not on the board is told so; no note says who the board is for
// (BR-PTS-47). Two periods: This month (movement and the climber since last week) and All time (since last month, no
// "New" or team total — ADR 0082; AC-PTS-146). Ranks 1 to 4 wear a round rank disc (UI-CONVENTIONS §5). Only
// the points requests are faked (no server here); the page renders for real.

const api = vi.hoisted(() => ({
  boards: {} as Record<'current' | 'all', Promise<unknown> | unknown>,
  asked: [] as string[],
  /** The links asked for, and what each answers (a photo, or a failure). */
  photosAsked: [] as string[],
  photo: (_url: string): Promise<Blob> => Promise.reject(new Error('no photo in this test')),
}));
// jsdom drops a gradient with calc() and env() from a style, so the page is given a plain stand-in it keeps; the real
// gradient is checked on its own below.
vi.mock('../../components/common/teacherPageBg.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../components/common/teacherPageBg.js')>()),
  TEACHER_WASH_FULL: 'rgb(245, 243, 255)',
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
const { RewardsFrame } = await import('../../pages/rewards/rewardsUi.js');
const { teacherTopBar } = await import('../../components/common/TeacherTopBar.js');
const { TEACHER_WASH_FULL } = await vi.importActual<typeof import('../../components/common/teacherPageBg.js')>('../../components/common/teacherPageBg.js');
// The file's first test pays for the page's first, cold render: about 4.5 s alone, so the 5 s default ran out under a
// full run's load (AC-PTS-12 failed twice there, 2026-12-30). Every test here renders the whole page.
vi.setConfig({ testTimeout: 20_000 });

/** A row whose real name is its display name unless the test says otherwise. */
const row = (teacherId: string, displayName: string, pts: number, rank: number, over: Partial<BoardRow> = {}): BoardRow =>
  ({ teacherId, displayName, realName: displayName, color: '#7c3aed', photo: null, pts, rank, isNew: false, movement: null, isMe: false, knownFor: null, ...over });
const DECEMBER = { start: '2026-12-01', end: '2026-12-31', label: 'December 2026', kind: 'current' } as const;
const ALL_TIME = { start: null, end: '2026-12-16', label: 'All time', kind: 'all' } as const;
const standings = (over: Partial<Standings> = {}): Standings => ({
  period: DECEMBER,
  rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2), row('t-5', 'Eve', 30, 4)],
  me: null, onBoard: true, toNext: null, climbers: [], team: { totalPts: 160, vsPrevious: 20 },
  climbWindow: { kind: 'week', since: '2026-12-13' }, ...over,
});
const allTime = (over: Partial<Standings> = {}): Standings => standings({
  period: ALL_TIME, team: { totalPts: 900, vsPrevious: null }, climbWindow: { kind: 'month', since: '2026-11-30' }, ...over,
});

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

/**
 * A podium place's picture, hidden from screen readers: the crown over 1st (if any), the avatar, its rank disc, and the
 * rank's ornaments (1st's sparkles, 2nd's laurel, 3rd's ribbon tails).
 */
const artOf = (li: Element) => {
  const art = li.children[1] as HTMLElement;
  const parts = [...art.children] as HTMLElement[];
  const crown = parts.find(c => c.getAttribute('data-icon') === 'crown') as unknown as SVGElement | undefined;
  const medal = parts.find(c => c.getAttribute('data-part') === 'medal');
  const ornaments = parts.flatMap(c => c.getAttribute('data-ornament') ?? []);
  const avatar = parts.find(c => c !== (crown as unknown) && c !== medal && !c.hasAttribute('data-ornament'))!;
  return { art, crown, avatar, medal, ornaments };
};
/** The podium's places in reading (DOM) order: what is read out, which column it stands in, avatar size, rank disc (its number and metal). */
async function podium() {
  const top = await screen.findByRole('region', { name: 'Top 4 performers' });
  const items = [...top.querySelector('ol')!.children] as HTMLElement[];
  return items.map(li => {
    const { avatar, medal, crown, ornaments } = artOf(li);
    return {
      li, spoken: li.children[0].textContent, column: li.style.gridColumn, size: avatar.style.width,
      medal: medal ? `${medal.textContent} ${fillOf(medal)}` : null, text: readOut(li), crown, ornaments,
    };
  });
}
/** What a screen reader reads out: the text, leaving out anything hidden from it (avatar initials, rank digits). */
const readOut = (el: Element): string => [...el.childNodes].map(n =>
  n.nodeType === Node.TEXT_NODE ? n.textContent : (n as Element).getAttribute('aria-hidden') === 'true' ? '' : readOut(n as Element)).join('');
/** The rows below the podium (4th — everyone tied at 4th — and podium overflow on a tie). */
const listedBelow = (top: HTMLElement) => [...(top.querySelector('ul')?.children ?? [])] as HTMLElement[];
/** A rank disc's fill — the place's metal. */
const fillOf = (medal: Element) => (medal as HTMLElement).style.backgroundColor;
const GOLD = 'rgb(251, 191, 36)'; // #fbbf24
const SILVER = 'rgb(203, 213, 225)'; // #cbd5e1
const BRONZE = 'rgb(240, 180, 138)'; // #f0b48a
const GREEN = 'rgb(21, 128, 61)'; // #15803d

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

  it('shows rises, the owner’s drop and “Biggest climber this month” on All time, but no team total — medals still mark 1st to 3rd (ADR 0082; AC-PTS-146)', async () => {
    // All time compares with the board at last month's end, so its climber is this month's; the team total stays This month's.
    api.boards.all = allTime({
      rows: [row('t-2', 'Ben', 500, 1, { movement: 2 }), row('t-3', 'Cal', 400, 2), row('t-4', 'Dee', 300, 3),
        row('t-1', 'Amelia', 200, 4, { isMe: true, movement: -1 })],
      climbers: [{ teacherId: 't-2', displayName: 'Ben', realName: 'Ben', color: '#7c3aed', photo: null, movement: 2 }],
    });
    open();
    await screen.findByText('Ben');
    fireEvent.click(tab('All time'));
    expect(await screen.findByText('500 pts')).toBeTruthy();
    // Read as a whole: a rise is drawn “↑ 2” with “Up” for screen readers only, so it never matches one piece of text.
    expect(readOut((await podium())[0].li)).toContain('Up 2 places');
    expect(readOut(listedBelow(region('Top 4 performers'))[0])).toContain('Down 1 place');
    expect(within(region('Biggest climber this month')).getAllByRole('listitem').map(readOut)).toEqual(['BenUp 2 places']);
    expect(screen.queryByRole('region', { name: 'Biggest climber this week' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull();
    expect(screen.queryByText(/earned by the team/)).toBeNull();
    expect((await podium()).map(p => p.medal)).toEqual([`1 ${GOLD}`, `2 ${SILVER}`, `3 ${BRONZE}`]);
  });

  it('heads the climber “Biggest climber this week” on This month (ADR 0082)', async () => {
    api.boards.current = standings({ climbers: [{ teacherId: 't-5', displayName: 'Eve', realName: 'Eve', color: '#7c3aed', photo: null, movement: 1 }] });
    open();
    expect(await screen.findByRole('region', { name: 'Biggest climber this week' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Biggest climber this month' })).toBeNull();
  });

  it('says so when nobody has points yet this month, or none have been granted at all on All time', async () => {
    api.boards.current = standings({ rows: [], team: { totalPts: 0, vsPrevious: 0 } });
    api.boards.all = allTime({ rows: [], team: { totalPts: 0, vsPrevious: null } });
    open();
    expect(await screen.findByText('No happiness points granted yet this month.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Top 4 performers' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull();
    fireEvent.click(tab('All time'));
    expect(await screen.findByText('No happiness points granted yet.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Team total' })).toBeNull();
  });

  it('tells the owner with 0 points “No points yet.” on All time, and a viewer “Amelia has no points yet.” (AC-PTS-49)', async () => {
    api.boards.all = allTime({ me: row('t-1', 'Amelia', 0, 0, { isMe: true }) });
    const owner = open();
    await screen.findByText('Ben');
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(region('Your place').textContent).toBe('Your placeNo happiness points yet.'));
    owner.unmount();

    signedInAs('t-boss');
    open();
    await screen.findByText('Ben');
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(region('Amelia’s place').textContent).toBe('Amelia’s placeAmelia has no happiness points yet.'));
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

  it('says a failed switch failed, with Retry, instead of leaving the old board dimmed — Retry says “Trying again…”, then shows the board', async () => {
    // Rejects only when asked, so no rejection sits unhandled before the page asks.
    const serverError = { then: (_ok: unknown, fail: (e: Error) => void) => fail(new Error('Request failed with status code 500')) };
    open();
    await screen.findByText('Ben');
    api.boards.all = serverError;
    fireEvent.click(tab('All time'));
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t load the leaderboard.');
    expect(screen.queryByText('Ben')).toBeNull(); // December's board isn't passed off as All time's
    expect(document.querySelector('[aria-busy]')).toBeNull();
    let arrive: (s: Standings) => void = () => {};
    api.boards.all = new Promise<Standings>(done => { arrive = done; });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const trying = await screen.findByRole('button', { name: 'Trying again…' });
    expect(trying.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Ben')).toBeNull(); // not back to the dimmed old board
    await act(async () => { arrive(allTime({ rows: [row('t-9', 'Zara', 700, 1)] })); });
    expect(await screen.findByText('Zara')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says a switch made offline couldn’t load, with Retry, instead of dimming the old board — and shows the board once back online', async () => {
    api.boards.all = allTime({ rows: [row('t-9', 'Zara', 700, 1)] });
    open();
    await screen.findByText('Ben');
    onlineManager.setOnline(false);
    try {
      fireEvent.click(tab('All time'));
      expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t load the leaderboard.');
      expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
      expect(screen.queryByText('Ben')).toBeNull();
      expect(document.querySelector('[aria-busy]')).toBeNull();
    } finally {
      act(() => { onlineManager.setOnline(true); });
    }
    expect(await screen.findByText('Zara')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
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
      ['1st', '2', '72px', `1 ${GOLD}`], ['2nd', '1', '56px', `2 ${SILVER}`], ['3rd', '3', '56px', `3 ${BRONZE}`],
    ]);
    expect(places.map(p => p.text)).toEqual(['1stBen50 pts', '2ndCal40 pts', '3rdDee30 pts']);
    const below = listedBelow(region('Top 4 performers'));
    expect(below.map(readOut)).toEqual(['Joint 4thEve20 pts', 'Joint 4thFay20 pts']);
  });

  it('gives a shared 1st two big gold places, side by side, and moves the next one to 3rd', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 50, 1), row('t-4', 'Dee', 30, 3)] });
    open();
    expect((await podium()).map(p => [p.spoken, p.column, p.size, p.medal])).toEqual([
      ['Joint 1st', '2', '72px', `1 ${GOLD}`], ['Joint 1st', '1', '72px', `1 ${GOLD}`], ['3rd', '3', '56px', `3 ${BRONZE}`],
    ]);
    expect(listedBelow(region('Top 4 performers'))).toEqual([]);
  });

  it('lists a fourth person tied with the podium below it, with their medal and “Joint” read out', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2), row('t-5', 'Eve', 40, 2)] });
    open();
    expect((await podium()).map(p => p.spoken)).toEqual(['1st', 'Joint 2nd', 'Joint 2nd']);
    const [eve] = listedBelow(region('Top 4 performers'));
    expect(readOut(eve)).toBe('Joint 2ndEve40 pts');
    expect(fillOf(eve.querySelector('[aria-hidden]')!)).toBe(SILVER);
  });

  it('puts one person in the middle and leaves the other steps empty; two people stand in the middle and on the left', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1)] });
    const one = open();
    expect((await podium()).map(p => [p.spoken, p.column])).toEqual([['1st', '2']]);
    expect(region('Top 4 performers').querySelector('ul')).toBeNull();
    one.unmount();

    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2)] });
    open();
    expect((await podium()).map(p => [p.spoken, p.column])).toEqual([['1st', '2'], ['2nd', '1']]);
  });

  it('shows rises and “New” under the podium names on This month', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1, { movement: 2 }), row('t-3', 'Cal', 40, 2, { isNew: true })] });
    open();
    const [ben, cal] = await podium();
    expect(ben.text).toContain('Up 2 places');
    expect(cal.text).toContain('New this month');
  });

  it('rings each podium avatar in its medal’s colour, its letter lifted clear of the medal', async () => {
    open();
    const [first, second] = await podium();
    const avatar = (p: { li: HTMLElement }) => artOf(p.li).avatar;
    expect(avatar(first).style.boxShadow).toBe('0 0 0 2px #fff, 0 0 0 5px #f5b301, 0 0 16px 4px rgba(245,179,1,0.35)');
    expect(avatar(second).style.boxShadow).toBe('0 0 0 2px #fff, 0 0 0 4px #94a3b8');
    expect([avatar(first).textContent, avatar(first).style.paddingBottom]).toEqual(['B', '8px']);
  });

  it('puts a gold crown over 1st on the podium only — over each joint 1st, never 2nd, 3rd or the list — hidden from screen readers (user, 2026-12-27)', async () => {
    api.boards.current = standings({
      rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 30, 3), row('t-5', 'Eve', 20, 4)],
    });
    const first = open();
    const places = await podium();
    expect(places.map(p => !!p.crown)).toEqual([true, false, false]);
    const crown = places[0].crown!;
    expect(crown.style.color).toBe('rgb(245, 179, 1)'); // #f5b301, the gold medal's colour
    expect(crown.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(places[0].text).toBe('1stBen50 pts'); // nothing more is read out for it
    expect(document.querySelectorAll('svg[data-icon="crown"]')).toHaveLength(1);
    first.unmount();

    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 50, 1), row('t-4', 'Dee', 30, 3)] });
    open();
    expect((await podium()).map(p => [p.spoken, !!p.crown])).toEqual([['Joint 1st', true], ['Joint 1st', true], ['3rd', false]]);
  });
});

describe('Leaderboard — the podium’s ornaments (UI-CONVENTIONS §5 “Podium look — redesign”)', () => {
  it('stacks the ornaments up by rank, not column — 3rd ribbon tails, 2nd tails and a laurel (each joint 2nd its own set), 1st both plus the crown and sparkles — all hidden from screen readers (user, 2026-12-30)', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2)] });
    const shared = open();
    const places = await podium();
    expect(places.map(p => [p.spoken, p.ornaments])).toEqual([
      ['1st', ['sparkle', 'sparkle', 'laurel', 'tail', 'tail']], ['Joint 2nd', ['laurel', 'tail', 'tail']], ['Joint 2nd', ['laurel', 'tail', 'tail']],
    ]);
    expect(places.map(p => Boolean(p.crown))).toEqual([true, false, false]);
    // The laurel is two mirrored branches of nine leaves; 1st's, round the bigger avatar, leaves out the top one so it fits.
    const branches = (li: Element) => [...li.querySelector('[data-ornament="laurel"]')!.children].map(b => b.children.length);
    expect(places.map(p => branches(p.li))).toEqual([[8, 8], [9, 9], [9, 9]]);
    expect(places.every(p => [...p.li.querySelectorAll('[data-ornament]')].every(o => o.closest('[aria-hidden="true"]')))).toBe(true);
    shared.unmount();

    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 30, 3)] });
    open();
    expect((await podium()).map(p => [p.spoken, p.ornaments])).toEqual([
      ['1st', ['sparkle', 'sparkle', 'laurel', 'tail', 'tail']], ['2nd', ['laurel', 'tail', 'tail']], ['3rd', ['tail', 'tail']],
    ]);
  });

  it('gives each joint 1st the whole gold set — crown, sparkles, wreath and tails', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 50, 1), row('t-4', 'Dee', 30, 3)] });
    open();
    expect((await podium()).map(p => [p.spoken, Boolean(p.crown), p.ornaments])).toEqual([
      ['Joint 1st', true, ['sparkle', 'sparkle', 'laurel', 'tail', 'tail']],
      ['Joint 1st', true, ['sparkle', 'sparkle', 'laurel', 'tail', 'tail']],
      ['3rd', false, ['tail', 'tail']],
    ]);
  });
});

describe('Leaderboard — photos (AC-PTS-53)', () => {
  // jsdom has no blob URLs: each photo gets an address naming whose it is.
  const real = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  beforeAll(() => { URL.createObjectURL = vi.fn((b: Blob | MediaSource) => `blob:${(b as Blob).type}`); URL.revokeObjectURL = vi.fn(); });
  afterAll(() => { URL.createObjectURL = real.create; URL.revokeObjectURL = real.revoke; });
  beforeEach(() => { api.photo = async url => new Blob(['x'], { type: url.split('/')[1] }); });

  // Each photo is a separate download: 1 s ran out once with the related checks’ type-check running (2026-12-27).
  const PHOTOS_WAIT = { timeout: 5000 };
  /** Their photo: `version` is the upload, `link` the address this viewer was given for it. */
  const photoOf = (who: string, link = 'l1', version = 'v1') => ({ id: `${who}-${version}`, url: `/${who}/${link}` });
  const pictures = (el: Element) => [...el.querySelectorAll('img')].map(i => i.getAttribute('src'));
  const withPhotos = (link = 'l1'): Standings => standings({
    rows: [row('t-2', 'Ben', 50, 1, { photo: photoOf('ben', link) }), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 30, 3), row('t-5', 'Eve', 20, 4, { photo: photoOf('eve', link) }), row('t-6', 'Fay', 20, 4)],
    me: row('t-1', 'Amelia', 5, 6, { isMe: true, photo: photoOf('amelia', link) }),
    climbers: [{ teacherId: 't-7', displayName: 'Gus', realName: 'Gus', color: '#7c3aed', photo: photoOf('gus', link), movement: 1 }],
  });

  it('shows each person’s own photo on the podium, in the list, in your place and among the climbers — and the initial of anyone without one', async () => {
    api.boards.current = withPhotos();
    open();
    const places = await podium();
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(4), PHOTOS_WAIT);
    expect(places.map(p => pictures(p.li))).toEqual([['blob:ben'], [], []]);
    expect(artOf(places[1].li).avatar.textContent).toBe('C'); // Cal has no photo
    expect(listedBelow(region('Top 4 performers')).map(pictures)).toEqual([['blob:eve'], []]);
    expect(pictures(region('Your place'))).toEqual(['blob:amelia']);
    expect(pictures(region('Biggest climber this week'))).toEqual(['blob:gus']);
    expect(api.photosAsked.sort()).toEqual(['/amelia/l1', '/ben/l1', '/eve/l1', '/gus/l1']); // nothing asked for Cal, Dee or Fay
  });

  it('shows the initial, never an error, when a photo can’t be loaded', async () => {
    api.boards.current = withPhotos();
    api.photo = async url => { if (url.startsWith('/ben')) throw new Error('403'); return new Blob(['x'], { type: url.split('/')[1] }); };
    open();
    const [ben] = await podium();
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(3), PHOTOS_WAIT);
    expect(pictures(ben.li)).toEqual([]);
    expect(artOf(ben.li).avatar.textContent).toBe('B');
    expect(screen.queryByText(/Couldn’t load/)).toBeNull();
  });

  it('doesn’t download the photos again when the other period gives a new link to the same ones', async () => {
    api.boards.current = withPhotos('l1');
    api.boards.all = { ...withPhotos('l2'), period: ALL_TIME, climbWindow: { kind: 'month', since: '2026-11-30' }, climbers: [], team: null };
    open();
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(4), PHOTOS_WAIT);
    const asked = [...api.photosAsked];
    fireEvent.click(tab('All time'));
    await waitFor(() => expect(screen.queryByRole('region', { name: /Biggest climber/ })).toBeNull());
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(3), PHOTOS_WAIT);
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
    expect(listedBelow(region('Top 4 performers'))[0].textContent).toContain('CeeCal Ng');
    expect(region('Biggest climber this week').textContent).toContain('DeeDeepa Rao');
    expect(region('Your place').textContent).toContain('MelYouAmelia Lim');
  });
});

describe('Leaderboard — climbers and the team total', () => {
  // The server sends the one biggest climber (BOARD_CLIMBERS = 1; user, 2026-12-28).
  const CLIMBERS = [{ teacherId: 't-1', displayName: 'Amelia', realName: 'Amelia', color: '#7c3aed', photo: null, movement: 3 }];
  const GUS = { teacherId: 't-7', displayName: 'Gus', realName: 'Gus', color: '#7c3aed', photo: null, movement: 1 };

  it('shows this week’s biggest climber under “Biggest climber this week” — “↑ 3 places”, or “↑ 1 place”, a screen reader hearing “Up” — marking the owner’s own “You”, then the team total', async () => {
    api.boards.current = standings({ climbers: CLIMBERS });
    open();
    const climbers = await screen.findByRole('region', { name: 'Biggest climber this week' });
    const items = within(climbers).getAllByRole('listitem');
    expect(items.map(readOut)).toEqual(['AmeliaYouUp 3 places']);
    // "Up" is for screen readers only: the arrow says it on screen (user, 2026-12-30).
    expect((within(items[0]).getByText('Up', { exact: false, selector: 'span[style*="absolute"]' })).textContent).toBe('Up ');
    // Order on the page: the top 4, the climbers, then the team card.
    const team = region('Team total');
    expect(region('Top 4 performers').compareDocumentPosition(climbers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(climbers.compareDocumentPosition(team) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(team.textContent).toBe('160 ptsearned by the team in December · 20 more than November');
    cleanup();
    api.boards.current = standings({ climbers: [GUS] });
    open();
    expect(within(await screen.findByRole('region', { name: 'Biggest climber this week' })).getAllByRole('listitem').map(readOut)).toEqual(['GusUp 1 place']);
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
    const climbers = await screen.findByRole('region', { name: 'Biggest climber this week' });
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

  it('stands each 4th on a plaque with the green rank disc — the owner’s tinted violet, with a “You” chip and their move-up line inside it; anyone else’s lilac-grey with neither (UI-CONVENTIONS §5 “4th — the plaque”)', async () => {
    api.boards.current = standings({
      rows: [...standings().rows.slice(0, 3), row('t-1', 'Amelia', 30, 4, { isMe: true, realName: 'Amelia Tan' }), row('t-5', 'Eve', 30, 4)],
      toNext: { pts: 11, rank: 2 },
    });
    open();
    await podium();
    const top = region('Top 4 performers');
    const [mine, eve] = listedBelow(top);
    expect([mine, eve].map(li => li.getAttribute('data-part'))).toEqual(['plaque', 'plaque']);
    expect([mine, eve].map(readOut)).toEqual(['Joint 4thAmeliaYouAmelia Tan30 pts11 pts to reach 2nd place', 'Joint 4thEve30 pts']);
    // No border on either (the v4 look, ranking SPEC “4th plaque”): the owner's lilac with a faint 1 px violet edge drawn
    // inside it and the chip; Eve's a soft lilac-grey with no edge and no "You".
    expect([mine.style.background, mine.style.border, mine.style.boxShadow]).toEqual(['rgb(245, 243, 255)', '', 'inset 0 0 0 1px #DDD6FE']);
    expect([eve.style.background, eve.style.border, eve.style.boxShadow]).toEqual(['rgb(247, 245, 252)', '', '']);
    const chip = within(mine).getByText('You');
    expect([chip.style.background, chip.style.borderRadius]).toEqual(['rgb(237, 233, 254)', '999px']);
    expect(within(eve).queryByText('You')).toBeNull();
    // Joint 4ths sit 8 apart, and the last has no margin under it (the v4 look: the card's own padding ends it).
    expect([mine.style.margin, eve.style.margin]).toEqual(['8px -4px 0px', '8px -4px 0px']);
    // No rank slot: the green disc (28) starts the row, in front of the photo — its own piece, no white border, not placed
    // on the avatar's ring — hidden from screen readers, which hear "Joint 4th" (user, 2026-12-30: "move the number to the
    // front of the photo"; UI-CONVENTIONS §5 "4th — the plaque").
    const medals = [mine, eve].map(li => li.querySelector('[data-part="medal"]') as HTMLElement);
    expect(medals.map(m => [m.textContent, fillOf(m), m.style.border, m.getAttribute('aria-hidden'), m.style.width, m.style.height, m.style.top, m.style.position])).toEqual([
      ['4', GREEN, '', 'true', '28px', '28px', '', ''], ['4', GREEN, '', 'true', '28px', '28px', '', ''],
    ]);
    const avatar = within(mine).getByText('A');
    expect([avatar.style.width, avatar.style.boxShadow.toLowerCase()]).toEqual(['48px', '0 0 0 2px #f5f3ff, 0 0 0 4px #22c55e']);
    const rowOf = medals[0].parentElement!;
    const photo = [...rowOf.children].find(c => c.contains(avatar)) as HTMLElement; // the avatar's piece of the same row
    expect(photo.contains(medals[0])).toBe(false); // not worn on the avatar any more
    expect(medals[0].compareDocumentPosition(photo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // the disc first
    expect(rowOf.style.padding).toBe('12px'); // 12 on every side
    // The move-up line is in Amelia's plaque, under a violet hairline — not again at the card's foot.
    const line = within(mine).getByText('11 pts').closest('div')!;
    expect([line.style.borderTop, line.style.fontSize]).toEqual(['1px solid rgb(233, 227, 251)', '14px']);
    expect(top.textContent!.match(/to reach/g)).toHaveLength(1);
  });

  it('shows the owner’s place under the list when they’re outside the top 4, with their own drop', async () => {
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true, movement: -2 }) });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).toContain('7th');
    expect(place.textContent).toContain('Amelia');
    expect(place.textContent).toContain('You');
    expect(place.textContent).toContain('Down 2 places');
    expect(place.textContent).toContain('10 pts');
  });

  it('tells the owner with 0 points “No points yet this month.”, with no rank', async () => {
    api.boards.current = standings({ me: row('t-1', 'Amelia', 0, 0, { isMe: true }) });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).toBe('Your placeNo happiness points yet this month.');
  });

  it('labels the list “Top 4 performers” (user, 2026-12-30)', async () => {
    open();
    expect(await screen.findByRole('region', { name: 'Top 4 performers' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Top 5' })).toBeNull();
  });

  it('says under the owner’s place how many more points move them up, and to which place — the number in bold (user, 2026-12-24)', async () => {
    // Tied 4ths on 200 and Amelia on 130, 6th: 71 more puts her ahead of both.
    api.boards.current = standings({ me: row('t-1', 'Amelia', 130, 6, { isMe: true }), toNext: { pts: 71, rank: 4 } });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).toContain('71 pts to reach 4th place');
    const strong = within(place).getByText('71 pts');
    expect(strong.tagName).toBe('STRONG');
    expect(strong.style.color).toBe('rgb(109, 40, 217)');
  });

  it('says nothing about moving up when the server sends no gap — 1st, or no points', async () => {
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true }), toNext: null });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).not.toMatch(/to reach/);
    cleanup();
    api.boards.current = standings({ me: row('t-1', 'Amelia', 0, 0, { isMe: true }), toNext: { pts: 5, rank: 3 } });
    open();
    // With no points there's no row, so no gap line either, whatever is sent.
    const none = await screen.findByRole('region', { name: 'Your place' });
    expect(none.textContent).toBe('Your placeNo happiness points yet this month.');
  });
});

describe('Leaderboard — the move-up line for 2nd to 4th (user, 2026-12-28; BR-PTS-280)', () => {
  const MOVE = /pts? to reach/;
  /** The move-up line in a card, if any: the smallest piece holding both its bullseye and its words (however deep the
   *  bullseye sits — since the v4 look, inside a lilac circle). */
  const footOf = (card: HTMLElement) => {
    let el = card.querySelector('svg[data-icon="bullseye"]')?.parentElement ?? null;
    while (el && el !== card && !MOVE.test(el.textContent ?? '')) el = el.parentElement;
    return el && el !== card ? el : null;
  };

  it('tells the owner in 2nd, at the foot of the Top 4 under a hairline, how many more points move them up', async () => {
    api.boards.current = standings({
      rows: [row('t-2', 'Ben', 50, 1), row('t-1', 'Amelia', 40, 2, { isMe: true }), row('t-3', 'Cal', 30, 3)],
      toNext: { pts: 11, rank: 1 },
    });
    open();
    await podium();
    const top = region('Top 4 performers');
    const line = footOf(top);
    expect(line, 'the move-up line').not.toBeNull();
    expect(line!.textContent).toBe('11 pts to reach 1st place');
    expect(line!.style.borderTop).toMatch(/^1px solid /);
    const strong = within(line!).getByText('11 pts');
    expect([strong.tagName, strong.style.color]).toEqual(['STRONG', 'rgb(109, 40, 217)']);
    // The same bullseye leads the line everywhere, hidden from screen readers.
    expect(line!.querySelector('svg[data-icon="bullseye"]')!.getAttribute('aria-hidden')).toBe('true');
    // It's the card's foot — after the podium and the list.
    expect(top.lastElementChild!.contains(line!) || top.lastElementChild === line).toBe(true);
    expect(screen.queryByRole('region', { name: 'Your place' })).toBeNull();
  });

  it('says “1 more pt” for exactly one point — at the foot of the Top 4 and under “Your place”', async () => {
    api.boards.current = standings({
      rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 41, 2), row('t-4', 'Dee', 40, 3), row('t-1', 'Amelia', 40, 4, { isMe: true })],
      toNext: { pts: 1, rank: 3 },
    });
    open();
    await podium();
    // At 4th it sits inside the owner's plaque.
    expect(footOf(region('Top 4 performers'))!.textContent).toBe('1 pt to reach 3rd place');
    expect(footOf(region('Top 4 performers'))!.closest('li')!.getAttribute('data-part')).toBe('plaque');
    cleanup();

    api.boards.current = standings({ me: row('t-1', 'Amelia', 29, 5, { isMe: true }), toNext: { pts: 1, rank: 4 } });
    open();
    const place = await screen.findByRole('region', { name: 'Your place' });
    expect(place.textContent).toContain('1 pt to reach 4th place');
    expect(place.textContent).not.toContain('1 pts');
    expect(within(place).getByText('1 pt').tagName).toBe('STRONG');
  });

  it('gives 1st no move-up line — the server sends no gap for the top', async () => {
    api.boards.current = standings({ rows: [row('t-1', 'Amelia', 60, 1, { isMe: true }), row('t-2', 'Ben', 50, 2)], toNext: null });
    open();
    await podium();
    expect(region('Top 4 performers').textContent).not.toMatch(MOVE);
    expect(document.body.textContent).not.toMatch(MOVE);
  });

  it('shows a viewer no move-up line in the Top 4, even when the person is 2nd', async () => {
    signedInAs('t-boss');
    api.boards.current = standings({
      rows: [row('t-2', 'Ben', 50, 1), row('t-1', 'Amelia', 40, 2, { isMe: true }), row('t-3', 'Cal', 30, 3)],
      toNext: { pts: 11, rank: 1 },
    });
    open();
    await screen.findByRole('region', { name: 'Amelia’s place' });
    expect(region('Top 4 performers').textContent).not.toMatch(MOVE);
  });
});

describe('Leaderboard — someone looking at another person’s board', () => {
  it('shows a viewer the person’s own gap under “Amelia’s place”: how many more points move Amelia up', async () => {
    signedInAs('t-boss');
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true }), toNext: { pts: 11, rank: 5 } });
    open();
    const place = await screen.findByRole('region', { name: 'Amelia’s place' });
    expect(place.textContent).toContain('11 pts to reach 5th place');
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

  it('treats the board the Ranking tab opens as theirs for someone with no staff app of their own (an admin) — no band, no back chevron, still “Amelia’s place”', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-admin', email: 'admin@kindertech.test', name: 'Admin', role: 'ADMIN', teacherId: null }));
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true }), toNext: { pts: 11, rank: 5 } });
    open();
    const place = await screen.findByRole('region', { name: 'Amelia’s place' }); // not "Your place": they aren't Amelia
    expect(place.textContent).toContain('11 pts to reach 5th place');
    expect(screen.queryByRole('note')).toBeNull();
    expect(teacherTopBar('/teachers/t-1/leaderboard')?.showBack).toBe(false);
    // A colleague's board stays someone else's: the band, and Back.
    cleanup();
    signedInAs('t-boss');
    open();
    await waitFor(() => expect(screen.getByRole('note').textContent).toBe('Viewing the Leaderboard as Amelia sees it.'));
    expect(teacherTopBar('/teachers/t-1/leaderboard')?.showBack).toBe(true);
  });
});

describe('Leaderboard — the violet page, and a rise beside the name (user’s mock-up, 2026-12-27)', () => {
  const desktop = window.innerWidth;
  afterEach(() => { window.innerWidth = desktop; });
  /** What a sighted person sees: leaves out anything hidden from screen readers and the screen-reader-only words. */
  const seen = (el: Element): string => [...el.childNodes].map(n => {
    if (n.nodeType === Node.TEXT_NODE) return n.textContent;
    const e = n as HTMLElement;
    if (e.getAttribute('aria-hidden') === 'true' || (e.style?.clip ?? '').startsWith('rect(0')) return '';
    return seen(e);
  }).join('');
  const washed = () => document.querySelector('[data-own-wash]') as HTMLElement | null;
  /** A rise or drop: the line that holds its arrow (the line around it reads the same words). */
  const movementIn = (el: HTMLElement, words: string) => {
    const found = [...el.querySelectorAll('span')].filter(sp => sp.textContent === words && [...sp.children].some(c => c.tagName.toLowerCase() === 'svg'));
    expect(found, words).toHaveLength(1);
    return found[0] as HTMLElement;
  };

  it('washes the whole Leaderboard page in violet on a phone — deep behind the title, easing to a pale violet — and fills the screen; on a computer nothing changes', async () => {
    window.innerWidth = 390;
    const phone = open();
    await screen.findByRole('region', { name: 'Top 4 performers' });
    const page = washed()!;
    expect(page).not.toBeNull();
    expect(page.contains(screen.getByRole('heading', { level: 1, name: 'Leaderboard' }))).toBe(true);
    expect(page.style.background).toBe('rgb(245, 243, 255)'); // the full wash (its stand-in here)
    expect(TEACHER_WASH_FULL).toMatch(/^linear-gradient\(to bottom, #ede9fe .*#f5f3ff 100%\)$/); // never turns grey
    expect(page.style.flex).toMatch(/^1/);
    phone.unmount();

    window.innerWidth = desktop;
    open();
    await screen.findByRole('region', { name: 'Top 4 performers' });
    expect(washed()).toBeNull();
    expect(document.body.innerHTML).not.toContain('245, 243, 255');
  });

  it('keeps every other page on the Rewards frame as it was on a phone — only the Leaderboard asks for the full wash', () => {
    window.innerWidth = 390;
    render(<RewardsFrame title="Rewards"><p>Inside</p></RewardsFrame>);
    expect(screen.getByText('Inside')).toBeTruthy();
    expect(washed()).toBeNull();
    expect(document.body.innerHTML).not.toContain('245, 243, 255');
  });

  it('draws a rise or drop as an arrow and the number in bold — “↑ 4” — while a screen reader still hears “Up 4 places”', async () => {
    api.boards.current = standings({
      rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 30, 3), row('t-5', 'Eve', 20, 4, { movement: 4 })],
      me: row('t-1', 'Amelia', 10, 7, { isMe: true, movement: -2 }),
    });
    open();
    const [eve] = listedBelow(await screen.findByRole('region', { name: 'Top 4 performers' }));
    const rise = movementIn(eve, 'Up 4 places');
    expect(seen(rise)).toBe('4');
    const arrow = rise.querySelector('svg')!;
    expect([arrow.getAttribute('data-icon'), arrow.getAttribute('aria-hidden')]).toEqual(['arrow-up', 'true']);
    expect(rise.style.fontWeight).toBe('700');
    const place = await screen.findByRole('region', { name: 'Your place' });
    const drop = movementIn(place, 'Down 2 places');
    expect(seen(drop)).toBe('2');
    expect(drop.querySelector('svg')!.getAttribute('data-icon')).toBe('arrow-down');
    expect(seen(document.body)).not.toMatch(/Up \d|Down \d/);
  });

  it('puts a rise or drop on the name’s own line in the list and in Your place, but “New this month” on its own line under the name — and on a 4th’s plaque, under the names', async () => {
    // A tie at 3rd overflows the podium into plain rows; Gus, 4th, stands on a plaque.
    api.boards.current = standings({
      rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 30, 3),
        row('t-5', 'Eve', 30, 3, { movement: 4 }), row('t-6', 'Fay', 30, 3, { isNew: true }), row('t-7', 'Gus', 20, 4, { movement: 2 })],
      me: row('t-1', 'Amelia', 10, 7, { isMe: true, movement: -2 }),
    });
    open();
    const [eve, fay, gus] = listedBelow(await screen.findByRole('region', { name: 'Top 4 performers' }));
    /** The line holding the name — the one a rise sits on. */
    const middle = (li: HTMLElement, name: string) => within(li).getByText(name).closest('span[style*="flex: 1"]') as HTMLElement;
    const nameLine = (li: HTMLElement, name: string) => middle(li, name).firstElementChild as HTMLElement;
    const rise = movementIn(eve, 'Up 4 places');
    expect(nameLine(eve, 'Eve').contains(rise)).toBe(true);
    expect(rise.style.marginTop).toBe('0px');
    const fresh = within(fay).getByText('New this month');
    expect(nameLine(fay, 'Fay').contains(fresh)).toBe(false);
    expect(fresh.parentElement).toBe(middle(fay, 'Fay')); // the next line down, under the name
    expect(fresh.style.marginTop).toBe('2px');
    const gusUp = movementIn(gus, 'Up 2 places');
    expect(nameLine(gus, 'Gus').contains(gusUp)).toBe(false);
    expect(gusUp.parentElement).toBe(middle(gus, 'Gus'));
    const place = await screen.findByRole('region', { name: 'Your place' });
    const drop = movementIn(place, 'Down 2 places');
    expect(nameLine(place, 'Amelia').contains(drop)).toBe(true);
    // Your place stays under the top 4, never above it (user, 2026-12-27).
    expect(region('Top 4 performers').compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('Leaderboard — the list', () => {
  it('gives ranks 1 to 4 a round rank disc — gold, silver, bronze, green — and reads each rank out — “1st”, “Joint 2nd” for a shared one; past 4th a plain number (user, 2026-12-30)', async () => {
    api.boards.current = standings({ me: row('t-1', 'Amelia', 10, 7, { isMe: true }) });
    open();
    // The podium: 1st, then the two sharing 2nd, each with its disc.
    expect((await podium()).map(p => [p.medal, p.spoken])).toEqual([[`1 ${GOLD}`, '1st'], [`2 ${SILVER}`, 'Joint 2nd'], [`2 ${SILVER}`, 'Joint 2nd']]);
    // Below it, 4th's plaque: the green disc on the avatar (hidden from screen readers), the rank read out first.
    const [fourth] = listedBelow(region('Top 4 performers'));
    const disc = fourth.querySelector('[data-part="medal"]')!;
    expect([disc.textContent, fillOf(disc), readOut(fourth).startsWith('4thEve')]).toEqual(['4', GREEN, true]);
    // Past 4th, the plain number.
    const place = region('Your place');
    expect(place.querySelector('[data-part="medal"]')).toBeNull();
    expect(readOut(place)).toContain('7th');
  });

  it('draws each rank disc as a round disc in the metal, with no border, and the dark number on it — 26 on the podium, its centre on the ring’s bottom (user, 2026-12-30)', async () => {
    api.boards.current = standings({ rows: [row('t-2', 'Ben', 50, 1), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 30, 3)] });
    open();
    const look = (p: { li: HTMLElement }) => {
      const m = artOf(p.li).medal!;
      return [m.textContent, m.style.width, m.style.borderRadius, fillOf(m), m.style.border, m.style.color, m.style.fontWeight, m.style.top, m.style.transform,
        m.querySelector('svg')];
    };
    const centred = 'translate(-50%, -50%)';
    expect((await podium()).map(look)).toEqual([
      ['1', '26px', '999px', GOLD, '', 'rgb(120, 53, 15)', '800', 'calc(100% + 4px)', centred, null],
      ['2', '26px', '999px', SILVER, '', 'rgb(30, 41, 59)', '800', 'calc(100% + 3px)', centred, null],
      ['3', '26px', '999px', BRONZE, '', 'rgb(124, 45, 18)', '800', 'calc(100% + 3px)', centred, null],
    ]);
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
  const NOT_ON = 'You’re not on the Leaderboard. HR chooses who’s on it. Your happiness points and rewards work as usual.';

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
    expect(document.body.textContent).not.toMatch(/Your (happiness )?points and rewards|first three|career|Management/);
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

describe('Leaderboard — no core values, only the points (user, 2026-12-27)', () => {
  it('shows nobody’s core value — not on the podium, in the list or in Your place — even when the server sends one', async () => {
    api.boards.current = standings({
      rows: [
        row('t-2', 'Ben', 50, 1, { knownFor: { name: 'Care', icon: 'hand-heart' } }), row('t-3', 'Cal', 40, 2), row('t-4', 'Dee', 40, 2),
        row('t-5', 'Eve', 30, 4, { knownFor: { name: 'Teamwork', icon: 'retired-icon' } }),
      ],
      me: row('t-1', 'Amelia', 10, 6, { isMe: true, knownFor: { name: 'Love', icon: 'heart' } }),
    });
    open();
    const places = await podium();
    expect(places.map(p => p.text)).toEqual(['1stBen50 pts', 'Joint 2ndCal40 pts', 'Joint 2ndDee40 pts']);
    expect(listedBelow(region('Top 4 performers')).map(readOut)).toEqual(['4thEve30 pts']);
    await screen.findByRole('region', { name: 'Your place' });
    expect(document.body.textContent).not.toMatch(/Known for|Care|Teamwork|Love/);
    // No core-value icons either: the heart and the hand holding a heart are gone with the names.
    expect(document.querySelectorAll('svg[data-icon="heart"], svg[data-icon="hand-holding-heart"]')).toHaveLength(0);
  });
});
