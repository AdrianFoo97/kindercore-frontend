import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ADMIN_USER, TINA_USER, careerOf, mission, missions } from '../fixtures/myCareer.js';

// Staff app → My career, redesigned (user, 2026-12-31): the featured quest — the first mission they focus on — is a button
// that says how far it is ("1 of 2 steps") and opens the quest in a pop-up; each skill medal says "Earned" or how many of
// its missions are done ("1 of 3"); and the page remembers, on this device, how many missions were done when they last
// looked (kc-career-seen-{teacherId}), so a newly done one can be celebrated — on their own career only, never in an
// admin's View Staff App window (read-only, ADR 0067). The page and the medals run for real; only the server's answers
// and which missions they focus on are faked.

const server = vi.hoisted(() => ({
  career: null as unknown,
  focus: [] as string[],
  categories: [
    { code: 'TEACHING', name: 'Teaching', achievementName: 'Lesson Maker', description: null, icon: 'faStar', color: '#7c3aed', sortOrder: 1, createdAt: '', updatedAt: '' },
    { code: 'SAFETY', name: 'Safety', achievementName: 'Safe Hands', description: null, icon: 'faRoad', color: '#0ea5e9', sortOrder: 2, createdAt: '', updatedAt: '' },
  ],
}));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()),
  fetchTeacherCareer: async () => server.career,
  fetchMissionCategories: async () => server.categories,
}));
vi.mock('../../api/mission-categories.js', async orig => ({
  ...(await orig<typeof import('../../api/mission-categories.js')>()),
  fetchMissionCategories: async () => server.categories,
}));
vi.mock('../../hooks/useMissionTargets.js', () => ({
  useMissionTargets: () => ({ isTargeted: (id: string) => server.focus.includes(id), toggle: () => {}, canPinMore: true }),
}));
const { default: TeacherMyCareerPage } = await import('../../pages/TeacherMyCareerPage.js');

const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1/my-career']}>
      <Routes><Route path="/teachers/:id/my-career" element={<TeacherMyCareerPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const SEEN = 'kc-career-seen-t-1';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('user', JSON.stringify(TINA_USER));
  server.focus = [];
  server.career = careerOf({ missions: missions(7, 2) });
});
afterEach(() => { cleanup(); window.name = ''; });

describe('My career — the featured quest', () => {
  it('shows the first mission they focus on as a button reading “1 of 2 steps”, which opens the quest', async () => {
    server.career = careerOf({ missions: [mission('m1', { steps: [1, 2] }), mission('m2', { done: true })] });
    server.focus = ['m1'];
    open();
    const quest = await screen.findByRole('button', { name: /Mission m1/ });
    expect(`${quest.getAttribute('aria-label') ?? ''} ${quest.textContent}`).toContain('1 of 2 steps');
    fireEvent.click(quest);
    expect(await screen.findByRole('dialog', { name: 'Mission m1' })).toBeTruthy();
  });
});

describe('My career — the skill medals', () => {
  it('says “Earned” under a medal whose missions are all done, and “1 of 3” under one a third of the way', async () => {
    server.career = careerOf({
      missions: [
        mission('t1', { done: true }), mission('t2', { done: true }),
        mission('s1', { done: true, category: 'SAFETY' }), mission('s2', { category: 'SAFETY' }), mission('s3', { category: 'SAFETY' }),
      ],
    });
    open();
    const earned = await screen.findByRole('button', { name: /Lesson Maker/ });
    await waitFor(() => expect(within(earned).getByText('Earned')).toBeTruthy());
    const partway = screen.getByRole('button', { name: /Safe Hands/ });
    expect(within(partway).getByText('1 of 3')).toBeTruthy();
  });
});

describe('My career — remembering how many missions were done', () => {
  it('remembers on this device how many missions were done when they looked at their own career', async () => {
    open();
    await screen.findAllByText('Assistant EI');
    await waitFor(() => expect(localStorage.getItem(SEEN)).toBe('2'));
  });

  it('remembers nothing in an admin’s View Staff App window — looking changes nothing there', async () => {
    window.name = 'kc-staff-app-t-1';
    localStorage.setItem('user', JSON.stringify(ADMIN_USER));
    open();
    await screen.findAllByText('Assistant EI');
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    expect(localStorage.getItem(SEEN)).toBeNull();
  });
});
