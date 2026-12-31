import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ToastProvider } from '../../components/common/Toast';
import { ApiError } from '../../api/client';

// The How-To Guide page — reading one guide (UI-CONVENTIONS §5 "How-To Guide page — reading one guide"; operations-sop.md
// AC-GUIDE-3; ADR 0076). On a phone in the staff app (?app=teacher) the reader: the title, Full / Steps only and the
// section dropdown, Purpose and the video, each section a header that folds its card. Its ⋯ holds Copy link, Download PDF,
// Poster and Suggest an improvement; only a guide manager (desktop) gets Edit, Duplicate and Delete. A guide opened only
// through training has no star and no Suggest. A failed steps load never reads as "No steps yet". The real page runs;
// the server and the screen size are faked.

vi.setConfig({ testTimeout: 15_000 });
/** How long a wait may take under a full run's load (findBy's 1 s default ran out there for the Retry tests, 2026-12-31). */
const SLOW = 5000;

type Step = { id: string; section: string; title: string; detail: string | null; linkedTemplateId: string | null };
const api = vi.hoisted(() => ({
  mobile: true,
  manager: false,
  template: null as unknown,
  /** The guide's steps; an Error = the load fails; null = still loading. */
  steps: [] as unknown,
  list: [] as unknown[],
  fetchSteps: vi.fn(),
  downloadSopPdf: vi.fn(),
  updateTemplate: vi.fn(async () => ({})),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({
  useIsMobile: () => ({ isMobile: api.mobile, isTablet: api.mobile, width: api.mobile ? 390 : 1280 }),
}));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ hasView: (v: string) => api.manager && v === 'OPERATION_SOP_APPROVE' }),
}));
vi.mock('../../api/sop-templates.js', () => ({
  sopTemplateKey: (id: string) => ['sop-template', id],
  fetchTemplate: async () => {
    if (api.template instanceof Error) throw api.template;
    return api.template;
  },
  fetchTemplates: async () => api.list,
  updateTemplate: api.updateTemplate,
  deleteTemplate: vi.fn(async () => ({})),
  setTemplateCategories: vi.fn(async () => ({})),
}));
vi.mock('../../api/sop-steps.js', () => ({
  fetchSteps: api.fetchSteps,
  deleteStep: vi.fn(async () => ({})),
  reorderSteps: vi.fn(async () => ({})),
}));
vi.mock('../../api/sop-categories.js', () => ({ fetchCategories: async () => [] }));
vi.mock('../../api/sop-sections.js', () => ({
  fetchSections: async () => [{ id: 's1', name: 'Arrival', displayOrder: 0 }, { id: 's2', name: 'Handover', displayOrder: 1 }],
}));
vi.mock('../../api/sop-favorites.js', () => ({ fetchFavorites: async () => [], setFavorite: vi.fn(async () => undefined) }));
vi.mock('../../utils/sopPdf.js', () => ({ downloadSopPdf: api.downloadSopPdf }));
const { default: SopTemplateStepsPage } = await import('../../pages/operations/SopTemplateStepsPage.js');

const NOW = '2026-12-01T00:00:00Z';
const SAFETY = { id: 'c-safety', name: 'Safety', color: '#dc2626' };
const guide = (o: Record<string, unknown> = {}) => ({
  id: 'g1', title: 'Morning drop-off', goal: 'Every child handed over safely', videoUrl: 'https://youtu.be/drop-off', currentVersion: 3,
  icon: 'faBook', posterImageId: null, posterVersion: null, posterMadeAt: null, posterDraftImageId: null, displayOrder: 0,
  categories: [SAFETY], stepCount: 3, trainingOnly: false, deletedAt: null, createdAt: NOW, updatedAt: NOW, ...o,
});
const step = (id: string, section: string, title: string, o: Partial<Step> = {}) => ({
  id, sopTemplateId: 'g1', section, title, detail: null, linkedTemplateId: null, imageId: null, displayOrder: Number(id.slice(1)),
  deletedAt: null, createdAt: NOW, updatedAt: NOW, ...o,
});
const STEPS = [
  step('s1', 'Arrival', 'Greet the parent by name', { detail: 'Smile and use the child’s name too' }),
  step('s2', 'Arrival', 'Check the temperature', { linkedTemplateId: 'g-fever' }),
  step('s3', 'Handover', 'Sign the attendance sheet', { linkedTemplateId: 'g-gone' }),
];
const FEVER = guide({ id: 'g-fever', title: 'A child with a fever' });

function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.pathname}{l.search}</output>;
}
const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
/** Opens the guide; pass the same client to open it again with what is already cached (coming back to it). */
function open(search = '?app=teacher', client = newClient()) {
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/operations/sops/g1${search}`]}>
          <div id="teacher-topbar-right-slot" data-testid="top-bar" />
          <Routes>
            <Route path="/operations/sops/:templateId" element={<SopTemplateStepsPage />} />
            <Route path="/operations/sops" element={<p>The library</p>} />
            <Route path="/operations/sops/:id/propose" element={<p>Suggest page</p>} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}
const where = () => screen.getByTestId('where').textContent;
/** The staff app's words for a guide that is gone or hidden from them (staff-desktop AUDIT, 2026-12-31). */
const GONE = 'This guide isn’t available.';
const title = () => screen.findByRole('heading', { level: 1, name: 'Morning drop-off' });
/** Opens the ⋯ and gives the names of its items. */
async function menuItems() {
  fireEvent.click(await screen.findByRole('button', { name: 'More actions' }));
  return within(screen.getByRole('menu')).getAllByRole('menuitem');
}
const names = (items: HTMLElement[]) => items.map(i => i.textContent);

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('user', JSON.stringify({ role: 'USER' }));
  api.mobile = true;
  api.manager = false;
  api.template = guide();
  api.list = [guide(), FEVER];
  api.steps = STEPS;
  api.downloadSopPdf.mockReset();
  api.updateTemplate.mockClear();
  api.fetchSteps.mockReset();
  api.fetchSteps.mockImplementation(async () => {
    if (api.steps === null) return new Promise(() => {});
    if (api.steps instanceof Error) throw api.steps;
    return api.steps;
  });
});

describe('How-To Guide page — reading a guide on a phone', () => {
  it('shows the title, Purpose, “Watch video”, each section with its steps, and no category labels (AC-GUIDE-3)', async () => {
    open();
    await title();
    expect(await screen.findByText('Greet the parent by name')).toBeTruthy();
    expect(screen.getByText('Every child handed over safely')).toBeTruthy();
    const video = screen.getByRole('link', { name: /Watch video/ });
    expect(video.getAttribute('href')).toBe('https://youtu.be/drop-off');
    expect(video.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByRole('button', { name: /^Arrival/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Handover/ })).toBeTruthy();
    expect(screen.getByText('Smile and use the child’s name too')).toBeTruthy();
    // The guide is filed under Safety, but the phone shows no category labels above the steps.
    expect(screen.queryByText('Safety')).toBeNull();
  });

  it('leaves Purpose out when the guide has none, and the video when it has none', async () => {
    api.template = guide({ goal: null, videoUrl: null });
    open();
    await screen.findByText('Greet the parent by name');
    expect(screen.queryByText('Purpose')).toBeNull();
    expect(screen.queryByRole('link', { name: /Watch video/ })).toBeNull();
  });

  it('draws no “Watch video” for a link that isn’t https — javascript:, data: or http: — on the phone or on a computer', async () => {
    for (const videoUrl of ['javascript:alert(1)', 'data:text/html,hi', 'http://youtu.be/drop-off']) {
      for (const mobile of [true, false]) {
        api.mobile = mobile;
        api.template = guide({ videoUrl });
        open(mobile ? '?app=teacher' : '');
        await screen.findByText('Greet the parent by name');
        expect(screen.queryByRole('link', { name: /Watch video/ }), `${videoUrl} ${mobile}`).toBeNull();
        expect(document.body.innerHTML).not.toContain(videoUrl.slice(0, 11));
        cleanup();
      }
    }
  });

  it('puts Copy link, Download PDF, Poster and Suggest an improvement in the ⋯ — never Edit, Duplicate or Delete — beside the star', async () => {
    open();
    await title();
    const top = within(screen.getByTestId('top-bar'));
    expect(top.getByRole('button', { name: 'Add Morning drop-off to favourites' })).toBeTruthy();
    expect(names(await menuItems())).toEqual(['Copy link', 'Download PDF', 'Poster', 'Suggest an improvement']);
    fireEvent.click(screen.getByRole('menuitem', { name: /Suggest an improvement/ }));
    expect(where()).toBe('/operations/sops/g1/propose?app=teacher');
  });

  it('gives a guide opened only through training no star and no Suggest — in the ⋯ or under “No steps yet.” (BR-GUIDE-9, 16)', async () => {
    api.template = guide({ trainingOnly: true });
    open();
    await title();
    expect(screen.queryByRole('button', { name: /favourites/ })).toBeNull();
    expect(names(await menuItems())).toEqual(['Copy link', 'Download PDF', 'Poster']);
    cleanup();
    api.steps = [];
    open();
    expect(await screen.findByText('No steps yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Suggest an improvement' })).toBeNull();
  });

  it('says “No steps yet.” only when the steps came back empty — with Suggest an improvement, and the section dropdown off pointing to that line', async () => {
    api.steps = [];
    open();
    expect(await screen.findByText('No steps yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Suggest an improvement' })).toBeTruthy();
    const section = screen.getByRole('combobox', { name: 'Section' }) as HTMLSelectElement;
    expect(section.disabled).toBe(true);
    expect(section.getAttribute('aria-describedby')).toBe('guide-steps-empty');
    expect(document.getElementById('guide-steps-empty')?.textContent).toBe('No steps yet.');
  });

  it('never says “No steps yet.” while the steps load, and keeps Download PDF off with “Wait for the steps to load.”', async () => {
    api.steps = null;
    open();
    await title();
    const pdf = (await menuItems()).find(i => i.textContent?.startsWith('Download PDF'))!;
    expect(pdf.getAttribute('aria-disabled')).toBe('true');
    expect(pdf.textContent).toBe('Download PDFWait for the steps to load.');
    fireEvent.click(pdf);
    expect(api.downloadSopPdf).not.toHaveBeenCalled();
    expect(screen.queryByText('No steps yet.')).toBeNull();
  });

  it('shows “Couldn’t load the steps.” with Retry when they fail — never “No steps yet.” — and Retry shows them; Download PDF says why it’s off meanwhile', async () => {
    api.steps = new ApiError('Server error', 500);
    open();
    expect(await screen.findByText('Couldn’t load the steps.', {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText('No steps yet.')).toBeNull();
    const pdf = (await menuItems()).find(i => i.textContent?.startsWith('Download PDF'))!;
    expect(pdf.getAttribute('aria-disabled')).toBe('true');
    expect(pdf.textContent).toContain('The steps didn’t load — retry them first.');
    fireEvent.keyDown(document, { key: 'Escape' });
    // The retry is held open: the same line stays, its button saying “Trying again…” and off (as staffGuidesLibrary).
    let release: () => void = () => {};
    api.fetchSteps.mockImplementationOnce(() => new Promise(res => { release = () => res(STEPS); }));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const busy = await screen.findByRole('button', { name: 'Trying again…' }, { timeout: SLOW });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Couldn’t load the steps.')).toBeTruthy();
    expect(screen.queryByText('No steps yet.')).toBeNull();
    await act(async () => release());
    expect(await screen.findByText('Greet the parent by name', {}, { timeout: SLOW })).toBeTruthy();
    expect(screen.queryByText('Couldn’t load the steps.')).toBeNull();
  });

  it('keeps “Couldn’t load this guide.” on Retry, its button saying “Trying again…” and off, until the guide comes', async () => {
    api.template = new ApiError('Server error', 500);
    open();
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(alert.textContent).toContain('Couldn’t load this guide.');
    let release: (g: unknown) => void = () => {};
    api.template = new Promise(res => { release = res; }); // the retry, held open
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    const busy = await screen.findByRole('button', { name: 'Trying again…' }, { timeout: SLOW });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load this guide.');
    await act(async () => release(guide()));
    await screen.findByRole('heading', { level: 1, name: 'Morning drop-off' }, { timeout: SLOW });
    expect(screen.queryByText('Couldn’t load this guide.')).toBeNull();
  });

  it('keeps “Couldn’t load this guide.” on Retry in the admin look too — “Trying again…”, the button off — until the guide comes', async () => {
    api.mobile = false;
    api.template = new ApiError('Server error', 500);
    open('');
    expect(await screen.findByText('Couldn’t load this guide.', {}, { timeout: 5000 })).toBeTruthy();
    let release: (g: unknown) => void = () => {};
    api.template = new Promise(res => { release = res; });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const busy = await screen.findByRole('button', { name: 'Trying again…' }, { timeout: SLOW }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    expect(screen.getByText('Couldn’t load this guide.')).toBeTruthy();
    await act(async () => release(guide()));
    await screen.findByRole('heading', { level: 1, name: 'Morning drop-off' }, { timeout: SLOW });
    expect(screen.queryByText('Couldn’t load this guide.')).toBeNull();
  });

  it('says “This guide isn’t available.” in the staff app when the steps answer 404 — the guide is gone or hidden — and “Show all guides” opens the whole library', async () => {
    api.steps = new ApiError('How-To Guide not found', 404);
    open();
    expect(await screen.findByText(GONE)).toBeTruthy();
    expect(screen.queryByText('Couldn’t load the steps.')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'How-To Guide not found' })).toBeNull();
    // A 404 isn't retried.
    expect(api.fetchSteps).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Show all guides' }));
    expect(where()).toBe('/operations/sops?view=all&app=teacher');
  });

  it('keeps the admin page’s “How-To Guide not found” and “Back to How-To Guides” outside the staff app', async () => {
    api.mobile = false;
    api.steps = new ApiError('How-To Guide not found', 404);
    open('');
    expect(await screen.findByRole('heading', { name: 'How-To Guide not found' })).toBeTruthy();
    expect(screen.queryByText(GONE)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Back to How-To Guides/ }));
    expect(where()).toBe('/operations/sops');
  });

  it('keeps saying “This guide isn’t available.” on coming back to a guide that answered 404 — never “Couldn’t load this guide.” or “Trying again…” while it reads it again', async () => {
    const client = newClient();
    api.template = new ApiError('How-To Guide not found', 404);
    const first = open('?app=teacher', client);
    expect(await screen.findByText(GONE, {}, { timeout: SLOW })).toBeTruthy();
    first.unmount();

    api.template = new Promise(() => {}); // the read on coming back, still on its way
    open('?app=teacher', client);
    expect(await screen.findByText(GONE, {}, { timeout: SLOW })).toBeTruthy();
    await act(() => new Promise(res => setTimeout(res, 300))); // past any spinner's delay
    expect(screen.queryByText('Couldn’t load this guide.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Trying again…' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps saying “This guide isn’t available.” on coming back when the steps answered 404 — never “Couldn’t load the steps.” or “Trying again…” meanwhile', async () => {
    const client = newClient();
    api.steps = new ApiError('How-To Guide not found', 404);
    const first = open('?app=teacher', client);
    expect(await screen.findByText(GONE, {}, { timeout: SLOW })).toBeTruthy();
    first.unmount();

    api.steps = null; // the read on coming back, still on its way
    open('?app=teacher', client);
    expect(await screen.findByText(GONE, {}, { timeout: SLOW })).toBeTruthy();
    await act(() => new Promise(res => setTimeout(res, 300)));
    expect(screen.queryByText('Couldn’t load the steps.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Trying again…' })).toBeNull();
  });

  it('says “This guide isn’t available.” in the staff app when the guide itself answers 404', async () => {
    api.template = new ApiError('How-To Guide not found', 404);
    open();
    expect(await screen.findByText(GONE)).toBeTruthy();
  });

  it('lists every section with its count in the dropdown, and picking one shows only that section', async () => {
    open();
    await screen.findByText('Greet the parent by name');
    const section = screen.getByRole('combobox', { name: 'Section' }) as HTMLSelectElement;
    expect([...section.options].map(o => o.textContent)).toEqual(['All sections · 3', 'Arrival · 2', 'Handover · 1']);
    fireEvent.change(section, { target: { value: 'Handover' } });
    expect(screen.queryByText('Greet the parent by name')).toBeNull();
    expect(screen.getByText('Sign the attendance sheet')).toBeTruthy();
  });

  it('keeps the dropdown with a single section, with a last line saying there’s only one', async () => {
    api.steps = [STEPS[0], STEPS[1]];
    open();
    await screen.findByText('Greet the parent by name');
    const section = screen.getByRole('combobox', { name: 'Section' }) as HTMLSelectElement;
    expect(section.disabled).toBe(false);
    const options = [...section.options];
    expect(options.map(o => o.textContent)).toEqual(['All sections · 2', 'Arrival · 2', 'Only one section in this guide']);
    expect(options[2].disabled).toBe(true);
  });

  it('links a step to another guide only when that guide is in the reader’s own list — and a step with nothing else to show has no chevron in Steps only', async () => {
    open();
    await screen.findByText('Greet the parent by name');
    const fever = screen.getByRole('link', { name: /Open “A child with a fever”/ });
    expect(fever.getAttribute('href')).toBe('/operations/sops/g-fever?app=teacher');
    // g-gone isn't in the list (deleted, or hidden from them): no link.
    expect(screen.getAllByRole('link', { name: /^Open “/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('tab', { name: 'Steps only' }));
    expect(screen.getByRole('button', { name: 'Show details of “Check the temperature”' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /details of “Sign the attendance sheet”/ })).toBeNull();
  });

  it('shows Steps only as titles, opening one step’s details at a tap, and remembers the choice on this device', async () => {
    open();
    await screen.findByText('Smile and use the child’s name too');
    fireEvent.click(screen.getByRole('tab', { name: 'Steps only' }));
    expect(screen.queryByText('Smile and use the child’s name too')).toBeNull();
    expect(screen.queryByText('Every child handed over safely')).toBeNull(); // Purpose belongs to Full
    expect(localStorage.getItem('kc-guide-steps-only')).toBe('1');
    const greet = screen.getByRole('button', { name: 'Show details of “Greet the parent by name”' });
    fireEvent.click(greet);
    expect(screen.getByText('Smile and use the child’s name too')).toBeTruthy();
    expect(greet.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Full' }));
    expect(localStorage.getItem('kc-guide-steps-only')).toBe('0');
  });

  it('folds a section at a tap on its header, and opens it again', async () => {
    open();
    await screen.findByText('Greet the parent by name');
    const arrival = screen.getByRole('button', { name: /^Arrival/ });
    expect(arrival.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(arrival);
    expect(arrival.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Greet the parent by name')).toBeNull();
    expect(screen.getByText('Sign the attendance sheet')).toBeTruthy(); // Handover stays open
    fireEvent.click(arrival);
    expect(screen.getByText('Greet the parent by name')).toBeTruthy();
  });
});

describe('How-To Guide page — on a computer', () => {
  it('gives a guide manager Edit, Duplicate and Delete in the ⋯, and a reader only Copy link, Download PDF and Poster beside “Suggest an improvement”', async () => {
    api.mobile = false;
    open('');
    await title();
    expect(screen.getByText('Safety')).toBeTruthy(); // category labels stay on a computer
    expect(screen.getByRole('button', { name: /Suggest an improvement/ })).toBeTruthy();
    expect(names(await menuItems())).toEqual(['Copy link', 'Download PDF', 'Poster']);
    cleanup();

    api.manager = true;
    open('');
    await title();
    expect(screen.queryByRole('button', { name: /Suggest an improvement/ })).toBeNull();
    expect(names(await menuItems())).toEqual(['Copy link', 'Download PDF', 'Poster', 'Edit', 'Duplicate this guide…', 'Delete']);
  });

  it('downloads the PDF with the guide and its steps once they have loaded', async () => {
    api.mobile = false;
    open('');
    await screen.findByText('Greet the parent by name');
    fireEvent.click((await menuItems()).find(i => i.textContent === 'Download PDF')!);
    await waitFor(() => expect(api.downloadSopPdf).toHaveBeenCalledTimes(1));
    const [t, steps] = api.downloadSopPdf.mock.calls[0];
    expect((t as { id: string }).id).toBe('g1');
    expect((steps as { id: string }[]).map(s => s.id)).toEqual(['s1', 's2', 's3']);
  });

  it('lets a guide manager save the guide’s old http video link back unchanged, but says “Use a link that starts with https://” and keeps Save off for another http link', async () => {
    api.mobile = false;
    api.manager = true;
    localStorage.setItem('user', JSON.stringify({ role: 'ADMIN' }));
    api.template = guide({ videoUrl: 'http://youtu.be/drop-off' });
    open('');
    await title();
    fireEvent.click((await menuItems()).find(i => i.textContent === 'Edit')!);
    expect(await screen.findByText('This video link can’t be opened — use an https:// link.')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit video link' }));
    const field = screen.getByPlaceholderText('https://youtube.com/watch?v=…') as HTMLInputElement;
    const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(field.value).toBe('http://youtu.be/drop-off');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(save().disabled).toBe(false);

    fireEvent.change(field, { target: { value: 'http://youtu.be/another' } });
    expect(screen.getByRole('alert').textContent).toBe('Use a link that starts with https://');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(save().disabled).toBe(true);
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(api.updateTemplate).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: 'http://youtu.be/drop-off' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(save());
    await waitFor(() => expect(api.updateTemplate).toHaveBeenCalledWith('g1', { videoUrl: 'http://youtu.be/drop-off' }));
  });

  it('refuses a new video link of 501 characters or a broken one like “https:/x” with “Use a link that starts with https://” and Save off — 500 characters is kept', async () => {
    api.mobile = false;
    api.manager = true;
    localStorage.setItem('user', JSON.stringify({ role: 'ADMIN' }));
    open('');
    await title();
    fireEvent.click((await menuItems()).find(i => i.textContent === 'Edit')!);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit video link' }));
    const field = screen.getByPlaceholderText('https://youtube.com/watch?v=…') as HTMLInputElement;
    const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    const link = (length: number) => 'https://youtu.be/' + 'a'.repeat(length - 'https://youtu.be/'.length);
    for (const typed of [link(501), 'https:/x']) {
      fireEvent.change(field, { target: { value: typed } });
      expect(screen.getByRole('alert').textContent, typed.slice(0, 20)).toBe('Use a link that starts with https://');
      expect(save().disabled).toBe(true);
    }
    fireEvent.change(field, { target: { value: link(500) } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(save());
    await waitFor(() => expect(api.updateTemplate).toHaveBeenCalledWith('g1', { videoUrl: link(500) }));
  });
});
