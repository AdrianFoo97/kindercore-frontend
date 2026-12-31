import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { PoolProgress, TeacherPayPools } from '../../api/finance';
import { ApiError } from '../../api/client';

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
  /** Benefits reads her appraisals for its own state (the score itself comes from compensationData): fails when set. */
  appraisalsFail: false,
  appraisalCalls: 0,
}));
vi.mock('../../api/teacher-appraisals.js', async orig => ({
  ...(await orig<typeof import('../../api/teacher-appraisals.js')>()),
  fetchTeacherAppraisals: async () => {
    api.appraisalCalls += 1;
    if (api.appraisalsFail) throw new Error('Server error');
    return { items: [], summary: {} };
  },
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
  // The pay record has loaded (its figures come from compensationData, set per test); My Pay waits for it before drawing them.
  useCompensationData: () => ({ teacher: undefined, teacherSalary: {}, salary: { data: {}, errorUpdatedAt: 0, isFetching: false, refetch: () => {} }, eligibility: undefined }),
}));
// No request leaves this file (TESTING.md): anything still unfaked gets a plain 404, never a real server's 401 sign-out.
vi.stubGlobal('fetch', async () => new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } }));
// The top bar's bell and More menu load their own data; they play no part here.
// Benefits' medical row reads the person's limit: none set.
vi.mock('../../api/medicalClaims.js', async orig => ({
  ...(await orig<typeof import('../../api/medicalClaims.js')>()),
  fetchMyMedicalBenefit: async () => ({ benefit: null }),
  fetchMedicalBenefit: async () => ({ limit: null }),
}));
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

const open = (path: string, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => render(
  <QueryClientProvider client={client}>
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
  Object.assign(api, { answer: published(), picks: [], fail: false, hang: false, calls: 0, appraisalsFail: false, appraisalCalls: 0 });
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

  it('asks the server for no quarter, so it answers this quarter in Malaysia (ADR 0092)', async () => {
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
    expect(await screen.findByText(/^Q3 2026 · /)).toBeTruthy(); // the quarter picked, on the card's line
    expect(api.picks).toEqual([undefined, { year: 2026, quarterIdx: 2 }]);
    expect(tabs()[2]).toEqual(['Q3', 'true']);
  });

  it('keeps Q2 on screen, with its quarter picker, when picking Q1 fails — “Couldn’t refresh the profit sharing pool.” and a Retry that opens Q1', async () => {
    /** Each quarter's own answer; Q1's request fails until it's let through. */
    let q1Fails = true;
    api.answer = (pick?: { year: number; quarterIdx: number }) => {
      if (pick?.quarterIdx === 0 && q1Fails) throw new Error('Server error');
      return { ...published(), year: pick?.year ?? 2026, quarterIdx: pick?.quarterIdx ?? 3 };
    };
    openPools(`${POOLS}?quarter=2026-Q2`);
    expect(await screen.findByText(/^Q2 2026 · /)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Q1' }));
    // Picking another quarter is a refresh of what's shown: Q2 stays, with the quiet line — never the “Couldn’t load” card.
    const line = (await screen.findByText(/^Couldn’t refresh the profit sharing pool\./)).closest('[role="status"]') as HTMLElement;
    expect(screen.getByText(/^Q2 2026 · /)).toBeTruthy();
    expect(screen.getByText('2,500.00')).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Quarter' })).toBeTruthy();
    expect(screen.queryByText(/^Couldn’t load/)).toBeNull();
    // Retry asks for Q1 again; once it answers, Q1 shows and the line goes.
    q1Fails = false;
    fireEvent.click(within(line).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/^Q1 2026 · /)).toBeTruthy();
    expect(screen.queryByText(/^Couldn’t refresh/)).toBeNull();
    expect(api.picks.filter(x => (x as { quarterIdx?: number } | undefined)?.quarterIdx === 0)).toHaveLength(2);
  });

  it('keeps “Couldn’t refresh the profit sharing pool.” on screen saying “Trying again…” while Retry waits for Q1 — still there when Q1 fails again, gone once it opens', async () => {
    /** Q1's answers, held until the test lets each one go: fail(), or open() with Q1's figures. */
    const held: { fail: () => void; open: () => void }[] = [];
    api.answer = (pick?: { year: number; quarterIdx: number }) => {
      const figures = { ...published(), year: pick?.year ?? 2026, quarterIdx: pick?.quarterIdx ?? 3 };
      if (pick?.quarterIdx !== 0) return figures;
      return new Promise((resolve, reject) => { held.push({ fail: () => reject(new Error('Server error')), open: () => resolve(figures) }); });
    };
    openPools(`${POOLS}?quarter=2026-Q2`);
    expect(await screen.findByText(/^Q2 2026 · /)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Q1' }));
    await waitFor(() => expect(held).toHaveLength(1));
    await act(async () => { held[0].fail(); });
    const line = () => screen.getByText(/^Couldn’t refresh the profit sharing pool\./).closest('[role="status"]') as HTMLElement;
    const button = () => within(line()).getByRole('button');
    await waitFor(() => expect(button().textContent).toBe('Retry'));

    // Retry while Q1 is still on its way: the line stays, busy — never gone and back.
    fireEvent.click(button());
    await waitFor(() => expect(held).toHaveLength(2));
    expect(button().textContent).toBe('Trying again…');
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(/^Q2 2026 · /)).toBeTruthy();

    // It fails again: the line stays, with Retry.
    await act(async () => { held[1].fail(); });
    await waitFor(() => expect(button().textContent).toBe('Retry'));
    expect(screen.getByText(/^Q2 2026 · /)).toBeTruthy();

    // Retry once more, and Q1 answers: Q1 shows and the line goes.
    fireEvent.click(button());
    await waitFor(() => expect(held).toHaveLength(3));
    expect(button().textContent).toBe('Trying again…');
    await act(async () => { held[2].open(); });
    expect(await screen.findByText(/^Q1 2026 · /)).toBeTruthy();
    expect(screen.queryByText(/^Couldn’t refresh/)).toBeNull();
  });

  it('asks for the quarter in the address — ?quarter=2026-Q2 — and ignores one it can’t read', async () => {
    api.answer = (pick?: { year: number; quarterIdx: number }) => ({ ...published(), year: pick?.year ?? 2026, quarterIdx: pick?.quarterIdx ?? 3 });
    const a = openPools(`${POOLS}?quarter=2026-Q2`);
    expect(await screen.findByText(/^Q2 2026 · /)).toBeTruthy();
    expect(api.picks).toEqual([{ year: 2026, quarterIdx: 1 }]);
    a.unmount();
    api.picks = [];
    openPools(`${POOLS}?quarter=last-year`);
    expect(await screen.findByText('Q4 2026 · 1 month to go')).toBeTruthy();
    expect(api.picks).toEqual([undefined]);
  });

  it('keeps an older quarter opened from a notice as the first of five — “Q2 ’25”, read out as “Q2 2025” — for the whole visit, also after picking Q4 2026 (BR-POOL-53; AC-POOL-41)', async () => {
    vi.setSystemTime(new Date('2027-02-10T02:00:00Z')); // 10 AM, 10 February 2027 in Malaysia: the last four are Q2 2026 to Q1 2027
    const four = [{ year: 2026, quarterIdx: 1 }, { year: 2026, quarterIdx: 2 }, { year: 2026, quarterIdx: 3 }, { year: 2027, quarterIdx: 0 }];
    // The server adds the older quarter shown, oldest first; any of the last four comes back with the four alone.
    api.answer = (pick?: { year: number; quarterIdx: number }) => {
      const q = pick ?? { year: 2027, quarterIdx: 0 };
      return { ...published('eligible', null), year: q.year, quarterIdx: q.quarterIdx, quarters: q.year === 2025 ? [{ year: 2025, quarterIdx: 1 }, ...four] : four };
    };
    openPools(`${POOLS}?quarter=2025-Q2&from=notices`);
    expect(await screen.findByText('Q2 2025 · Quarter ended')).toBeTruthy();
    expect(api.picks).toEqual([{ year: 2025, quarterIdx: 1 }]);
    expect(tabs()).toEqual([['Q2 ’25', 'true'], ['Q2 ’26', 'false'], ['Q3 ’26', 'false'], ['Q4 ’26', 'false'], ['Q1 ’27', 'false']]);
    // Each read out in full: the visible ’25 is read badly.
    const quarterTabs = within(screen.getByRole('tablist', { name: 'Quarter' }));
    for (const name of ['Q2 2025', 'Q2 2026', 'Q3 2026', 'Q4 2026', 'Q1 2027']) expect(quarterTabs.getByRole('tab', { name }), name).toBeTruthy();
    // A period that has ended reads in the past tense (design).
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('You were eligible in Q2 2025');

    // Picking a newer quarter, whose answer lists only the four, never shrinks the control.
    fireEvent.click(screen.getByRole('tab', { name: 'Q4 2026' }));
    expect(await screen.findByText('Q4 2026 · Quarter ended')).toBeTruthy();
    expect(tabs()).toEqual([['Q2 ’25', 'false'], ['Q2 ’26', 'false'], ['Q3 ’26', 'false'], ['Q4 ’26', 'true'], ['Q1 ’27', 'false']]);
    // …and the older quarter can be opened again.
    fireEvent.click(screen.getByRole('tab', { name: 'Q2 2025' }));
    expect(await screen.findByText('Q2 2025 · Quarter ended')).toBeTruthy();
    expect(screen.getByTestId('where').textContent).toBe(`REPLACE ${POOLS}?quarter=2025-Q2&from=notices`);
    expect(api.picks[api.picks.length - 1]).toEqual({ year: 2025, quarterIdx: 1 });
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
    await openOn(POOLS, 'Profit sharing pool');
    // The card's heading, then the quarter and how long is left on a line of its own (v5).
    expect(await screen.findByText('Q4 2026 · 1 month to go')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Team pool' })).toBeTruthy();
    expect(screen.getByText('2,500.00')).toBeTruthy();
    expect(screen.getByText('1 of 2 published months hit target')).toBeTruthy();
    // December has begun but isn't published: “not published”, as the legend says — “upcoming” is only for a month not begun.
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('October hit target, November missed target, December not published');
    const card = await appraisalCard();
    expect(card.textContent).toBe('Average appraisalThis quarter7260 neededMeets the 60 needed');
    // Without the appraisal card the old one-liner would show; with it, no eligibility sentence.
    expect(screen.queryByText(ELIGIBILITY)).toBeNull();
    expect(shownText()).not.toMatch(NO_PAYOUT);
  });

  it('names under the track only the bar kinds it shows — “Hit target”, “Missed”, “Not published”, and “Still to come” only while months lie ahead', async () => {
    const legend = () => ['Hit target', 'Missed', 'Not published', 'Still to come'].filter(w => screen.queryByText(w));
    await openOn(POOLS, 'Profit sharing pool');
    await screen.findByText('Q4 2026 · 1 month to go');
    // 23 December: October hit, November missed, December not published yet — nothing still to come.
    expect(legend()).toEqual(['Hit target', 'Missed', 'Not published']);
    cleanup();
    // 5 November: October hit, November not published yet, December still to come — no miss to explain.
    vi.setSystemTime(new Date('2026-11-05T02:00:00Z'));
    api.answer = { ...published(), teamPool: pool({ months: [Q4[0], { ...Q4[1], hit: false, isForecast: true, published: false }, Q4[2]], poolAmount: 2_500, hitsCount: 1, elapsedCount: 1, appraisal: MEETS }) };
    await openOn(POOLS, 'Profit sharing pool');
    await screen.findByText(/^Q4 2026 · \d+ months? to go$/);
    expect(legend()).toEqual(['Hit target', 'Not published', 'Still to come']);
    expect(screen.queryByText('Ahead')).toBeNull();
  });

  it('on the Annual Bonus page, shows the year’s team pool and her average this year — “Below the 60 needed” when under the minimum', async () => {
    api.answer = published('eligible', { min: 60, average: 55, met: false });
    await openOn(ANNUAL, 'Annual bonus');
    expect(await screen.findByText('2026 · 1 month to go')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Team pool' })).toBeTruthy();
    expect(screen.getByText('4,800.00')).toBeTruthy();
    expect(screen.getByText('7 of 11 published months hit target')).toBeTruthy();
    expect((await appraisalCard()).textContent).toBe('Average appraisalThis year5560 neededBelow the 60 needed');
    expect(shownText()).not.toMatch(NO_PAYOUT);
  });

  it('says “No appraisal yet this year” with a dash, never a 0, when she has no score in the period — and follows the school’s minimum, e.g. 75', async () => {
    api.answer = published('eligible', { min: 75, average: null, met: false });
    await openOn(ANNUAL, 'Annual bonus');
    expect((await appraisalCard()).textContent).toBe('Average appraisalThis year–75 neededNo appraisal yet this year');
  });

  it('tells someone left out by HR “Not part of profit sharing” and “Not part of the annual bonus” in place of the appraisal, and still shows them the pool', async () => {
    api.answer = published('excluded');
    await openOn(POOLS, 'Profit sharing pool');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not part of profit sharing');
    expect(screen.getByText('2,500.00')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Average appraisal' })).toBeNull();
    cleanup();
    await openOn(ANNUAL, 'Annual bonus');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not part of the annual bonus');
    expect(screen.getByText('4,800.00')).toBeTruthy();
  });

  it('falls back to the one-line “Not eligible this quarter” / “… this year” — “… in Q3 2026” for a past quarter — while the server sends no appraisal, with the pool still shown', async () => {
    api.answer = published('notThisPeriod', null);
    await openOn(POOLS, 'Profit sharing pool');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not eligible this quarter');
    expect(screen.getByText('2,500.00')).toBeTruthy();
    cleanup();
    await openOn(ANNUAL, 'Annual bonus');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not eligible this year');
    cleanup();
    api.answer = { ...published('notThisPeriod', null), quarterIdx: 2 };
    await openOn(`${POOLS}?quarter=2026-Q3`, 'Profit sharing pool');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('Not eligible in Q3 2026');
  });

  it('opens the Annual Bonus page on the year in the address — ?year=2026 in January 2027 reads “2026 · Year ended”, “You were eligible in 2026” and “In 2026” — and ignores a year it can’t read (BR-POOL-53; AC-POOL-41)', async () => {
    vi.setSystemTime(new Date('2027-01-06T02:00:00Z')); // 10 AM, 6 January 2027 in Malaysia
    const in2027 = [{ year: 2026, quarterIdx: 1 }, { year: 2026, quarterIdx: 2 }, { year: 2026, quarterIdx: 3 }, { year: 2027, quarterIdx: 0 }];
    api.answer = { ...published('eligible', null), year: 2026, quarterIdx: 3, quarters: in2027 };
    await openOn(`${ANNUAL}?year=2026&from=notices`, 'Annual bonus');
    expect(await screen.findByText('2026 · Year ended')).toBeTruthy();
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('You were eligible in 2026');
    expect(api.picks).toEqual([{ year: 2026 }]);
    cleanup();

    api.answer = { ...published('notThisPeriod', { min: 60, average: null, met: false }), year: 2026, quarterIdx: 3, quarters: in2027 };
    await openOn(`${ANNUAL}?year=2026`, 'Annual bonus');
    const card = await appraisalCard();
    expect(within(card).getByText('In 2026')).toBeTruthy();
    expect(within(card).getByText('No appraisal yet in 2026')).toBeTruthy(); // AC-POOL-42
    cleanup();

    // A year it can't read is left out: the server's own pick, as from My Pay.
    api.picks = [];
    api.answer = published();
    await openOn(`${ANNUAL}?year=last`, 'Annual bonus');
    await appraisalCard();
    expect(api.picks).toEqual([undefined]);
  });

  it('takes “this year” from the server’s answer, never the phone’s clock — a phone already in 2027 still reads 2026 as this year while the server is in 2026', async () => {
    vi.setSystemTime(new Date('2027-01-01T02:00:00Z')); // the phone says 2027; the server's last quarter is still Q4 2026
    api.answer = published(); // year 2026, quarters Q1 to Q4 2026
    await openOn(ANNUAL, 'Annual bonus');
    expect((await appraisalCard()).textContent).toBe('Average appraisalThis year7260 neededMeets the 60 needed');
    cleanup();
    api.answer = published('eligible', null);
    await openOn(ANNUAL, 'Annual bonus');
    expect((await screen.findByText(ELIGIBILITY)).textContent).toBe('You’re eligible this year');
  });

  it('says “Nothing published yet” with no amount and no count while Finance has published nothing — ended months read “not published”, never a miss', async () => {
    api.answer = nothingYet();
    open(ANNUAL);
    expect(await screen.findByText('Nothing published yet')).toBeTruthy();
    expect(screen.queryByText(/hit target$/)).toBeNull();
    expect(screen.queryByText(/^\d[\d,]*\.\d\d$/)).toBeNull();
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^January not published, .*November not published, December not published$/);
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

  it('says “Nothing is published for that period.” when the address asks for a quarter or year the server refuses (400) — with “See this quarter” / “See this year”, never a Retry that can’t work — and that opens the period with nothing asked for', async () => {
    // The server refuses any period asked for (as for Q1 2030 or 2030) and answers its own pick when none is asked.
    api.answer = (pick?: unknown) => {
      if (pick) throw new ApiError('Nothing is published for that period. Pick another one.', 400);
      return published();
    };
    /** The way forward, a button or a link. */
    const action = (name: string) => screen.queryByRole('button', { name }) ?? screen.queryByRole('link', { name });
    for (const [path, see] of [[`${POOLS}?quarter=2030-Q1`, 'See this quarter'], [`${ANNUAL}?year=2030`, 'See this year']] as const) {
      api.picks = [];
      open(path);
      await screen.findByRole('heading', { level: 1 });
      expect(await screen.findByText('Nothing is published for that period.'), path).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Retry' }), `${path}: no Retry`).toBeNull();
      expect(screen.queryByText(/^Couldn’t load/), `${path}: not a failed load`).toBeNull();
      expect(api.picks.every(Boolean), `${path}: only the period asked for was read`).toBe(true);
      fireEvent.click(action(see)!);
      expect(await appraisalCard(), `${path}: ${see} opens it`).toBeTruthy();
      expect(api.picks[api.picks.length - 1], `${path}: ${see} asks for no period`).toBeUndefined();
      expect(screen.queryByText('Nothing is published for that period.')).toBeNull();
      cleanup();
    }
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

  it('lists the pay lines under “Pay breakdown” — a “Guaranteed” heading first, then “Conditional earnings” — with no title and no total of its own', async () => {
    Object.assign(compensationData, JUNIOR_EI);
    open(MY_PAY);
    const breakdown = await screen.findByRole('region', { name: 'Pay breakdown' });
    const text = breakdown.textContent!;
    const at = (words: string) => { const i = text.indexOf(words); expect(i, words).toBeGreaterThanOrEqual(0); return i; };
    // Basic first, then the other guaranteed lines highest to lowest, then the criteria-based ones.
    const order = ['Guaranteed', 'Basic salary', 'RM 2,400', 'Qualification Allowance', 'RM 200', 'Level allowance', 'RM 150', 'Conditional earnings', 'Training Completion Allowance', 'RM 100'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Monthly pay above is the total: the breakdown repeats no title and no sum — its only headings are the two groups.
    expect(within(breakdown).getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Guaranteed', 'Conditional earnings']);
    expect(within(breakdown).getAllByRole('heading')).toHaveLength(2);
    expect(text).not.toMatch(/Total|Pay Breakdown|2,850/);
    expect(screen.getAllByRole('region', { name: 'Pay breakdown' })).toHaveLength(1);
  });

  it('leaves a clear gap above “Conditional earnings” when it sits under the Guaranteed lines — none above Guaranteed (user, 2026-12-30)', async () => {
    Object.assign(compensationData, JUNIOR_EI);
    open(MY_PAY);
    const breakdown = await screen.findByRole('region', { name: 'Pay breakdown' });
    const groupOf = (title: string) => within(breakdown).getByText(title).parentElement as HTMLElement;
    expect(groupOf('Conditional earnings').style.marginTop).toBe('24px');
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
    // It used to pull up 40px on the old Pay Breakdown page; on My Pay it must not overlap the breakdown card: no margin of its own.
    expect(grow.style.marginTop).toBe('');
  });

  it('keeps the pool cards on My Pay only — Home’s cards and Benefits’ Shared Rewards stay held back (FB-133)', async () => {
    expect(flags.SHOW_TEACHER_POOLS_ON_PAY).toBe(true);
    expect(flags.SHOW_TEACHER_POOLS).toBe(false);
    open('/teachers/t-me/my-compensation/benefits');
    await screen.findByRole('heading', { level: 1, name: 'Benefits & perks' });
    expect(screen.queryByText(/Shared rewards|Profit sharing pool|Annual bonus pool/i)).toBeNull();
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
    expect(card.textContent).toBe('Current tierNo score yetYour first appraisal sets your tier.');
    expect(within(card).queryByRole('img')).toBeNull();
  });
});

// A refresh that fails once the page shows its figures keeps them, with the shared “Couldn’t refresh …” line and a Retry
// that really reads again (UI-CONVENTIONS §5; StaffStateCard's RefreshFailedLine). The code review caught a Retry that
// did nothing; here Retry must reach the server and, once it answers, the line goes.
describe('Staff Pay — a failed refresh keeps what’s shown, and Retry reads again', () => {
  const savedPay = { ...compensationData };
  afterEach(() => { Object.assign(compensationData, savedPay); });
  /** Opens the page, waits for `shown`, fails the next read, refreshes: `shown` stays with the line; Retry reads again and clears it. */
  async function keepsWhatsShown(path: string, shown: () => Promise<HTMLElement>, what: string, key: string, failNext: (on: boolean) => void, calls: () => number) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    open(path, client);
    /** What's shown, without the “Couldn’t refresh …” line itself. */
    const figures = async () => { const c = (await shown()).cloneNode(true) as HTMLElement; c.querySelectorAll('[role="status"]').forEach(x => x.remove()); return c.textContent; };
    await waitFor(async () => expect(await figures()).toMatch(/RM ?[\d,]+|Current tier/)); // the figures have come
    const before = await figures();
    failNext(true);
    await act(() => client.refetchQueries({ queryKey: [key] })); // the page's own read, as a refresh would
    const line = (await screen.findByText(new RegExp(`^Couldn’t refresh ${what}\\.`))).closest('[role="status"]') as HTMLElement;
    expect(await figures(), 'the figures stay').toBe(before);
    expect(screen.queryByText(/^Couldn’t load/)).toBeNull();
    const asked = calls();
    failNext(false);
    fireEvent.click(within(line).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText(/^Couldn’t refresh/)).toBeNull());
    expect(calls(), 'Retry asked the server again').toBeGreaterThan(asked);
    expect(await figures()).toBe(before);
  }
  /** A pool page's content: everything under its title. */
  const poolPage = (title: string) => async () => (await screen.findByRole('heading', { level: 1, name: title })).parentElement as HTMLElement;
  const pools = { failNext: (on: boolean) => { api.fail = on; }, calls: () => api.calls };

  it('keeps the Profit sharing pool shown when reading it again fails, with “Couldn’t refresh the profit sharing pool.” and a Retry that reads it again', async () => {
    await keepsWhatsShown(POOLS, poolPage('Profit sharing pool'), 'the profit sharing pool', 'teacher-pay-pools', pools.failNext, pools.calls);
  });

  it('keeps the Annual bonus shown when reading it again fails, with “Couldn’t refresh the annual bonus.” and a Retry that reads it again', async () => {
    await keepsWhatsShown(ANNUAL, poolPage('Annual bonus'), 'the annual bonus', 'teacher-pay-pools', pools.failNext, pools.calls);
  });

  it('keeps My Pay’s team pools shown when reading them again fails, with “Couldn’t refresh the pools.” and a Retry that reads them again', async () => {
    await keepsWhatsShown(MY_PAY, () => screen.findByRole('region', { name: 'Team incentive pools' }), 'the pools', 'teacher-pay-pools', pools.failNext, pools.calls);
  });

  it('keeps Benefits & perks shown when reading her appraisals again fails, with “Couldn’t refresh your benefits.” and a Retry that reads them again', async () => {
    Object.assign(compensationData, { appraisalScore: 82, appraisalScored: true, appraisalMonth: 'Nov 2026' });
    await keepsWhatsShown('/teachers/t-me/my-compensation/benefits', () => screen.findByRole('region', { name: /^Current tier: / }), 'your benefits', 'teacher-appraisals',
      on => { api.appraisalsFail = on; }, () => api.appraisalCalls);
  });
});
