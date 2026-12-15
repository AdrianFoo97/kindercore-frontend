import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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
// The two pool cards are held back for now (config/releaseFlags.ts): shown here, so their headings are checked too.
vi.mock('../../config/releaseFlags.js', async orig => ({ ...(await orig<typeof import('../../config/releaseFlags.js')>()), SHOW_TEACHER_POOLS: true }));
const MONTHS = [{ month: 9, hit: true, isForecast: false }, { month: 10, hit: true, isForecast: false }, { month: 11, hit: false, isForecast: true }];
vi.mock('../../hooks/useTeamPoolSummary.js', () => ({ useTeamPoolSummary: () => ({ monthlyPools: MONTHS, hitsCount: 2, elapsedCount: 2, poolAmount: 100 }) }));
vi.mock('../../hooks/useAnnualBonusSummary.js', () => ({ useAnnualBonusSummary: () => ({ isLoading: false, monthlyPools: MONTHS, hitsCount: 2, elapsedCount: 2 }) }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), fetchTeachers: async () => [] }));
vi.mock('../../api/career-missions.js', async orig => ({ ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => null }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({ ...(await orig<typeof import('../../api/teacher-appraisals.js')>()), fetchTeacherAppraisals: async () => ({ items: [] }) }));
vi.mock('../../api/sop-observations.js', async orig => ({ ...(await orig<typeof import('../../api/sop-observations.js')>()), fetchMyTraining: async () => ({ asTrainer: [], asTrainee: [] }) }));
vi.mock('../../api/staffOnboarding.js', async orig => ({ ...(await orig<typeof import('../../api/staffOnboarding.js')>()), fetchMyOnboarding: async () => ({ tasks: [{ task: 'Read the handbook', done: false }] }) }));
vi.mock('../../api/appraisal-runs.js', async orig => ({
  ...(await orig<typeof import('../../api/appraisal-runs.js')>()),
  fetchMyAppraisalTasks: async () => [{ id: 'a1', teacherId: 't-me', teacherName: 'Tina', formName: 'Monthly appraisal', period: { year: 2026, month: 10 }, status: 'AWAITING_ACKNOWLEDGEMENT', todo: 'ACKNOWLEDGE' }],
}));
vi.mock('../../api/schoolNews.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolNews.js')>()),
  fetchSchoolNews: async () => [{
    id: 'n1', kind: 'ENROLMENT', title: 'Great news — a new student is joining Full Day (4Y)!', body: 'Starting Tue 8 Dec 2026. Let’s give them a warm welcome.', postedAt: `${DAY}T00:00:00Z`,
    category: { id: 'cat-news', name: 'New students', icon: 'faChildren', color: '#84cc16' },
  }],
}));
vi.mock('../../api/schoolEvents.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolEvents.js')>()),
  fetchComingUp: async () => ({ items: [{ id: 'e1', title: 'Sports day', firstDay: '2026-12-12', lastDay: '2026-12-12', startMinute: null, changed: false }], eventsCategoryId: null }),
}));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: async () => ({
    teacherName: 'Tina', workHours: { startMinute: null, endMinute: null, days: [] }, branches: [],
    blocks: [0, 1, 2, 3, 4].map(dayOfWeek => ({ dayOfWeek, startMinute: 540, durationMinutes: 60, kind: 'lesson', title: 'Math', color: '#ef4444', icon: null, className: 'N1', branchName: 'Bukit Indah' })),
  }),
}));
const { default: TeacherHomePage } = await import('../../pages/TeacherHomePage.js');

afterEach(() => vi.useRealTimers());

describe('Staff Home — its headings', () => {
  it('titles every section with a real heading, under the page’s own, in the order they’re shown', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${DAY}T01:15:00Z`)); // 9:15 AM in Malaysia
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teachers/t-me/home']}>
          <Routes><Route path="/teachers/:id/home" element={<TeacherHomePage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    for (const name of ['My onboarding', 'Appraisals', 'School news', 'Coming up', 'Next up']) await screen.findByText(name);
    expect(screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)).toEqual(['Home']);
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual([
      'Around school', 'Pay & growth', 'My onboarding', 'Appraisals', 'School news', 'Coming up', 'Next up', 'Current Focus', 'Profit Sharing Pool', 'Annual Bonus Pool',
    ]);
  });
});
