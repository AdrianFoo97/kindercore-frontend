import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useEffect } from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AppraisalTemplate, AppraisalTemplateSummary } from '../../api/appraisal-templates.js';
import type { Position } from '../../types/index.js';
import { C } from '../../pages/settings/appraisalForms/formTheme.js';

// Settings → Appraisals → Appraisal forms: who each form is for (appraisal-forms.md BR-AF-6, 7, 10; AC-AF-1, 3, 5 to 8;
// ADR 0040). Only a LIVE form holds a position: the chips say so (locked on a live form or its next draft, amber when
// ticked on a draft), a new form is created in one call only on Save draft, and the list says who each form is for and
// which of a draft's positions are live elsewhere. The server calls are faked (no server in frontend tests); the pages,
// the chips and the confirm dialog run for real.

const fake = vi.hoisted(() => ({
  templates: {} as Record<string, AppraisalTemplate>, forms: [] as AppraisalTemplateSummary[], positions: [] as Position[],
  mobile: false, toasts: [] as string[], locations: [] as string[],
}));
const api = vi.hoisted(() => ({
  fetchAppraisalTemplate: vi.fn(async (id: string) => { const t = fake.templates[id]; if (!t) throw new Error('Not found'); return t; }),
  fetchAppraisalTemplates: vi.fn(async () => fake.forms),
  // Like the server: the new form is a draft with what was sent, under a new id.
  createAppraisalTemplate: vi.fn(async (data: Record<string, unknown>) => {
    const t = { ...fake.templates.base, ...data, id: 'new-1', familyId: 'new-1', status: 'DRAFT', version: 1, positionIds: (data.positionIds as string[]) ?? [] } as AppraisalTemplate;
    fake.templates['new-1'] = t;
    return t;
  }),
  saveAppraisalTemplate: vi.fn(async (id: string, _data: unknown) => fake.templates[id]),
  setAppraisalTemplatePositions: vi.fn(async (_familyId: string, positionIds: string[]) => ({ positionIds })),
  activateAppraisalTemplate: vi.fn(async (id: string) => ({ ...fake.templates[id], status: 'ACTIVE' })),
  deleteAppraisalTemplate: vi.fn(async (_id: string) => undefined),
  newAppraisalTemplateVersion: vi.fn(async (id: string) => fake.templates[id]),
  retireAppraisalTemplate: vi.fn(async (id: string) => fake.templates[id]),
}));
vi.mock('../../api/appraisal-templates.js', async orig => ({
  ...(await orig<typeof import('../../api/appraisal-templates.js')>()),
  fetchAppraisalTemplate: (id: string) => api.fetchAppraisalTemplate(id),
  fetchAppraisalTemplates: () => api.fetchAppraisalTemplates(),
  createAppraisalTemplate: (data: Record<string, unknown>) => api.createAppraisalTemplate(data),
  saveAppraisalTemplate: (id: string, data: unknown) => api.saveAppraisalTemplate(id, data),
  setAppraisalTemplatePositions: (familyId: string, ids: string[]) => api.setAppraisalTemplatePositions(familyId, ids),
  activateAppraisalTemplate: (id: string) => api.activateAppraisalTemplate(id),
  deleteAppraisalTemplate: (id: string) => api.deleteAppraisalTemplate(id),
  newAppraisalTemplateVersion: (id: string) => api.newAppraisalTemplateVersion(id),
  retireAppraisalTemplate: (id: string) => api.retireAppraisalTemplate(id),
}));
vi.mock('../../api/salary.js', async orig => ({
  ...(await orig<typeof import('../../api/salary.js')>()),
  fetchPositions: async () => fake.positions,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string) => { fake.toasts.push(m); } }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
const { default: PositionChips } = await import('../../pages/settings/appraisalForms/PositionChips.js');
const { default: AppraisalFormEditPage } = await import('../../pages/settings/appraisalForms/AppraisalFormEditPage.js');
const { default: AppraisalFormsPage } = await import('../../pages/settings/appraisalForms/AppraisalFormsPage.js');

// The position list's order (Settings → Positions).
const pos = (positionId: string, name: string, sortOrder: number) => ({ positionId, name, sortOrder, departmentId: 'ACADEMIC' }) as unknown as Position;
const POSITIONS = [pos('P-CT', 'Class Teacher', 0), pos('P-SEN', 'Senior EI', 1), pos('P-JUN', 'Junior EI', 2), pos('P-ASST', 'Assistant EI', 3), pos('P-NONE', 'Helper', 4)];

/** A draft with nothing left to fix: named, for Class Teacher, one full section, every step has its position. */
const template = (over: Partial<AppraisalTemplate> = {}): AppraisalTemplate => ({
  id: 'd1', familyId: 'd1', name: 'Teacher Appraisal 2027', description: null, frequency: 'MONTHLY', status: 'DRAFT', version: 1,
  missingPolicy: 'REQUIRE_ALL', updatedAt: '2026-12-17T02:00:00.000Z',
  sections: [{ id: 's1', name: 'Core values', weight: 100, criteria: [{ id: 'c1', name: 'Patience', description: null, weight: 100, inputType: 'RATING', scaleConfig: { max: 5, levels: [] }, points: [] }] }],
  stages: [
    { id: 'st1', name: 'Assessed by', kind: 'ASSESS', scope: 'OWN_TEAM', positionIds: ['P-SEN'] },
    { id: 'st2', name: 'Signed off by', kind: 'SIGN_OFF', scope: 'ANYONE', positionIds: ['P-CT'] },
    { id: 'st3', name: 'Acknowledged by the staff member', kind: 'ACKNOWLEDGE', scope: 'ANYONE', positionIds: [] },
  ],
  positionIds: ['P-CT'], problems: [], problemsByArea: { basics: [], scoring: [], approval: [] }, draftId: null, activeId: null,
  ...over,
});
const summary = (t: Pick<AppraisalTemplate, 'id' | 'name' | 'status' | 'positionIds'> & Partial<AppraisalTemplateSummary>): AppraisalTemplateSummary => ({
  familyId: t.id, description: null, frequency: 'MONTHLY', version: 1, updatedAt: '2026-12-17T02:00:00.000Z', draftId: null,
  sectionCount: 1, criterionCount: 1, ...t,
});
const LIVE_L = template({ id: 'l1', familyId: 'l1', name: 'Junior Teacher Appraisal', status: 'ACTIVE', positionIds: ['P-JUN'] });
const CLASH = 'Junior EI is on the live form “Junior Teacher Appraisal” — untick it, or take it off that form first.';

/** Records where the page is, and plays the browser's back button. */
function LocationLog() {
  const l = useLocation();
  const navigate = useNavigate();
  useEffect(() => { fake.locations.push(l.pathname + l.search); }, [l]);
  return <button type="button" onClick={() => navigate(-1)}>Browser back</button>;
}
const where = () => fake.locations[fake.locations.length - 1];

function editor(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/settings/appraisal-forms/:id" element={<AppraisalFormEditPage />} />
          <Route path="/settings/appraisal-forms" element={<p>Forms list</p>} />
        </Routes>
        <LocationLog />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
function list() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/settings/appraisal-forms?filter=all']}><AppraisalFormsPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}
const chip = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const headerButton = (name: string) => screen.getAllByRole('button', { name }).find(b => !b.closest('[role="alertdialog"]')) as HTMLButtonElement;
const rowOf = (formName: string) => screen.getByRole('button', { name: `Duplicate ${formName}` }).closest('li') as HTMLElement;

beforeEach(() => {
  fake.templates = { base: template({ id: '', familyId: '', positionIds: [] }) };
  fake.forms = [];
  fake.positions = POSITIONS;
  fake.mobile = false;
  fake.toasts = [];
  fake.locations = [];
  for (const f of Object.values(api)) f.mockClear();
  // One test makes the list fail first; every test starts with the list answering.
  api.fetchAppraisalTemplates.mockImplementation(async () => fake.forms);
});

describe('Appraisal forms — the position chips (BR-AF-6)', () => {
  const chips = (selected: string[], notes: Record<string, { text: string; locked: boolean }>) => {
    const onChange = vi.fn();
    render(<PositionChips positions={POSITIONS} selected={selected} onChange={onChange} ariaLabel="Positions that use this form" notes={notes} />);
    return onChange;
  };
  const LIVE_NOTE = (locked: boolean) => ({ 'P-JUN': { text: 'Live on “Junior Teacher Appraisal”', locked } });

  it('locks a position another live form holds: marked unavailable, says why, and can’t be ticked', () => {
    const onChange = chips([], LIVE_NOTE(true));
    const junior = chip('Junior EI');
    expect(junior).toHaveAttribute('aria-disabled', 'true');
    expect(junior).toHaveAttribute('aria-pressed', 'false');
    expect(junior).toHaveTextContent('Junior EI· Live on “Junior Teacher Appraisal”');
    expect(junior).toHaveAttribute('title', 'Junior EI · Live on “Junior Teacher Appraisal”');
    fireEvent.click(junior);
    expect(onChange).not.toHaveBeenCalled();
    // The others are as usual.
    expect(chip('Senior EI')).not.toHaveAttribute('aria-disabled');
    fireEvent.click(chip('Senior EI'));
    expect(onChange).toHaveBeenCalledWith(['P-SEN']);
  });

  it('lets a ticked position always be unticked, even one another live form holds', () => {
    const onChange = chips(['P-JUN', 'P-CT'], LIVE_NOTE(true));
    const junior = chip('Junior EI');
    expect(junior).not.toHaveAttribute('aria-disabled');
    expect(junior).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(junior);
    expect(onChange).toHaveBeenCalledWith(['P-CT']);
  });

  it('can tick a position live elsewhere on a form that isn’t live, and shows it amber once ticked', () => {
    const onChange = chips(['P-CT'], { ...LIVE_NOTE(false), 'P-SEN': { text: 'Live on “EI Appraisal”', locked: false } });
    expect(chip('Junior EI')).not.toHaveAttribute('aria-disabled');
    fireEvent.click(chip('Junior EI'));
    expect(onChange).toHaveBeenCalledWith(['P-CT', 'P-JUN']);
  });

  it('colours a ticked position with a rule amber, a plain ticked one in the accent, and an unticked one with a rule plainly', () => {
    chips(['P-JUN', 'P-CT'], { ...LIVE_NOTE(false), 'P-SEN': { text: 'Live on “EI Appraisal”', locked: false } });
    expect(chip('Junior EI')).toHaveStyle({ borderColor: C.amber, color: C.amber, background: C.amberSoft });
    expect(chip('Junior EI')).toHaveTextContent('· Live on “Junior Teacher Appraisal”');
    expect(chip('Class Teacher')).toHaveStyle({ borderColor: C.primary, color: C.primary });
    expect(chip('Senior EI')).toHaveStyle({ borderColor: C.borderStrong, color: C.sub });
    expect(chip('Senior EI')).toHaveTextContent('· Live on “EI Appraisal”');
  });

  it('gives each chip a 44 px touch target on a phone', () => {
    fake.mobile = true;
    chips([], LIVE_NOTE(true));
    for (const b of screen.getAllByRole('button')) expect(b).toHaveStyle({ minHeight: '44px' });
  });

  it('on a phone, puts a chip’s note on its own line, whole and without the dot', () => {
    fake.mobile = true;
    chips(['P-JUN'], LIVE_NOTE(false));
    const junior = chip('Junior EI');
    const note = within(junior).getByText('Live on “Junior Teacher Appraisal”');
    expect(note.textContent).toBe('Live on “Junior Teacher Appraisal”');
    // Its own line (the chip wraps; the note takes the full width), never cut off.
    expect(junior).toHaveStyle({ flexWrap: 'wrap', borderRadius: '16px', padding: '8px 16px' });
    expect(note).toHaveStyle({ flexBasis: '100%', whiteSpace: 'normal' });
    expect(note).not.toHaveStyle({ overflow: 'hidden' });
    expect(note.style.maxWidth).toBe('');
    // A chip without a note stays a pill.
    expect(chip('Senior EI')).toHaveStyle({ borderRadius: '999px' });
    expect(chip('Senior EI')).not.toHaveStyle({ flexWrap: 'wrap' });
  });

  it('on a computer, keeps the note on the chip’s line after a dot, cut at 220 px, with the whole note as its tooltip', () => {
    chips(['P-JUN'], LIVE_NOTE(false));
    const junior = chip('Junior EI');
    const note = within(junior).getByText('· Live on “Junior Teacher Appraisal”');
    expect(note).toHaveStyle({ maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
    expect(junior).toHaveAttribute('title', 'Junior EI · Live on “Junior Teacher Appraisal”');
    expect(junior).toHaveStyle({ borderRadius: '999px' });
    expect(junior).not.toHaveStyle({ flexWrap: 'wrap' });
  });
});

describe('Appraisal forms — a new form in the editor (BR-AF-7, AC-AF-8)', () => {
  it('reads “Not saved yet” on a blank new form, with Discard — which leaves without creating anything', async () => {
    editor('/settings/appraisal-forms/new');
    expect(await screen.findByText('Not saved yet')).toBeInTheDocument();
    expect(screen.queryByText(/Unsaved changes/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Discard copy' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete draft' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(where()).toBe('/settings/appraisal-forms'));
    expect(api.createAppraisalTemplate).not.toHaveBeenCalled();
  });

  it('reads “Not saved yet — a copy of …” on a copy, with Discard copy, and starts it with no positions', async () => {
    fake.templates.l1 = LIVE_L;
    fake.forms = [summary(LIVE_L)];
    editor('/settings/appraisal-forms/new?from=l1');
    expect(await screen.findByText('Not saved yet — a copy of “Junior Teacher Appraisal”')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Discard copy' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
    expect(screen.queryByText(/Unsaved changes/)).toBeNull();
    expect(screen.getByLabelText('Name')).toHaveValue('Junior Teacher Appraisal (copy)');
    await waitFor(() => expect(chip('Junior EI')).toHaveTextContent('Live on “Junior Teacher Appraisal”'));
    for (const name of ['Class Teacher', 'Senior EI', 'Junior EI']) expect(chip(name)).toHaveAttribute('aria-pressed', 'false');
    // A copy isn't live: the position live on the original can be ticked.
    expect(chip('Junior EI')).not.toHaveAttribute('aria-disabled');
    fireEvent.click(screen.getByRole('button', { name: 'Discard copy' }));
    await waitFor(() => expect(where()).toBe('/settings/appraisal-forms'));
    expect(api.createAppraisalTemplate).not.toHaveBeenCalled();
  });

  it('saves a copy with one create call that carries who it’s for, then opens the new form', async () => {
    fake.templates.l1 = LIVE_L;
    fake.forms = [summary(LIVE_L)];
    editor('/settings/appraisal-forms/new?from=l1');
    await waitFor(() => expect(chip('Junior EI')).toHaveTextContent('Live on'));
    fireEvent.click(chip('Junior EI'));
    // Ticked on a copy: amber, and the clash shows on Basics (AC-AF-1).
    expect(chip('Junior EI')).toHaveStyle({ color: C.amber });
    expect(screen.getByText(CLASH)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(where()).toBe('/settings/appraisal-forms?filter=draft'));
    expect(api.createAppraisalTemplate).toHaveBeenCalledTimes(1);
    expect(api.createAppraisalTemplate.mock.calls[0][0]).toMatchObject({
      name: 'Junior Teacher Appraisal (copy)', positionIds: ['P-JUN'],
      sections: [{ name: 'Core values', weight: 100, criteria: [{ name: 'Patience' }] }],
      stages: [{ name: 'Assessed by', positionIds: ['P-SEN'] }, { name: 'Signed off by', positionIds: ['P-CT'] }, { kind: 'ACKNOWLEDGE' }],
    });
    // Nothing else is written: no second call to set who it's for, nothing saved over another form.
    expect(api.setAppraisalTemplatePositions).not.toHaveBeenCalled();
    expect(api.saveAppraisalTemplate).not.toHaveBeenCalled();
    expect(fake.toasts).toContain('Copy saved');
    // The saved form took the unsaved copy's place: back from the drafts opens it, saved, under its new id.
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    await waitFor(() => expect(where()).toBe('/settings/appraisal-forms/new-1?tab=basics'));
    expect(await screen.findByText(/All changes saved/)).toBeInTheDocument();
    expect(screen.queryByText(/Not saved yet/)).toBeNull();
  });
});

describe('Appraisal forms — a saved form in the editor (BR-AF-3, 4, 6)', () => {
  it('keeps Save draft on for a saved draft with nothing changed — it just goes back to the drafts', async () => {
    fake.templates.d1 = template();
    fake.forms = [summary(template())];
    editor('/settings/appraisal-forms/d1');
    expect(await screen.findByText(/All changes saved/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete draft' })).toBeInTheDocument();
    expect(screen.queryByText(/Not saved yet/)).toBeNull();
    const save = screen.getByRole('button', { name: 'Save draft' });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() => expect(where()).toBe('/settings/appraisal-forms?filter=draft'));
    expect(api.saveAppraisalTemplate).not.toHaveBeenCalled();
    expect(api.setAppraisalTemplatePositions).not.toHaveBeenCalled();
  });

  it('shows the clash on Basics once a position live on another form is ticked, keeps Make live off, and still saves the draft', async () => {
    fake.templates.d1 = template();
    fake.forms = [summary(LIVE_L), summary(template())];
    editor('/settings/appraisal-forms/d1');
    await waitFor(() => expect(chip('Junior EI')).toHaveTextContent('Live on “Junior Teacher Appraisal”'));
    expect(headerButton('Make live')).toBeEnabled();
    fireEvent.click(chip('Junior EI'));
    expect(screen.getByText(CLASH)).toBeInTheDocument();
    expect(headerButton('Make live')).toBeDisabled();
    // Unticked again: the problem goes and Make live is back; ticked again for the save.
    fireEvent.click(chip('Junior EI'));
    expect(screen.queryByText(CLASH)).toBeNull();
    expect(headerButton('Make live')).toBeEnabled();
    fireEvent.click(chip('Junior EI'));
    // Save draft is never stopped by a clash (BR-AF-1).
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(api.setAppraisalTemplatePositions).toHaveBeenCalledWith('d1', ['P-CT', 'P-JUN']));
    expect(api.saveAppraisalTemplate).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(where()).toBe('/settings/appraisal-forms?filter=draft'));
  });

  it('locks a position another live form holds on a live form, and on its next version’s draft (AC-AF-5)', async () => {
    const live = template({ id: 'l2', familyId: 'l2', name: 'Class Teacher Appraisal', status: 'ACTIVE', positionIds: ['P-CT'] });
    fake.templates.l2 = live;
    fake.forms = [summary(LIVE_L), summary(live)];
    const first = editor('/settings/appraisal-forms/l2');
    await waitFor(() => expect(chip('Junior EI')).toHaveAttribute('aria-disabled', 'true'));
    expect(chip('Junior EI')).toHaveTextContent('Live on “Junior Teacher Appraisal”');
    fireEvent.click(chip('Junior EI'));
    expect(api.setAppraisalTemplatePositions).not.toHaveBeenCalled();
    // A free position on a live form saves as soon as it's tapped.
    fireEvent.click(chip('Senior EI'));
    await waitFor(() => expect(api.setAppraisalTemplatePositions).toHaveBeenCalledWith('l2', ['P-CT', 'P-SEN']));
    first.unmount();

    fake.templates.d2 = template({ id: 'd2', familyId: 'l2', version: 2, activeId: 'l2', positionIds: ['P-CT'] });
    editor('/settings/appraisal-forms/d2');
    await waitFor(() => expect(chip('Junior EI')).toHaveAttribute('aria-disabled', 'true'));
  });

  it('says “Not made live — …” when the server finds a problem the page didn’t, and stays a draft', async () => {
    // Another form went live meanwhile: the server's copy of the draft has the clash, the page's list doesn't yet.
    fake.templates.d1 = template({ positionIds: ['P-JUN'], problems: [CLASH], problemsByArea: { basics: [CLASH], scoring: [], approval: [] } });
    fake.forms = [summary(fake.templates.d1)];
    editor('/settings/appraisal-forms/d1');
    await waitFor(() => expect(headerButton('Make live')).toBeEnabled());
    fireEvent.click(headerButton('Make live'));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make live' }));
    expect(await screen.findByText(`Not made live — ${CLASH}`)).toBeInTheDocument();
    expect(api.activateAppraisalTemplate).not.toHaveBeenCalled();
    expect(where()).toBe('/settings/appraisal-forms/d1');
  });
});

describe('Appraisal forms — the list says who each form is for (BR-AF-10)', () => {
  it('reads Used for, For, No positions picked yet, Not used — was for, or Not used, by status (AC-AF-6, 7)', async () => {
    fake.forms = [
      summary({ id: 'a', name: 'Form A', status: 'ACTIVE', positionIds: ['P-JUN', 'P-SEN'] }),
      summary({ id: 'b', name: 'Form B', status: 'ACTIVE', positionIds: [] }),
      summary({ id: 'c', name: 'Form C', status: 'DRAFT', positionIds: ['P-CT'] }),
      summary({ id: 'd', name: 'Form D', status: 'DRAFT', positionIds: [] }),
      summary({ id: 'r', name: 'Form R', status: 'RETIRED', positionIds: ['P-CT'] }),
      summary({ id: 's', name: 'Form S', status: 'RETIRED', positionIds: [] }),
    ];
    list();
    await screen.findByRole('button', { name: 'Duplicate Form A' });
    // Named in the position list's order, whatever order they were ticked in.
    expect(within(rowOf('Form A')).getByText('Used for Senior EI, Junior EI')).toBeInTheDocument();
    const none = within(rowOf('Form B')).getByText('Not used by any position yet');
    expect(none).toHaveStyle({ color: C.amber });
    expect(none.querySelector('svg')).not.toBeNull();
    expect(within(rowOf('Form C')).getByText('For Class Teacher')).toBeInTheDocument();
    const nothingPicked = within(rowOf('Form D')).getByText('No positions picked yet');
    expect(nothingPicked).toHaveStyle({ color: C.muted });
    expect(nothingPicked.querySelector('svg')).toBeNull();
    expect(within(rowOf('Form R')).getByText('Not used — was for Class Teacher')).toBeInTheDocument();
    expect(within(rowOf('Form S')).getByText('Not used')).toBeInTheDocument();
  });

  it('adds an amber line to a draft for each live form holding its positions — never for drafts or retired forms', async () => {
    fake.forms = [
      summary({ id: 'a', name: 'EI Appraisal', status: 'ACTIVE', positionIds: ['P-SEN', 'P-JUN'] }),
      summary({ id: 'b', name: 'Class Teacher Appraisal', status: 'ACTIVE', positionIds: ['P-CT'] }),
      summary({ id: 'o', name: 'Other draft', status: 'DRAFT', positionIds: ['P-NONE'] }),
      summary({ id: 'r', name: 'Old form', status: 'RETIRED', positionIds: ['P-ASST'] }),
      summary({ id: 'd', name: 'Everyone 2027', status: 'DRAFT', positionIds: ['P-JUN', 'P-ASST', 'P-SEN', 'P-NONE', 'P-CT'] }),
    ];
    list();
    await screen.findByRole('button', { name: 'Duplicate Everyone 2027' });
    const lines = within(rowOf('Everyone 2027')).getAllByText(/ live on “/);
    expect(lines.map(l => l.textContent?.trim())).toEqual([
      'Class Teacher is live on “Class Teacher Appraisal”',
      'Senior EI and Junior EI are live on “EI Appraisal”',
    ]);
    for (const l of lines) expect(l).toHaveStyle({ color: C.amber });
    // The live forms themselves, the other draft and the retired form carry no such line.
    for (const name of ['EI Appraisal', 'Class Teacher Appraisal', 'Other draft', 'Old form']) {
      expect(within(rowOf(name)).queryByText(/ live on “/)).toBeNull();
    }
  });

  it('says the forms couldn’t load — never the raw error — and Retry, a full-size tap target, loads them again', async () => {
    for (const mobile of [false, true]) {
      fake.mobile = mobile;
      let fail = true;
      api.fetchAppraisalTemplates.mockImplementation(async () => { if (fail) throw new Error('ER_NO_SUCH_TABLE: Table AppraisalTemplate doesn’t exist'); return [summary({ id: 'a', name: 'Form A', status: 'ACTIVE', positionIds: ['P-CT'] })]; });
      const view = list();
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Couldn’t load the appraisal forms.');
      expect(screen.queryByText(/ER_NO_SUCH_TABLE/)).toBeNull();
      const retry = within(alert).getByRole('button', { name: 'Retry' });
      expect(retry).toHaveStyle({ minHeight: mobile ? '44px' : '32px' });
      fail = false;
      fireEvent.click(retry);
      expect(await screen.findByRole('button', { name: 'Duplicate Form A' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).toBeNull();
      view.unmount();
    }
  });
});
