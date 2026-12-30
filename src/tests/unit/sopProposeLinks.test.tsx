import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Suggest a Guide (SopProposePage), step 1 — the training video link, on the manager view and in the staff app's phone
// form (GuideBasicsStep): only an https link is kept, anything else is said under the field as it's typed in the
// server's words ("Use a link that starts with https://", validators/webLink.ts) and Next waits until it's fixed or
// cleared. Then what is sent: only the categories the picker shows — a guide's category closed to this person is left
// out, and the server adds it back itself (BR-GUIDE-15, ADR 0076).

const fake = vi.hoisted(() => ({ isMobile: false, sent: [] as Record<string, unknown>[], toasts: [] as string[] }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.isMobile, isTablet: false, width: fake.isMobile ? 390 : 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string) => { fake.toasts.push(m); } }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasView: () => false, hasModule: () => true, loading: false }) }));
vi.mock('../../api/sop-templates.js', async orig => ({ ...(await orig<object>()), fetchTemplates: async () => [] }));
vi.mock('../../api/sop-steps.js', async orig => ({ ...(await orig<object>()), fetchSteps: async () => [] }));
vi.mock('../../api/sop-sections.js', async orig => ({ ...(await orig<object>()), fetchSections: async () => [] }));
vi.mock('../../api/sop-categories.js', async orig => ({
  ...(await orig<object>()),
  // Only "Safety" is open to this person; the guide idea also carries "Office only", which is closed to them.
  fetchCategories: async () => [{ id: 'cat-safety', name: 'Safety', color: '#dc2626', positionIds: null }],
}));
vi.mock('../../api/sop-revisions.js', async orig => ({
  ...(await orig<object>()),
  fetchRevision: async (id: string) => ({
    id, sopTemplateId: null, status: 'PENDING', title: 'Fire drill', goal: 'Everyone out safely in 3 minutes', videoUrl: null,
    icon: 'faClipboardCheck', categoryIdsJson: ['cat-safety', 'cat-office'],
    stepsJson: [{ section: 'Main', title: 'Walk to the assembly point', detail: null, linkedTemplateId: null, imageId: null }],
    proposedByUserId: 'u-other', proposedByName: 'Omar', improvementReasonsJson: null, reviewNote: null, stepCommentsJson: null,
    createdAt: '2026-12-28T02:00:00.000Z', updatedAt: '2026-12-28T02:00:00.000Z',
  }),
  createRevision: async (body: Record<string, unknown>) => { fake.sent.push(body); return { id: 'rev-new' }; },
}));

const { default: SopProposePage } = await import('../../pages/operations/SopProposePage.js');

const LINK_PROBLEM = 'Use a link that starts with https://';
const show = (at: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/operations/sops/propose" element={<SopProposePage />} />
        <Route path="*" element={<div>Left the form</div>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const nextButton = () => screen.getByRole('button', { name: /^Next/ }) as HTMLButtonElement;

// jsdom draws no layout, so it has no scrollIntoView (the page scrolls to the top on each step).
Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  fake.isMobile = false; fake.sent = []; fake.toasts = [];
  localStorage.setItem('user', JSON.stringify({ id: 'u-mei', email: 'mei@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-mei' }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Suggest a Guide — the training video link', () => {
  it('says “Use a link that starts with https://” under the video for an http link, keeps Next off, and turns it on once the link is https or cleared', async () => {
    show('/operations/sops/propose');
    fireEvent.change(await screen.findByPlaceholderText('e.g. Picking'), { target: { value: 'Fire drill' } });
    fireEvent.change(screen.getByPlaceholderText(/Every picked item/), { target: { value: 'Everyone out safely' } });
    expect(nextButton().disabled).toBe(false);
    const video = screen.getByPlaceholderText('https://youtube.com/watch?v=…');
    fireEvent.change(video, { target: { value: 'http://youtu.be/drill' } });
    expect(screen.getByRole('alert').textContent).toBe(LINK_PROBLEM);
    expect(video.getAttribute('aria-invalid')).toBe('true');
    expect(video.getAttribute('aria-describedby')).toBe('sop-video-error');
    expect((video as HTMLInputElement).value).toBe('http://youtu.be/drill'); // kept as typed
    expect(nextButton().disabled).toBe(true);
    fireEvent.change(video, { target: { value: 'https://youtu.be/drill' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(nextButton().disabled).toBe(false);
    fireEvent.change(video, { target: { value: '' } });
    expect(nextButton().disabled).toBe(false);
  }, 30_000);

  it('in the staff app on a phone, says the same under Training video and stays on step 1 when Next is pressed with an http link', async () => {
    fake.isMobile = true;
    show('/operations/sops/propose?app=teacher');
    fireEvent.change(await screen.findByLabelText('Guide name'), { target: { value: 'Fire drill' } });
    fireEvent.change(screen.getByLabelText(/What's it for\?/), { target: { value: 'Everyone out safely' } });
    const video = screen.getByLabelText(/Training video/);
    fireEvent.change(video, { target: { value: 'http://youtu.be/drill' } });
    expect(screen.getByRole('alert').textContent).toBe(LINK_PROBLEM);
    expect(video.getAttribute('aria-describedby')).toBe('guide-video-error');
    fireEvent.click(screen.getByRole('button', { name: /Next: add steps/ }));
    expect(screen.getByLabelText(/Training video/)).toBe(video); // still on step 1
    fireEvent.change(video, { target: { value: 'https://youtu.be/drill' } });
    expect(screen.queryByRole('alert')).toBeNull();
  }, 30_000);

  it('says “Use a link that starts with https://” and keeps Next off for a link of 501 characters or a broken one like “https:/x” — 500 characters is fine', async () => {
    show('/operations/sops/propose');
    fireEvent.change(await screen.findByPlaceholderText('e.g. Picking'), { target: { value: 'Fire drill' } });
    fireEvent.change(screen.getByPlaceholderText(/Every picked item/), { target: { value: 'Everyone out safely' } });
    const video = screen.getByPlaceholderText('https://youtube.com/watch?v=…');
    const link = (length: number) => 'https://youtu.be/' + 'a'.repeat(length - 'https://youtu.be/'.length);
    for (const typed of [link(501), 'https:/x']) {
      fireEvent.change(video, { target: { value: typed } });
      expect(screen.getByRole('alert').textContent, typed.slice(0, 20)).toBe(LINK_PROBLEM);
      expect(nextButton().disabled).toBe(true);
    }
    fireEvent.change(video, { target: { value: link(500) } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(nextButton().disabled).toBe(false);
  }, 30_000);
});

describe('Suggest a Guide — the categories sent', () => {
  it('sends only the categories the picker shows — a guide idea’s category closed to this person is left out for the server to keep', async () => {
    show('/operations/sops/propose?fromRevision=rev-1');
    await waitFor(() => expect((screen.getByPlaceholderText('e.g. Picking') as HTMLInputElement).value).toBe('Fire drill'));
    await waitFor(() => expect(nextButton().disabled).toBe(false));
    fireEvent.click(nextButton());
    const submit = await screen.findByRole('button', { name: /Submit for approval/ });
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(submit);
    await waitFor(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0]).toMatchObject({ title: 'Fire drill', categoryIds: ['cat-safety'], sopTemplateId: null });
  }, 30_000);
});
