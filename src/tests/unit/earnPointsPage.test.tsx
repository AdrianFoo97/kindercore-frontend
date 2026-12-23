import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Rewards → How to earn points, as staff read it (points-rewards.md BR-PTS-153, 156, 160, 216; AC-PTS-172, 175, 239): each
// earning rule with its core values under the description, the most points first. Only the points requests are faked.
// The card above the rules, for asking points for a colleague, is earnPointsRequests.test.tsx.

const api = vi.hoisted(() => ({ rules: [] as unknown[] }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchEarningRules: async () => api.rules,
  fetchMyPointsRequests: async () => [],
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
}));
const { default: TeacherEarnPointsPage } = await import('../../pages/TeacherEarnPointsPage.js');

const KINDNESS = { id: 'cv-2', name: 'Kindness', icon: 'hand-heart' };
const INTEGRITY = { id: 'cv-1', name: 'Integrity', icon: 'gem' };
const rule = (id: string, label: string, amount: number, over: object = {}) =>
  ({ id, icon: 'star', label, description: null, amount, coreValues: [], active: true, createdAt: '', updatedAt: '', ...over });

async function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/teachers/t-1/rewards/earn']}>
        <Routes><Route path="/teachers/:id/rewards/earn" element={<TeacherEarnPointsPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  // The rules' own list, under the requests card (earnPointsRequests.test.tsx).
  await waitFor(() => expect(screen.getAllByRole('list')).toHaveLength(2));
  return within(screen.getAllByRole('list')[1]).getAllByRole('listitem').map(li => li.textContent!.replace(/\s+/g, ' ').trim());
}
beforeEach(() => {
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId: 't-1' }));
});

describe('Rewards → How to earn points', () => {
  it('names each rule’s core values under its description, in the order the school lists them, and says nothing for a rule with none — or from an older server (AC-PTS-172, 175)', async () => {
    api.rules = [
      rule('a', 'Helped a colleague', 30, { description: 'Any branch', coreValues: [KINDNESS, INTEGRITY] }), rule('b', 'On time', 20, { description: 'Every day' }),
      rule('c', 'Open day', 10, { coreValues: undefined }),
    ];
    expect(await open()).toEqual(['Helped a colleague+30 ptsAny branchCore values: Kindness, Integrity', 'On time+20 ptsEvery day', 'Open day+10 pts']);
    expect(document.body.textContent).not.toMatch(/no core value/i);
    // Read out with its own words, so the icons aren't the only sign.
    const first = within(screen.getAllByRole('list')[1]).getAllByRole('listitem')[0];
    expect(within(first).getByText('Core values:')).toBeInTheDocument();
    // Each value with its own icon, beside its name, hidden from screen readers (BR-PTS-275, 277).
    const icons = [...first.querySelectorAll('svg[aria-hidden="true"]')].map(s => s.getAttribute('data-icon'));
    expect(icons).toEqual(expect.arrayContaining(['hand-holding-heart', 'gem']));
  });

  it('lists the rules with the most points first, then A to Z, and none that is switched off (AC-PTS-239)', async () => {
    api.rules = [rule('a', 'Teamwork', 50), rule('b', 'Mission', 1500), rule('c', 'Attendance', 50), rule('d', 'Old activity', 900, { active: false })];
    expect(await open()).toEqual(['Mission+1,500 pts', 'Attendance+50 pts', 'Teamwork+50 pts']);
  });
});
