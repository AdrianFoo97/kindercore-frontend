import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SopTemplateRevision } from '../../api/sop-revisions.js';
import { fmtDate } from '../../pages/operations/mySuggestions.js';

// One guide idea, opened from the staff app (?app=teacher; staff-desktop AUDIT page 10, 2026-12-31): the staff look at
// every width — the title, a status pill with one line of facts beside it (who sent it back or decided, and when),
// headed white cards with no capital-letter labels or "Improvement · sent …" eyebrow, and "Open the guide" as a row
// that stays in the staff app. Without ?app=teacher the admin page is as before. The page runs for real; only the
// server's answers and the screen width are faked.

const fake = vi.hoisted(() => ({ revision: null as unknown, mobile: false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
vi.mock('../../api/sop-revisions.js', async orig => ({
  ...(await orig<typeof import('../../api/sop-revisions.js')>()), fetchRevision: async () => fake.revision,
}));
vi.mock('../../api/sop-steps.js', async orig => ({ ...(await orig<typeof import('../../api/sop-steps.js')>()), fetchSteps: async () => [] }));
const { default: MySuggestionPage } = await import('../../pages/operations/MySuggestionPage.js');

const idea = (over: Partial<SopTemplateRevision>): SopTemplateRevision => ({
  id: 'r1', sopTemplateId: 'g1', title: 'Hand washing before lunch', goal: null, videoUrl: null, icon: null, stepsJson: [],
  improvementReasonsJson: null, categoryIdsJson: null, status: 'PENDING', trialStartedAt: null, trialStartedByName: null,
  versionNumber: null, proposedByUserId: 'u-amy', proposedByName: 'Amirah', reviewedByUserId: null, reviewedByName: null,
  reviewedAt: null, reviewNote: null, reviewCommentsJson: null, createdAt: '2026-11-13T02:00:00Z', updatedAt: '2026-11-13T02:00:00Z', ...over,
});

function show(r: SopTemplateRevision, search = '?app=teacher') {
  fake.revision = r;
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[`/operations/sops/my-suggestions/r1${search}`]}>
        <Routes><Route path="/operations/sops/my-suggestions/:id" element={<MySuggestionPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** Every element whose own style turns its words into capitals. */
const capsLabels = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('*')].filter(el => el.style.textTransform === 'uppercase');

afterEach(() => { cleanup(); fake.mobile = false; });

describe('My guide ideas → one idea, in the staff app', () => {
  it('shows the title, then a “Needs changes” pill with “Sent back by Mei · <date>” beside it — no eyebrow line and no capital-letter labels', async () => {
    const { container } = show(idea({ status: 'CHANGES_REQUESTED', reviewedByName: 'Mei', reviewedAt: '2026-12-02T03:00:00Z', reviewNote: 'Add the drying step.' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Hand washing before lunch' })).toBeTruthy();
    const pill = screen.getByText('Needs changes');
    expect(pill.nextElementSibling?.textContent).toBe(`Sent back by Mei · ${fmtDate('2026-12-02T03:00:00Z')}`);
    expect(screen.getByRole('heading', { level: 2, name: 'Feedback from Mei' })).toBeTruthy();
    expect(screen.queryByText(/^Improvement · sent/)).toBeNull();
    expect(capsLabels(container)).toEqual([]);
  });

  it('says “Sent <date>” beside “In review” while it waits for a decision', async () => {
    show(idea({ status: 'PENDING' }));
    const pill = await screen.findByText('In review');
    expect(pill.nextElementSibling?.textContent).toBe(`Sent ${fmtDate('2026-11-13T02:00:00Z')}`);
  });

  it('opens the guide from a row that stays in the staff app — “Open the guide”, and “Now version 3” once approved', async () => {
    show(idea({ status: 'APPROVED', versionNumber: 3, reviewedByName: 'Mei', reviewedAt: '2026-12-02T03:00:00Z' }));
    const row = await screen.findByRole('link', { name: /Open the guide/ });
    expect(row.getAttribute('href')).toBe('/operations/sops/g1?app=teacher');
    expect(row.closest('li')).not.toBeNull();
    expect(within(row).getByText('Now version 3')).toBeTruthy();
    expect(screen.getByText('Approved').nextElementSibling?.textContent).toBe(`By Mei · ${fmtDate('2026-12-02T03:00:00Z')}`);
  });

  it('keeps the admin page without ?app=teacher — its “Improvement · sent …” line and the plain “Open the guide” link to the admin guide', async () => {
    show(idea({ status: 'APPROVED', versionNumber: 3 }), '');
    expect(await screen.findByText(`Improvement · sent ${fmtDate('2026-11-13T02:00:00Z')}`)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Open the guide' });
    expect(link.getAttribute('href')).toBe('/operations/sops/g1');
    expect(link.closest('li')).toBeNull();
  });
});
