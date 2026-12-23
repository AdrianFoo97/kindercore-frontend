import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { PoolProgress, TeacherPayPools } from '../../api/finance';

// Staff Pay → the team Profit Sharing Pool and Annual Bonus Pool (pay-pools.md, FB-101). Staff see the TEAM pool as
// Finance published it — never a personal share — on two cards on Pay Breakdown, and on the two pool pages with one line
// on whether they're in the split. The real pages, hooks, top bar and release switches run; only the server's answer
// (GET /api/teachers/:id/pay-pools) is faked, and the salary table above the cards (it has its own tests).

const api = vi.hoisted(() => ({
  /** What the server answers next: the figures, an error, or nothing yet (a request left hanging). */
  answer: null as unknown,
  fail: false,
  hang: false,
  calls: 0,
}));
vi.mock('../../api/finance.js', async orig => ({
  ...(await orig<typeof import('../../api/finance.js')>()),
  fetchTeacherPayPools: async () => {
    api.calls += 1;
    if (api.hang) return new Promise(() => {});
    if (api.fail) throw new Error('Server error');
    return api.answer;
  },
}));
vi.mock('../../pages/TeacherCompensationPage.js', async orig => ({
  ...(await orig<typeof import('../../pages/TeacherCompensationPage.js')>()),
  MonthlySalaryBreakdown: () => null,
  useCompensationData: () => ({ teacher: undefined, teacherSalary: undefined, eligibility: undefined }),
}));
// The top bar's bell and More menu load their own data; they play no part here.
vi.mock('../../components/common/NotificationBell.js', () => ({ default: () => null }));
vi.mock('../../components/common/StaffMoreMenu.js', () => ({ default: () => null }));
vi.mock('../../pages/manage/useManagerAreas.js', () => ({ useManagerAreas: () => ({ groups: [], loading: false }), MANAGER_HOME: '/manage' }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: TeacherPayBreakdownPage } = await import('../../pages/TeacherPayBreakdownPage.js');
const { default: TeacherMyCompensationPoolsPage } = await import('../../pages/TeacherMyCompensationPoolsPage.js');
const { default: TeacherMyAnnualBonusPage } = await import('../../pages/TeacherMyAnnualBonusPage.js');
const { default: TeacherPayPage } = await import('../../pages/TeacherPayPage.js');
const { default: TeacherMyCompensationBenefitsPage } = await import('../../pages/TeacherMyCompensationBenefitsPage.js');
const { default: TeacherTopBar } = await import('../../components/common/TeacherTopBar.js');
const { compensationData } = await import('../../pages/TeacherCompensationPage.js');
const flags = await import('../../config/releaseFlags.js');

const TODAY = new Date('2026-12-23T02:00:00Z'); // 10 AM in Malaysia, in Q4
const pool = (over: Partial<PoolProgress>): PoolProgress =>
  ({ months: [], poolAmount: 0, hitsCount: 0, elapsedCount: 0, eligibility: 'eligible', ...over });
/** Q4 2026 as Finance published it: October hit (RM 2,500), November missed, December not ended yet. */
const Q4 = [
  { monthIdx: 9, hit: true, isForecast: false, published: true },
  { monthIdx: 10, hit: false, isForecast: false, published: true },
  { monthIdx: 11, hit: false, isForecast: true, published: false },
];
/** The year: January to November published (7 hit), December not yet. */
const YEAR = Array.from({ length: 12 }, (_, i) => ({ monthIdx: i, hit: i < 7, isForecast: i === 11, published: i < 11 }));
const published = (eligibility: PoolProgress['eligibility'] = 'eligible'): TeacherPayPools => ({
  year: 2026, quarterIdx: 3,
  teamPool: pool({ months: Q4, poolAmount: 2_500, hitsCount: 1, elapsedCount: 2, eligibility }),
  annualBonus: pool({ months: YEAR, poolAmount: 4_800, hitsCount: 7, elapsedCount: 11, eligibility }),
});
const nothingYet = (): TeacherPayPools => ({
  year: 2026, quarterIdx: 3,
  teamPool: pool({ months: Q4.map(m => ({ ...m, hit: false, isForecast: true, published: false })) }),
  annualBonus: pool({ months: YEAR.map(m => ({ ...m, hit: false, isForecast: true, published: false })) }),
});

const open = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>
      <TeacherTopBar />
      <Routes>
        <Route path="/teachers/:id/my-compensation" element={<TeacherPayPage />} />
        <Route path="/teachers/:id/my-compensation/breakdown" element={<TeacherPayBreakdownPage />} />
        <Route path="/teachers/:id/my-compensation/pools" element={<TeacherMyCompensationPoolsPage />} />
        <Route path="/teachers/:id/my-compensation/annual-bonus" element={<TeacherMyAnnualBonusPage />} />
        <Route path="/teachers/:id/my-compensation/benefits" element={<TeacherMyCompensationBenefitsPage />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const BREAKDOWN = '/teachers/t-me/my-compensation/breakdown';
const POOLS = '/teachers/t-me/my-compensation/pools';
const ANNUAL = '/teachers/t-me/my-compensation/annual-bonus';
/** The words that would mean a personal share, or a payout condition that isn't applied (BR-POOL-6, 8). */
const NO_SHARE = /your (estimated )?share is RM|my share|estimated share|\d+ ?%|appraisal|attendance/i;
const ELIGIBILITY = /eligible|Not part of/;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
  Object.assign(api, { answer: published(), fail: false, hang: false, calls: 0 });
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-me' }));
});
afterEach(() => { vi.useRealTimers(); onlineManager.setOnline(true); });

describe('Staff Pay → Pay Breakdown — the team pool cards', () => {
  it('shows the Profit Sharing Pool for this quarter and the Annual Bonus Pool for this year, each opening its own page', async () => {
    open(BREAKDOWN);
    const quarter = await screen.findByRole('link', { name: /Profit sharing pool · Q4 2026/ });
    expect(quarter.getAttribute('href')).toBe(POOLS);
    expect(quarter.textContent).toContain('RM 2,500.00');
    expect(quarter.textContent).toContain('Team pool so far · 1 of 2 published months hit target');
    const year = screen.getByRole('link', { name: /Annual bonus pool · 2026/ });
    expect(year.getAttribute('href')).toBe(ANNUAL);
    expect(year.textContent).toContain('RM 4,800.00');
    expect(year.textContent).toContain('Team pool so far · 7 of 11 published months hit target');
    // The month track, read out in words: published months by result, December not ended yet.
    expect(within(quarter).getByRole('img').getAttribute('aria-label')).toBe('October hit target, November missed target, December upcoming');
    expect(api.calls).toBe(1); // both cards come from one request
  });

  it('says “month” for one published month, not “months”', async () => {
    api.answer = { ...published(), teamPool: pool({ months: Q4, poolAmount: 2_500, hitsCount: 1, elapsedCount: 1 }) };
    open(BREAKDOWN);
    const quarter = await screen.findByRole('link', { name: /Profit sharing pool/ });
    expect(quarter.textContent).toContain('Team pool so far · 1 of 1 published month hit target');
  });

  it('shows the cards with no eligibility line and no personal share — even to someone left out of profit sharing', async () => {
    api.answer = published('excluded');
    open(BREAKDOWN);
    await screen.findByRole('link', { name: /Profit sharing pool/ });
    expect(screen.getByRole('link', { name: /Annual bonus pool/ }).textContent).toContain('RM 4,800.00');
    expect(screen.queryByText(ELIGIBILITY)).toBeNull();
    expect(document.body.textContent).not.toMatch(NO_SHARE);
  });

  it('says “Nothing published yet” on both cards, with no amount and no count, while Finance has published nothing', async () => {
    api.answer = nothingYet();
    open(BREAKDOWN);
    const quarter = await screen.findByRole('link', { name: /Profit sharing pool · Q4 2026/ });
    const year = screen.getByRole('link', { name: /Annual bonus pool · 2026/ });
    for (const card of [quarter, year]) {
      expect(within(card).getByText('Nothing published yet')).toBeTruthy();
      expect(card.textContent).not.toMatch(/RM|Team pool so far|hit target/);
    }
    // An ended month nobody has published reads as not published, not as a miss.
    expect(within(year).getByRole('img').getAttribute('aria-label')).toMatch(/^January not published, .*November not published, December upcoming$/);
  });

  it('shows one “Couldn’t load the pools.” card with Retry in place of both — no amount, no “RM 0” — and the figures once Retry works', async () => {
    api.fail = true;
    open(BREAKDOWN);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Couldn’t load the pools.Retry');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /pool ·/i })).toBeNull();
    expect(document.body.textContent).not.toMatch(/RM|Nothing published yet/);

    api.fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect((await screen.findByRole('link', { name: /Profit sharing pool/ })).textContent).toContain('RM 2,500.00');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('while still loading — or waiting offline — shows neither “Nothing published yet” nor an amount, then the figures once back online', async () => {
    onlineManager.setOnline(false);
    open(BREAKDOWN);
    // Offline, the request waits rather than fails: the page must not say there's nothing.
    expect(await screen.findByRole('status', { name: 'Loading the pools' })).toBeTruthy();
    expect(api.calls).toBe(0);
    expect(document.body.textContent).not.toMatch(/Nothing published yet|RM|Couldn’t load/);

    act(() => { onlineManager.setOnline(true); });
    expect((await screen.findByRole('link', { name: /Profit sharing pool/ })).textContent).toContain('RM 2,500.00');
  });
});

describe('Staff Pay → the pool pages — the eligibility line', () => {
  const lineOn = async (path: string, title: string) => {
    open(path);
    await screen.findByRole('heading', { level: 1, name: title });
    return screen.findByText(ELIGIBILITY);
  };

  it('tells someone with weight “You’re eligible this quarter” / “… this year”, under the team pool', async () => {
    expect((await lineOn(POOLS, 'Profit Sharing Pool')).textContent).toBe('You’re eligible this quarter');
    expect(screen.getByText('RM 2,500.00')).toBeTruthy();
    expect(screen.getByText('1 of 2 published months hit target')).toBeTruthy();
    expect(screen.getByText('Team pool so far · Q4 2026')).toBeTruthy();
    // Months with no result yet: one word, the same on both pages.
    expect(screen.getByText('Upcoming')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(NO_SHARE);
  });

  it('on the Annual Bonus page, says “You’re eligible this year” under the year’s team pool', async () => {
    expect((await lineOn(ANNUAL, 'Annual Bonus')).textContent).toBe('You’re eligible this year');
    expect(screen.getByText('RM 4,800.00')).toBeTruthy();
    expect(screen.getByText('7 of 11 published months hit target')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(NO_SHARE);
  });

  it('tells someone left out by HR “Not part of profit sharing” and “Not part of the annual bonus”, and still shows them the pool', async () => {
    api.answer = published('excluded');
    const first = await lineOn(POOLS, 'Profit Sharing Pool');
    expect(first.textContent).toBe('Not part of profit sharing');
    expect(screen.getByText('RM 2,500.00')).toBeTruthy();
    cleanup();
    expect((await lineOn(ANNUAL, 'Annual Bonus')).textContent).toBe('Not part of the annual bonus');
    expect(screen.getByText('RM 4,800.00')).toBeTruthy();
  });

  it('tells someone with no weight in the period “Not eligible this quarter” / “… this year”, with the pool still shown', async () => {
    api.answer = published('notThisPeriod');
    expect((await lineOn(POOLS, 'Profit Sharing Pool')).textContent).toBe('Not eligible this quarter');
    expect(screen.getByText('RM 2,500.00')).toBeTruthy();
    cleanup();
    expect((await lineOn(ANNUAL, 'Annual Bonus')).textContent).toBe('Not eligible this year');
  });

  it('shows ended months nobody has published as “Waiting”, never as a miss', async () => {
    api.answer = nothingYet();
    open(ANNUAL);
    expect(await screen.findByText('Nothing published for 2026 yet')).toBeTruthy();
    expect(screen.getAllByText('Waiting')).toHaveLength(11); // January to November have ended
    expect(screen.getAllByText('Upcoming')).toHaveLength(1);
    expect(screen.queryByTitle('Missed target')).toBeNull();
    expect(screen.queryByText(/hit target/)).toBeNull();
  });

  it('on a failed load, each page shows its own Couldn’t load with Retry — no amount, no eligibility line — then the figures', async () => {
    api.fail = true;
    open(POOLS);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Couldn’t load the profit sharing pool.Retry');
    expect(document.body.textContent).not.toMatch(/RM|Nothing published yet/);
    expect(screen.queryByText(ELIGIBILITY)).toBeNull();
    api.fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('You’re eligible this quarter')).toBeTruthy();
    cleanup();

    api.fail = true;
    open(ANNUAL);
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load the annual bonus.Retry');
    expect(screen.queryByText(ELIGIBILITY)).toBeNull();
  });
});

describe('Staff Pay → the pool pages — the info sheet', () => {
  it('holds only the three reminders — team pool, published months, share worked out at payout — and no levers, appraisal or attendance', async () => {
    for (const path of [POOLS, ANNUAL]) {
      const { unmount } = open(path);
      fireEvent.click(await screen.findByRole('button', { name: 'What this means' }));
      const sheet = screen.getByRole('dialog', { name: 'What this means' });
      expect(sheet.textContent, path).toBe([
        'About this page',
        'This is the team’s pool, not your payout.',
        'A month shows here once Finance publishes it.',
        'Your share is worked out at payout.',
      ].join(''));
      expect(sheet.textContent).not.toMatch(/Enrolment growth|Cost control|appraisal|attendance/i);
      unmount();
    }
  });
});

describe('Staff Pay — the hub tile and what stays hidden this release', () => {
  const savedPay = { ...compensationData };
  afterEach(() => { Object.assign(compensationData, savedPay); });
  const tileSummary = async () => {
    const tile = await screen.findByRole('link', { name: /Pay Breakdown/ });
    return tile.textContent!.replace('Pay Breakdown', '');
  };

  it('ends the Pay Breakdown tile with “· team pools”, naming no pool amount, with “+ extras” for a level increment or an allowance', async () => {
    Object.assign(compensationData, { basicSalary: 2_400, levelIncentive: 150, allowances: [] });
    let view = open('/teachers/t-me/my-compensation');
    expect(await tileSummary()).toBe('RM 2,400 base + extras · team pools');
    view.unmount();

    Object.assign(compensationData, { levelIncentive: 0, allowances: [{ typeId: 'a1', typeName: 'Transport', amount: 100 }] });
    view = open('/teachers/t-me/my-compensation');
    expect(await tileSummary()).toBe('RM 2,400 base + extras · team pools');
    view.unmount();

    Object.assign(compensationData, { allowances: [] });
    open('/teachers/t-me/my-compensation');
    expect(await tileSummary()).toBe('RM 2,400 base · team pools');
  });

  it('keeps the pool cards on Pay Breakdown only — Home’s cards and Benefits’ Shared Rewards stay held back (FB-133)', async () => {
    expect(flags.SHOW_TEACHER_POOLS_ON_PAY).toBe(true);
    expect(flags.SHOW_TEACHER_POOLS).toBe(false);
    open('/teachers/t-me/my-compensation/benefits');
    await screen.findByRole('heading', { level: 1, name: 'Benefits & Perks' });
    expect(screen.queryByText(/Shared Rewards|Profit Sharing Pool|Annual Bonus Pool/)).toBeNull();
  });
});
