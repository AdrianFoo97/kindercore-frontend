import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Rewards → How to earn points no longer carries "Nominate" or "My nominations" (user, 2026-12-24: "remove the nominate and
// my nomination in 'how to earn points', it should be in the nominate page"). They live on the Nominate page now
// (requestPointsPage.test.tsx). Only the points requests are faked; the page renders for real.

const api = vi.hoisted(() => ({ mineCalls: 0 }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchEarningRules: async () => [
    { id: 'a', icon: 'star', label: 'Helped a colleague', description: null, amount: 10, coreValues: [], active: true, staffCanRequest: true, staffCanRequestSelf: true, createdAt: '', updatedAt: '' },
  ],
  fetchMyPointsRequests: async () => { api.mineCalls += 1; return [{ id: 'q1', status: 'WAITING' }]; },
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
}));
const { default: TeacherEarnPointsPage } = await import('../../pages/TeacherEarnPointsPage.js');

const signIn = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
function open(path = '/teachers/t-1/rewards/earn') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/teachers/:id/rewards/earn" element={<TeacherEarnPointsPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => { api.mineCalls = 0; });

describe('How to earn points — no nominating here any more', () => {
  it('shows only the ways to earn — no Nominate or My nominations row, for the owner, someone else or the preview, even when a rule allows nominations — and asks for nobody’s nominations', async () => {
    for (const [who, teacherId, query] of [['the owner', 't-1', ''], ['someone else', 't-boss', ''], ['the preview', 't-1', '?preview=1']] as const) {
      signIn(teacherId);
      const page = open(`/teachers/t-1/rewards/earn${query}`);
      // The values page, then the rule's own (the rule carries no value, so it's under "Other activities").
      fireEvent.click(await screen.findByRole('button', { name: /Other activities/ }));
      expect(await screen.findByText('Helped a colleague'), who).toBeTruthy();
      expect(screen.queryByRole('link'), who).toBeNull();
      expect(screen.queryByText(/Nominate|My nominations/), who).toBeNull();
      page.unmount();
    }
    expect(api.mineCalls).toBe(0);
  });
});
