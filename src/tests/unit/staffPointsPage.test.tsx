import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PointTransaction, PointsRefusal, TeacherPoints } from '../../api/points.js';

// HR's page of one person (pages/hr/points/StaffPointsPage.tsx; FB-102; ADR 0042; points-rewards.md BR-PTS-114 to 123;
// AC-PTS-133, 135, 139): the server sends one reason the reader may not change this person's points (`changeRefusal`), or
// none, and the page words it — Grant points, Deduct points and each history row's Correct… / Remove… stay on screen,
// greyed with the reason, never hidden. Nothing stopping the reader (an admin, or a manager above the person) means all
// of them work. The page renders for real; only the server's answers, the reader's access and the screen size are faked.
// Today is 18 December 2026.

const server = vi.hoisted(() => ({
  points: null as unknown,
  history: [] as unknown[],
  changes: [] as unknown[],
  changesAsked: 0,
}));
const access = vi.hoisted(() => ({ wholeSchool: false }));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchTeacherPoints: async () => server.points,
  fetchTransactions: async () => server.history,
  fetchPointChanges: async () => { server.changesAsked += 1; return server.changes; },
  fetchStaffPoints: async () => ({ staff: [], leftCount: 0, viewer: { canGrant: true, scope: 'all', onStaff: false } }),
  fetchEarningRules: async () => [],
}));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({
    isAdmin: false, hasAnyModule: true, loading: false,
    hasModule: (m: string) => m === 'HR',
    hasView: (v: string) => access.wholeSchool && v === 'HR_SEE_ALL_STAFF',
  }),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: StaffPointsPage } = await import('../../pages/hr/points/StaffPointsPage.js');

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-18T04:00:00Z')); });
afterAll(() => { vi.useRealTimers(); });

const NOT_IN_TEAM = 'Aisyah isn’t in your team. Only Aisyah’s managers or an admin can change Aisyah’s happiness points.';
const NO_MANAGER = 'Nobody is set above Aisyah, so only an admin can change Aisyah’s happiness points.';
const NO_GRANT = 'Granting happiness points isn’t part of your access.';
const OWN = 'These are your happiness points. Nobody grants, deducts or corrects their own.';
const SPENT = 'Happiness points spent on a reward can’t be changed. To give them back, cancel the reward in Rewards to deliver, if it hasn’t been delivered yet.';

const tx = (id: string, kind: PointTransaction['kind'], label: string, delta: number, balanceAfter: number): PointTransaction => ({
  id, teacherId: 't-ai', kind, label, delta, balanceAfter, date: '2026-12-10', ruleId: null, redemptionId: null, note: null,
  createdByName: 'Puan Rosnah', was: null, createdAt: '2026-12-10T02:00:00Z',
});
const GRANT = tx('tx-1', 'earned', 'Helped at sports day', 30, 30);
const REDEEMED = tx('tx-2', 'redeemed', 'Coffee voucher', -10, 20);

/** Aisyah's points as the server answers them; `viewer` undefined = a reply with no viewer at all. */
function aisyah(viewer: { changeRefusal: PointsRefusal | null } | undefined, over: Partial<TeacherPoints> = {}): TeacherPoints {
  return {
    balance: { current: 20, earnedThisMonth: 30, lifetimeEarned: 30 }, pointsLastSeenAt: null,
    name: 'Aisyah', fullName: 'Aisyah binti Rahman', positionName: 'Teacher', branchNames: ['Main'], lastWorkingDay: null, hasLeft: false,
    viewer, ...over,
  };
}

function Elsewhere() {
  const { pathname, search } = useLocation();
  return <p>Now at {pathname}{search}</p>;
}
function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/hr/points/t-ai']}>
        <Routes>
          <Route path="/hr/points/:teacherId" element={<StaffPointsPage />} />
          <Route path="*" element={<Elsewhere />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const button = (name: string) => screen.getByRole('button', { name });
const offLine = () => document.getElementById('points-off');
/** Each history row's Correct… and Remove…: [label, aria-disabled, title]. */
async function rowItems(what: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Actions for ${what}` }));
  const items = within(screen.getByRole('menu')).getAllByRole('menuitem').map(e => [e.textContent, e.getAttribute('aria-disabled'), e.getAttribute('title')]);
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  return items;
}

beforeEach(() => {
  server.points = aisyah({ changeRefusal: null });
  server.history = [GRANT, REDEEMED];
  server.changes = [];
  server.changesAsked = 0;
  access.wholeSchool = false;
  localStorage.setItem('user', JSON.stringify({ id: 'u-boss', email: 'boss@example.test', name: 'Boss', role: 'USER', teacherId: 't-boss' }));
});
afterEach(() => localStorage.removeItem('user'));

describe('A person’s points page — a reader who may change them (an admin, or a manager above them)', () => {
  it('has Grant points and Deduct points on, no “why it’s off” line, and Correct… and Remove… on for a grant — the server sending “nothing stops you” is never read as view only', async () => {
    open();
    await screen.findByText('Aisyah binti Rahman');
    for (const name of ['Grant happiness points', 'Deduct happiness points']) {
      expect(button(name), name).not.toHaveAttribute('aria-disabled');
      expect(button(name), name).not.toHaveAttribute('title');
    }
    expect(offLine()).toBeNull();
    expect(screen.queryByText(/View only/)).toBeNull();
    expect(await rowItems('Helped at sports day')).toEqual([['Correct…', null, null], ['Remove…', null, null]]);
    // Spent points still can't change, whoever reads them.
    expect(await rowItems('Redeemed: Coffee voucher')).toEqual([['Correct…', 'true', SPENT], ['Remove…', 'true', SPENT]]);
  });

  it('opens the Grant points pop-up for Aisyah, and Deduct points says to correct or remove a mistaken grant instead', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Grant happiness points' }));
    const grant = await screen.findByRole('dialog', { name: 'Grant happiness points' });
    expect((within(grant).getByLabelText('Staff') as HTMLInputElement).value).toBe('Aisyah binti Rahman');
    fireEvent.click(within(grant).getByRole('button', { name: 'Cancel' }));

    fireEvent.click(button('Deduct happiness points'));
    const deduct = await screen.findByRole('dialog', { name: 'Deduct happiness points' });
    expect(within(deduct).getByText('Granted by mistake? Correct or remove that grant instead, so the Leaderboard stays right.')).toBeInTheDocument();
    expect(deduct.textContent).not.toContain('Ask HR');
  });

  it('opens what Aisyah sees from “See Aisyah’s Rewards page” in the ⋯ menu — her ordinary Rewards page, not a preview (AC-PTS-161)', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'See Aisyah’s Rewards page' }));
    expect(screen.getByText('Now at /teachers/t-ai/rewards')).toBeInTheDocument();
  });

  it('keeps Grant points on but Deduct points off with “Aisyah has no points to deduct.” when her balance is 0', async () => {
    server.points = aisyah({ changeRefusal: null }, { balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 30 } });
    open();
    await screen.findByText('Aisyah binti Rahman');
    expect(button('Grant happiness points')).not.toHaveAttribute('aria-disabled');
    expect(button('Deduct happiness points')).toHaveAttribute('aria-disabled', 'true');
    expect(button('Deduct happiness points')).toHaveAttribute('title', 'Aisyah has no happiness points to deduct.');
    expect(offLine()).toBeNull();
  });
});

describe('A person’s points page — why changing them is off (BR-PTS-121; AC-PTS-133, 135, 139)', () => {
  it('shows whole-school HR outside Aisyah’s team “Aisyah isn’t in your team…” on Grant, Deduct and every Correct… / Remove…, and still opens the Changes log (AC-PTS-133)', async () => {
    access.wholeSchool = true;
    server.points = aisyah({ changeRefusal: 'notInLine' });
    server.changes = [{ id: 'c1' }];
    open();
    await screen.findByText('Aisyah binti Rahman');
    expect(offLine()!.textContent).toBe(NOT_IN_TEAM);
    for (const name of ['Grant happiness points', 'Deduct happiness points']) {
      expect(button(name), name).toHaveAttribute('aria-disabled', 'true');
      expect(button(name), name).toHaveAttribute('title', NOT_IN_TEAM);
      expect(button(name), name).toHaveAttribute('aria-describedby', 'points-off');
    }
    expect(await rowItems('Helped at sports day')).toEqual([['Correct…', 'true', NOT_IN_TEAM], ['Remove…', 'true', NOT_IN_TEAM]]);
    // The row's own kind comes before the reader's reason.
    expect(await rowItems('Redeemed: Coffee voucher')).toEqual([['Correct…', 'true', SPENT], ['Remove…', 'true', SPENT]]);
    expect(await screen.findByRole('button', { name: 'Changes · 1 ›' })).toBeInTheDocument();
    // Nothing happens on a click.
    fireEvent.click(button('Grant happiness points'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('never asks for the Changes log for a manager who isn’t whole-school HR, so they see no Changes link (AC-PTS-133)', async () => {
    server.changes = [{ id: 'c1' }];
    open();
    await screen.findByText('Aisyah binti Rahman');
    expect(await rowItems('Helped at sports day')).toEqual([['Correct…', null, null], ['Remove…', null, null]]);
    expect(screen.queryByRole('button', { name: /Changes/ })).toBeNull();
    expect(server.changesAsked).toBe(0);
  });

  it('says “Nobody is set above Aisyah…” with a link “Set who Aisyah reports to ›” to her staff record’s “Reports to” field — for whole-school HR only (AC-PTS-135)', async () => {
    access.wholeSchool = true;
    server.points = aisyah({ changeRefusal: 'noManager' });
    open();
    await screen.findByText('Aisyah binti Rahman');
    expect(offLine()!.textContent).toBe(`${NO_MANAGER} Set who Aisyah reports to ›`);
    expect(within(offLine()!).getByRole('link', { name: 'Set who Aisyah reports to ›' })).toHaveAttribute('href', '/teachers/t-ai?focus=reports-to');
    expect(button('Grant happiness points')).toHaveAttribute('title', NO_MANAGER);
    expect(await rowItems('Helped at sports day')).toEqual([['Correct…', 'true', NO_MANAGER], ['Remove…', 'true', NO_MANAGER]]);
  });

  it('gives a reader who isn’t whole-school HR the same “Nobody is set above Aisyah…” words with no link (AC-PTS-135)', async () => {
    server.points = aisyah({ changeRefusal: 'noManager' });
    open();
    await screen.findByText('Aisyah binti Rahman');
    expect(offLine()!.textContent).toBe(NO_MANAGER);
    expect(screen.queryByRole('link', { name: /Set who/ })).toBeNull();
  });

  it('shows whole-school HR without “Grant points” “View only. Granting points isn’t part of your access.” — not the team reason (AC-PTS-139)', async () => {
    access.wholeSchool = true;
    server.points = aisyah({ changeRefusal: 'noGrant' });
    open();
    await screen.findByText('Aisyah binti Rahman');
    expect(offLine()!.textContent).toBe(`View only. ${NO_GRANT}`);
    expect(button('Grant happiness points')).toHaveAttribute('title', `View only. ${NO_GRANT}`);
    expect(button('Deduct happiness points')).toHaveAttribute('title', `View only. ${NO_GRANT}`);
    expect(await rowItems('Helped at sports day')).toEqual([['Correct…', 'true', NO_GRANT], ['Remove…', 'true', NO_GRANT]]);
    expect(document.body.textContent).not.toContain('isn’t in your team');
  });

  it('reads a reply with no viewer at all as view only', async () => {
    server.points = aisyah(undefined);
    open();
    await screen.findByText('Aisyah binti Rahman');
    expect(offLine()!.textContent).toBe(`View only. ${NO_GRANT}`);
    expect(button('Grant happiness points')).toHaveAttribute('aria-disabled', 'true');
  });

  it('on your own page says “These are your points…” everywhere — even on a spent row, the person’s reason comes first (AC-PTS-139)', async () => {
    server.points = aisyah({ changeRefusal: 'own' });
    open();
    await screen.findByText('Aisyah binti Rahman');
    expect(offLine()!.textContent).toBe(OWN);
    expect(button('Grant happiness points')).toHaveAttribute('title', OWN);
    expect(await rowItems('Redeemed: Coffee voucher')).toEqual([['Correct…', 'true', OWN], ['Remove…', 'true', OWN]]);
  });

  it('on a leaver’s page says “Aisyah left on 27 Nov, so Aisyah’s points can’t change.” — even with nobody set above her (AC-PTS-139)', async () => {
    access.wholeSchool = true;
    server.points = aisyah({ changeRefusal: 'left' }, { lastWorkingDay: '2026-11-27', hasLeft: true });
    open();
    await screen.findByText('Aisyah binti Rahman');
    const left = 'Aisyah left on 27 Nov, so Aisyah’s happiness points can’t change.';
    expect(offLine()!.textContent).toBe(left);
    expect(screen.queryByRole('link', { name: /Set who/ })).toBeNull();
    expect(await rowItems('Helped at sports day')).toEqual([['Correct…', 'true', left], ['Remove…', 'true', left]]);
    // Her own reason outranks the row's kind.
    expect(await rowItems('Redeemed: Coffee voucher')).toEqual([['Correct…', 'true', left], ['Remove…', 'true', left]]);
  });
});

describe('A person’s points page — points from a nomination (ADR 0045, 0055; BR-PTS-171, 254)', () => {
  it('shows “Nominated by Mei Ling” under who granted points that came from a colleague’s nomination, “Self-nominated” on their own, and nothing on an ordinary grant', async () => {
    server.history = [
      { ...tx('tx-3', 'earned', 'Love children', 20, 50), createdByName: 'Siti', suggestedByName: 'Mei Ling' },
      { ...tx('tx-4', 'earned', 'Tidied the playroom', 5, 55), createdByName: 'Siti', suggestedByName: null, selfRequested: true },
      GRANT,
    ];
    open();
    const row = (await screen.findByText('Love children')).closest('tr')!;
    expect(within(row).getByText('Siti')).toBeTruthy();
    expect(within(row).getByText('Nominated by Mei Ling')).toBeTruthy();
    expect(within(screen.getByText('Tidied the playroom').closest('tr')!).getByText('Self-nominated')).toBeTruthy();
    expect(screen.getByText('Helped at sports day').closest('tr')!.textContent).not.toMatch(/Nominat|Suggested/);
  });
});
