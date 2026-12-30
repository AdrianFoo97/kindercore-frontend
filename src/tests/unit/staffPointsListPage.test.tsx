import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StaffPointsRow, StaffPointsViewer } from '../../api/points.js';

// HR's Staff points list (pages/hr/points/StaffPointsListPage.tsx; FB-102; ADR 0042; points-rewards.md BR-PTS-120 to 122;
// AC-PTS-138): who is listed doesn't change, but each row carries the server's reason the reader may not change that
// person's points (or none). The page says what the reader may do — the line under the title when they may grant to
// nobody, the line under the list when whole-school HR may grant to only some — and each row's ⋯ words its reason. The
// page renders for real; only the server's answers and the screen size are faked. Today is 18 December 2026.

const server = vi.hoisted(() => ({ list: null as unknown, waiting: [] as unknown[] }));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchStaffPoints: async (left: boolean) => (left ? { staff: [], leftCount: 0, viewer: (server.list as { viewer: unknown }).viewer } : server.list),
  fetchEarningRules: async () => [],
  fetchWaitingRequests: async () => server.waiting,
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: StaffPointsListPage } = await import('../../pages/hr/points/StaffPointsListPage.js');

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-18T04:00:00Z')); });
afterAll(() => { vi.useRealTimers(); });

const row = (teacherId: string, name: string, over: Partial<StaffPointsRow> = {}): StaffPointsRow => ({
  teacherId, name, positionName: 'Teacher', balance: 40, earnedThisMonth: 0, lastGrant: null, lastWorkingDay: null, hasLeft: false,
  changeRefusal: null, ...over,
});
const HR_GRANTER: StaffPointsViewer = { canGrant: true, scope: 'all', onStaff: true };
const NO_ONE = 'View only. Nobody is in your team, so there’s nobody you can grant happiness points to.';
const NOT_IN_TEAM = (who: string) => `${who} isn’t in your team. Only ${who}’s managers or an admin can change ${who}’s happiness points.`;

function open(staff: StaffPointsRow[], viewer: StaffPointsViewer) {
  server.list = { staff, leftCount: 0, viewer };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/hr/points']}>
        <Routes><Route path="/hr/points" element={<StaffPointsListPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const grantButton = () => screen.getByRole('button', { name: 'Grant happiness points' });
const readOnlyLine = () => document.getElementById('points-readonly');
const scopeLine = () => screen.queryByText(/Staff who report to you|You can grant happiness points only|You aren’t listed/);
/** A row's ⋯ items: [label, aria-disabled, title]. */
function rowItems(name: string) {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${name}` }));
  const items = within(screen.getByRole('menu')).getAllByRole('menuitem').map(e => [e.textContent, e.getAttribute('aria-disabled'), e.getAttribute('title')]);
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  return items;
}

beforeEach(() => { server.list = null; server.waiting = []; });

describe('Staff points list — whole-school HR with nobody in their team (AC-PTS-138)', () => {
  it('lists everyone, says “View only. Nobody is in your team…” under the title, and keeps “+ Grant points” on screen but off, with the same hover text', async () => {
    open([
      row('t-ai', 'Aisyah Rahman', { changeRefusal: 'notInLine' }),
      row('t-n', 'Nadia Omar', { positionName: 'Principal', changeRefusal: 'noManager' }),
    ], HR_GRANTER);
    expect(await screen.findByText('Aisyah Rahman')).toBeInTheDocument();
    expect(screen.getByText('Nadia Omar')).toBeInTheDocument();
    expect(readOnlyLine()!.textContent).toBe(NO_ONE);
    expect(grantButton()).toHaveAttribute('aria-disabled', 'true');
    expect(grantButton()).toHaveAttribute('title', NO_ONE);
    expect(grantButton()).toHaveAttribute('aria-describedby', 'points-readonly');
    fireEvent.click(grantButton());
    expect(screen.queryByRole('dialog')).toBeNull();
    // No "only the N staff in your team" line: there are none.
    expect(scopeLine()!.textContent).toBe('You aren’t listed: nobody grants happiness points to themselves.');
  });

  it('gives each row’s ⋯ its own reason — “Aisyah isn’t in your team…”, or “Nobody is set above Nadia…”', async () => {
    open([
      row('t-ai', 'Aisyah Rahman', { changeRefusal: 'notInLine' }),
      row('t-n', 'Nadia Omar', { changeRefusal: 'noManager' }),
    ], HR_GRANTER);
    await screen.findByText('Aisyah Rahman');
    expect(rowItems('Aisyah Rahman')).toEqual([
      ['Grant happiness points…', 'true', NOT_IN_TEAM('Aisyah')], ['Deduct happiness points…', 'true', NOT_IN_TEAM('Aisyah')],
    ]);
    const noManager = 'Nobody is set above Nadia, so only an admin can change Nadia’s happiness points.';
    expect(rowItems('Nadia Omar')).toEqual([['Grant happiness points…', 'true', noManager], ['Deduct happiness points…', 'true', noManager]]);
  });
});

describe('Staff points list — whole-school HR with some of the list in their team (AC-PTS-138)', () => {
  it('says “You can grant points only to Aisyah, the one person in your team.” with Grant points on, and Aisyah’s ⋯ on', async () => {
    open([row('t-ai', 'Aisyah binti Rahman'), row('t-b', 'Bea Lim', { changeRefusal: 'notInLine' })], HR_GRANTER);
    await screen.findByText('Aisyah binti Rahman');
    expect(scopeLine()!.textContent).toBe('You can grant happiness points only to Aisyah, the one person in your team. You aren’t listed: nobody grants happiness points to themselves.');
    expect(readOnlyLine()).toBeNull();
    expect(grantButton()).not.toHaveAttribute('aria-disabled');
    expect(rowItems('Aisyah binti Rahman')).toEqual([['Grant happiness points…', null, null], ['Deduct happiness points…', null, null]]);
    expect(rowItems('Bea Lim')).toEqual([['Grant happiness points…', 'true', NOT_IN_TEAM('Bea')], ['Deduct happiness points…', 'true', NOT_IN_TEAM('Bea')]]);
    fireEvent.click(grantButton());
    expect(await screen.findByRole('dialog', { name: 'Grant happiness points' })).toBeInTheDocument();
  });

  it('says “You can grant points only to the 8 staff in your team.” with eight in the team and one outside it', async () => {
    const team = Array.from({ length: 8 }, (_, i) => row(`t-${i}`, `Staff ${i}`));
    open([...team, row('t-out', 'Outside Person', { changeRefusal: 'notInLine' })], { ...HR_GRANTER, onStaff: false });
    await screen.findByText('Outside Person');
    expect(scopeLine()!.textContent).toBe('You can grant happiness points only to the 8 staff in your team.');
  });
});

describe('Staff points list — other readers', () => {
  it('shows a manager in team scope “Staff who report to you.” with Grant points on (AC-PTS-138)', async () => {
    open([row('t-ai', 'Aisyah Rahman')], { canGrant: true, scope: 'team', onStaff: true });
    await screen.findByText('Aisyah Rahman');
    expect(scopeLine()!.textContent).toBe('Staff who report to you. You aren’t listed: nobody grants happiness points to themselves.');
    expect(readOnlyLine()).toBeNull();
    expect(grantButton()).not.toHaveAttribute('aria-disabled');
  });

  it('shows someone without “Grant points” “View only. Granting points isn’t part of your access.” — not the team reason', async () => {
    open([row('t-ai', 'Aisyah Rahman', { changeRefusal: 'noGrant' })], { canGrant: false, scope: 'all', onStaff: false });
    await screen.findByText('Aisyah Rahman');
    expect(readOnlyLine()!.textContent).toBe('View only. Granting happiness points isn’t part of your access.');
    expect(grantButton()).toHaveAttribute('title', 'Granting happiness points isn’t part of your access.');
    expect(rowItems('Aisyah Rahman')[0]).toEqual(['Grant happiness points…', 'true', 'Granting happiness points isn’t part of your access.']);
    expect(document.body.textContent).not.toMatch(/in your team/);
  });

  it('shows an admin (everyone pickable, not on the staff list) no line at all, with Grant points and each row’s ⋯ on', async () => {
    open([row('t-ai', 'Aisyah Rahman'), row('t-b', 'Bea Lim', { balance: 0 })], { canGrant: true, scope: 'all', onStaff: false });
    await screen.findByText('Aisyah Rahman');
    expect(readOnlyLine()).toBeNull();
    expect(scopeLine()).toBeNull();
    expect(grantButton()).not.toHaveAttribute('aria-disabled');
    expect(rowItems('Aisyah Rahman')).toEqual([['Grant happiness points…', null, null], ['Deduct happiness points…', null, null]]);
    expect(rowItems('Bea Lim')).toEqual([['Grant happiness points…', null, null], ['Deduct happiness points…', 'true', 'Bea has no happiness points to deduct.']]);
  });
});

describe('Staff points list — two views: Staff and To approve (ADR 0045 piece 6)', () => {
  const waiting = (id: string, canDecide: boolean) => ({
    id, colleague: { teacherId: `t-${id}`, name: `Colleague ${id}`, position: null }, requesterName: 'Mei Ling', ruleId: 'rule-love',
    ruleLabel: 'Love children', note: 'Kind.', createdAt: '2026-12-17T02:00:00.000Z', rule: { amount: 20, active: true, coreValues: [] },
    othersWaiting: 0, approvedThisYear: { toThem: 0, fromThem: 0 }, ordinal: 1, sentMonth: '2026-12', canDecide, why: canDecide ? null : 'Not yours.',
  });
  let at = '';
  function Where() { at = useLocation().pathname; return null; }

  it('counts on “To approve” only the requests the reader may decide, and opens that list at /hr/points/requests, back to Staff at /hr/points', async () => {
    server.list = { staff: [row('t-ai', 'Aisyah Rahman')], leftCount: 0, viewer: HR_GRANTER };
    server.waiting = [waiting('r1', true), waiting('r2', true), waiting('r3', false)];
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/hr/points']}>
          <Routes>
            <Route path="/hr/points" element={<><StaffPointsListPage /><Where /></>} />
            <Route path="/hr/points/requests" element={<><StaffPointsListPage /><Where /></>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Aisyah Rahman')).toBeInTheDocument();
    const tabs = screen.getByRole('tablist');
    expect(within(tabs).getByRole('tab', { name: 'Staff' })).toHaveAttribute('aria-selected', 'true');
    const toApprove = await within(tabs).findByRole('tab', { name: /To approve\s*2/ });
    fireEvent.click(toApprove);
    expect(at).toBe('/hr/points/requests');
    expect(await screen.findByText('Colleague r1')).toBeInTheDocument();
    expect(screen.queryByText('Aisyah Rahman')).toBeNull();
    expect(within(screen.getByRole('tablist')).getByRole('tab', { name: /To approve/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: 'Staff' }));
    expect(at).toBe('/hr/points');
    expect(await screen.findByText('Aisyah Rahman')).toBeInTheDocument();
  });
});
