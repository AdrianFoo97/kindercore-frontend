import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MissionWithProgress, TeacherCareerData } from '../../api/career-missions.js';
import type { Position } from '../../types/index.js';

// Staff app → My career: the path from their rank to the next one (user, 2026-12-28: it shows even before any promotion
// missions are set for the next rank — a line and a chevron then, with no bar or percentage; with missions, the bar and
// its percentage as before; at the top of the ladder, no path). The page runs for real; only the server's answers and
// the achievements strip (its own tests) are faked.

const server = vi.hoisted(() => ({ career: null as unknown }));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()),
  fetchTeacherCareer: async () => server.career,
  fetchMissionCategories: async () => [],
}));
vi.mock('../../components/career/AchievementStrip.js', () => ({ AchievementStrip: () => null }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
const { default: TeacherMyCareerPage } = await import('../../pages/TeacherMyCareerPage.js');

const rank = (positionId: string, name: string, sortOrder: number): Position => ({
  positionId, departmentId: 'ACADEMIC', name, titleWeight: 1, basicSalary: 0, payRangeMin: null, payRangeMax: null, maxLevel: 3,
  sortOrder, inCareerProgression: true, badgeUrl: null,
} as Position);
const SENIOR = rank('p-senior', 'Senior EI', 1);
const SUPERVISOR = rank('p-sup', 'Supervisor', 2);
const mission = (id: string, done: boolean): MissionWithProgress => ({
  id, positionId: 'p-sup', title: `Mission ${id}`, category: 'TEACHING', description: null, whyItMatters: null, difficulty: 'BASIC',
  evidenceRequirements: null, required: true, highPriority: false, requiresApproval: false, displayOrder: 0, deletedAt: null,
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', positionName: 'Supervisor',
  progress: done ? {
    id: `pr-${id}`, teacherId: 't-1', missionId: id, status: 'COMPLETED', evidenceCount: 0, evidenceTotal: 0, isTargeted: false, notes: null,
    startedAt: null, submittedAt: null, approvedAt: null, approvedBy: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
  } : null,
});
const careerOf = (over: { next: Position | null; missions: MissionWithProgress[] }): TeacherCareerData => {
  const done = over.missions.filter(m => m.progress?.status === 'COMPLETED').length;
  return {
    teacher: { id: 't-1', name: 'Tina', color: '#7c3aed', positionId: 'p-senior', level: 1 },
    positions: [SENIOR, SUPERVISOR], ladder: [SENIOR, SUPERVISOR], currentPosition: SENIOR, nextPosition: over.next,
    nextPositionRequirements: [], missions: over.missions, missionPct: 0, history: [],
    readiness: {
      missions: { completed: done, total: over.missions.length, inProgress: 0, met: done === over.missions.length && over.missions.length > 0 },
      appraisal: { value: null, required: 0, met: true, mock: false },
      safety: { value: null, required: 0, met: true, mock: false },
      sopCompliance: { passed: true, mock: false },
      supervisorApproval: { approved: false, mock: false },
      blockers: [], overallReady: false, isFinalStage: over.next === null, isCurrentInLadder: true,
    },
  };
};
const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1/my-career']}>
      <Routes><Route path="/teachers/:id/my-career" element={<TeacherMyCareerPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => { localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId: 't-1' })); });

describe('My career — the path to the next rank', () => {
  it('shows the path from their rank to the next even when the next rank has no promotion missions yet — with no bar or percentage', async () => {
    server.career = careerOf({ next: SUPERVISOR, missions: [] });
    open();
    expect(await screen.findByText('Next Rank')).toBeTruthy();
    expect(screen.getByText('Current Rank')).toBeTruthy();
    expect(screen.getAllByText('Supervisor').length).toBeGreaterThan(0);
    expect(screen.queryByText('Promotion Progress')).toBeNull();
    expect(screen.queryByText(/^\d+%$/)).toBeNull();
  });

  it('shows the promotion bar and how far along it is when the next rank has missions', async () => {
    server.career = careerOf({ next: SUPERVISOR, missions: [mission('m1', true), mission('m2', false)] });
    open();
    expect(await screen.findByText('Promotion Progress')).toBeTruthy();
    expect(screen.getByText('Next Rank')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
  });

  it('shows no path at the top of the ladder', async () => {
    server.career = careerOf({ next: null, missions: [] });
    open();
    expect(await screen.findAllByText('Senior EI')).toBeTruthy();
    expect(screen.queryByText('Next Rank')).toBeNull();
    expect(screen.queryByText('Current Rank')).toBeNull();
    expect(screen.queryByText('Promotion Progress')).toBeNull();
  });
});
