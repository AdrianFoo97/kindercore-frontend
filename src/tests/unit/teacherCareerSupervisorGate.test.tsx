import { describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { TeacherCareerData } from '../../api/career-missions.js';
import type { Position } from '../../types/index.js';

// The staff record's Career page (TeacherCareerPage): the promotion checklist's gates. Settings → Grow my pay can turn
// "Needs supervisor approval" off (grow-my-pay.md BR-GMP-9; AC-GMP-6): the server then sends
// readiness.supervisorApproval.required = false and the gate is neither shown nor counted. A server from before sends no
// `required` — the gate shows, as it always did. With the gate off, finishing the missions with the appraisal met reads
// "Ready for promotion approval.", and the staff app's rank sheet (My journey) leaves "Receive supervisor approval" out of
// its unlock conditions. The pages run for real; only the server's answers are faked.

const server = vi.hoisted(() => ({ career: null as unknown, mobile: false }));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()),
  fetchTeacherCareer: async () => server.career,
  fetchMissionCategories: async () => [],
}));
vi.mock('../../components/career/AchievementStrip.js', () => ({ AchievementStrip: () => null }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({
  useIsMobile: () => (server.mobile ? { isMobile: true, isTablet: false, width: 390 } : { isMobile: false, isTablet: false, width: 1280 }),
}));
const { default: TeacherCareerPage } = await import('../../pages/TeacherCareerPage.js');
const { default: TeacherMyJourneyPage } = await import('../../pages/TeacherMyJourneyPage.js');

const rank = (positionId: string, name: string, sortOrder: number): Position => ({
  positionId, departmentId: 'ACADEMIC', name, titleWeight: sortOrder, basicSalary: 0, payRangeMin: null, payRangeMax: null, maxLevel: 3,
  sortOrder, inCareerProgression: true, badgeUrl: null,
} as Position);
const JUNIOR = rank('p-jr', 'Junior EI', 1);
const SENIOR = rank('p-sr', 'Senior EI', 2);
const careerWith = (
  supervisorApproval: TeacherCareerData['readiness']['supervisorApproval'],
  missions: TeacherCareerData['readiness']['missions'] = { completed: 0, total: 0, inProgress: 0, met: false },
  appraisalValue = 72,
): TeacherCareerData => ({
  teacher: { id: 't-ann', name: 'Ann Tan', color: '#7c3aed', positionId: 'p-jr', level: 1 },
  positions: [JUNIOR, SENIOR], ladder: [JUNIOR, SENIOR], currentPosition: JUNIOR, nextPosition: SENIOR,
  nextPositionRequirements: [], missions: [], missionPct: 0, history: [],
  readiness: {
    missions,
    appraisal: { value: appraisalValue, required: 70, met: appraisalValue >= 70, mock: false },
    safety: { value: null, required: 80, met: false, mock: true },
    sopCompliance: { passed: false, mock: true },
    supervisorApproval,
    blockers: [], overallReady: false, isFinalStage: false, isCurrentInLadder: true,
  },
});
const ALL_DONE = { completed: 2, total: 2, inProgress: 0, met: true };
const openJourney = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-ann/journey']}>
      <Routes><Route path="/teachers/:id/journey" element={<TeacherMyJourneyPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-ann/career']}>
      <Routes><Route path="/teachers/:id/career" element={<TeacherCareerPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

describe('Career page — the supervisor gate (AC-GMP-6)', () => {
  it('leaves the supervisor gate out of the checklist and its count when Grow my pay turned it off', async () => {
    server.career = careerWith({ approved: false, mock: true, required: false });
    open();
    expect(await screen.findByText('Average appraisal > 70%')).toBeInTheDocument();
    expect(screen.queryByText('Supervisor approval')).toBeNull();
    expect(screen.getByText(/of 2 met/)).toBeInTheDocument();
  });

  it('shows the supervisor gate, Pending, when it’s on', async () => {
    server.career = careerWith({ approved: false, mock: true, required: true });
    open();
    expect(await screen.findByText('Average appraisal > 70%')).toBeInTheDocument();
    expect(screen.getAllByText('Supervisor approval').length).toBeGreaterThan(0);
    expect(screen.getByText(/of 3 met/)).toBeInTheDocument();
  });

  it('shows the supervisor gate when an older server sends no “required”', async () => {
    server.career = careerWith({ approved: false, mock: true });
    open();
    expect(await screen.findByText('Average appraisal > 70%')).toBeInTheDocument();
    expect(screen.getAllByText('Supervisor approval').length).toBeGreaterThan(0);
    expect(screen.getByText(/of 3 met/)).toBeInTheDocument();
  });
});

describe('Career page — the “all missions done” banner and the gate (AC-GMP-6)', () => {
  it('says “Ready for promotion approval.” once the missions are done and the appraisal is met, when the supervisor gate is off', async () => {
    server.career = careerWith({ approved: false, mock: true, required: false }, ALL_DONE);
    open();
    expect(await screen.findByText('Ready for promotion approval.')).toBeInTheDocument();
    expect(screen.getByText('Ready for Approval')).toBeInTheDocument();
    expect(screen.queryByText(/Waiting for supervisor approval/)).toBeNull();
  });

  it('still asks for the appraisal first when the gate is off but the appraisal isn’t met yet', async () => {
    server.career = careerWith({ approved: false, mock: true, required: false }, ALL_DONE, 65);
    open();
    expect(await screen.findByText('All required missions completed. Next: pass average appraisal above 70%.')).toBeInTheDocument();
    expect(screen.queryByText('Ready for Approval')).toBeNull();
  });

  it('waits for the supervisor’s approval when the gate is on, or when an older server sends no “required”', async () => {
    for (const supervisorApproval of [{ approved: false, mock: true, required: true }, { approved: false, mock: true }]) {
      server.career = careerWith(supervisorApproval, ALL_DONE);
      const view = open();
      expect(await screen.findByText('Promotion requirements completed. Waiting for supervisor approval.')).toBeInTheDocument();
      expect(screen.queryByText('Ready for promotion approval.')).toBeNull();
      view.unmount();
    }
  });
});

describe('My journey (staff app) — the next rank’s unlock conditions and the gate (AC-GMP-6)', () => {
  const openNextRank = async () => {
    openJourney();
    fireEvent.click(await screen.findByRole('button', { name: 'View Senior EI details' }));
    const heading = await screen.findByText('Unlock Conditions');
    return within(heading.parentElement!.parentElement!);
  };

  it('leaves “Receive supervisor approval” out of the next rank’s conditions and their count when the gate is off', async () => {
    server.mobile = true;
    server.career = careerWith({ approved: false, mock: true, required: false }, ALL_DONE);
    try {
      const sheet = await openNextRank();
      expect(sheet.getByText('2 / 2 met')).toBeInTheDocument();
      expect(sheet.queryByText('Receive supervisor approval')).toBeNull();
    } finally { server.mobile = false; }
  });

  it('lists “Receive supervisor approval”, not yet met, when the gate is on or an older server sends no “required”', async () => {
    server.mobile = true;
    try {
      for (const supervisorApproval of [{ approved: false, mock: true, required: true }, { approved: false, mock: true }]) {
        server.career = careerWith(supervisorApproval, ALL_DONE);
        const sheet = await openNextRank();
        expect(sheet.getByText('2 / 3 met')).toBeInTheDocument();
        expect(sheet.getByText('Receive supervisor approval')).toBeInTheDocument();
        cleanup();
      }
    } finally { server.mobile = false; }
  });
});
