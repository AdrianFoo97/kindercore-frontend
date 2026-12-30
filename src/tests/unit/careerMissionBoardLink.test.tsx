import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The career ladder's rank sheet (TeacherCareerPage's PositionDetailSheet, also drawn by the staff app's My career →
// Career path): its "Open Mission Board" link. From the staff app it must stay in the staff app — no ?view=hr, which
// opens the HR / manager version with the admin bar; from the HR view it keeps ?view=hr (user, 2026-12-30).

vi.setConfig({ testTimeout: 20_000 });
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
const { CareerJourneyVertical } = await import('../../pages/TeacherCareerPage.js');

const LADDER = [
  { positionId: 'p-jr', name: 'Junior EI', titleWeight: 1, roleFocus: 'Learning the room', description: 'Runs a class with support.' },
  { positionId: 'p-sr', name: 'Senior EI', titleWeight: 2, roleFocus: 'Leading a class', description: 'Runs a class alone.' },
];
const show = (at: string) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="*" element={
          <CareerJourneyVertical ladder={LADDER} currentPositionId="p-jr" currentLevel={1} nextPositionId="p-sr" nextPositionRequirements={[]}
            isCurrentInLadder missionsCompleted={1} missionsTotal={4} missionPct={25} teacherId="t-mei" />
        } />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
/** The sheet's link for a rank: “Open Mission Board” on the current rank, “View Required Missions” on the next. */
const missionBoardHref = (rank: string, words = /Open Mission Board/) => {
  fireEvent.click(screen.getByRole('button', { name: `View ${rank} details` }));
  return screen.getByRole('link', { name: words }).getAttribute('href');
};

afterEach(cleanup);

describe('The career ladder’s “Open Mission Board” link', () => {
  it('stays in the staff app from My career — the Mission Board without ?view=hr — for the current rank and the next one', () => {
    show('/teachers/t-mei/my-career/journey');
    expect(missionBoardHref('Junior EI')).toBe('/teachers/t-mei/career/missions');
    cleanup();
    show('/teachers/t-mei/my-career/journey');
    expect(missionBoardHref('Senior EI', /View Required Missions/)).toBe('/teachers/t-mei/career/missions');
  });

  it('opens the HR version (?view=hr) from the HR view of someone’s career', () => {
    show('/teachers/t-mei/career');
    expect(missionBoardHref('Junior EI')).toBe('/teachers/t-mei/career/missions?view=hr');
  });
});
