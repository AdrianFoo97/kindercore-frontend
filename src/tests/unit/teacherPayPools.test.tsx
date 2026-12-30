import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { PoolProgress, TeacherPayPools } from '../../api/finance';

// Staff Pay → the team Profit Sharing Pool and Annual Bonus Pool (pay-pools.md, FB-101). Staff see the TEAM pool as
// Finance published it — never a personal share — on two cards at the foot of My Pay (moved from Pay Breakdown, user 2026-12-24), and on the two pool pages with
// the person's average appraisal against the school's minimum (ADR 0066; display only). The real pages, hooks, top bar and release switches run; only the server's answer
// (GET /api/teachers/:id/pay-pools) is faked, and the pay record behind My Pay's figures (compensationData, set per test).

const api = vi.hoisted(() => ({
  /** What the server answers next: the figures, an error, or nothing yet (a request left hanging). */
  answer: null as unknown,
  /** The quarter each request asked for (undefined: none — the server picks). */
  picks: [] as unknown[],
  fail: false,
  hang: false,
  calls: 0,
}));
vi.mock('../../api/finance.js', async orig => ({
  ...(await orig<typeof import('../../api/finance.js')>()),
  fetchTeacherPayPools: async (_teacherId: string, pick?: unknown) => {
    api.calls += 1;
    api.picks.push(pick);
    if (api.hang) return new Promise(() => {});
    if (api.fail) throw new Error('Server error');
    return typeof api.answer === 'function' ? (api.answer as (p: unknown) => unknown)(pick) : api.answer;
  },
}));
vi.mock('../../pages/TeacherCompensationPage.js', async orig => ({
  ...(await orig<typeof import('../../pages/TeacherCompensationPage.js')>()),
  useCompensationData: () => ({ teacher: undefined, teacherSalary: undefined, eligibility: undefined }),
}));
// The top bar's bell and More menu load their own data; they play no part here.
vi.mock('../../components/common/NotificationBell.js', () => ({ default: () => null }));
vi.mock('../../components/common/StaffMoreMenu.js', () => ({ default: () => null }));
vi.mock('../../pages/manage/useManagerAreas.js', () => ({ useManagerAreas: () => ({ groups: [], loading: false }), MANAGER_HOME: '/manage' }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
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
/** The last four quarters the server offers on 23 December 2026: this year’s four (ADR 0064). */
const QUARTERS_2026 = [0, 1, 2, 3].map(quarterIdx => ({ year: 2026, quarterIdx }));
/** Her average appraisal against the school's minimum, as the server sends it with each pool (ADR 0066). */
type Appraisal = NonNullable<PoolProgress['appraisal']>;
const MEETS: Appraisal = { min: 60, average: 72, met: true };
const published = (eligibility: PoolProgress['eligibility'] = 'eligible', appraisal: Appraisal | null = MEETS): TeacherPayPools => ({
  year: 2026, quarterIdx: 3, quarters: QUARTERS_2026,
  teamPool: pool({ months: Q4, poolAmount: 2_500, hitsCount: 1, elapsedCount: 2, eligibility, appraisal: appraisal ?? undefined }),
  annualBonus: pool({ months: YEAR, poolAmount: 4_800, hitsCount: 7, elapsedCount: 11, eligibility, appraisal: appraisal ?? undefined }),
});
const nothingYet = (): TeacherPayPools => ({
  year: 2026, quarterIdx: 3, quarters: QUARTERS_2026,
  teamPool: pool({ months: Q4.map(m => ({ ...m, hit: false, isForecast: true, published: false })) }),
  annualBonus: pool({ months: YEAR.map(m => ({ ...m, hit: false, isForecast: true, published: false })) }),
});

const open = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>
      <TeacherTopBar />
      <Routes>
        <Route path="/teachers/:id/my-compensation" element={<TeacherPayPage />} />
        <Route path="/teachers/:id/my-compensation/pools" element={<TeacherMyCompensationPoolsPage />} />
        <Route path="/teachers/:id/my-compensation/annual-bonus" element={<TeacherMyAnnualBonusPage />} />
        <Route path="/teachers/:id/my-compensation/benefits" element={<TeacherMyCompensationBenefitsPage />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
/** The old Pay Breakdown address: the breakdown is on My Pay itself now (App.tsx sends old links there). */
const BREAKDOWN = '/teachers/t-me/my-compensation/breakdown';
const MY_PAY = '/teachers/t-me/my-compensation';
const POOLS = '/teachers/t-me/my-compensation/pools';
const ANNUAL = '/teachers/t-me/my-compensation/annual-bonus';
/** The words that would mean a personal share, or a payout condition that isn't applied (BR-POOL-6, 8). */
const NO_SHARE = /your (estimated )?share is RM|my share|estimated share|\d+ ?%|appraisal|attendance/i;
const ELIGIBILITY = /eligible|Not part of/;
/** The words in My Pay's Team incentive pools section (the pay figures above it have their own tests below). */
const poolText = () => screen.getByRole('region', { name: 'Team incentive pools' }).textContent!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
  Object.assign(api, { answer: published(), picks: [], fail: false, hang: false, calls: 0 });
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-me' }));
});
afterEach(() => { vi.useRealTimers(); onlineManager.setOnline(true); });

describe('Staff Pay → My Pay — the team pools list', () => {
  const quarterRow = () => screen.findByRole('link', { name: /^Profit sharing, / });
  const yearRow = () => screen.getByRole('link', { name: /^Annual bonus, / });

  it('lists Profit sharing for this quarter and Annual bonus for this year under “Team incentive pools” — “Amounts shown are team totals.” — each opening its own page', async () => {
    open(MY_PAY);
    const quarter = await quarterRow();
    expect(quarter).toHaveAccessibleName('Profit sharing, Q4 2026, In progress, team total RM 2,500');
    expect(quarter.getAttribute('href')).toBe(POOLS);
    expect(quarter.textContent).toBe('Profit sharingQ4 2026 · In progressRM 2,500');
    const year = yearRow();
    expect(year).toHaveAccessibleName('Annual bonus, 2026, In progress, team total RM 4,800');
    expect(year.getAttribute('href')).toBe(ANNUAL);
    expect(screen.getByRole('heading', { level: 2, name: 'Team incentive pools' })).toBeTruthy();
    // One line under the heading says the amounts are the team's, not theirs (user, 2026-12-30).
    const pools = screen.getByRole('region', { name: 'Team incentive pools' });
    expect(within(pools).getByText('Amounts shown are team totals.').tagName).toBe('P');
    expect(api.calls).toBe(1); // both rows come from one request
  });

  it('says “Quarter ended” and “Year ended” once the period is over', async () => {
    api.answer = { ...published(), year: 2025, quarterIdx: 3 };
    open(MY_PAY);
    expect(await quarterRow()).toHaveAccessibleName('Profit sharing, Q4 2025, Quarter ended, team total RM 2,500');
    expect(yearRow().textContent).toContain('2025 · Year ended');
  });

  it('writes the pool in whole ringgit when there are no sen, and with sen when there are', async () => {
    api.answer = { ...published(), teamPool: pool({ months: Q4, poolAmount: 2_500.5, hitsCount: 1, elapsedCount: 2 }) };
    open(MY_PAY);
    expect((await quarterRow()).textContent).toContain('RM 2,500.50');
    expect(yearRow().textContent).toContain('RM 4,800');
    expect(yearRow().textContent).not.toContain('4,800.00');
  });

  it('shows the rows with no eligibility line, no appraisal and no personal share — even to someone left out of profit sharing', async () => {
    api.answer = published('excluded');
    open(MY_PAY);
    await quarterRow();
    expect(yearRow().textContent).toContain('RM 4,800');
    expect(screen.queryByText(ELIGIBILITY)).toBeNull();
    expect(poolText()).not.toMatch(NO_SHARE);
  });

  it('says “Not published yet” on both rows, with no amount, while Finance has published nothing', async () => {
    api.answer = nothingYet();
    open(MY_PAY);
    const quarter = await quarterRow();
    expect(quarter).toHaveAccessibleName('Profit sharing, Q4 2026, In progress, not published yet');
    expect(yearRow()).toHaveAccessibleName('Annual bonus, 2026, In progress, not published yet');
    for (const row of [quarter, yearRow()]) {
      expect(within(row).getByText('Not published yet')).toBeTruthy();
      expect(row.textContent).not.toMatch(/RM/);
    }
  });

  it('shows one “Couldn’t load the pools.” card with Retry in place of both — no amount, no “RM 0” — and the figures once Retry works', async () => {
    api.fail = true;
    open(MY_PAY);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Couldn’t load the pools.Retry');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /^(Profit sharing|Annual bonus), / })).toBeNull();
    expect(poolText()).not.toMatch(/RM|Not published yet/);

    api.fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect((await quarterRow()).textContent).toContain('RM 2,500');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('while still loading — or waiting offline — shows neither “Not published yet” nor an amount, then the figures once back online', async () => {
    onlineManager.setOnline(false);
    open(MY_PAY);
    // Offline, the request waits rather than fails: the page must not say there's nothing.
    expect(await screen.findByRole('status', { name: 'Loading the pools' })).toBeTruthy();
    expect(api.calls).toBe(0);
    expect(poolText()).not.toMatch(/Not published yet|RM|Couldn’t load/);

    act(() => { onlineManager.setOnline(true); });
    expect((await quarterRow()).textContent).toContain('RM 2,500');
  });

  it('asks the server for no quarter, so it answers the latest one with a published month', async () => {
    open(MY_PAY);
    await quarterRow();
    expect(api.picks).toEqual([undefined]);
  });

  it('lists the pools once, on My Pay — with Pay Breakdown gone, they show nowhere twice', async () => {
    open(MY_PAY);
    await quarterRow();
    expect(screen.getAllByRole('region', { name: 'Team incentive pools' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /^Profit sharing, / })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /^Annual bonus, / })).toHaveLength(1);
  });
});

describe('Staff Pay → Profit Sharing Pool — picking one of the last four quarters (ADR 0064)', () => {
  function Where() { const l = useLocation(); const how = useNavigationType(); return <output data-testid="where">{`${how} ${l.pathname}${l.search}`}</output>; }
  const openPools = (path = POOLS) => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/teachers/:id/my-compensation/pools" element={<TeacherMyCompensationPoolsPage />} /></Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const tabs = () => within(screen.getByRole('tablist', { name: 'Quarter' })).getAllByRole('tab').map(t => [t.textContent, t.getAttribute('aria-selected')]);

  it('offers Q1 to Q4 of this year, the one shown selected — opening on the server’s pick with no quarter asked for', async () => {
    openPools();
    await screen.findByRole('tablist', { name: 'Quarter' });
    expect(tabs()).toEqual([['Q1', 'false'], ['Q2', 'false'], ['Q3', 'false'], ['Q4', 'true']]);
    expect(api.picks).toEqual([undefined]);
  });

  it('names each quarter with its year when the four span two years — “Q2 ’26” to “Q1 ’27”', async () => {
    api.answer = { ...published(), quarters: [{ year: 2026, quarterIdx: 1 }, { year: 2026, quarterIdx: 2 }, { year: 2026, quarterIdx: 3 }, { year: 2027, quarterIdx: 0 }] };
    openPools();
    await screen.findByRole('tablist', { name: 'Quarter' });
    expect(tabs().map(([t]) => t)).toEqual(['Q2 ’26', 'Q3 ’26', 'Q4 ’26', 'Q1 ’27']);
  });

  it('opens Q3 when it’s picked, putting ?quarter=2026-Q3 in the address in place of the last (Back doesn’t step through quarters)', async () => {
    openPools();
    await screen.findByRole('tablist', { name: 'Quarter' });
    api.answer = (pick?: { year: number; quarterIdx: number }) => ({ ...published(), year: pick?.year ?? 2026, quarterIdx: pick?.quarterIdx ?? 3 });
    fireEvent.click(screen.getByRole('tab', { name: 'Q3' }));
    expect(screen.getByTestId('where').textContent).toBe(`REPLACE ${POOLS}?quarter=2026-Q3`);
    expect(await screen.findByText('Team pool · Q3 2026')).toBeTruthy();
    expect(api.picks).toEqual([undefined, { year: 2026, quarterIdx: 2 }]);
    expect(tabs()[2]).toEqual(['Q3', 'true']);
  });

  it('asks for the quarter in the address — ?quarter=2026-Q2 — and ignores one it can’t read', async () => {
    api.answer = (pick?: { year: number; quarterIdx: number }) => ({ ...published(), year: pick?.year ?? 2026, quarterIdx: pick?.quarterIdx ?? 3 });
    const a = openPools(`${POOLS}?quarter=2026-Q2`);
    expect(await screen.findByText('Team pool · Q2 2026')).toBeTruthy();
    expect(api.picks).toEqual([{ year: 2026, quarterIdx: 1 }]);
    a.unmount();
    api.picks = [];
    openPools(`${POOLS}?quarter=last-year`);
    expect(await screen.findByText('Team pool · Q4 2026')).toBeTruthy();
    expect(api.picks).toEqual([undefined]);
  });

  it('shows her average appraisal for the quarter picked — “In Q3 2026”, “No appraisal yet in Q3 2026” — and “Not part of profit sharing” whatever the quarter', async () => {
    for (const [eligibility, appraisal, words] of [
      ['eligible', MEETS, ['In Q3 2026', 'Meets the 60 needed']],
      ['notThisPeriod', { min: 60, average: null, met: false }, ['In Q3 2026', 'No appraisal yet in Q3 2026']],
    ] as const) {
      api.answer = { ...published(eligibility, appraisal), quarterIdx: 2 };
      const view = openPools(`${POOLS}?quarter=2026-Q3`);
      const card = await screen.findByRole('region', { name: 'Average appraisal' });
      for (const w of words) expect(within(card).getByText(w), eligibility).toBeTruthy();
      view.unmount();
    }
    api.answer = { ...published('excluded'), quarterIdx: 2 };
    openPools(`${POOLS}?quarter=2026-Q3`);
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not part of profit sharing');
    expect(screen.queryByRole('region', { name: 'Average appraisal' })).toBeNull();
  });
});

describe('Staff Pay → the pool pages — the team pool and her average appraisal against the minimum (ADR 0066)', () => {
  const openOn = async (path: string, title: string) => {
    open(path);
    await screen.findByRole('heading', { level: 1, name: title });
  };
  const appraisalCard = () => screen.findByRole('region', { name: 'Average appraisal' });
  /** The words on the page — not the CSS in a <style> the top bar’s glass puts in the page (its gradients say "0%"). */
  const shownText = () => { const c = document.body.cloneNode(true) as HTMLElement; c.querySelectorAll('style, script').forEach(e => e.remove()); return c.textContent ?? ''; };
  /** A personal share, or a promise of payment — never on these pages (BR-POOL-6, 8); the appraisal is display only. */
  const NO_PAYOUT = /your (estimated )?share is RM|my share|estimated share|\d+ ?%|attendance|you will (be paid|get)/i;

  it('shows the quarter’s team pool, then her average appraisal this quarter on a 0–100 bar with “60 needed” and “Meets the 60 needed”', async () => {
    await openOn(POOLS, 'Profit Sharing Pool');
    expect(await screen.findByText('Team pool · Q4 2026')).toBeTruthy();
    expect(screen.getByText('1 month to go')).toBeTruthy();
    expect(screen.getByText('2,500.00')).toBeTruthy();
    expect(screen.getByText('1 of 2 published months hit target')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('October hit target, November missed target, December upcoming');
    const card = await appraisalCard();
    expect(card.textContent).toBe('Average appraisalThis quarter7260 neededMeets the 60 needed');
    // Without the appraisal card the old one-liner would show; with it, no eligibility sentence.
    expect(screen.queryByText(ELIGIBILITY)).toBeNull();
    expect(shownText()).not.toMatch(NO_PAYOUT);
  });

  it('names under the track only the bar kinds it shows — “Hit target”, “Missed”, “Not published”, and “Still to come” only while months lie ahead', async () => {
    const legend = () => ['Hit target', 'Missed', 'Not published', 'Still to come'].filter(w => screen.queryByText(w));
    await openOn(POOLS, 'Profit Sharing Pool');
    await screen.findByText('Team pool · Q4 2026');
    // 23 December: October hit, November missed, December not published yet — nothing still to come.
    expect(legend()).toEqual(['Hit target', 'Missed', 'Not published']);
    cleanup();
    // 5 November: October hit, November not published yet, December still to come — no miss to explain.
    vi.setSystemTime(new Date('2026-11-05T02:00:00Z'));
    api.answer = { ...published(), teamPool: pool({ months: [Q4[0], { ...Q4[1], hit: false, isForecast: true, published: false }, Q4[2]], poolAmount: 2_500, hitsCount: 1, elapsedCount: 1, appraisal: MEETS }) };
    await openOn(POOLS, 'Profit Sharing Pool');
    await screen.findByText('Team pool · Q4 2026');
    expect(legend()).toEqual(['Hit target', 'Not published', 'Still to come']);
    expect(screen.queryByText('Ahead')).toBeNull();
  });

  it('on the Annual Bonus page, shows the year’s team pool and her average this year — “Below the 60 needed” when under the minimum', async () => {
    api.answer = published('eligible', { min: 60, average: 55, met: false });
    await openOn(ANNUAL, 'Annual Bonus');
    expect(await screen.findByText('Team pool · 2026')).toBeTruthy();
    expect(screen.getByText('4,800.00')).toBeTruthy();
    expect(screen.getByText('7 of 11 published months hit target')).toBeTruthy();
    expect((await appraisalCard()).textContent).toBe('Average appraisalThis year5560 neededBelow the 60 needed');
    expect(shownText()).not.toMatch(NO_PAYOUT);
  });

  it('says “No appraisal yet this year” with a dash, never a 0, when she has no score in the period — and follows the school’s minimum, e.g. 75', async () => {
    api.answer = published('eligible', { min: 75, average: null, met: false });
    await openOn(ANNUAL, 'Annual Bonus');
    expect((await appraisalCard()).textContent).toBe('Average appraisalThis year–75 neededNo appraisal yet this year');
  });

  it('tells someone left out by HR “Not part of profit sharing” and “Not part of the annual bonus” in place of the appraisal, and still shows them the pool', async () => {
    api.answer = published('excluded');
    await openOn(POOLS, 'Profit Sharing Pool');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not part of profit sharing');
    expect(screen.getByText('2,500.00')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Average appraisal' })).toBeNull();
    cleanup();
    await openOn(ANNUAL, 'Annual Bonus');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not part of the annual bonus');
    expect(screen.getByText('4,800.00')).toBeTruthy();
  });

  it('falls back to the one-line “Not eligible this quarter” / “… this year” — “… in Q3 2026” for a past quarter — while the server sends no appraisal, with the pool still shown', async () => {
    api.answer = published('notThisPeriod', null);
    await openOn(POOLS, 'Profit Sharing Pool');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not eligible this quarter');
    expect(screen.getByText('2,500.00')).toBeTruthy();
    cleanup();
    await openOn(ANNUAL, 'Annual Bonus');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not eligible this year');
    cleanup();
    api.answer = { ...published('notThisPeriod', null), quarterIdx: 2 };
    await openOn(`${POOLS}?quarter=2026-Q3`, 'Profit Sharing Pool');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not eligible in Q3 2026');
  });

  it('says “Nothing published yet” with no amount and no count while Finance has published nothing — ended months read “not published”, never a miss', async () => {
    api.answer = nothingYet();
    open(ANNUAL);
    expect(await screen.findByText('Nothing published yet')).toBeTruthy();
    expect(screen.queryByText(/hit target$/)).toBeNull();
    expect(screen.queryByText(/^\d[\d,]*\.\d\d$/)).toBeNull();
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^January not published, .*November not published, December upcoming$/);
    expect(screen.getByRole('img').getAttribute('aria-label')).not.toMatch(/missed/);
  });

  it('on a failed load, each page shows its own Couldn’t load with Retry — no amount, no appraisal — then the figures', async () => {
    api.fail = true;
    open(POOLS);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Couldn’t load the profit sharing pool.Retry');
    expect(shownText()).not.toMatch(/RM|Nothing published yet/);
    expect(screen.queryByRole('region', { name: 'Average appraisal' })).toBeNull();
    api.fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await appraisalCard()).toBeTruthy();
    expect(screen.getByText('2,500.00')).toBeTruthy();
    cleanup();

    api.fail = true;
    open(ANNUAL);
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load the annual bonus.Retry');
    expect(screen.queryByRole('region', { name: 'Average appraisal' })).toBeNull();
  });
});

describe('Staff Pay → the pool pages — the info pop-up', () => {
  it('holds only the three reminders — team pool, published months, share worked out at payout — and no levers, appraisal or attendance', async () => {
    for (const path of [POOLS, ANNUAL]) {
      const { unmount } = open(path);
      fireEvent.click(await screen.findByRole('button', { name: 'What this means' }));
      // A centred pop-up (FormModal), read-only: its title, the three lines, and Close.
      const sheet = screen.getByRole('dialog', { name: 'About this page' });
      expect(sheet.textContent, path).toBe([
        'About this page',
        'This is the team’s pool, not your payout.',
        'A month shows here once Finance publishes it.',
        'Your share is worked out at payout.',
        'Close',
      ].join(''));
      expect(sheet.textContent).not.toMatch(/Enrolment growth|Cost control|appraisal|attendance/i);
      fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog', { name: 'About this page' })).toBeNull();
      unmount();
    }
  });
});

describe('Staff Pay — My Pay: the monthly pay, its breakdown under it, and what stays hidden this release', () => {
  const savedPay = { ...compensationData };
  afterEach(() => { Object.assign(compensationData, savedPay); });
  /** A Junior EI at level 2: basic RM 2,400, level RM 150, a guaranteed Qualification Allowance RM 200 and a
   *  criteria-based Training Completion Allowance RM 100 — RM 2,850 a month. */
  const JUNIOR_EI = {
    basicSalary: 2_400, levelIncentive: 150, level: 2, positionName: 'Junior EI', appraisalScore: 82, appraisalScored: true, appraisalMonth: 'Nov 2026',
    parentTypes: [
      { id: 'p-qual', name: 'Qualification Allowance', isGuaranteed: true },
      { id: 'p-train', name: 'Training Completion Allowance', isGuaranteed: false },
    ],
    allowances: [
      { typeId: 'p-qual', typeName: 'Qualification Allowance', amount: 200, parentId: null },
      { typeId: 'p-train', typeName: 'Training Completion Allowance', amount: 100, parentId: null },
    ],
  };

  it('shows Monthly pay as a plain card, not a link — no Pay Breakdown link and no Performance score card, as the breakdown is right under it', async () => {
    Object.assign(compensationData, JUNIOR_EI);
    open(MY_PAY);
    const label = await screen.findByText('Monthly pay');
    const card = label.parentElement!.parentElement!;
    expect(card.textContent).toContain('2,850');
    expect(card.textContent).toContain('Junior EI · Level 2');
    expect(label.closest('a')).toBeNull();
    const hrefs = screen.getAllByRole('link').map(l => l.getAttribute('href'));
    expect(hrefs).not.toContain(BREAKDOWN);
    expect(hrefs).not.toContain('/teachers/t-me/my-compensation/benefits');
    expect(screen.queryByText(/Performance score|No score yet|82\/100|Nov 2026 appraisal/)).toBeNull();
    expect(screen.queryByRole('link', { name: /See breakdown|See benefits/ })).toBeNull();
  });

  it('lists the pay lines in one “Pay breakdown” card — Guaranteed first, then Conditional earnings — with no heading and no total of its own', async () => {
    Object.assign(compensationData, JUNIOR_EI);
    open(MY_PAY);
    const breakdown = await screen.findByRole('region', { name: 'Pay breakdown' });
    const text = breakdown.textContent!;
    const at = (words: string) => { const i = text.indexOf(words); expect(i, words).toBeGreaterThanOrEqual(0); return i; };
    // Basic first, then the other guaranteed lines highest to lowest, then the criteria-based ones.
    const order = ['Guaranteed', 'Basic Salary', 'RM 2,400', 'Qualification Allowance', 'RM 200', 'Level Allowance', 'RM 150', 'Conditional earnings', 'Training Completion Allowance', 'RM 100'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Monthly pay above is the total: the card repeats no title and no sum.
    expect(within(breakdown).queryAllByRole('heading')).toHaveLength(0);
    expect(text).not.toMatch(/Total|Pay Breakdown|2,850/);
    expect(screen.getAllByRole('region', { name: 'Pay breakdown' })).toHaveLength(1);
  });

  it('leaves a clear gap above “Conditional earnings” when it sits under the Guaranteed lines — none above Guaranteed (user, 2026-12-30)', async () => {
    Object.assign(compensationData, JUNIOR_EI);
    open(MY_PAY);
    const breakdown = await screen.findByRole('region', { name: 'Pay breakdown' });
    const groupOf = (title: string) => within(breakdown).getByText(title).parentElement as HTMLElement;
    expect(groupOf('Conditional earnings').style.marginTop).toBe('16px');
    expect(groupOf('Guaranteed').style.marginTop).toBe('');
  });

  it('follows the breakdown with “Ways your earnings can grow”, opening Grow my pay, then the team pools — in that order, the link not pulled up under the card', async () => {
    Object.assign(compensationData, JUNIOR_EI);
    open(MY_PAY);
    const breakdown = await screen.findByRole('region', { name: 'Pay breakdown' });
    const grow = screen.getAllByRole('link').find(l => l.getAttribute('href') === '/teachers/t-me/my-compensation/earn-more')!;
    expect(grow.textContent).toContain('Ways your earnings can grow');
    const pools = screen.getByRole('region', { name: 'Team incentive pools' });
    const after = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(after(screen.getByText('Monthly pay'), breakdown)).toBe(true);
    expect(after(breakdown, grow)).toBe(true);
    expect(after(grow, pools)).toBe(true);
    // It used to pull up 40px on the old Pay Breakdown page; on My Pay it must not overlap the breakdown card.
    expect(grow.style.marginTop).toBe('0px');
  });

  it('keeps the pool cards on My Pay only — Home’s cards and Benefits’ Shared Rewards stay held back (FB-133)', async () => {
    expect(flags.SHOW_TEACHER_POOLS_ON_PAY).toBe(true);
    expect(flags.SHOW_TEACHER_POOLS).toBe(false);
    open('/teachers/t-me/my-compensation/benefits');
    await screen.findByRole('heading', { level: 1, name: 'Benefits & Perks' });
    expect(screen.queryByText(/Shared Rewards|Profit Sharing Pool|Annual Bonus Pool/)).toBeNull();
  });
});

describe('Staff Pay → Benefits & Perks — the Current tier card says which appraisal the score is from (AC-GMP-18)', () => {
  const savedPay = { ...compensationData };
  afterEach(() => { Object.assign(compensationData, savedPay); });
  const BENEFITS = '/teachers/t-me/my-compensation/benefits';
  const tierCard = () => screen.findByRole('region', { name: /^Current tier: / });

  it('shows the tier and a track at their score, with “Score from the Nov 2026 appraisal” under it — their latest appraised month, not an average', async () => {
    Object.assign(compensationData, { appraisalScore: 82, appraisalScored: true, appraisalMonth: 'Nov 2026' });
    open(BENEFITS);
    const card = await tierCard();
    expect(card.getAttribute('aria-label')).not.toBe('Current tier: no score yet');
    expect(within(card).getByRole('img', { name: /^Appraisal score 82 of 100 — Performer from \d+, High Performer from \d+$/ })).toBeTruthy();
    expect(within(card).getByText('Score from the Nov 2026 appraisal')).toBeTruthy();
    // The card on its own page is a plain section, never a link back to itself.
    expect(card.closest('a')).toBeNull();
  });

  it('names no month when the month isn’t known', async () => {
    Object.assign(compensationData, { appraisalScore: 82, appraisalScored: true, appraisalMonth: null });
    open(BENEFITS);
    const card = await tierCard();
    expect(within(card).getByRole('img', { name: /^Appraisal score 82 of 100/ })).toBeTruthy();
    expect(card.textContent).not.toMatch(/Score from|appraisal$/);
  });

  it('says “No score yet” and “Your first appraisal sets your tier.” before their first appraised month — no track, no 0, no month even if one is left over — named “Current tier: no score yet”', async () => {
    Object.assign(compensationData, { appraisalScore: 0, appraisalScored: false, appraisalMonth: 'Nov 2026' });
    open(BENEFITS);
    const card = await screen.findByRole('region', { name: 'Current tier: no score yet' });
    expect(card.textContent).toBe('Current TierNo score yetYour first appraisal sets your tier.');
    expect(within(card).queryByRole('img')).toBeNull();
  });
});
