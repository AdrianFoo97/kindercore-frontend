import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff Home: every section's title is a real heading under the page's own, so someone using a screen reader can jump
// from one to the next. The real Home page and its cards run, with something to show in each; only the server's answers
// are faked (and the identity card at the top, which has its own tests).

const DAY = '2026-12-08'; // a Tuesday
vi.mock('../../pages/teacherHome/IdentityHero.js', () => ({ default: () => null }));
vi.mock('../../pages/teacherHome/useHighPerformer.js', () => ({ useIsHighPerformer: () => () => false }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => false, hasView: () => false, loading: false }) }));
// Home's two pool cards are held back for now (SHOW_TEACHER_POOLS, FB-133 — Pay Breakdown has its own switch): shown here, so their headings are checked too.
vi.mock('../../config/releaseFlags.js', async orig => ({ ...(await orig<typeof import('../../config/releaseFlags.js')>()), SHOW_TEACHER_POOLS: true }));
const MONTHS = [{ monthIdx: 9, hit: true, isForecast: false, published: true }, { monthIdx: 10, hit: true, isForecast: false, published: true }, { monthIdx: 11, hit: false, isForecast: true, published: false }];
vi.mock('../../hooks/useTeamPoolSummary.js', () => ({ useTeamPoolSummary: () => ({ year: 2026, monthlyPools: MONTHS, hitsCount: 2, elapsedCount: 2, poolAmount: 100 }) }));
vi.mock('../../hooks/useAnnualBonusSummary.js', () => ({ useAnnualBonusSummary: () => ({ year: 2026, isLoading: false, monthlyPools: MONTHS, hitsCount: 2, elapsedCount: 2 }) }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), fetchTeachers: async () => [] }));
/** Their career page’s answer: none at first; a next role and its steps where a test says so. */
const career = vi.hoisted(() => ({ data: null as unknown }));
vi.mock('../../api/career-missions.js', async orig => ({ ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => career.data }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({ ...(await orig<typeof import('../../api/teacher-appraisals.js')>()), fetchTeacherAppraisals: async () => ({ items: [] }) }));
vi.mock('../../api/sop-observations.js', async orig => ({ ...(await orig<typeof import('../../api/sop-observations.js')>()), fetchMyTraining: async () => ({ asTrainer: [], asTrainee: [] }) }));
// A new joiner still onboarding: Home has no onboarding card for them any more (it's a card on My training, 2026-12-28).
vi.mock('../../api/staffOnboarding.js', async orig => ({ ...(await orig<typeof import('../../api/staffOnboarding.js')>()), fetchMyOnboardingPage: async () => ({
  name: 'Tina', status: 'onboarding', today: DAY, dayOne: '2026-12-07', started: true, stepsKey: 'k1',
  groups: [{ key: 'week1', state: 'open', start: '2026-12-07', due: '2026-12-13', tasks: [{ task: 'Read the handbook', done: false, list: 'own', index: 0, overdue: false }] }],
}) }));
vi.mock('../../api/appraisal-runs.js', async orig => ({
  ...(await orig<typeof import('../../api/appraisal-runs.js')>()),
  fetchMyAppraisalTasks: async () => [{ id: 'a1', teacherId: 't-me', teacherName: 'Tina', formName: 'Monthly appraisal', period: { year: 2026, month: 10 }, status: 'AWAITING_ACKNOWLEDGEMENT', todo: 'ACKNOWLEDGE' }],
}));
vi.mock('../../api/schoolNews.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolNews.js')>()),
  fetchSchoolNews: async () => [{
    id: 'n1', kind: 'ENROLMENT', title: 'New student joining Full Day (4Y)', body: 'Starts Tue 8 Dec. Our first new enrolment in December!', postedAt: `${DAY}T00:00:00Z`,
    category: { id: 'cat-news', name: 'New students', icon: 'faChildren', color: '#84cc16' },
  }],
}));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: async () => ({
    teacherName: 'Tina', workHours: { startMinute: null, endMinute: null, days: [] }, branches: [],
    blocks: [0, 1, 2, 3, 4].map(dayOfWeek => ({ dayOfWeek, startMinute: 540, durationMinutes: 60, kind: 'lesson', title: 'Math', color: '#ef4444', icon: null, className: 'N1', branchName: 'Bukit Indah' })),
  }),
}));
// Home's other asks — the strengths row under the card and whether any earning rule can be requested (the Request points
// tile) — answer too, so nothing reaches a real server.
vi.mock('../../api/strengths.js', async orig => ({ ...(await orig<typeof import('../../api/strengths.js')>()), fetchStrengths: async () => ({ name: 'Tina', coreValuesSetUp: true, top: null, values: [] }) }));
vi.mock('../../api/points.js', async orig => ({ ...(await orig<typeof import('../../api/points.js')>()), fetchEarningRules: async () => [{ id: 'rule-love', active: true, staffCanRequest: true }] }));
const { default: TeacherHomePage } = await import('../../pages/TeacherHomePage.js');

afterEach(() => { vi.useRealTimers(); career.data = null; localStorage.removeItem('user'); });

const showHome = () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${DAY}T01:15:00Z`)); // 9:15 AM in Malaysia
  // Their own Home: the Appraisals to-dos are the signed-in person's, shown on their own Home only.
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-me' }));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/teachers/t-me/home']}>
        <Routes><Route path="/teachers/:id/home" element={<TeacherHomePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
/** A step on their career board toward the next role (p-senior), unfinished unless a test says so. */
const quest = (id: string, title: string, required: boolean, displayOrder = 0, status = 'IN_PROGRESS') =>
  ({ id, title, required, positionId: 'p-senior', displayOrder, description: `About ${title}.`, progress: { isTargeted: false, status } });
const NEXT = { name: 'Senior Teacher', positionId: 'p-senior' };

describe('Staff Home — its headings', () => {
  it('titles every section with a real heading, under the page’s own, in the order they’re shown', async () => {
    career.data = { nextPosition: NEXT, missions: [quest('q1', 'Lead a parent workshop', true)] };
    showHome();
    for (const name of ['Appraisals', 'Current focus']) await screen.findByText(name, {}, { timeout: 5000 });
    await screen.findByRole('region', { name: 'School news' });
    expect(screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)).toEqual(['Home']);
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual([
      'Appraisals', 'Around school', 'Pay & growth', 'Current focus', 'Profit sharing pool', 'Annual bonus pool',
    ]);
    // School news is a slim banner named by its section, with no heading of its own; Next class and Upcoming events left
    // Home (ADR 0075: the 2 nearest events are pinned on the Notices board).
    expect(screen.queryByRole('heading', { name: /Next up|Next class|School news|Upcoming events|Coming up/ })).toBeNull();
  }, 15_000); // the whole Home page renders

  it('shows the next role’s first unfinished required step under a plain “Current focus” heading, opening its details in a pop-up on Home', async () => {
    career.data = { nextPosition: NEXT, missions: [quest('q2', 'Observe a colleague', false, 1), quest('q1', 'Lead a parent workshop', true, 2), quest('q0', 'Done already', true, 0, 'COMPLETED')] };
    showHome();
    const focus = await screen.findByRole('heading', { level: 2, name: 'Current focus' }, { timeout: 5000 }); // after the career answer
    expect(focus.textContent).toBe('Current focus'); // the heading itself stays just its name
    expect(screen.queryByText(/Senior Teacher/)).toBeNull();
    const row = screen.getByRole('button', { name: 'Lead a parent workshop, required. Open mission details' });
    // Nothing beside it — no next-role note: the bare heading (no link, so no 44 px row), then its card.
    expect(focus.nextElementSibling).toBe(row);
    expect(screen.queryByText('Observe a colleague')).toBeNull();
    expect(screen.queryByText('Done already')).toBeNull();
    // The step's own details, over Home — Home stays (the user, 2026-12-31).
    fireEvent.click(row);
    const popup = await screen.findByRole('dialog');
    expect(within(popup).getByText('About Lead a parent workshop.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Current focus' })).toBeTruthy();
  }, 15_000); // the whole Home page renders

  it('leaves Current focus out at the top role, and once every step toward the next role is done', async () => {
    career.data = { nextPosition: null, missions: [quest('q1', 'Lead a parent workshop', true)] };
    showHome();
    await screen.findByRole('heading', { level: 2, name: 'Pay & growth' }, { timeout: 5000 });
    expect(screen.queryByRole('heading', { name: 'Current focus' })).toBeNull();
    cleanup();
    career.data = { nextPosition: NEXT, missions: [quest('q1', 'Lead a parent workshop', true, 0, 'COMPLETED')] };
    showHome();
    await screen.findByRole('heading', { level: 2, name: 'Pay & growth' }, { timeout: 5000 });
    expect(screen.queryByRole('heading', { name: 'Current focus' })).toBeNull();
    expect(screen.queryByText('Lead a parent workshop')).toBeNull();
  }, 15_000); // the whole Home page renders
});
