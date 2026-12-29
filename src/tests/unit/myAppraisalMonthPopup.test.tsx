import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The staff app's My Appraisal (TeacherMyAppraisalPage): tapping a month recorded by hand (no form behind it) opens its
// score, rating and the appraiser's comment as a centred pop-up on a phone — not a bottom sheet (user, 2026-12-29).
// The page and FormModal run for real; only the server's answers, the phone width and the to-read card are faked.

const now = new Date();
const month = { year: now.getFullYear(), month: now.getMonth() };
vi.mock('../../api/teacher-appraisals.js', async orig => ({
  ...(await orig<typeof import('../../api/teacher-appraisals.js')>()),
  fetchTeacherAppraisals: async () => ({
    items: [{ id: 'ta-1', teacherId: 't-ann', ...month, score: 82, notes: 'Lovely circle time.', evaluatedBy: null, engineAppraisalId: null, createdAt: '', updatedAt: '' }],
    yearToDate: { year: month.year, average: 82 },
    quarters: [],
  }),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
vi.mock('../../pages/teacherHome/MyAppraisalTasksCard.js', () => ({ MyAppraisalTasksCard: () => null }));
vi.mock('../../hooks/useOthersStaffApp.js', () => ({ useOthersStaffApp: () => false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
const { default: TeacherMyAppraisalPage } = await import('../../pages/TeacherMyAppraisalPage.js');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

describe('My Appraisal — a month’s details on a phone', () => {
  it('opens a hand-recorded month as a centred pop-up with its score and the appraiser’s comment, and closes it again', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teachers/t-ann/appraisal']}>
          <Routes><Route path="/teachers/:id/appraisal" element={<TeacherMyAppraisalPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const title = `${MONTHS[month.month]} ${month.year}`;
    fireEvent.click((await screen.findByText(title)).closest('button')!);
    const dialog = screen.getByRole('dialog', { name: title });
    expect(dialog.className).toBe('kc-popup');
    expect(dialog.style.maxWidth).toBe('420px');
    expect(within(dialog).getByText('82%')).toBeInTheDocument();
    expect(within(dialog).getByText('Lovely circle time.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Close|Cancel|Done/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
