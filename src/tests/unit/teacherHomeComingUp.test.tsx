import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff Home's order of cards (user's mock-up, 2026-12-24): who they are → a new child joining (a slim banner, above Next
// class) → what's next today → to-dos → shortcuts → their next step → events. So: identity, School news, Next up, the
// to-dos (appraisals, then onboarding), the two groups of shortcuts (Around school, then Pay & growth), Current focus,
// then Upcoming events. (school-events.md BR-EV-26 still
// says Coming up sits before Next up — older.)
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
vi.mock('../../pages/teacherHome/CurrentFocus.js', () => ({ default: card('Current focus'), nextStep: () => null }));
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
  it('shows who they are, the School news banner above Next up, the to-dos, the shortcuts, Current focus, then Upcoming events for this staff member', async () => {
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
      'Identity', 'School news', 'Next up', 'My appraisals', 'My onboarding', 'Quick actions: operations', 'Quick actions: hr', 'Current focus', 'Coming up',
    ]);
  });
});
