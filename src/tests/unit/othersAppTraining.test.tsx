import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { TrainingItem } from '../../api/sop-observations.js';

// My training on someone else's staff app (a manager on Amirah's page, or an admin's View Staff App window; user,
// 2026-12-28): the training she gives, as she sees it — but no "Record training given", which would record it as the
// viewer. The page runs for real; only the server's answers, the toast and the screen width are faked.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-amy', name: 'Amirah', color: '#7c3aed' }],
}));
const toGive: TrainingItem = {
  id: 'o1', teacherId: 't-ben', teacherName: 'Ben', sopTemplateId: 'g1', sopTitle: 'Morning drop-off', trainerId: 't-amy', trainerName: 'Amirah',
  status: 'PENDING_TRAINER', trainerAt: null, assessorAt: null, createdAt: '2026-12-20T02:00:00Z',
};
vi.mock('../../api/sop-observations.js', async orig => ({
  ...(await orig<typeof import('../../api/sop-observations.js')>()),
  fetchMyTraining: async () => ({ asTrainee: [], asTrainer: [toGive] }),
}));
vi.mock('../../api/staffOnboarding.js', async orig => ({
  ...(await orig<typeof import('../../api/staffOnboarding.js')>()),
  fetchMyOnboardingPage: async () => ({ name: 'Amirah', status: 'complete', today: '2026-12-28', dayOne: '2026-01-04', started: true, stepsKey: 'k', groups: [] }),
}));
const { default: TeacherMyTrainingPage } = await import('../../pages/TeacherMyTrainingPage.js');

const signInAs = (teacherId: string | null, role = 'USER') =>
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role, teacherId }));
const openTrainer = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-amy/my-training?tab=trainer']}>
      <Routes><Route path="/teachers/:id/my-training" element={<TeacherMyTrainingPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => { cleanup(); localStorage.clear(); window.name = ''; });

describe('My training — someone else’s, read-only', () => {
  it('offers the trainer “Record training given” on their own My training', async () => {
    signInAs('t-amy');
    openTrainer();
    expect(await screen.findByText('Morning drop-off')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Record training given/ })).toBeTruthy();
  });

  it('shows the training Amirah gives on her page with no “Record training given”, and says only she can record it', async () => {
    signInAs('t-me');
    openTrainer();
    expect(await screen.findByText('Morning drop-off')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Record training given/ })).toBeNull();
    expect(await screen.findByText('Viewing Amirah’s training. Only Amirah can record training given.')).toBeTruthy();
  });

  it('in an admin’s View Staff App window shows the same list with no Record button and no note (the floating pill says it)', async () => {
    signInAs(null, 'ADMIN');
    window.name = 'kc-staff-app-t-amy';
    openTrainer();
    expect(await screen.findByText('Morning drop-off')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Record training given/ })).toBeNull();
    expect(screen.queryByText(/Only Amirah can/)).toBeNull();
  });
});
