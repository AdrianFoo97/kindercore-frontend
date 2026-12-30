import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// A guide's old http video link, saved before the https rule (videoLinkProblem, the frontend copy of the server's
// guideVideo.logic): the link a save writes over may stay exactly as it is, so a supervisor's direct edit, a teacher's
// suggested edit, a resend of a sent-back idea and my own draft all go through with it unchanged. Changing it to another
// http link is refused under the field, and a copy ("Duplicate this guide", someone else's idea) is a new guide with no
// stored link, so its http link is refused from the start.

const OLD = 'http://youtu.be/old-drill';
const LINK_PROBLEM = 'Use a link that starts with https://';

const fake = vi.hoisted(() => ({
  isAdmin: false,
  sent: [] as { via: string; body: Record<string, unknown> }[],
  approved: [] as string[],
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: fake.isAdmin, hasView: () => false, hasModule: () => true, loading: false }),
}));
vi.mock('../../api/sop-templates.js', async orig => ({
  ...(await orig<object>()),
  fetchTemplates: async () => [{
    id: 'tpl-drill', title: 'Fire drill', goal: 'Everyone out safely in 3 minutes', videoUrl: OLD,
    icon: 'faClipboardCheck', categories: [],
  }],
}));
vi.mock('../../api/sop-steps.js', async orig => ({
  ...(await orig<object>()),
  fetchSteps: async () => [{ id: 'st-1', section: 'Main', title: 'Walk to the assembly point', detail: null, displayOrder: 1, linkedTemplateId: null, imageId: null }],
}));
vi.mock('../../api/sop-sections.js', async orig => ({ ...(await orig<object>()), fetchSections: async () => [] }));
vi.mock('../../api/sop-categories.js', async orig => ({ ...(await orig<object>()), fetchCategories: async () => [] }));
vi.mock('../../api/sop-revisions.js', async orig => ({
  ...(await orig<object>()),
  // rev-sent-back: Mei's idea a supervisor sent back. rev-my-draft: Mei's own draft of a new guide; rev-my-edit-draft: her
  // own draft of an edit to the Fire drill guide; rev-reasons-draft: the same, saved with two reasons. rev-omar: someone else's idea.
  fetchRevision: async (id: string) => ({
    id, sopTemplateId: id === 'rev-my-edit-draft' || id === 'rev-reasons-draft' ? 'tpl-drill' : null,
    status: id === 'rev-sent-back' ? 'CHANGES_REQUESTED' : id === 'rev-my-draft' || id === 'rev-my-edit-draft' || id === 'rev-reasons-draft' ? 'DRAFT' : 'PENDING',
    title: 'Fire drill', goal: 'Everyone out safely in 3 minutes', videoUrl: OLD,
    icon: 'faClipboardCheck', categoryIdsJson: [],
    stepsJson: [{ section: 'Main', title: 'Walk to the assembly point', detail: null, linkedTemplateId: null, imageId: null }],
    proposedByUserId: id === 'rev-omar' ? 'u-omar' : 'u-mei', proposedByName: id === 'rev-omar' ? 'Omar' : 'Mei',
    improvementReasonsJson: id === 'rev-reasons-draft' ? ['The assembly point moved', 'New staff miss the bell'] : null, reviewNote: id === 'rev-sent-back' ? 'Add the head count' : null, reviewCommentsJson: null, reviewedByName: 'Siti',
    createdAt: '2026-12-28T02:00:00.000Z', updatedAt: '2026-12-28T02:00:00.000Z',
  }),
  createRevision: async (body: Record<string, unknown>) => { fake.sent.push({ via: 'create', body }); return { id: 'rev-new' }; },
  updateRevision: async (id: string, body: Record<string, unknown>) => { fake.sent.push({ via: `update ${id}`, body }); return { id }; },
  resubmitRevision: async (id: string, body: Record<string, unknown>) => { fake.sent.push({ via: `resubmit ${id}`, body }); return { id }; },
  submitDraft: async (id: string, body: Record<string, unknown>) => { fake.sent.push({ via: `submit ${id}`, body }); return { id }; },
  approveRevision: async (id: string) => { fake.approved.push(id); return { id }; },
}));

const { default: SopProposePage } = await import('../../pages/operations/SopProposePage.js');

const show = (at: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/operations/sops/propose" element={<SopProposePage />} />
        <Route path="/operations/sops/:templateId/propose" element={<SopProposePage />} />
        <Route path="*" element={<div>Left the form</div>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const nextButton = () => screen.getByRole('button', { name: /^Next/ }) as HTMLButtonElement;
const videoField = () => screen.getByPlaceholderText('https://youtube.com/watch?v=…') as HTMLInputElement;
const enabled = async (name: RegExp) => {
  const button = await screen.findByRole('button', { name }) as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  return button;
};

// jsdom draws no layout, so it has no scrollIntoView (the page scrolls to the top on each step).
Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  fake.isAdmin = false; fake.sent = []; fake.approved = [];
  localStorage.setItem('user', JSON.stringify({ id: 'u-mei', email: 'mei@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-mei' }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Suggest a Guide — a guide’s old http video link', () => {
  it('lets a supervisor editing a guide directly publish it with its old http video link unchanged — no error on the page', async () => {
    fake.isAdmin = true;
    show('/operations/sops/tpl-drill/propose');
    const publish = await enabled(/Publish Now/);
    expect(screen.queryByText(LINK_PROBLEM)).toBeNull();
    fireEvent.click(publish);
    await waitFor(() => expect(fake.approved).toEqual(['rev-new']));
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0].body).toMatchObject({ videoUrl: OLD, sopTemplateId: 'tpl-drill' });
  }, 30_000);

  it('lets a teacher suggesting an edit to that guide go from reasons to steps and send it, the old http link carried through unchanged', async () => {
    show('/operations/sops/tpl-drill/propose');
    fireEvent.change(await screen.findByLabelText('Reason 1'), { target: { value: 'The assembly point moved' } });
    expect(screen.queryByText(LINK_PROBLEM)).toBeNull();
    fireEvent.click(await enabled(/^Next/));
    fireEvent.click(await enabled(/Submit for approval/));
    await waitFor(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0]).toMatchObject({ via: 'create', body: { videoUrl: OLD, sopTemplateId: 'tpl-drill' } });
  }, 30_000);

  it('resends a sent-back idea with its http link unchanged, but says “Use a link that starts with https://” and keeps Next off once it is changed to another http link', async () => {
    show('/operations/sops/propose?resubmit=rev-sent-back');
    await waitFor(() => expect(videoField().value).toBe(OLD));
    expect(screen.queryByText(LINK_PROBLEM)).toBeNull();
    expect(videoField().getAttribute('aria-invalid')).toBe('false');
    await waitFor(() => expect(nextButton().disabled).toBe(false));

    fireEvent.change(videoField(), { target: { value: 'http://youtu.be/new-drill' } });
    expect(screen.getByRole('alert').textContent).toBe(LINK_PROBLEM);
    expect(nextButton().disabled).toBe(true);

    fireEvent.change(videoField(), { target: { value: ` ${OLD} ` } }); // back to the one it had, spaces aside
    expect(screen.queryByText(LINK_PROBLEM)).toBeNull();
    fireEvent.click(nextButton());
    fireEvent.click(await enabled(/Send again/));
    await waitFor(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0]).toMatchObject({ via: 'resubmit rev-sent-back', body: { videoUrl: OLD } });
  }, 30_000);

  it('keeps the http link on my own draft, but refuses it on a copy of someone else’s idea — a new guide has no old link', async () => {
    show('/operations/sops/propose?fromRevision=rev-my-draft');
    await waitFor(() => expect(videoField().value).toBe(OLD));
    await waitFor(() => expect(nextButton().disabled).toBe(false));
    expect(screen.queryByText(LINK_PROBLEM)).toBeNull();
    cleanup();

    show('/operations/sops/propose?fromRevision=rev-omar');
    await waitFor(() => expect(videoField().value).toBe(OLD));
    expect(screen.getByRole('alert').textContent).toBe(LINK_PROBLEM);
    expect(nextButton().disabled).toBe(true);
  }, 30_000);

  it('lets a supervisor resume their own draft and Save Draft, then Publish Now, with its old http link — both update that draft, judged against its own link', async () => {
    fake.isAdmin = true;
    show('/operations/sops/propose?fromRevision=rev-my-draft');
    await waitFor(() => expect(videoField().value).toBe(OLD));
    expect(screen.queryByText(LINK_PROBLEM)).toBeNull();
    fireEvent.click(await enabled(/^Next/));
    fireEvent.click(await enabled(/Save Draft/));
    await waitFor(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0]).toMatchObject({ via: 'update rev-my-draft', body: { videoUrl: OLD } });
    cleanup();

    show('/operations/sops/propose?fromRevision=rev-my-draft');
    await waitFor(() => expect(videoField().value).toBe(OLD));
    fireEvent.click(await enabled(/^Next/));
    fireEvent.click(await enabled(/Publish Now/));
    await waitFor(() => expect(fake.approved).toEqual(['rev-my-draft']));
    expect(fake.sent[1]).toMatchObject({ via: 'update rev-my-draft', body: { videoUrl: OLD } });
    expect(fake.sent.filter(x => x.via === 'create')).toHaveLength(0);
  }, 30_000);

  it('sends my own resumed draft of a new guide for approval as that draft — judged against its own http link — never as a new suggestion', async () => {
    show('/operations/sops/propose?fromRevision=rev-my-draft');
    await waitFor(() => expect(videoField().value).toBe(OLD));
    expect(screen.queryByText(LINK_PROBLEM)).toBeNull();
    fireEvent.click(await enabled(/^Next/));
    fireEvent.click(await enabled(/Submit for approval/));
    await waitFor(() => expect(fake.sent).toHaveLength(1));
    // The server judges the link against the draft's own — the page sends no guide.
    expect(fake.sent[0]).toMatchObject({ via: 'submit rev-my-draft', body: { videoUrl: OLD } });
    expect(fake.sent[0].body).not.toHaveProperty('sopTemplateId');
    expect(fake.sent[0].body).not.toHaveProperty('improvementReasons');
    expect(await screen.findByText('Left the form')).toBeTruthy();
  }, 30_000);

  it('asks me why the guide needs improving before sending my own resumed draft of an edit, then sends that draft with the reasons, keeping its guide', async () => {
    show('/operations/sops/propose?fromRevision=rev-my-edit-draft');
    const reason = await screen.findByLabelText('Reason 1');
    // Reasons only: an edit's title, goal and video are the guide's.
    expect(screen.queryByPlaceholderText('https://youtube.com/watch?v=…')).toBeNull();
    await waitFor(() => expect(nextButton().disabled).toBe(true));
    fireEvent.change(reason, { target: { value: 'The assembly point moved' } });
    fireEvent.click(await enabled(/^Next/));
    fireEvent.click(await enabled(/Submit for approval/));
    await waitFor(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0]).toMatchObject({ via: 'submit rev-my-edit-draft', body: { videoUrl: OLD, improvementReasons: ['The assembly point moved'] } });
    expect(fake.sent[0].body).not.toHaveProperty('sopTemplateId');
  }, 30_000);

  it('opens my resumed draft of an edit with the reasons I saved filled in, and sends them unchanged', async () => {
    show('/operations/sops/propose?fromRevision=rev-reasons-draft');
    await waitFor(() => expect((screen.getByLabelText('Reason 1') as HTMLInputElement).value).toBe('The assembly point moved'));
    expect((screen.getByLabelText('Reason 2') as HTMLInputElement).value).toBe('New staff miss the bell');
    fireEvent.click(await enabled(/^Next/));
    fireEvent.click(await enabled(/Submit for approval/));
    await waitFor(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0]).toMatchObject({ via: 'submit rev-reasons-draft', body: { improvementReasons: ['The assembly point moved', 'New staff miss the bell'] } });
  }, 30_000);

  it('says “Use a link that starts with https://” on “Duplicate this guide” for the guide’s http link, keeping Next off until it is https', async () => {
    show('/operations/sops/propose?duplicateFrom=tpl-drill');
    await waitFor(() => expect(videoField().value).toBe(OLD));
    expect(screen.getByRole('alert').textContent).toBe(LINK_PROBLEM);
    expect(videoField().getAttribute('aria-invalid')).toBe('true');
    expect(nextButton().disabled).toBe(true);
    fireEvent.change(videoField(), { target: { value: 'https://youtu.be/old-drill' } });
    expect(screen.queryByText(LINK_PROBLEM)).toBeNull();
    expect(nextButton().disabled).toBe(false);
  }, 30_000);
});
