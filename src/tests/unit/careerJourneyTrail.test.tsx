import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TINA_USER, careerOf, missions } from '../fixtures/myCareer.js';

// My career → Career journey in the staff app (staff-desktop AUDIT, 2026-12-31): the winding trail of ranks at every
// width — on a computer too — under the staff title "Career journey". HR's career page keeps its framed timeline on a
// computer. A trail's stage carries data-stage-state; the timeline has none. The pages run for real; only the server's
// answer and the screen width are faked.

const fake = vi.hoisted(() => ({ mobile: false, career: null as unknown }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => fake.career,
}));
const { default: TeacherMyJourneyPage } = await import('../../pages/TeacherMyJourneyPage.js');
const { CareerJourneyVertical } = await import('../../pages/TeacherCareerPage.js');

const wrap = (at: string, page: JSX.Element) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[at]}><Routes><Route path="/teachers/:id/*" element={page} /></Routes></MemoryRouter>
  </QueryClientProvider>,
);
const trailStages = (root: HTMLElement) => [...root.querySelectorAll('[data-stage-state]')].map(el => el.getAttribute('data-stage-state'));

afterEach(() => { cleanup(); fake.mobile = false; localStorage.clear(); });

describe('Career journey — the staff trail at every width', () => {
  it('draws the trail on a computer in the staff app, under “Career journey” — Assistant EI where they are, Junior EI next', async () => {
    localStorage.setItem('user', JSON.stringify(TINA_USER));
    fake.career = careerOf({ missions: missions(3, 1) });
    const { container } = wrap('/teachers/t-1/my-career/journey', <TeacherMyJourneyPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Career journey' })).toBeTruthy();
    await waitFor(() => expect(trailStages(container)).toEqual(['current', 'next']));
  });

  it('keeps HR’s framed timeline on a computer — no trail', () => {
    const { container } = wrap('/teachers/t-1/career', (
      <CareerJourneyVertical
        ladder={careerOf({ missions: [] }).ladder} currentPositionId="p-assistant" currentLevel={1} nextPositionId="p-junior"
        nextPositionRequirements={[]} isCurrentInLadder missionsCompleted={0} missionsTotal={0} missionPct={0} teacherId="t-1" />
    ));
    expect(screen.getAllByText('Junior EI').length).toBeGreaterThan(0);
    expect(trailStages(container)).toEqual([]);
  });
});
