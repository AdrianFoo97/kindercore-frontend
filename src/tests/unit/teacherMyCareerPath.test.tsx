import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MissionWithProgress, TeacherCareerData } from '../../api/career-missions.js';
import type { Position } from '../../types/index.js';

// Staff app → My career: the path from their rank to the next one (user, 2026-12-28: it shows even before any promotion
// missions are set for the next rank — a line and a chevron then, with no bar and no count; with missions, a step per
// mission and “{n} of {total} promotion missions done”; at the top of the ladder, no path). Since Pay & growth v5 the two
// ranks are badges with their names under them — no “Current Rank” / “Next Rank” / “Promotion Progress” eyebrows, no %. The page runs for real; only the server's answers and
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
  /** The bar of steps, named by its count (none when the next rank has no promotion missions). */
  const bar = () => screen.queryByRole('img', { name: /promotion missions done$/ });
  const OLD_WORDS = /Current Rank|Next Rank|Promotion Progress|\d+%/;

  it('shows the path from their rank to the next even when the next rank has no promotion missions yet — with no bar and no count', async () => {
    server.career = careerOf({ next: SUPERVISOR, missions: [] });
    const { container } = open();
    expect(await screen.findByText('Supervisor')).toBeTruthy();
    expect(screen.getAllByText('Senior EI').length).toBeGreaterThan(0);
    expect(bar()).toBeNull();
    expect(screen.queryByText(/promotion missions done/)).toBeNull();
    expect(container.textContent).not.toMatch(OLD_WORDS);
  });

  it('shows a step for each promotion mission and says “1 of 2 promotion missions done” — no percentage and no eyebrows', async () => {
    server.career = careerOf({ next: SUPERVISOR, missions: [mission('m1', true), mission('m2', false)] });
    const { container } = open();
    expect(await screen.findByText('1 of 2 promotion missions done')).toBeTruthy();
    expect(bar()?.getAttribute('aria-label')).toBe('1 of 2 promotion missions done');
    expect(bar()!.children).toHaveLength(2);
    expect(container.textContent).not.toMatch(OLD_WORDS);
  });

  it('says “All 2 promotion missions done” once every promotion mission is done', async () => {
    server.career = careerOf({ next: SUPERVISOR, missions: [mission('m1', true), mission('m2', true)] });
    open();
    expect(await screen.findByText('All 2 promotion missions done')).toBeTruthy();
  });

  it('shows no path at the top of the ladder', async () => {
    server.career = careerOf({ next: null, missions: [] });
    const { container } = open();
    expect(await screen.findAllByText('Senior EI')).toBeTruthy();
    expect(screen.queryByText('Supervisor')).toBeNull();
    expect(bar()).toBeNull();
    expect(screen.queryByText(/promotion missions done/)).toBeNull();
    expect(container.textContent).not.toMatch(OLD_WORDS);
  });
});
