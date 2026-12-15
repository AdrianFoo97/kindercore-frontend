import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff Home's order of cards (user, 2026-12-15): identity, the two groups of shortcuts (Around school, then Pay & growth),
// Next up straight under them so both are on a phone's first screen, the to-dos (appraisals, then onboarding), School
// news, Coming up, then Current focus. (school-events.md BR-EV-26 still says Coming up sits before Next up — older.)
// The real Home page runs; each card on it is a stand-in naming itself (the cards have their own tests), and the server
// calls Home makes for itself answer with nothing.

const card = (name: string) => () => <div data-card={name}>{name}</div>;
vi.mock('../../pages/teacherHome/IdentityHero.js', () => ({ default: card('Identity') }));
vi.mock('../../pages/teacherHome/QuickActions.js', () => ({ QuickActions: ({ group }: { group: string }) => <div data-card={`Quick actions: ${group}`}>{group}</div> }));
vi.mock('../../pages/teacherHome/MyOnboardingCard.js', () => ({ MyOnboardingCard: card('My onboarding') }));
vi.mock('../../pages/teacherHome/MyAppraisalTasksCard.js', () => ({ MyAppraisalTasksCard: card('My appraisals') }));
vi.mock('../../pages/teacherHome/SchoolNewsCard.js', () => ({ SchoolNewsCard: card('School news') }));
vi.mock('../../pages/teacherHome/ComingUpCard.js', () => ({ ComingUpCard: ({ teacherId }: { teacherId: string }) => <div data-card="Coming up">Coming up for {teacherId}</div> }));
vi.mock('../../pages/teacherHome/NextUpCard.js', () => ({ NextUpCard: card('Next up') }));
vi.mock('../../pages/teacherHome/CurrentFocus.js', () => ({ default: card('Current focus') }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), fetchTeachers: async () => [] }));
vi.mock('../../api/career-missions.js', async orig => ({ ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => null }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({ ...(await orig<typeof import('../../api/teacher-appraisals.js')>()), fetchTeacherAppraisals: async () => ({ items: [] }) }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../hooks/useTeamPoolSummary.js', () => ({ useTeamPoolSummary: () => ({ monthlyPools: [], hitsCount: 0, elapsedCount: 0, poolAmount: 0 }) }));
vi.mock('../../hooks/useAnnualBonusSummary.js', () => ({ useAnnualBonusSummary: () => ({ isLoading: true, monthlyPools: [], hitsCount: 0, elapsedCount: 0 }) }));
vi.mock('../../pages/teacherHome/useHighPerformer.js', () => ({ useIsHighPerformer: () => () => false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
const { default: TeacherHomePage } = await import('../../pages/TeacherHomePage.js');

describe('Staff Home — the order of its cards', () => {
  it('shows the shortcuts, Next up, the to-dos, School news, Coming up for this staff member, then Current focus (user, 2026-12-15)', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teachers/t-me/home']}>
          <Routes><Route path="/teachers/:id/home" element={<TeacherHomePage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Coming up for t-me')).toBeTruthy();
    const order = [...document.querySelectorAll('[data-card]')].map(c => c.getAttribute('data-card'));
    expect(order).toEqual([
      'Identity', 'Quick actions: operations', 'Quick actions: hr', 'Next up', 'My appraisals', 'My onboarding', 'School news', 'Coming up', 'Current focus',
    ]);
  });
});
