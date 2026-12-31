import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { careerOf, mission } from '../fixtures/myCareer.js';

// My career → Skill badges (/teachers/:id/my-career/skill-badges; staff-desktop AUDIT, 2026-12-31): the staff title,
// "X of N earned" over every badge (designer’s final review, 2026-12-31: the same word as a tile’s "Earned") — a badge is earned once all its missions are done — and each badge opens the
// Mission board on its own category. The page runs for real; only the server's answers are faked.

const server = vi.hoisted(() => ({
  career: null as unknown,
  categories: [
    { code: 'TEACHING', name: 'Teaching', achievementName: 'Lesson Maker', description: null, icon: 'faStar', color: '#7c3aed', sortOrder: 1, createdAt: '', updatedAt: '' },
    { code: 'SAFETY', name: 'Safety', achievementName: 'Safe Hands', description: null, icon: 'faRoad', color: '#0ea5e9', sortOrder: 2, createdAt: '', updatedAt: '' },
    { code: 'CARE', name: 'Care', achievementName: 'Kind Heart', description: null, icon: 'faStar', color: '#16a34a', sortOrder: 3, createdAt: '', updatedAt: '' },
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
const { default: TeacherSkillBadgesPage } = await import('../../pages/TeacherSkillBadgesPage.js');

const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1/my-career/skill-badges']}>
      <Routes><Route path="/teachers/:id/my-career/skill-badges" element={<TeacherSkillBadgesPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

afterEach(cleanup);

describe('Skill badges', () => {
  it('says “1 of 3 earned” — only a badge whose missions are all done counts, not one part-way — and each badge opens its missions on the Mission board', async () => {
    server.career = careerOf({
      missions: [
        mission('t1', { done: true }), mission('t2', { done: true }),
        mission('s1', { done: true, category: 'SAFETY' }), mission('s2', { category: 'SAFETY' }),
        mission('c1', { category: 'CARE' }),
      ],
    });
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Skill badges' })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('1 of 3 earned')).toBeTruthy());
    expect(screen.getByRole('link', { name: 'Lesson Maker, earned' }).getAttribute('href')).toBe('/teachers/t-1/career/missions?category=TEACHING');
    expect(screen.getByRole('link', { name: 'Safe Hands, 1 of 2' }).getAttribute('href')).toBe('/teachers/t-1/career/missions?category=SAFETY');
    expect(screen.getByRole('link', { name: 'Kind Heart, 0 of 1' })).toBeTruthy();
  });

  it('says “No missions set for you yet.” when there are no missions, with no count', async () => {
    server.career = careerOf({ missions: [] });
    open();
    expect(await screen.findByText('No missions set for you yet.')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\d+ of \d+ earned/);
  });
});
