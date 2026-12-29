import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The staff app's My Appraisal (TeacherMyAppraisalPage): the card at the top (user's mock-up, 2026-12-29). Year to date
// is the big figure, with "2026 so far · 11 months" under it; under a hairline, the average of every month they've been
// appraised, all years ("Average · all 15 months · 73.3%"; user, 2026-12-29: "here should show average not last 3") —
// recorded months only. The page runs for real; only the
// server's answer (shaped as GET /api/teachers/:id/appraisals sends it: yearToDate always there) is faked.

type Month = { year: number; month: number; score: number };
const server = vi.hoisted(() => ({ items: [] as Month[], ytd: { year: 2026, average: null as number | null } }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({
  ...(await orig<typeof import('../../api/teacher-appraisals.js')>()),
  fetchTeacherAppraisals: async () => ({
    items: server.items.map((m, i) => ({ id: `ta-${i}`, teacherId: 't-ann', ...m, notes: null, evaluatedBy: null, engineAppraisalId: null, createdAt: '', updatedAt: '' })),
    yearToDate: server.ytd,
    quarters: [],
  }),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../pages/teacherHome/MyAppraisalTasksCard.js', () => ({ MyAppraisalTasksCard: () => null }));
vi.mock('../../hooks/useOthersStaffApp.js', () => ({ useOthersStaffApp: () => false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
// The history loads older months as the bottom comes into view; jsdom has no IntersectionObserver.
vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
const { default: TeacherMyAppraisalPage } = await import('../../pages/TeacherMyAppraisalPage.js');

/** The card as read, once the answer is in. */
async function card() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/teachers/t-ann/appraisal']}>
        <Routes><Route path="/teachers/:id/appraisal" element={<TeacherMyAppraisalPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText(/History/);
  await new Promise(r => setTimeout(r, 0));
  const section = screen.getByRole('region', { name: 'Year to date' });
  return section.textContent!.replace(/\s+/g, ' ').trim();
}

beforeEach(() => { server.items = []; server.ytd = { year: 2026, average: null }; });

describe('My Appraisal — the year-to-date card', () => {
  it('shows year to date big — “75%”, “2026 so far · 11 months” — and the average of every appraised month to one decimal, “Average · all 11 months · 75.4%”', async () => {
    // Jan–Aug 2026 at 75, then Sep 74, Oct 75.2, Nov 80.
    server.items = [...Array.from({ length: 8 }, (_, m) => ({ year: 2026, month: m, score: 75 })),
      { year: 2026, month: 8, score: 74 }, { year: 2026, month: 9, score: 75.2 }, { year: 2026, month: 10, score: 80 }];
    server.ytd = { year: 2026, average: 75.4 };
    expect(await card()).toBe('Year to date75%2026 so far · 11 monthsAverage · all 11 months75.4%');
  });

  it('counts every recorded month in the average — earlier years and months before the latest three too — and a gap isn’t a 0', async () => {
    // Oct and Nov 2025, then Jan and Mar 2026 (no Feb). The latest three alone would be 80.0; all four are 75.0.
    server.items = [{ year: 2025, month: 9, score: 60 }, { year: 2025, month: 10, score: 70 }, { year: 2026, month: 0, score: 80 }, { year: 2026, month: 2, score: 90 }];
    server.ytd = { year: 2026, average: 85 };
    expect(await card()).toBe('Year to date85%2026 so far · 2 monthsAverage · all 4 months75.0%');
  });

  it('says “Average · 1 month” with only one appraised month', async () => {
    server.items = [{ year: 2026, month: 10, score: 82 }];
    server.ytd = { year: 2026, average: 82 };
    expect(await card()).toBe('Year to date82%2026 so far · 1 monthAverage · 1 month82.0%');
  });

  it('says “No appraisals in 2026 yet”, with a dash, when the only appraisals are last year’s — and still shows their average under it', async () => {
    server.items = [{ year: 2025, month: 9, score: 70 }, { year: 2025, month: 10, score: 75 }, { year: 2025, month: 11, score: 80 }];
    server.ytd = { year: 2026, average: null };
    expect(await card()).toBe('Year to date—No appraisals in 2026 yet' + 'Average · all 3 months75.0%');
  });

  it('says “No appraisals yet”, with a dash and no average row, before the first appraisal', async () => {
    expect(await card()).toBe('Year to date—No appraisals yet');
  });
});
