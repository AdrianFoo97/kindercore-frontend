import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { TeacherCareerData } from '../../api/career-missions.js';
import type { Position } from '../../types/index.js';

// The staff record's Career page (TeacherCareerPage): the promotion checklist's gates. Settings → Grow my pay can turn
// "Needs supervisor approval" off (grow-my-pay.md BR-GMP-9; AC-GMP-6): the server then sends
// readiness.supervisorApproval.required = false and the gate is neither shown nor counted. A server from before sends no
// `required` — the gate shows, as it always did. The page runs for real; only the server's answers are faked.

const server = vi.hoisted(() => ({ career: null as unknown }));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()),
  fetchTeacherCareer: async () => server.career,
  fetchMissionCategories: async () => [],
}));
vi.mock('../../components/career/AchievementStrip.js', () => ({ AchievementStrip: () => null }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: TeacherCareerPage } = await import('../../pages/TeacherCareerPage.js');

const rank = (positionId: string, name: string, sortOrder: number): Position => ({
  positionId, departmentId: 'ACADEMIC', name, titleWeight: sortOrder, basicSalary: 0, payRangeMin: null, payRangeMax: null, maxLevel: 3,
  sortOrder, inCareerProgression: true, badgeUrl: null,
} as Position);
const JUNIOR = rank('p-jr', 'Junior EI', 1);
const SENIOR = rank('p-sr', 'Senior EI', 2);
const careerWith = (supervisorApproval: TeacherCareerData['readiness']['supervisorApproval']): TeacherCareerData => ({
  teacher: { id: 't-ann', name: 'Ann Tan', color: '#7c3aed', positionId: 'p-jr', level: 1 },
  positions: [JUNIOR, SENIOR], ladder: [JUNIOR, SENIOR], currentPosition: JUNIOR, nextPosition: SENIOR,
  nextPositionRequirements: [], missions: [], missionPct: 0, history: [],
  readiness: {
    missions: { completed: 0, total: 0, inProgress: 0, met: false },
    appraisal: { value: 72, required: 70, met: true, mock: false },
    safety: { value: null, required: 80, met: false, mock: true },
    sopCompliance: { passed: false, mock: true },
    supervisorApproval,
    blockers: [], overallReady: false, isFinalStage: false, isCurrentInLadder: true,
  },
});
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
