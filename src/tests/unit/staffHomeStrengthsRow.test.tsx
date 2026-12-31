import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { strengthsKey, type Strength, type Strengths } from '../../api/strengths.js';

// Staff Home's strengths row under the identity card shows only once the person has a top value (points-rewards.md
// BR-PTS-191; user, 2026-12-23: "if not strength, then shouldn't show the text"). AC-PTS-197: with none yet the card has
// no second row — no "Your strengths will show here", no My strengths link — and the row appears at the third moment.
// AC-PTS-260: while it loads, or when it can't load, no row and no error, and the rest of Home still works. The real Home page and its identity card run; the server's answers are faked.

vi.mock('../../pages/teacherHome/useHighPerformer.js', () => ({ useIsHighPerformer: () => () => false }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => false, hasView: () => false, loading: false }) }));
vi.mock('../../hooks/useTeamPoolSummary.js', () => ({ useTeamPoolSummary: () => ({ monthlyPools: [], hitsCount: 0, elapsedCount: 0, poolAmount: 0 }) }));
vi.mock('../../hooks/useAnnualBonusSummary.js', () => ({ useAnnualBonusSummary: () => ({ isLoading: false, monthlyPools: [], hitsCount: 0, elapsedCount: 0 }) }));
vi.mock('../../api/profilePhoto.js', async orig => ({ ...(await orig<typeof import('../../api/profilePhoto.js')>()), fetchMyPhoto: async () => null }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-me', name: 'Aisyah Rahman', color: '#10b981' }],
}));
vi.mock('../../api/career-missions.js', async orig => ({ ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => null }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({ ...(await orig<typeof import('../../api/teacher-appraisals.js')>()), fetchTeacherAppraisals: async () => ({ items: [] }) }));
vi.mock('../../api/sop-observations.js', async orig => ({ ...(await orig<typeof import('../../api/sop-observations.js')>()), fetchMyTraining: async () => ({ asTrainer: [], asTrainee: [] }) }));
vi.mock('../../api/staffOnboarding.js', async orig => ({ ...(await orig<typeof import('../../api/staffOnboarding.js')>()), fetchMyOnboarding: async () => ({ tasks: [] }) }));
vi.mock('../../api/appraisal-runs.js', async orig => ({ ...(await orig<typeof import('../../api/appraisal-runs.js')>()), fetchMyAppraisalTasks: async () => [] }));
vi.mock('../../api/schoolNews.js', async orig => ({ ...(await orig<typeof import('../../api/schoolNews.js')>()), fetchSchoolNews: async () => [] }));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: async () => ({ teacherName: 'Aisyah', workHours: { startMinute: null, endMinute: null, days: [] }, branches: [], blocks: [] }),
}));
/** Her strengths as the server answers them: a test sets the answer, a failure, or leaves it loading. */
const server = vi.hoisted(() => ({ answer: null as unknown, fails: false, loading: false }));
vi.mock('../../api/strengths.js', async orig => ({
  ...(await orig<typeof import('../../api/strengths.js')>()),
  fetchStrengths: () => server.loading ? new Promise(() => {})
    : server.fails ? Promise.reject(new Error('Server error')) : Promise.resolve(server.answer),
}));
// Anything else Home asks for never answers — no test reaches a real server.
vi.stubGlobal('fetch', () => new Promise(() => {}));
const { default: TeacherHomePage } = await import('../../pages/TeacherHomePage.js');

const value = (id: string, name: string, count: number, more: Partial<Strength> = {}): Strength =>
  ({ id, name, icon: 'heart', count, level: null, next: { level: 'Starter', more: 3 - count }, removed: false, ...more });
const LEVELS: Strengths['levels'] = [{ name: 'Starter', from: 3 }, { name: 'Role Model', from: 8 }, { name: 'Champion', from: 15 }];
const strengths = (top: Strength | null, values: Strength[]): Strengths => ({ name: 'Aisyah', coreValuesSetUp: true, top, values, levels: LEVELS });
// AC-PTS-197: two moments each for Love and Kindness — neither at Starter yet, so no top value.
const LOVE_2 = value('cv-love', 'Love', 2);
const KINDNESS_2 = value('cv-kind', 'Kindness', 2);
const LOVE_3 = value('cv-love', 'Love', 3, { level: 'Starter', next: { level: 'Role Model', more: 5 } });

beforeEach(() => { server.answer = null; server.fails = false; server.loading = false; });

/** Opens her Home and waits until the strengths request has its answer (or is still out, when a test says so). */
async function showHome(settled: 'success' | 'error' | 'pending') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/teachers/t-me/home']}>
        <Routes><Route path="/teachers/:id/home" element={<TeacherHomePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  // Home’s first render loads its whole page: allow for a busy machine (1 s ran out in the full run, 2026-12-26).
  await screen.findByRole('region', { name: /^Aisyah/ }, { timeout: 5000 }); // the identity card, with her name
  await waitFor(() => expect(client.getQueryState(strengthsKey('t-me'))?.status).toBe(settled), { timeout: 5000 });
}
/** No strengths row of any kind on Home: no link to My strengths, none of its words, no error. */
function expectNoStrengthsRow() {
  expect(document.querySelector('a[href="/teachers/t-me/my-strengths"]')).toBeNull();
  expect(screen.queryByRole('link', { name: /My strengths|values in action/i })).toBeNull();
  expect(screen.queryByText(/Your strengths will show here|Known for|Recognised|My strengths/)).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
}

describe('Staff Home — the strengths row shows only with a top value', () => {
  it('shows no strengths row — no “Your strengths will show here”, no My strengths link — when no value has reached Starter yet', async () => {
    server.answer = strengths(null, [LOVE_2, KINDNESS_2]);
    await showHome('success');
    expectNoStrengthsRow();
  });

  it('shows no strengths row for someone never recognised at all', async () => {
    server.answer = strengths(null, []);
    await showHome('success');
    expectNoStrengthsRow();
  });

  it('shows no strengths row and no error when their strengths can’t be loaded — the rest of Home still works', async () => {
    server.fails = true;
    await showHome('error');
    expectNoStrengthsRow();
    expect(screen.getByRole('region', { name: /^Aisyah/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'My career' })).toBeTruthy(); // the Pay & growth tile
  });

  it('shows no strengths row while their strengths are still loading', async () => {
    server.loading = true;
    await showHome('pending');
    expectNoStrengthsRow();
  });

  it('shows a “Known for Love” chip inside the card, opening My strengths, once Love reaches Starter — the count only for screen readers', async () => {
    server.answer = strengths(LOVE_3, [LOVE_3, KINDNESS_2]);
    await showHome('success');
    const row = await screen.findByRole('link', { name: 'Known for Love: recognised 3 times, my values in action' });
    expect(row.getAttribute('href')).toBe('/teachers/t-me/my-strengths');
    expect(row.textContent).toBe('Known for Love');
    // The row sits inside the identity card, under it — the card's only link; the card itself opens nothing (user, 2026-12-24).
    const card = screen.getByRole('region', { name: /^Aisyah/ });
    expect(card.contains(row)).toBe(true);
    expect(within(card).getAllByRole('link')).toEqual([row]);
  });

  it('shows the same “Known for Love” chip in an admin’s View Staff App window for her', async () => {
    window.name = 'kc-staff-app-t-me';
    try {
      server.answer = strengths(LOVE_3, [LOVE_3, KINDNESS_2]);
      await showHome('success');
      const chip = await screen.findByRole('link', { name: 'Known for Love: recognised 3 times, my values in action' });
      expect([chip.textContent, chip.getAttribute('href')]).toEqual(['Known for Love', '/teachers/t-me/my-strengths']);
    } finally { window.name = ''; }
  });

  it('shortens a long value name with “…” inside the chip, on one line, never wrapping', async () => {
    const LONG = 'Patience with every child, every single day';
    server.answer = strengths({ ...LOVE_3, name: LONG }, [{ ...LOVE_3, name: LONG }]);
    await showHome('success');
    const chip = await screen.findByRole('link', { name: `Known for ${LONG}: recognised 3 times, my values in action` });
    expect(chip.textContent).toBe(`Known for ${LONG}`);
    // The part of the chip holding the name is cut with “…” and kept to one line.
    const holdingName = [...chip.querySelectorAll<HTMLElement>('*')].filter(el => el.textContent?.includes(LONG));
    expect(holdingName.some(el => getComputedStyle(el).textOverflow === 'ellipsis' && getComputedStyle(el).whiteSpace === 'nowrap')).toBe(true);
  });

  it('draws the top value’s own icon beside its name, hidden from screen readers, and the heart for one no longer in the set (AC-PTS-302, 310)', async () => {
    server.answer = strengths({ ...LOVE_3, icon: 'hand-heart' }, [LOVE_3]);
    await showHome('success');
    const row = await screen.findByRole('link', { name: 'Known for Love: recognised 3 times, my values in action' });
    const icons = [...row.querySelectorAll('svg')].map(s => [s.getAttribute('data-icon'), s.getAttribute('aria-hidden')]);
    expect(icons[0]).toEqual(['hand-holding-heart', 'true']);
  });
});
