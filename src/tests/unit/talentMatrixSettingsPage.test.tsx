import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useEffect } from 'react';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import { MATRIX_SETTING_KEY, talentMatrixKey, type MatrixForm, type MatrixSettingView } from '../../api/appraisalAnalysis.js';

// Settings → Performance Management → Talent matrix, the main page (appraisal-analysis.md BR-AA-11..22, 38, 42, 63, 64;
// AC-AA-2, 4, 5, 6, 30, 32, 34, 59, 60; ADR 0030), drawn for real with the server calls faked: the cut-offs and nine box
// names — saved here and nothing else — Save staying off with the reason while anything is invalid (nothing typed is ever
// changed), and the Section tags list: one link row per form, what each form counts, what is new, the amber note, and
// "Leave without saving?". Each form's own page is talentMatrixFormPage.test.tsx. jsdom has no scrollIntoView: recorded.

const NINE = ['Wild dog', 'Top middle', '明星', 'Middle low', 'Bull', 'Middle high', 'Dog', 'Bottom middle', 'Rabbit'];
/** Each box field as it's read out, in box order — its rank (BR-AA-65: 1 is the best), then where it is on the grid. */
const BOX_LABELS = [
  'Box 6: high performance, low values', 'Box 3: high performance, middle values', 'Box 1: high performance, high values',
  'Box 8: middle performance, low values', 'Box 4: middle performance, middle values', 'Box 2: middle performance, high values',
  'Box 9: low performance, low values', 'Box 7: low performance, middle values', 'Box 5: low performance, high values',
];
const EI: MatrixForm = { familyId: 'fa', name: 'Monthly EI appraisal', status: 'ACTIVE', sections: ['KPI', 'Core Values', 'Teamwork'], olderOnly: [], weights: { KPI: 40, 'Core Values': 40, Teamwork: 20 } };
const DRAFT: MatrixForm = { familyId: 'f d/1', name: 'Drivers draft', status: 'DRAFT', sections: ['Safety', 'Attitude'], olderOnly: [], weights: { Safety: 50, Attitude: 50 } };
const OLD: MatrixForm = { familyId: 'fb', name: 'Assistant appraisal', status: 'RETIRED', sections: ['Results', 'Core Values'], olderOnly: [], weights: { Results: 50, 'Core Values': 50 } };
type Sections = MatrixSettingView['setting']['sections'];
const fresh = (forms: MatrixForm[] = [EI, DRAFT, OLD]): MatrixSettingView => ({
  setting: { performance: { low: 60, high: 80 }, values: { low: 60, high: 80 }, boxes: Array(9).fill(''), sections: {}, changedByName: null, changedAt: null, formChanges: {} },
  defaults: { performance: { low: 60, high: 80 }, values: { low: 60, high: 80 } },
  forms,
});
/** Cut-offs and names saved by Hana; with `sections`, those forms' tags saved too (by Ada). */
const saved = (sections: Sections = {}, forms?: MatrixForm[]): MatrixSettingView => ({
  ...fresh(forms),
  setting: {
    ...fresh().setting, boxes: [...NINE], sections, changedByName: 'Hana HR', changedAt: '2026-12-06T02:05:00.000Z',
    formChanges: Object.fromEntries(Object.keys(sections).map(id => [id, { changedByName: 'Ada Admin', changedAt: '2026-12-07T09:30:00.000Z' }])),
  },
});
const EI_TAGGED = { KPI: 'PERFORMANCE', 'Core Values': 'VALUES', Teamwork: 'NOT_COUNTED' } as const;
const DRAFT_TAGGED = { Safety: 'PERFORMANCE', Attitude: 'VALUES' } as const;

const fake = vi.hoisted(() => ({
  view: null as unknown as MatrixSettingView, fail: false, pending: false, refuse: null as string | null, toasts: [] as string[], mobile: false,
  /** A save waits for this, so something can be typed while it says Saving…. */
  hold: null as null | Promise<void>,
}));
type Grid = { performance: { low: number; high: number }; values: { low: number; high: number }; boxes: string[] };
const api = vi.hoisted(() => ({
  fetchMatrixSetting: vi.fn(async () => {
    if (fake.pending) return new Promise<never>(() => {});
    if (fake.fail) throw new Error('down');
    return fake.view;
  }),
  saveMatrixGrid: vi.fn(async (g: Grid) => {
    if (fake.hold) await fake.hold;
    if (fake.refuse) throw new ApiError(fake.refuse, 400);
    fake.view = { ...fake.view, setting: { ...fake.view.setting, ...g, changedByName: 'Hana HR', changedAt: '2026-12-07T01:00:00.000Z' } };
    return fake.view;
  }),
}));
vi.mock('../../api/appraisalAnalysis.js', async orig => ({
  ...(await orig<typeof import('../../api/appraisalAnalysis.js')>()),
  fetchMatrixSetting: () => api.fetchMatrixSetting(), saveMatrixGrid: (g: Grid) => api.saveMatrixGrid(g),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string) => { fake.toasts.push(m); } }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
const { default: TalentMatrixPage } = await import('../../pages/settings/TalentMatrixPage.js');

const MAIN = '/settings/talent-matrix';
const where = { path: '' };
function Where() { where.path = useLocation().pathname; return null; }
let client: QueryClient;
const page = (address = MAIN) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]}>
        <Where />
        <Routes><Route path={MAIN} element={<TalentMatrixPage />} /><Route path="*" element={<p>Another page</p>} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
// 4 s, not the 1-second default: the first render in this file is cold and a busy machine (the full run) can take longer.
const loaded = async (address?: string) => { const r = page(address); await screen.findByRole('button', { name: 'Save' }, { timeout: 4000 }); return r; };
const saveBtn = () => screen.getByRole('button', { name: /^(Save|Saving…)$/ }) as HTMLButtonElement;
const box = (i: number) => screen.getByRole('textbox', { name: BOX_LABELS[i] }) as HTMLInputElement;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const nameAll = (names = NINE) => names.forEach((n, i) => type(box(i), n));
const cut = (axis: 0 | 1, which: 'Middle from' | 'High from') => screen.getAllByLabelText(which)[axis] as HTMLInputElement;
const sent = () => api.saveMatrixGrid.mock.calls.map(c => c[0]);
/** A form's row in the Section tags list. */
const row = (familyId: string) => document.getElementById(`form-row-${familyId}`) as HTMLAnchorElement;
/** The amber note's words (null when there is none) — the first of the two notes. */
const amber = () => { const notes = screen.getAllByRole('note'); return notes.length > 1 ? notes[0] : null; };
const asking = () => screen.queryByRole('alertdialog', { name: 'Leave without saving?' });
/** Whether closing or reloading the tab now would make the browser ask. */
const tabAsks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
const discard = () => screen.queryByRole('button', { name: 'Discard' });
/** The page reading the setting again by itself (a colleague's save, a lost connection). */
const refetch = () => act(async () => { await client.refetchQueries({ queryKey: MATRIX_SETTING_KEY }); await new Promise(r => setTimeout(r, 10)); }); // the page hears of it a moment later
/** A colleague renames the first box. */
const colleagueRenames = (name: string) => { fake.view = { ...fake.view, setting: { ...fake.view.setting, boxes: [name, ...fake.view.setting.boxes.slice(1)], changedByName: 'Ada Admin' } }; return refetch(); };
const twoFrames = () => act(async () => { for (let i = 0; i < 2; i++) await new Promise(r => requestAnimationFrame(() => r(null))); });
const follows = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

const scrolled: string[] = [];
const realScroll = Element.prototype.scrollIntoView;
beforeEach(() => {
  Object.assign(fake, { view: fresh(), fail: false, pending: false, refuse: null, toasts: [], mobile: false, hold: null });
  scrolled.length = 0;
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id); };
  for (const f of Object.values(api)) f.mockClear();
});
afterEach(() => { Element.prototype.scrollIntoView = realScroll; });

describe('Settings → Talent matrix — a fresh school', () => {
  it('starts at 60 and 80, all nine boxes blank and Save off with “Name all nine boxes” until the ninth is named (AC-AA-5)', async () => {
    await loaded();
    expect([cut(0, 'Middle from').value, cut(0, 'High from').value, cut(1, 'Middle from').value, cut(1, 'High from').value]).toEqual(['60', '80', '60', '80']);
    expect(BOX_LABELS.map((_, i) => box(i).value)).toEqual(Array(9).fill(''));
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText('Name all nine boxes (9 still blank).')).toBeInTheDocument();
    expect(screen.getByText('Not saved yet')).toBeInTheDocument();
    nameAll(NINE.slice(0, 8));
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText('Name all nine boxes (1 still blank).')).toBeInTheDocument();
    type(box(8), NINE[8]);
    expect(saveBtn()).toBeEnabled();
    expect(screen.queryByText(/still blank/)).toBeNull();
  }, 20_000); // the file's first, cold render plus nine boxes named — 1.5 s idle, past the 5-second default on a busy machine

  it('already numbers the nine boxes as a ranking, 1 the best — inside each blank field, on a computer and on a phone — with Save still off, and naming boxes or moving a cut-off changes no number (AC-AA-61, 62)', async () => {
    /** The number shown in a box's field (hidden from screen readers — the field's own name says it). */
    const numberIn = (i: number) => {
      const tag = box(i).parentElement!.querySelector('[aria-hidden]')!;
      return tag.textContent!.replace('Box ', '');
    };
    const numbers = () => BOX_LABELS.map((_, i) => numberIn(i));
    const RANKED = ['6', '3', '1', '8', '4', '2', '9', '7', '5'];
    for (const mobile of [false, true]) {
      fake.mobile = mobile;
      const r = await loaded();
      expect(numbers(), `phone ${mobile}`).toEqual(RANKED);
      expect(screen.getAllByPlaceholderText('Box name').map(el => [el.getAttribute('aria-label'), (el as HTMLInputElement).value])).toEqual(BOX_LABELS.map(l => [l, '']));
      expect(saveBtn()).toBeDisabled();
      expect(screen.getByText('Name all nine boxes (9 still blank).')).toBeInTheDocument();
      nameAll([...NINE].reverse());
      type(cut(0, 'High from'), '90');
      expect(numbers(), `phone ${mobile}`).toEqual(RANKED);
      fireEvent.click(saveBtn());
      await waitFor(() => expect(sent()).toHaveLength(mobile ? 2 : 1));
      expect(sent()[mobile ? 1 : 0].boxes).toEqual([...NINE].reverse()); // the number is never part of the saved name
      fake.view = fresh();
      r.unmount();
    }
  }, 20_000); // drawn twice (computer, phone), nine boxes named each time — past the 5-second default on a busy machine

  it('shows the score range of each row and column under the cut-offs, in whole numbers — 62 and 80 read “Low 0–61 · Middle 62–79 · High 80–100” (AC-AA-34)', async () => {
    await loaded();
    expect(screen.getAllByText('Low 0–59 · Middle 60–79 · High 80–100')).toHaveLength(2);
    type(cut(0, 'High from'), '75');
    expect(screen.getByText('Low 0–59 · Middle 60–74 · High 75–100')).toBeInTheDocument();
    type(cut(1, 'Middle from'), '62');
    expect(screen.getByText('Low 0–61 · Middle 62–79 · High 80–100')).toBeInTheDocument();
    expect(cut(1, 'Middle from')).toHaveAttribute('aria-invalid', 'false');
    for (const axis of [0, 1] as const) for (const which of ['Middle from', 'High from'] as const) {
      expect(cut(axis, which)).toHaveAttribute('inputmode', 'numeric'); // a phone offers the number pad
    }
  });

  it('runs notes, Cut-offs, Box names, Save, then Section tags last — and tags nothing itself: each form opens its own page (AC-AA-59)', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED } });
    await loaded();
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Cut-offs', 'Box names', 'Section tags']);
    const [cutOffs, boxNames, tags] = screen.getAllByRole('heading', { level: 2 });
    const notes = screen.getAllByRole('note');
    expect(notes).toHaveLength(2);
    const order = [...notes, cutOffs, boxNames, saveBtn(), tags, row('fa')];
    for (let i = 1; i < order.length; i++) expect(follows(order[i - 1], order[i]), `${i}`).toBe(true);
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});

describe('Settings → Talent matrix — refusing what can’t be saved', () => {
  it('keeps Save off with the reason when Middle isn’t below High, keeping what was typed and marking both fields — announced once, not twice (AC-AA-6)', async () => {
    await loaded();
    nameAll();
    type(cut(0, 'Middle from'), '85');
    expect(cut(0, 'Middle from').value).toBe('85');
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText('Performance: Middle must start below High.')).toBeInTheDocument(); // beside Save
    expect(screen.getByText('Middle must start below High.')).toBeInTheDocument(); // under the field
    expect(screen.getAllByRole('alert').map(a => a.textContent?.trim())).toEqual(['Middle must start below High.']);
    for (const which of ['Middle from', 'High from'] as const) {
      expect(cut(0, which)).toHaveAttribute('aria-invalid', 'true');
      expect(cut(0, which)).toHaveAccessibleDescription('Middle must start below High.');
      expect(cut(1, which)).toHaveAttribute('aria-invalid', 'false');
    }
    expect(api.saveMatrixGrid).not.toHaveBeenCalled();
  });

  it('keeps Save off with “use whole numbers” when a cut-off has a decimal, keeping 62.5 as typed and marking the field (AC-AA-6, 34)', async () => {
    await loaded();
    nameAll();
    type(cut(0, 'Middle from'), '62.5');
    expect(cut(0, 'Middle from').value).toBe('62.5');
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText('Performance: use whole numbers.')).toBeInTheDocument();
    expect(screen.getByText('Use whole numbers.')).toBeInTheDocument();
    expect(cut(0, 'Middle from')).toHaveAttribute('aria-invalid', 'true');
    expect(cut(1, 'Middle from')).toHaveAttribute('aria-invalid', 'false');
    expect(screen.getByText('Low · Middle · High')).toBeInTheDocument(); // no ranges from a value that can't be saved
    fireEvent.click(saveBtn());
    expect(api.saveMatrixGrid).not.toHaveBeenCalled();
    type(cut(0, 'Middle from'), '62');
    expect(saveBtn()).toBeEnabled();
  });

  it('treats an emptied cut-off as a hint — Save off, but the field isn’t marked wrong and nothing is announced', async () => {
    await loaded();
    nameAll();
    type(cut(1, 'High from'), '');
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText('Values: enter both cut-offs.')).toBeInTheDocument();
    expect(cut(1, 'High from')).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('refuses a box name over 40 characters, marking that box and keeping it as typed (AC-AA-6)', async () => {
    await loaded();
    nameAll([...NINE.slice(0, 8), 'x'.repeat(41)]);
    expect(saveBtn()).toBeDisabled();
    expect(screen.getAllByRole('alert').map(a => a.textContent?.trim())).toEqual(['Box names are 40 characters at most (one has 41).']);
    expect(box(8)).toHaveAttribute('aria-invalid', 'true');
    expect(box(0)).toHaveAttribute('aria-invalid', 'false');
    expect(box(8).value).toBe('x'.repeat(41));
  });

  it('shows the server’s refusal beside Save and loses nothing typed; typing again clears it', async () => {
    fake.refuse = 'Performance: Middle must start below High.';
    await loaded();
    nameAll();
    fireEvent.click(saveBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent('Performance: Middle must start below High.');
    expect(BOX_LABELS.map((_, i) => box(i).value)).toEqual(NINE);
    expect(fake.toasts).toEqual([]);
    expect(saveBtn()).toBeEnabled(); // it can be tried again
    type(box(0), 'Wild dogs');
    expect(screen.queryByText('Performance: Middle must start below High.')).toBeNull();
    expect(box(0).value).toBe('Wild dogs');
  });
});

describe('Settings → Talent matrix — saving the cut-offs and box names', () => {
  it('sends only the cut-offs and the trimmed box names — never a form’s tags — then says Saved and who saved it (AC-AA-8, ADR 0030)', async () => {
    fake.view = { ...fresh(), setting: { ...fresh().setting, sections: { fa: { ...EI_TAGGED } } } };
    await loaded();
    nameAll([...NINE.slice(0, 8), ' Rabbit ']);
    type(cut(1, 'High from'), '75');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(sent()).toEqual([{ performance: { low: 60, high: 80 }, values: { low: 60, high: 75 }, boxes: NINE }]);
    expect(await screen.findByText('Last changed by Hana HR on 7 Dec 2026, 9:00 AM')).toBeInTheDocument();
    expect(box(8).value).toBe('Rabbit');
  });

  it('makes the matrix load again after a save, without reading the setting a second time', async () => {
    await loaded();
    const key = talentMatrixKey(['fa'], 'latest');
    client.setQueryData(key, { configured: true });
    nameAll();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(api.fetchMatrixSetting).toHaveBeenCalledTimes(1);
  });

  it('just says Saved when nothing has changed — no request, whatever forms are new', async () => {
    fake.view = saved({ fa: { KPI: 'PERFORMANCE' } });
    await loaded();
    fireEvent.click(saveBtn());
    expect(fake.toasts).toEqual(['Saved']);
    expect(api.saveMatrixGrid).not.toHaveBeenCalled();
  });

  it('puts everything typed back with Discard, which shows only while something has changed', async () => {
    fake.view = saved();
    await loaded();
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
    type(box(0), 'Hunter');
    type(cut(0, 'Middle from'), '85');
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect([box(0).value, cut(0, 'Middle from').value]).toEqual(['Wild dog', '60']);
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(api.saveMatrixGrid).not.toHaveBeenCalled();
  });

  it('lets two boxes share a name — “Star” and “star ” — with no groups line and no note about it (AC-AA-7, BR-AA-18)', async () => {
    await loaded();
    nameAll(['Star', 'star ', ...NINE.slice(2)]);
    expect(screen.queryByText(/group|repeat|same name|2 boxes/i)).toBeNull();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(sent()[0].boxes.slice(0, 2)).toEqual(['Star', 'star']);
    expect(screen.queryByText(/group|repeat|same name|2 boxes/i)).toBeNull();
  });

  it('keeps what is typed while it says Saving… as an unsaved change', async () => {
    fake.view = saved();
    await loaded();
    /** Presses Save, types while it says Saving…, then lets the save through. */
    const saveWhile = async (typing: () => void) => {
      let letGo!: () => void;
      fake.hold = new Promise<void>(r => { letGo = r; });
      fireEvent.click(saveBtn());
      await screen.findByRole('button', { name: 'Saving…' });
      typing();
      fake.toasts = [];
      await act(async () => { letGo(); await fake.hold; });
      await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    };
    type(box(0), 'Hunter');
    await saveWhile(() => type(box(0), 'Wild dog')); // what was saved, but not once this save lands
    expect([box(0).value, !!discard(), tabAsks()]).toEqual(['Wild dog', true, true]);
    await saveWhile(() => type(box(1), 'Late idea'));
    expect(sent().map(g => g.boxes.slice(0, 2))).toEqual([['Hunter', 'Top middle'], ['Wild dog', 'Top middle']]);
    expect([box(0).value, box(1).value]).toEqual(['Wild dog', 'Late idea']);
    expect([!!discard(), tabAsks()]).toEqual([true, true]);
  });

  it('shows who last changed the cut-offs and names and when, in Malaysia time — never a form’s later save (AC-AA-30)', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED } }); // Ada saved the form's tags the day after
    await loaded();
    expect(screen.getByText('Last changed by Hana HR on 6 Dec 2026, 10:05 AM')).toBeInTheDocument();
    expect(screen.queryByText(/Ada Admin|Not saved yet/)).toBeNull();
  });
});

describe('Settings → Talent matrix — reading the setting again', () => {
  it('shows a colleague’s newer box name when nothing is typed — nothing to discard, nothing asked, and Save doesn’t put the old one back', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED }, 'f d/1': { ...DRAFT_TAGGED } });
    await loaded();
    await colleagueRenames('Hunter');
    expect(box(0).value).toBe('Hunter');
    expect([discard(), tabAsks()]).toEqual([null, false]);
    fireEvent.click(saveBtn());
    expect([fake.toasts, sent()]).toEqual([['Saved'], []]);
    fireEvent.click(row('fa'));
    expect([asking(), where.path]).toEqual([null, '/settings/talent-matrix/forms/fa']);
  });

  it('doesn’t count typing back to the saved name as a change — and a colleague’s newer one then shows', async () => {
    fake.view = saved();
    await loaded();
    type(box(0), 'Hunter');
    expect([!!discard(), tabAsks()]).toEqual([true, true]);
    type(box(0), 'Wild dog');
    expect([discard(), tabAsks()]).toEqual([null, false]);
    await colleagueRenames('Lone wolf');
    expect([box(0).value, discard()]).toEqual(['Lone wolf', null]);
  });

  it('keeps the page and what is typed when reading it again fails — and leaving still asks', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED }, 'f d/1': { ...DRAFT_TAGGED } });
    await loaded();
    type(box(0), 'Hunter');
    fake.fail = true;
    await refetch();
    expect(client.getQueryState(MATRIX_SETTING_KEY)?.status).toBe('error');
    expect(screen.queryByText(/Couldn’t load/)).toBeNull();
    expect(box(0).value).toBe('Hunter');
    fireEvent.click(row('fa'));
    expect(asking()).toBeInTheDocument();
  });
});

describe('Settings → Talent matrix — the Section tags list', () => {
  it('lists one link row per form to its own page, saying what counts by name — a draft marked Draft, the retired ones folded until opened (AC-AA-35, AC-AA-59)', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED }, 'f d/1': { ...DRAFT_TAGGED }, fb: { Results: 'PERFORMANCE', 'Core Values': 'NOT_COUNTED' } });
    await loaded();
    expect(row('fa')).toHaveAttribute('href', '/settings/talent-matrix/forms/fa');
    expect(row('fa')).toHaveTextContent('Monthly EI appraisalPerformance: KPI · Values: Core Values');
    expect(row('f d/1')).toHaveAttribute('href', '/settings/talent-matrix/forms/f%20d%2F1'); // any id makes a safe address
    expect(within(row('f d/1')).getByText('Draft')).toBeInTheDocument();
    expect(within(row('fa')).queryByText('Draft')).toBeNull();
    const fold = screen.getByRole('button', { name: /^Retired forms ?1$/ });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    expect(row('fb')).toBeNull();
    fireEvent.click(fold);
    expect(fold).toHaveAttribute('aria-expanded', 'true');
    expect(row('fb')).toHaveTextContent('No Values section');
    expect(amber()).toBeNull(); // a retired form never needs HR
  });

  it('says “Not counted” for an untagged form and marks nothing new until any form’s tags have been saved — saving the box names doesn’t count (AC-AA-2)', async () => {
    fake.view = saved(); // cut-offs and names saved, no form's tags ever
    await loaded();
    expect(row('fa')).toHaveTextContent('Monthly EI appraisalNot counted');
    expect(screen.queryByText(/new section|New form/)).toBeNull();
    expect(amber()).toBeNull();
  });

  it('once any form’s tags are saved, marks a form’s new sections by number, and a wholly untagged form “New form, not counted yet” (AC-AA-32)', async () => {
    fake.view = saved({ fa: { KPI: 'PERFORMANCE', 'Core Values': 'VALUES' } });
    const first = await loaded();
    expect(within(row('fa')).getByText('1 new section')).toBeInTheDocument(); // Teamwork
    expect(within(row('f d/1')).getByText('New form, not counted yet')).toBeInTheDocument();
    first.unmount();
    fake.view = saved({ fa: { KPI: 'PERFORMANCE' }, 'f d/1': { ...DRAFT_TAGGED } });
    await loaded();
    expect(within(row('fa')).getByText('2 new sections')).toBeInTheDocument();
    expect(screen.queryByText(/New form/)).toBeNull();
  });

  it('says in amber what one form needs — new, new sections, or only one axis — and “Tag sections” opens that form (AC-AA-4, AC-AA-59)', async () => {
    const cases: [Sections, string][] = [
      [{ fa: { ...EI_TAGGED } }, 'Drivers draft is new and not counted yet.'],
      [{ fa: { KPI: 'PERFORMANCE', 'Core Values': 'VALUES' }, 'f d/1': { ...DRAFT_TAGGED } }, 'Monthly EI appraisal has 1 new section, not counted yet.'],
      [{ fa: { ...EI_TAGGED, 'Core Values': 'NOT_COUNTED' }, 'f d/1': { ...DRAFT_TAGGED } }, 'Monthly EI appraisal has no Values section, so its staff can’t be placed.'],
      [{ fa: { ...EI_TAGGED, KPI: 'NOT_COUNTED' }, 'f d/1': { ...DRAFT_TAGGED } }, 'Monthly EI appraisal has no Performance section, so its staff can’t be placed.'],
    ];
    for (const [sections, words] of cases) {
      fake.view = saved(sections);
      const r = await loaded();
      expect(amber()).toHaveTextContent(words);
      expect(saveBtn()).toBeEnabled(); // a warning, never a block
      fireEvent.click(within(amber()!).getByRole('button', { name: 'Tag sections' }));
      expect(where.path).toBe(words.startsWith('Drivers') ? '/settings/talent-matrix/forms/f%20d%2F1' : '/settings/talent-matrix/forms/fa');
      r.unmount();
    }
  });

  it('counts the forms that need tags when several do, and “Show them” goes to the list and focuses the first of them', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED, 'Core Values': 'NOT_COUNTED' } });
    await loaded();
    expect(amber()).toHaveTextContent('2 forms need section tags.');
    fireEvent.click(within(amber()!).getByRole('button', { name: 'Show them' }));
    expect(scrolled).toEqual(['section-tags']);
    expect(document.activeElement).toBe(row('fa'));
    expect(where.path).toBe(MAIN);
  });

  it('goes straight to the list when opened from the matrix’s “Check section tags” — and stays at the top otherwise', async () => {
    const first = await loaded(`${MAIN}#section-tags`);
    await waitFor(() => expect(scrolled).toEqual(['section-tags']));
    first.unmount();
    scrolled.length = 0;
    await loaded();
    await twoFrames();
    expect(scrolled).toEqual([]);
  });

  it('still lands on the list when the setting is already loaded and the app’s layout scrolls every newly opened page to the top', async () => {
    // Like the app's own layout (App.tsx ProtectedLayout): its effect runs after the page's.
    function Layout() { const { pathname } = useLocation(); useEffect(() => { scrolled.push('top'); }, [pathname]); return <Outlet />; }
    client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    client.setQueryData(MATRIX_SETTING_KEY, saved());
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/hr/appraisal-analysis']}>
          <Routes><Route element={<Layout />}>
            <Route path="/hr/appraisal-analysis" element={<Link to={`${MAIN}#section-tags`}>Check section tags</Link>} />
            <Route path={MAIN} element={<TalentMatrixPage />} />
          </Route></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    scrolled.length = 0;
    fireEvent.click(screen.getByRole('link', { name: 'Check section tags' }));
    expect(saveBtn()).toBeInTheDocument(); // drawn at once: nothing to load
    await twoFrames();
    expect(scrolled).toEqual(['top', 'section-tags']);
  });

  it('says there are no appraisal forms yet, with the way to add one', async () => {
    fake.view = saved({}, []);
    await loaded();
    expect(screen.getByText('No appraisal forms yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add an appraisal form' })).toHaveAttribute('href', '/settings/appraisal-forms');
    expect(screen.queryByRole('button', { name: /Retired forms/ })).toBeNull();
  });
});

describe('Settings → Talent matrix — leaving with unsaved changes', () => {
  it('opens a form’s page without asking when nothing has changed (AC-AA-60)', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED }, 'f d/1': { ...DRAFT_TAGGED } });
    await loaded();
    fireEvent.click(row('fa'));
    expect(asking()).toBeNull();
    expect(where.path).toBe('/settings/talent-matrix/forms/fa');
  });

  it('asks “Leave without saving?” before opening a form’s page — Cancel stays and keeps what was typed, Leave goes (AC-AA-60)', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED }, 'f d/1': { ...DRAFT_TAGGED } });
    await loaded();
    type(box(0), 'Hunter');
    fireEvent.click(row('fa'));
    expect(asking()).toHaveTextContent('Your cut-off and box name changes aren’t saved.');
    expect(where.path).toBe(MAIN);
    fireEvent.click(within(asking()!).getByRole('button', { name: 'Cancel' }));
    expect(asking()).toBeNull();
    expect([where.path, box(0).value]).toEqual([MAIN, 'Hunter']);
    fireEvent.click(row('fa'));
    fireEvent.click(within(asking()!).getByRole('button', { name: 'Leave' }));
    expect(where.path).toBe('/settings/talent-matrix/forms/fa');
    expect(api.saveMatrixGrid).not.toHaveBeenCalled();
  });

  it('asks before “Tag sections” and “Add an appraisal form” too (AC-AA-60)', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED } });
    const first = await loaded();
    type(box(0), 'Hunter');
    fireEvent.click(screen.getByRole('button', { name: 'Tag sections' }));
    expect(asking()).toBeInTheDocument();
    expect(where.path).toBe(MAIN);
    first.unmount();
    fake.view = saved({}, []);
    await loaded();
    type(box(0), 'Hunter');
    fireEvent.click(screen.getByRole('link', { name: 'Add an appraisal form' }));
    expect(asking()).toBeInTheDocument();
    expect(where.path).toBe(MAIN);
    fireEvent.click(within(asking()!).getByRole('button', { name: 'Leave' }));
    expect(where.path).toBe('/settings/appraisal-forms');
  });

  it('lets a Ctrl, Cmd or Shift click open the form in a new tab as usual, with no question', async () => {
    fake.view = saved({ fa: { ...EI_TAGGED }, 'f d/1': { ...DRAFT_TAGGED } });
    await loaded();
    type(box(0), 'Hunter');
    for (const key of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
      expect(fireEvent.click(row('fa'), key), JSON.stringify(key)).toBe(true); // left to the browser
      expect(asking()).toBeNull();
    }
    expect([where.path, box(0).value]).toEqual([MAIN, 'Hunter']);
  });

  it('makes the browser ask before closing or reloading the tab, only while something is unsaved', async () => {
    fake.view = saved();
    await loaded();
    expect(tabAsks()).toBe(false);
    type(box(0), 'Hunter');
    expect(tabAsks()).toBe(true);
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(tabAsks()).toBe(false);
    type(box(0), 'Hunter 2');
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(tabAsks()).toBe(false);
  });
});

describe('Settings → Talent matrix — loading', () => {
  it('shows no error and no editor while it loads', async () => {
    fake.pending = true;
    page();
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Couldn’t load/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('says it couldn’t load, with Retry and no editor — and Retry brings the page up', async () => {
    fake.fail = true;
    page();
    expect(await screen.findByText(/Couldn’t load the Talent matrix settings\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    fake.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
  });
});
