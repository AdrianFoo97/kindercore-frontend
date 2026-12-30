import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff Home's order of cards (user's mock-up, 2026-12-24; ADR 0075, 2026-12-30): who they are → a new child joining (a
// slim banner) → to-dos → shortcuts → their next step. So: identity, School news, the to-dos (appraisals; a new joiner's
// onboarding is a card on My training since 2026-12-28, not on Home), the two groups of shortcuts (Around school, then
// Pay & growth), then Current focus. No Next class card and no Coming up card any more: the 2 nearest events are pinned
// on the Notices board instead (BR-NB-97).
// The real Home page runs; each card on it is a stand-in naming itself (the cards have their own tests), and the server
// calls Home makes for itself answer with nothing.

const card = (name: string) => () => <div data-card={name}>{name}</div>;
vi.mock('../../pages/teacherHome/IdentityHero.js', () => ({ default: card('Identity') }));
vi.mock('../../pages/teacherHome/QuickActions.js', () => ({ QuickActions: ({ group }: { group: string }) => <div data-card={`Quick actions: ${group}`}>{group}</div> }));
vi.mock('../../pages/teacherHome/MyAppraisalTasksCard.js', () => ({ MyAppraisalTasksCard: card('My appraisals') }));
vi.mock('../../pages/teacherHome/SchoolNewsCard.js', () => ({ SchoolNewsCard: card('School news') }));
vi.mock('../../pages/teacherHome/CurrentFocus.js', () => ({ default: card('Current focus'), nextStep: () => null }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), fetchTeachers: async () => [] }));
vi.mock('../../api/career-missions.js', async orig => ({ ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => null }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({ ...(await orig<typeof import('../../api/teacher-appraisals.js')>()), fetchTeacherAppraisals: async () => ({ items: [] }) }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../hooks/useTeamPoolSummary.js', () => ({ useTeamPoolSummary: () => ({ monthlyPools: [], hitsCount: 0, elapsedCount: 0, poolAmount: 0 }) }));
vi.mock('../../hooks/useAnnualBonusSummary.js', () => ({ useAnnualBonusSummary: () => ({ isLoading: true, monthlyPools: [], hitsCount: 0, elapsedCount: 0 }) }));
vi.mock('../../pages/teacherHome/useHighPerformer.js', () => ({ useIsHighPerformer: () => () => false }));
vi.mock('../../components/common/MyAvatar.js', async orig => ({ ...(await orig<typeof import('../../components/common/MyAvatar.js')>()), useMyIcon: () => ({ data: undefined }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
const { default: TeacherHomePage } = await import('../../pages/TeacherHomePage.js');

describe('Staff Home — the order of its cards', () => {
  it('shows who they are, the School news banner, the to-dos, the shortcuts, then Current focus — no Next class or Coming up card (ADR 0075)', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teachers/t-me/home']}>
          <Routes><Route path="/teachers/:id/home" element={<TeacherHomePage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Current focus')).toBeTruthy();
    expect(await screen.findByText('Identity')).toBeTruthy(); // the identity card, once its loading placeholder has gone
    const order = [...document.querySelectorAll('[data-card]')].map(c => c.getAttribute('data-card'));
    expect(order).toEqual([
      'Identity', 'School news', 'My appraisals', 'Quick actions: operations', 'Quick actions: hr', 'Current focus',
    ]);
    expect(document.body.textContent).not.toMatch(/Coming up|Next class|Upcoming events/);
  });
});
