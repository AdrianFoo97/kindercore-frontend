import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MatrixFormOption, MatrixPoint, NotPlaced, TalentMatrixData } from '../../api/appraisalAnalysis.js';

// Analysis → Talent matrix (address /hr/appraisal-analysis), drawn for real with the server faked (appraisal-analysis.md
// Part B, BR-AA-31..61; AC-AA-7, 17, 19, 21, 26, 37..57 — screen side; UI-CONVENTIONS §4 "A filter bar", §5 Talent
// matrix): the title row with no settings link, the nine boxes as the server placed people (same-named boxes stay
// apart — no group pills), picking a box to narrow the list, the not-placed counts and reasons ("on this form" / "on any
// of these forms", "in the last 12 months" / "in Nov 2026") following the branch / position / staff filters, the staff
// filter ("All staff", "N selected", its ✕), "You aren't included…", the not-set-up states — and the filter bar's Form
// ("Select all", every form can come off: the empty grid, forms=none) and Period: the forms and month the server
// actually showed written back to the address in place with no second request, the picks kept on the pill while the
// next matrix loads, one place per person per ticked form ("places", the form under each name), the month view's own
// wording and list, and filters with one choice (still on) or none (off, with the reason). The fake server answers like
// the real one: no forms asked → the first; none ticked → nothing; unknown forms dropped (none left → the first); a
// month it doesn't list → Latest appraisal; only the ticked forms' places. jsdom has no scrollIntoView (the open list
// scrolls its active row into view), so it's stubbed.

const BOXES = ['Wild dog', 'Core team', 'Star', 'Core team', 'core team ', 'Core team', 'Dog', 'Core team', 'Rabbit'];
const FA: MatrixFormOption = { familyId: 'fa', name: 'Assistant appraisal', retired: false };
const FT: MatrixFormOption = { familyId: 'ft', name: 'Teacher appraisal', retired: false };
const FO: MatrixFormOption = { familyId: 'fo', name: 'Teacher appraisal 2025', retired: true };
const pt = (teacherId: string, name: string, box: number, branch: string, position: string | null, performance: number, values: number, familyId = 'fa'): MatrixPoint =>
  ({ teacherId, name, box, branchIds: [branch], position, familyId, performance, values, appraisalId: `a-${teacherId}-${familyId}`, year: 2026, month: 10, count: 1 });
const POINTS = [
  pt('ann', 'Ann', 2, 'b1', 'Junior EI', 90, 85),
  pt('ben', 'Ben', 1, 'b2', 'Junior EI', 85, 70),
  pt('cal', 'Cal', 4, 'b1', 'Assistant', 70, 70),
  pt('dee', 'Dee', 0, 'b2', 'Assistant', 85, 50),
  pt('eve', 'Eve', 8, 'b1', 'Junior EI', 50, 85),
];
const np = (teacherId: string, name: string, reason: NotPlaced['reason'], position: string, branch: string): NotPlaced =>
  ({ teacherId, name, reason, position, branchIds: [branch] });
// Deliberately not in A–Z order, so the page's own sorting is what's checked.
const NOT_PLACED: NotPlaced[] = [
  np('zed', 'Zed', 'NOT_APPRAISED', 'Junior EI', 'b1'),
  np('gus', 'Gus', 'NOT_APPRAISED', 'Assistant', 'b2'),
  np('abe', 'Abe', 'NOT_APPRAISED', 'Junior EI', 'b1'),
  np('ida', 'Ida', 'NOT_APPRAISED', 'Cook', 'b2'),
  np('fay', 'Fay', 'NOT_SCORED', 'Assistant', 'b1'),
];
const matrixData = (over: Partial<TalentMatrixData> = {}): TalentMatrixData => ({
  setting: { performance: { low: 60, high: 80 }, values: { low: 60, high: 80 }, boxes: [...BOXES] },
  configured: true, notSetUp: null, canEditSettings: true, selfExcluded: false,
  formList: [FA, FT], forms: ['fa'], period: 'latest', months: [],
  points: POINTS, notPlaced: NOT_PLACED, ...over,
});

const fake = vi.hoisted(() => ({
  matrix: null as unknown as TalentMatrixData,
  /** The months each form has (none set: the matrix's own `months` whatever is ticked). */
  monthsByForm: null as null | Record<string, string[]>,
  answer: null as unknown as (forms: string[] | null, period: string) => TalentMatrixData | Promise<TalentMatrixData>,
}));
const api = vi.hoisted(() => ({
  fetchTalentMatrix: vi.fn(async (forms: string[] | null, period: string) => fake.answer(forms, period)),
  fetchSettings: vi.fn(async () => ({ company_branches: [{ id: 'b1', name: 'Skudai' }, { id: 'b2', name: 'Tebrau' }, { id: 'b3', name: 'Mutiara' }] })),
}));
const screenSize = vi.hoisted(() => ({ isMobile: false }));
vi.mock('../../api/appraisalAnalysis.js', async orig => ({
  ...(await orig<typeof import('../../api/appraisalAnalysis.js')>()),
  fetchTalentMatrix: (forms: string[] | null, period: string) => api.fetchTalentMatrix(forms, period),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: () => api.fetchSettings() }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: screenSize.isMobile, isTablet: false, width: screenSize.isMobile ? 390 : 1280 }) }));
const { default: AppraisalAnalysisPage } = await import('../../pages/appraisals/analysis/AppraisalAnalysisPage.js');

/** What the real server does with what it was asked (BR-AA-53, 57, 58, 59): no forms asked → the first; none ticked →
 * nothing at all; unknown forms dropped (none left → the first, in the list's order); a month it doesn't list → Latest
 * appraisal; only the ticked forms' places. */
function serve(d: TalentMatrixData, asked: string[] | null, period: string): TalentMatrixData {
  const listed = d.formList.map(o => o.familyId);
  const kept = listed.filter(id => asked?.includes(id));
  const forms = asked === null ? listed.slice(0, 1) : asked.length === 0 ? [] : kept.length ? kept : listed.slice(0, 1);
  const months = !forms.length ? [] : fake.monthsByForm
    ? [...new Set(forms.flatMap(id => fake.monthsByForm![id] ?? []))].sort().reverse()
    : d.months;
  const shown = period === 'year' || months.includes(period) ? period : 'latest';
  return {
    ...d, forms, period: shown, months, points: d.points.filter(p => forms.includes(p.familyId)),
    notPlaced: forms.length ? d.notPlaced : [], selfExcluded: forms.length ? d.selfExcluded : false,
  };
}
/** Holds back the server's answer to the requests `when` picks, until `release` is called with it. */
function holdWhen(when: (forms: string[] | null, period: string) => boolean) {
  let release!: (d: TalentMatrixData) => void;
  const held = new Promise<TalentMatrixData>(r => { release = r; });
  fake.answer = (forms, period) => (when(forms, period) ? held : serve(fake.matrix, forms, period));
  return (forms: string[] | null, period: string) => release(serve(fake.matrix, forms, period));
}

const where = { search: '', type: '' };
function Where() { const l = useLocation(); where.search = l.search; where.type = useNavigationType(); return null; }
function OpenedAppraisal() { return <p>Opened {useParams().id}</p>; }
const openAt = (address: string) => render(
  // The app's own query settings (main.tsx): an answer stays fresh for 30 s — what lets the page follow the server's
  // answer without asking again.
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: false } } })}>
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/appraisals/:id" element={<OpenedAppraisal />} />
        <Route path="*" element={<><AppraisalAnalysisPage /><Where /></>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const MATRIX = '/hr/appraisal-analysis';
const NO_FORM = 'No form is ticked. Tick one or more forms to see staff on the matrix.';
const param = (k: string) => new URLSearchParams(where.search).get(k);
const settle = () => new Promise(r => setTimeout(r, 60));
/** The people list's names, top to bottom (on desktop). */
const listed = () => screen.getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell')[0].childNodes[0].textContent);
/** The people list, top to bottom: [name, the form line under it (null when there is none)]. */
const listedWithForm = () => screen.getAllByRole('row').slice(1).map(r => {
  const cell = within(r).getAllByRole('cell')[0];
  return [cell.childNodes[0].textContent, cell.querySelector('span')?.textContent ?? null];
});
const headers = () => screen.getAllByRole('columnheader').map(h => h.textContent);
const boxEl = (name: RegExp) => screen.getByLabelText(name);
/** A box's number tag: shown as just the number ("6"), read out as "Box 6". */
const numberTag = (inside: HTMLElement) => [...inside.querySelectorAll('span')].find(t => /^Box [1-9]$/.test(t.textContent ?? ''))!;
/** What's seen on that tag — its text without the read-out "Box ". */
const numberSeen = (inside: HTMLElement) => numberTag(inside).lastChild!.textContent;
const notPlacedText = () => screen.queryByText(/staff (isn’t|aren’t) placed/)?.textContent ?? null;
/** The pick-several pills are buttons named "Staff: All", "Form: Assistant appraisal", "Forms: 2 selected". */
const staffPill = () => screen.getByRole('button', { name: /^Staff: / });
/** What the closed Staff pill reads after "Staff" ("All", "Ann", "2 selected"). */
const staffPillLabel = () => staffPill().getAttribute('aria-label')!.replace(/^Staff: /, '');
const formsPill = () => screen.getByRole('button', { name: /^Forms?: / });
/** The open pick-several list. Queried with `hidden: true`: jsdom's selector engine (nwsapi) can't match the toolbar's
 * `:has(:focus-visible)` rule against an id with a colon in it (React's useId), so it must not work out the list's styles. */
const listbox = () => screen.getByRole('listbox', { hidden: true });
const closeList = () => fireEvent.keyDown(listbox(), { key: 'Escape' });
const periodSelect = () => screen.getByRole('combobox', { name: 'Period' }) as HTMLSelectElement;
const branchSelect = () => screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement;
const positionSelect = () => screen.getByRole('combobox', { name: 'Position' }) as HTMLSelectElement;
/** What a one-of pill shows after its prefix ("Latest appraisal", "Nov 2026", "All"). */
const pillValue = (select: HTMLElement) => (select.parentElement!.querySelectorAll(':scope > span')[1] as HTMLElement).textContent;
const periodText = () => pillValue(periodSelect());
/** The Period list: loose options, then "One month: …" for the months. */
const periodOptions = () => [...periodSelect().children].map(c => (c.tagName === 'OPTGROUP'
  ? `${c.getAttribute('label')}: ${[...c.children].map(o => o.textContent).join(', ')}` : c.textContent));
/** The open pick-several list, row by row: [name, hint] for a person or form, [text] for "All staff" / "Select all". */
const openRows = () => within(listbox()).getAllByRole('option', { hidden: true }).map(o => {
  const pair = o.children[1] as HTMLElement | undefined;
  return pair && pair.children.length ? [...pair.children].map(c => c.textContent) : [o.textContent];
});
const staffRows = () => openRows().filter(r => r[0] !== 'All staff');
const optionRow = (name: string) => within(listbox()).getAllByRole('option', { hidden: true })
  .find(o => ((o.children[1] as HTMLElement | undefined)?.children[0]?.textContent ?? o.textContent) === name)!;
const pick = (name: string) => fireEvent.mouseDown(optionRow(name));
/** The line under the bar saying why a pill has few or no choices. */
const reasonLine = () => screen.queryByText(/is set up for the matrix|branch|is on th|position is|has a position/, { selector: 'p > span' });
const EVERYONE = ['Ann', 'Ben', 'Cal', 'Dee', 'Eve'];
const ALL_STAFF_ROWS = [
  ['Abe', 'Junior EI · not placed'], ['Ann', 'Junior EI'], ['Ben', 'Junior EI'], ['Cal', 'Assistant'], ['Dee', 'Assistant'], ['Eve', 'Junior EI'],
  ['Fay', 'Assistant · not placed'], ['Gus', 'Assistant · not placed'], ['Ida', 'Cook · not placed'], ['Zed', 'Junior EI · not placed'],
];
// Two forms ticked: Ann is on both — High–High (Star) from the Assistant form, Low–Low (Dog) from the Teacher form (AC-AA-54).
const twoForms = (over: Partial<TalentMatrixData> = {}) => matrixData({
  formList: [FA, FT, FO], forms: ['fa', 'ft'],
  points: [pt('ann', 'Ann', 2, 'b1', 'Junior EI', 85, 85, 'fa'), pt('ann', 'Ann', 6, 'b1', 'Junior EI', 50, 50, 'ft'), pt('ben', 'Ben', 1, 'b2', 'Junior EI', 85, 70, 'ft')],
  notPlaced: [np('zed', 'Zed', 'NOT_APPRAISED', 'Junior EI', 'b1'), np('fay', 'Fay', 'NOT_SCORED', 'Assistant', 'b1')],
  ...over,
});
const MONTHS3 = ['2026-11', '2026-10', '2025-03'];

const realScroll = Element.prototype.scrollIntoView;
beforeEach(() => {
  fake.matrix = matrixData();
  fake.monthsByForm = null;
  fake.answer = (forms, period) => serve(fake.matrix, forms, period);
  screenSize.isMobile = false;
  for (const f of Object.values(api)) f.mockClear();
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => { Element.prototype.scrollIntoView = realScroll; });

describe('Talent matrix — the page and the address', () => {
  it('is titled “Talent matrix” with no settings link in its header — for whole-school HR, for a manager, and before it is set up (AC-AA-44)', async () => {
    const first = openAt(MATRIX);
    expect(screen.getByRole('heading', { level: 1, name: 'Talent matrix' })).toBeInTheDocument();
    await screen.findByLabelText(/^Box 1, Star:/);
    // Whole-school HR, with someone unscored: the only way to the settings is the in-context fix.
    expect(screen.getAllByRole('link').map(l => l.textContent)).toEqual(['Check section tags']);
    expect(screen.queryByRole('link', { name: /settings/i })).toBeNull();
    first.unmount();
    fake.matrix = matrixData({ canEditSettings: false });
    const second = openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(screen.getByRole('heading', { level: 1, name: 'Talent matrix' })).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toEqual([]);
    second.unmount();
    fake.matrix = matrixData({ configured: false, notSetUp: 'NO_NAMES_OR_FORM', points: [], notPlaced: [] });
    openAt(MATRIX);
    expect(await screen.findByText('The Talent matrix isn’t set up yet.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Talent matrix' })).toBeInTheDocument();
    expect(screen.getAllByRole('link').map(l => l.textContent)).toEqual(['Set up Talent matrix']); // the card's own button only
  });

  it('opens the Talent matrix from an old Two sections or matrix link, keeping its filters and pick (AC-AA-37)', async () => {
    for (const view of ['sections', 'matrix']) {
      const page = openAt(`${MATRIX}?view=${view}&branch=b1&box=2`);
      expect(await screen.findByLabelText(/^Box 1, Star: 1 person\./)).toHaveAttribute('aria-pressed', 'true');
      expect(listed(), view).toEqual(['Ann']);
      expect(param('branch')).toBe('b1');
      expect(screen.queryByRole('tab')).toBeNull(); // no view switch
      expect(screen.queryByText(/Two sections/)).toBeNull();
      expect(api.fetchTalentMatrix).toHaveBeenCalledWith(null, 'latest');
      page.unmount();
    }
  });

  it('puts the period in the address and asks the server for the 12-month average', async () => {
    openAt(`${MATRIX}?forms=fa`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(where.type).toBe('POP'); // nothing rewritten yet — the server showed what was asked
    fireEvent.change(periodSelect(), { target: { value: 'year' } });
    await waitFor(() => expect(param('period')).toBe('year'));
    expect(where.type).toBe('REPLACE');
    expect(periodSelect().value).toBe('year');
    expect(periodText()).toBe('12-month average');
    await waitFor(() => expect(api.fetchTalentMatrix).toHaveBeenCalledWith(['fa'], 'year'));
  });

  it('keeps the toolbar — Period, Position and Staff included — while the other period loads, showing a spinner where the matrix was', async () => {
    const release = holdWhen((_f, period) => period === 'year');
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    await waitFor(() => expect(param('forms')).toBe('fa'));
    fireEvent.change(periodSelect(), { target: { value: 'year' } });
    await waitFor(() => expect(api.fetchTalentMatrix).toHaveBeenCalledWith(['fa'], 'year'));
    expect(screen.queryByLabelText(/^Box 1, Star:/)).toBeNull();
    expect(await screen.findByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(periodSelect().value).toBe('year');
    expect(positionSelect()).toBeInTheDocument();
    expect(branchSelect()).toBeInTheDocument();
    expect(staffPill()).toBeEnabled();
    fake.matrix = matrixData({ points: POINTS.slice(0, 2) });
    release(['fa'], 'year');
    expect(await screen.findByLabelText(/^Box 1, Star: 1 person\./)).toBeInTheDocument();
    expect(listed()).toEqual(['Ann', 'Ben']);
  });

  it('writes the form the server showed into the address in place, without asking the server a second time (BR-AA-58)', async () => {
    openAt(`${MATRIX}?branch=b1`);
    await screen.findByLabelText(/^Box 1, Star:/);
    await waitFor(() => expect(param('forms')).toBe('fa'));
    expect(where.type).toBe('REPLACE');
    expect(param('branch')).toBe('b1');
    await settle();
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[null, 'latest']]); // not chosen yet — not "none"
    expect(listed()).toEqual(['Ann', 'Cal', 'Eve']);
  });
});

describe('Talent matrix — the grid', () => {
  it('draws each box the server placed people in, in its own cell, with its name, count and score ranges in words', async () => {
    openAt(MATRIX);
    const star = await screen.findByLabelText('Box 1, Star: 1 person. High performance 80–100, high values 80–100.');
    expect([star.style.gridRow, star.style.gridColumn]).toEqual(['1', '5']);
    expect(star.textContent).toContain('Ann');
    const wild = boxEl(/^Box 6, Wild dog: 1 person\. High performance 80–100, low values 0–59\.$/);
    expect([wild.style.gridRow, wild.style.gridColumn]).toEqual(['1', '3']);
    const rabbit = boxEl(/^Box 5, Rabbit: 1 person\. Low performance 0–59, high values 80–100\.$/);
    expect([rabbit.style.gridRow, rabbit.style.gridColumn]).toEqual(['3', '5']);
    const dog = boxEl(/^Box 9, Dog: 0 people\. Low performance 0–59, low values 0–59\.$/);
    expect(dog).toHaveAttribute('role', 'img'); // nobody in it — nothing to pick
    expect([dog.style.gridRow, dog.style.gridColumn]).toEqual(['3', '3']);
    expect(boxEl(/^Box 4, core team : 1 person\. Middle performance 60–79, middle values 60–79\.$/).textContent).toContain('Cal');
    expect(listed()).toEqual(EVERYONE);
  });

  it('narrows the list to a picked box, keeps the pick in the address, and shows everyone when it is picked again', async () => {
    openAt(MATRIX);
    fireEvent.click(await screen.findByLabelText(/^Box 6, Wild dog:/));
    await waitFor(() => expect(param('box')).toBe('0'));
    expect(screen.getByLabelText(/^Box 6, Wild dog:/)).toHaveAttribute('aria-pressed', 'true');
    expect(listed()).toEqual(['Dee']);
    fireEvent.click(screen.getByLabelText(/^Box 6, Wild dog:/));
    await waitFor(() => expect(param('box')).toBeNull());
    expect(listed()).toEqual(EVERYONE);
  });

  it('keeps boxes with the same name apart, each with its own count — no group pills, and an old group in the address picks nothing (AC-AA-7, AC-AA-17)', async () => {
    openAt(`${MATRIX}?group=Core%20team`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(screen.queryByText('Groups')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Core team \d/ })).toBeNull();
    // Four boxes named "Core team" (and one "core team "): Ben in one, the rest empty — never added up.
    expect(screen.getAllByLabelText(/^Box 3, Core team: 1 person\./)).toHaveLength(1);
    expect(screen.getAllByLabelText(/^Box \d, Core team: 0 people\./).map(b => b.getAttribute('aria-label')!.slice(0, 5))).toEqual(['Box 8', 'Box 2', 'Box 7']);
    expect(boxEl(/^Box 4, core team : 1 person\./).textContent).toContain('Cal');
    expect(listed()).toEqual(EVERYONE);
    fireEvent.click(screen.getByLabelText(/^Box 3, Core team: 1 person\./));
    await waitFor(() => expect(param('box')).toBe('1'));
    expect(listed()).toEqual(['Ben']); // one box, not the whole name
  });

  it('numbers the nine boxes as a ranking — from low to high Values: High 6, 3, 1; Middle 8, 4, 2; Low 9, 7, 5 — beside each name and read out with it, on a computer and on a phone (AC-AA-61)', async () => {
    for (const isMobile of [false, true]) {
      screenSize.isMobile = isMobile;
      const page = openAt(MATRIX);
      await screen.findByLabelText(/^Box 1, Star:/);
      const all = screen.getAllByLabelText(/^Box [1-9], /);
      expect(all).toHaveLength(9);
      const cells = BOXES.map((_, i) => all.find(c => c.style.gridRow === String(Math.floor(i / 3) + 1) && c.style.gridColumn === String((i % 3) + 3))!);
      expect(cells.map(c => c.getAttribute('aria-label')!.split(':')[0])).toEqual([
        'Box 6, Wild dog', 'Box 3, Core team', 'Box 1, Star',
        'Box 8, Core team', 'Box 4, core team ', 'Box 2, Core team',
        'Box 9, Dog', 'Box 7, Core team', 'Box 5, Rabbit',
      ]);
      expect(cells.map(numberSeen)).toEqual(['6', '3', '1', '8', '4', '2', '9', '7', '5']);
      cells.forEach((c, i) => {
        const name = [...c.querySelectorAll('[title]')].find(el => el.getAttribute('title') === BOXES[i])!;
        expect(name.contains(numberTag(c)), BOXES[i]).toBe(false); // its own tag: a long name never cuts it off
        expect(numberTag(c).compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING, BOXES[i]).toBeTruthy(); // before the name
      });
      page.unmount();
    }
  });

  it('ranks each pair of scores — 85 / 85 is box 1, down to 50 / 50 in box 9 — and renaming the boxes or moving the cut-offs changes no box’s number (AC-AA-62)', async () => {
    // Which box is the server's answer (talentMatrix.logic boxOf, tested there): High → Low Performance, Low → High Values.
    const places = [[85, 50], [85, 70], [85, 85], [70, 50], [70, 70], [70, 85], [50, 50], [50, 70], [50, 85]]
      .map(([performance, values], i) => pt(`t${i}`, `Staff ${i}`, i, 'b1', null, performance, values));
    const RANKED = { 1: '85 / 85', 2: '70 / 85', 3: '85 / 70', 4: '70 / 70', 5: '50 / 85', 6: '85 / 50', 7: '50 / 70', 8: '70 / 50', 9: '50 / 50' };
    /** The people list: box number → "Performance / Values". */
    const ranked = () => Object.fromEntries(screen.getAllByRole('row').slice(1).map(r => {
      const c = within(r).getAllByRole('cell');
      return [numberSeen(c[4]), `${c[2].textContent} / ${c[3].textContent}`];
    }));
    fake.matrix = matrixData({ points: places, notPlaced: [] });
    const first = openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star: 1 person\./);
    expect(ranked()).toEqual(RANKED);
    first.unmount();
    fake.matrix = matrixData({
      points: places, notPlaced: [],
      setting: { performance: { low: 40, high: 65 }, values: { low: 55, high: 75 }, boxes: ['I', 'H', 'G', 'F', 'E', 'D', 'C', 'B', 'A'] },
    });
    openAt(MATRIX);
    expect(await screen.findByLabelText('Box 1, G: 1 person. High performance 65–100, high values 75–100.')).toBeInTheDocument();
    expect(boxEl(/^Box 9, C: 1 person\. Low performance 0–39, low values 0–54\.$/)).toBeInTheDocument();
    expect(ranked()).toEqual(RANKED);
  });

  it('titles a picked box’s list with its number, its name and how many — “6 Wild dog · 1 person” — in places with two forms, and “All boxes” with no number (AC-AA-61)', async () => {
    const title = (count: string) => screen.getByText(`· ${count}`).parentElement!.parentElement!;
    const first = openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(title('5 people').textContent).toBe('All boxes · 5 people');
    fireEvent.click(boxEl(/^Box 6, Wild dog:/));
    await waitFor(() => expect(param('box')).toBe('0'));
    expect(title('1 person').textContent).toBe('Box 6Wild dog · 1 person');
    expect(numberSeen(title('1 person'))).toBe('6');
    first.unmount();
    fake.matrix = twoForms();
    const second = openAt(`${MATRIX}?forms=fa,ft`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(title('3 places').textContent).toBe('All boxes · 3 places');
    second.unmount();
    screenSize.isMobile = true;
    openAt(`${MATRIX}?forms=fa,ft&box=6`);
    await screen.findByLabelText(/^Box 9, Dog:/);
    expect(title('1 place').textContent).toBe('Box 9Dog · 1 place');
  });
});

describe('Talent matrix — who isn’t placed', () => {
  it('counts the not placed with their reasons, “on this form”, and the counts follow the branch filter (AC-AA-26)', async () => {
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(notPlacedText()).toContain('5 staff aren’t placed: 4 haven’t been appraised on this form in the last 12 months · 1 has appraisals that don’t score both Performance and Values.');
    expect(screen.queryByText(/not set up for the matrix/)).toBeNull(); // that reason is gone (BR-AA-33)
    fireEvent.change(branchSelect(), { target: { value: 'b1' } });
    await waitFor(() => expect(param('branch')).toBe('b1'));
    expect(notPlacedText()).toContain('3 staff aren’t placed: 2 haven’t been appraised on this form in the last 12 months · 1 has appraisals that don’t score both Performance and Values.');
    expect(listed()).toEqual(['Ann', 'Cal', 'Eve']);
  });

  it('follows the position filter too', async () => {
    openAt(`${MATRIX}?position=Assistant`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(notPlacedText()).toContain('2 staff aren’t placed: 1 hasn’t been appraised on this form in the last 12 months · 1 has appraisals that don’t score both Performance and Values.');
    expect(listed()).toEqual(['Cal', 'Dee']);
  });

  it('tells a viewer they aren’t on their own matrix (AC-AA-21)', async () => {
    fake.matrix = matrixData({ selfExcluded: true });
    openAt(MATRIX);
    expect(await screen.findByText('You aren’t included on your own matrix.')).toBeInTheDocument();
  });

  it('offers “Check section tags” — to the ticked form’s tags, or the section tags with several ticked — only to whole-school HR, and only when someone’s appraisals don’t score both Performance and Values (AC-AA-44)', async () => {
    const first = openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(screen.getByRole('link', { name: 'Check section tags' })).toHaveAttribute('href', '/settings/talent-matrix/forms/fa');
    first.unmount();
    fake.matrix = twoForms();
    const several = openAt(`${MATRIX}?forms=fa,ft`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(screen.getByRole('link', { name: 'Check section tags' })).toHaveAttribute('href', '/settings/talent-matrix#section-tags');
    several.unmount();
    fake.matrix = matrixData({ notPlaced: NOT_PLACED.filter(o => o.reason === 'NOT_APPRAISED') });
    const second = openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(notPlacedText()).toContain('4 staff aren’t placed: 4 haven’t been appraised on this form in the last 12 months.');
    expect(screen.queryAllByRole('link')).toEqual([]); // nothing to fix in the tags
    second.unmount();
    fake.matrix = matrixData({ canEditSettings: false });
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(screen.queryAllByRole('link')).toEqual([]);
    expect(screen.queryByText('You aren’t included on your own matrix.')).toBeNull();
  });
});

describe('Talent matrix — the staff filter', () => {
  it('starts with “All staff”, ticked, then everyone the viewer may see — placed and not, A to Z, with their position — and the list doesn’t shrink when a branch is chosen (AC-AA-38, 39)', async () => {
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(staffPillLabel()).toBe('All');
    fireEvent.click(staffPill());
    expect(openRows()[0]).toEqual(['All staff']);
    expect(optionRow('All staff')).toHaveAttribute('aria-selected', 'true');
    expect(staffRows()).toEqual(ALL_STAFF_ROWS);
    expect(screen.getByRole('combobox', { name: 'Search staff' })).toBeInTheDocument(); // 10 people: a search box
    fireEvent.change(branchSelect(), { target: { value: 'b2' } });
    await waitFor(() => expect(param('branch')).toBe('b2'));
    expect(listed()).toEqual(['Ben', 'Dee']);
    expect(staffRows()).toEqual(ALL_STAFF_ROWS);
  });

  it('narrows the grid, counts and list to the picked staff, keeps the picks in the address and reads “Staff  2 selected” with their names as the tooltip (AC-AA-39, 40)', async () => {
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    fireEvent.click(staffPill());
    pick('Ben');
    await waitFor(() => expect(param('staff')).toBe('ben'));
    pick('Ann');
    await waitFor(() => expect(param('staff')).toBe('ben,ann'));
    expect(where.type).toBe('REPLACE');
    expect(optionRow('All staff')).toHaveAttribute('aria-selected', 'false');
    expect(listed()).toEqual(['Ann', 'Ben']);
    expect(boxEl(/^Box 1, Star: 1 person\./)).toBeInTheDocument();
    expect(boxEl(/^Box 3, Core team: 1 person\./)).toBeInTheDocument();
    expect(boxEl(/^Box 6, Wild dog: 0 people\./)).toBeInTheDocument();
    expect(notPlacedText()).toBeNull(); // both picks are placed
    closeList();
    expect(staffPillLabel()).toBe('2 selected');
    expect(staffPill()).toHaveAttribute('title', 'Ann, Ben');
    expect(screen.getByRole('button', { name: 'Clear staff filter' })).toBeInTheDocument();
  });

  it('reads “5 selected” with five picked and the name with one', async () => {
    const first = openAt(`${MATRIX}?staff=eve,dee,cal,ben,ann`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(staffPillLabel()).toBe('5 selected');
    expect(staffPill()).toHaveAttribute('title', 'Ann, Ben, Cal, Dee, Eve');
    first.unmount();
    openAt(`${MATRIX}?staff=ann`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(staffPillLabel()).toBe('Ann');
    expect(listed()).toEqual(['Ann']);
  });

  it('clears the picks from the “All staff” row and from the ✕ — the ✕ clears only Staff (AC-AA-39, AC-AA-57)', async () => {
    const first = openAt(`${MATRIX}?staff=ann,ben&branch=b1`);
    await screen.findByLabelText(/^Box 1, Star:/);
    fireEvent.click(staffPill());
    pick('All staff');
    await waitFor(() => expect(param('staff')).toBeNull());
    expect(param('branch')).toBe('b1');
    expect(listed()).toEqual(['Ann', 'Cal', 'Eve']);
    first.unmount();
    openAt(`${MATRIX}?staff=ann,ben&branch=b1&box=2`);
    await screen.findByLabelText(/^Box 1, Star:/);
    fireEvent.click(screen.getByRole('button', { name: 'Clear staff filter' }));
    await waitFor(() => expect(param('staff')).toBeNull());
    expect([param('branch'), param('box')]).toEqual(['b1', '2']);
    expect(staffPillLabel()).toBe('All');
    expect(document.activeElement).toBe(staffPill());
  });

  it('combines with the branch and position filters — only picks that match all show, none matching says so, and Clear filters clears all three (AC-AA-40)', async () => {
    openAt(`${MATRIX}?staff=ann,ben&position=Junior%20EI`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(listed()).toEqual(['Ann', 'Ben']);
    fireEvent.change(branchSelect(), { target: { value: 'b1' } });
    await waitFor(() => expect(param('branch')).toBe('b1'));
    expect(listed()).toEqual(['Ann']);
    expect(screen.getAllByLabelText(/^Box [3827], Core team: 0 people\./)).toHaveLength(4); // Ben is at Tebrau
    fireEvent.change(branchSelect(), { target: { value: 'b3' } });
    expect(await screen.findByText('No staff match these filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect([param('branch'), param('position'), param('staff')]).toEqual([null, null, null]));
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(listed()).toEqual(EVERYONE);
    expect(staffPillLabel()).toBe('All');
  });

  it('names picked staff who aren’t placed, A to Z, each with their own reason, beside the placed ones (AC-AA-41)', async () => {
    fake.matrix = matrixData({ selfExcluded: true });
    openAt(`${MATRIX}?staff=zed,ann,ida,fay`);
    await screen.findByLabelText(/^Box 1, Star: 1 person\./);
    expect(listed()).toEqual(['Ann']);
    expect(screen.getByText('Not placed: Fay — Performance and Values not both scored · Ida — not appraised on this form in the last 12 months · Zed — not appraised on this form in the last 12 months.')).toBeInTheDocument();
    expect(notPlacedText()).toBeNull(); // named, not counted
    expect(screen.getByRole('link', { name: 'Check section tags' })).toBeInTheDocument();
    expect(screen.queryByText('You aren’t included on your own matrix.')).toBeNull();
  });

  it('says “<name> isn’t on the matrix.” with just their reason when the only pick isn’t placed (AC-AA-41)', async () => {
    for (const [id, name, reason] of [
      ['zed', 'Zed', 'Not appraised on this form in the last 12 months.'],
      ['fay', 'Fay', 'Performance and Values not both scored.'],
    ]) {
      const page = openAt(`${MATRIX}?staff=${id}`);
      expect(await screen.findByText(`${name} isn’t on the matrix.`)).toBeInTheDocument();
      expect(screen.getByText(reason)).toBeInTheDocument();
      expect(screen.queryByText(/Not placed:/)).toBeNull();
      expect(screen.queryByText('No one is placed yet.')).toBeNull();
      expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
      page.unmount();
    }
  });

  it('says “None of these 3 staff are on the matrix.” with the A to Z list and no “Not placed:” when no pick is placed (AC-AA-41)', async () => {
    fake.matrix = matrixData({ selfExcluded: true });
    openAt(`${MATRIX}?staff=zed,fay,ida`);
    expect(await screen.findByText('None of these 3 staff are on the matrix.')).toBeInTheDocument();
    expect(screen.getByText('Fay — Performance and Values not both scored · Ida — not appraised on this form in the last 12 months · Zed — not appraised on this form in the last 12 months.')).toBeInTheDocument();
    expect(screen.queryByText(/Not placed:/)).toBeNull();
    expect(screen.queryByText('You aren’t included on your own matrix.')).toBeNull();
    expect(screen.queryAllByRole('row')).toEqual([]);
  });

  it('hides “You aren’t included on your own matrix.” while staff are picked, and shows it again once the picks are cleared (AC-AA-41)', async () => {
    fake.matrix = matrixData({ selfExcluded: true });
    openAt(`${MATRIX}?staff=ann,ben`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(screen.queryByText('You aren’t included on your own matrix.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear staff filter' }));
    await waitFor(() => expect(param('staff')).toBeNull());
    expect(screen.getByText('You aren’t included on your own matrix.')).toBeInTheDocument();
    expect(listed()).toEqual(EVERYONE);
  });

  it('ignores picks in the address that aren’t among the people listed — alone they leave “Staff  All”, beside a valid pick only that one counts (AC-AA-43)', async () => {
    const first = openAt(`${MATRIX}?staff=ghost,left-last-month`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(listed()).toEqual(EVERYONE);
    expect(staffPillLabel()).toBe('All');
    expect(screen.queryByRole('button', { name: 'Clear staff filter' })).toBeNull();
    expect(notPlacedText()).toContain('5 staff aren’t placed'); // counted, not named — the filter is off
    expect(screen.queryByText(/ghost|isn’t on the matrix|No staff match/)).toBeNull();
    first.unmount();
    openAt(`${MATRIX}?staff=ghost,ben`);
    await screen.findByLabelText(/^Box 3, Core team: 1 person\./);
    expect(listed()).toEqual(['Ben']);
    expect(staffPillLabel()).toBe('Ben');
  });

  it('opens with the same picks, period and picked box from the address — as after Back or a reload (AC-AA-42)', async () => {
    openAt(`${MATRIX}?period=year&staff=ann,dee&box=0`);
    expect(await screen.findByLabelText(/^Box 6, Wild dog: 1 person\./)).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(param('forms')).toBe('fa'));
    await settle();
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[null, 'year']]); // never Latest appraisal first, and no second request
    expect(periodSelect().value).toBe('year');
    expect([param('period'), param('staff'), param('box')]).toEqual(['year', 'ann,dee', '0']);
    expect(listed()).toEqual(['Dee']);
    expect(staffPillLabel()).toBe('2 selected');
  });
});

describe('Talent matrix — the Branch and Position filters', () => {
  it('reads “Branch  All” and “Position  All”, lists “All branches” / “All positions” first, and a set one shows its value with a ✕ that clears just it (AC-AA-57)', async () => {
    openAt(`${MATRIX}?staff=ann,cal`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect([pillValue(branchSelect()), pillValue(positionSelect())]).toEqual(['All', 'All']);
    expect([...branchSelect().options].map(o => o.textContent)).toEqual(['All branches', 'Skudai', 'Tebrau', 'Mutiara']);
    expect([...positionSelect().options].map(o => o.textContent)).toEqual(['All positions', 'Assistant', 'Cook', 'Junior EI']);
    expect(screen.queryByRole('button', { name: /Clear (branch|position) filter/ })).toBeNull();
    fireEvent.change(branchSelect(), { target: { value: 'b1' } });
    fireEvent.change(positionSelect(), { target: { value: 'Assistant' } });
    await waitFor(() => expect([param('branch'), param('position')]).toEqual(['b1', 'Assistant']));
    expect([pillValue(branchSelect()), pillValue(positionSelect())]).toEqual(['Skudai', 'Assistant']);
    expect(listed()).toEqual(['Cal']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear branch filter' }));
    await waitFor(() => expect(param('branch')).toBeNull());
    expect([param('position'), param('staff')]).toEqual(['Assistant', 'ann,cal']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear position filter' }));
    await waitFor(() => expect(param('position')).toBeNull());
    expect(param('staff')).toBe('ann,cal');
    expect(listed()).toEqual(['Ann', 'Cal']);
  });

  it('drops a branch or position in the address that isn’t among the choices — everyone shows, never “No staff match” (a deleted branch, an old link)', async () => {
    openAt(`${MATRIX}?branch=gone&position=Chef`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(listed()).toEqual(EVERYONE);
    expect(notPlacedText()).toContain('5 staff aren’t placed');
    expect(screen.queryByText('No staff match these filters.')).toBeNull();
    expect([branchSelect().value, positionSelect().value]).toEqual(['', '']);
    expect(screen.queryByRole('button', { name: /Clear (branch|position) filter/ })).toBeNull();
  });
});

describe('Talent matrix — the Period', () => {
  it('lists Latest appraisal, 12-month average, then the months under “One month”, newest first as “Nov 2026” — and opens on Latest appraisal, with no toggle (AC-AA-45)', async () => {
    fake.matrix = matrixData({ months: MONTHS3 });
    const first = openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(periodOptions()).toEqual(['Latest appraisal', '12-month average', 'One month: Nov 2026, Oct 2026, Mar 2025']);
    expect(periodSelect().value).toBe('latest');
    expect(periodText()).toBe('Latest appraisal');
    expect(param('period')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Latest appraisal' })).toBeNull();
    expect(screen.queryByRole('button', { name: '12-month average' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Clear period/ })).toBeNull(); // a choice, never a ✕
    expect(headers()).toContain('Appraisal');
    first.unmount();
    fake.matrix = matrixData({ months: [] });
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(periodOptions()).toEqual(['Latest appraisal', '12-month average']); // no months, no heading (AC-AA-48)
  });

  it('asks the server for a picked month, keeps it in the address and shows “Nov 2026” on the pill — picking Latest appraisal takes it out of the address (AC-AA-52)', async () => {
    fake.matrix = matrixData({ months: MONTHS3 });
    openAt(`${MATRIX}?forms=fa`);
    await screen.findByLabelText(/^Box 1, Star:/);
    fireEvent.change(periodSelect(), { target: { value: '2026-11' } });
    await waitFor(() => expect(param('period')).toBe('2026-11'));
    expect(where.type).toBe('REPLACE');
    await waitFor(() => expect(api.fetchTalentMatrix).toHaveBeenCalledWith(['fa'], '2026-11'));
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(periodText()).toBe('Nov 2026');
    fireEvent.change(periodSelect(), { target: { value: 'latest' } });
    await waitFor(() => expect(param('period')).toBeNull());
    expect(where.search).not.toContain('period');
    expect(periodText()).toBe('Latest appraisal');
  });

  it('keeps the branch, position, staff and picked box when the period changes (AC-AA-52)', async () => {
    fake.matrix = matrixData({ months: MONTHS3 });
    openAt(`${MATRIX}?forms=fa&branch=b1&position=Junior%20EI&staff=ann,eve&box=2`);
    expect(await screen.findByLabelText(/^Box 1, Star: 1 person\./)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(periodSelect(), { target: { value: '2026-10' } });
    await waitFor(() => expect(param('period')).toBe('2026-10'));
    expect(await screen.findByLabelText(/^Box 1, Star: 1 person\./)).toHaveAttribute('aria-pressed', 'true');
    expect([param('branch'), param('position'), param('staff'), param('box')]).toEqual(['b1', 'Junior EI', 'ann,eve', '2']);
    expect(listed()).toEqual(['Ann']);
    expect(staffPillLabel()).toBe('2 selected');
  });

  it('opens on the same form, month, branch and box from the address — as after Back or a reload (AC-AA-52)', async () => {
    fake.matrix = matrixData({ months: MONTHS3 });
    openAt(`${MATRIX}?forms=fa&period=2026-10&branch=b2&box=0`);
    expect(await screen.findByLabelText(/^Box 6, Wild dog: 1 person\./)).toHaveAttribute('aria-pressed', 'true');
    await settle();
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[['fa'], '2026-10']]);
    expect(periodSelect().value).toBe('2026-10');
    expect(periodText()).toBe('Oct 2026');
    expect(where.type).toBe('POP'); // nothing to rewrite
    expect(listed()).toEqual(['Dee']);
  });

  it('falls back to Latest appraisal for a month the server doesn’t list — rewriting the address in place, with no error and no second request (AC-AA-52)', async () => {
    fake.matrix = matrixData({ months: MONTHS3 });
    const first = openAt(`${MATRIX}?forms=fa&period=2026-01&branch=b1`);
    await screen.findByLabelText(/^Box 1, Star:/);
    await waitFor(() => expect(param('period')).toBeNull());
    expect(where.type).toBe('REPLACE');
    expect(param('branch')).toBe('b1');
    expect(periodSelect().value).toBe('latest');
    expect(periodText()).toBe('Latest appraisal');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Jan 2026/)).toBeNull();
    await settle();
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[['fa'], '2026-01']]);
    first.unmount();
    api.fetchTalentMatrix.mockClear();
    openAt(`${MATRIX}?forms=fa&period=2026-13`); // not a month at all: never sent to the server
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[['fa'], 'latest']]);
    expect(periodSelect().value).toBe('latest');
    await waitFor(() => expect(param('period')).toBeNull()); // and the address is put right
  });

  it('in a month, drops the Appraisal column and names the month in the not-appraised reason, counted and named (AC-AA-51)', async () => {
    fake.matrix = matrixData({ months: MONTHS3, notPlaced: NOT_PLACED.filter(o => o.teacherId !== 'ida') });
    const first = openAt(`${MATRIX}?forms=fa&period=2026-11`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(notPlacedText()).toContain('4 staff aren’t placed: 3 haven’t been appraised on this form in Nov 2026 · 1 has appraisals that don’t score both Performance and Values.');
    expect(headers()).toEqual(['Staff', 'Position', 'Performance', 'Values', 'Box', '']);
    expect(screen.queryByText('Nov 2026', { selector: 'td' })).toBeNull();
    first.unmount();
    openAt(`${MATRIX}?forms=fa&period=2026-11&staff=zed`);
    expect(await screen.findByText('Zed isn’t on the matrix.')).toBeInTheDocument();
    expect(screen.getByText('Not appraised on this form in Nov 2026.')).toBeInTheDocument();
  });

  it('says “No one was appraised on this form in Nov 2026.” when no one was — no count line under it, the self note kept — and “on these forms” with two ticked', async () => {
    fake.matrix = matrixData({ months: MONTHS3, points: [], selfExcluded: true, notPlaced: NOT_PLACED.filter(o => o.reason === 'NOT_APPRAISED') });
    const first = openAt(`${MATRIX}?forms=fa&period=2026-11&branch=b1`);
    expect(await screen.findByText('No one was appraised on this form in Nov 2026.')).toBeInTheDocument();
    expect(notPlacedText()).toBeNull();
    expect(screen.getByText('You aren’t included on your own matrix.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument(); // a branch is chosen
    first.unmount();
    fake.matrix = twoForms({ months: MONTHS3, points: [], notPlaced: [np('zed', 'Zed', 'NOT_APPRAISED', 'Junior EI', 'b1')] });
    openAt(`${MATRIX}?forms=fa,ft&period=2026-11`);
    expect(await screen.findByText('No one was appraised on these forms in Nov 2026.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });

  it('says “No one is placed for Nov 2026.” with the counts under it when someone has unscored appraisals that month', async () => {
    fake.matrix = matrixData({ months: MONTHS3, points: [], notPlaced: [np('zed', 'Zed', 'NOT_APPRAISED', 'Junior EI', 'b1'), np('fay', 'Fay', 'NOT_SCORED', 'Assistant', 'b1')] });
    openAt(`${MATRIX}?forms=fa&period=2026-11`);
    expect(await screen.findByText('No one is placed for Nov 2026.')).toBeInTheDocument();
    expect(notPlacedText()).toContain('2 staff aren’t placed: 1 hasn’t been appraised on this form in Nov 2026 · 1 has appraisals that don’t score both Performance and Values.');
    expect(screen.getByRole('link', { name: 'Check section tags' })).toBeInTheDocument();
  });
});

describe('Talent matrix — the Form', () => {
  it('lists the set-up forms in the server’s order after “Select all”, the retired one as “(retired)”, and opens on the first alone — “Form  Assistant appraisal”, no ✕, no “All” row (AC-AA-53)', async () => {
    fake.matrix = matrixData({ formList: [FA, FT, FO] });
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    await waitFor(() => expect(param('forms')).toBe('fa'));
    expect(where.type).toBe('REPLACE');
    expect(formsPill()).toHaveAccessibleName('Form: Assistant appraisal');
    expect(screen.queryByRole('button', { name: /Clear form/ })).toBeNull();
    fireEvent.click(formsPill());
    expect(openRows()).toEqual([['Select all'], ['Assistant appraisal'], ['Teacher appraisal'], ['Teacher appraisal 2025 (retired)']]);
    expect(optionRow('Assistant appraisal')).toHaveAttribute('aria-selected', 'true');
    expect(optionRow('Assistant appraisal')).not.toHaveAttribute('aria-disabled'); // it can come off
    expect(within(listbox()).queryByText(/all shown|All forms/)).toBeNull();
    await settle();
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[null, 'latest']]);
  });

  it('ticks a second form — the address keeps both in the list’s order, the pill reads “Forms  2 selected” with both names as its tooltip (AC-AA-53)', async () => {
    fake.matrix = matrixData({ formList: [FA, FT, FO] });
    openAt(`${MATRIX}?forms=ft`);
    await waitFor(() => expect(formsPill()).toHaveAccessibleName('Form: Teacher appraisal'));
    fireEvent.click(formsPill());
    pick('Assistant appraisal');
    await waitFor(() => expect(param('forms')).toBe('fa,ft')); // the list's order, not the order ticked
    expect(where.type).toBe('REPLACE');
    await waitFor(() => expect(api.fetchTalentMatrix).toHaveBeenCalledWith(['fa', 'ft'], 'latest'));
    closeList();
    expect(formsPill()).toHaveAccessibleName('Forms: 2 selected');
    expect(formsPill()).toHaveAttribute('title', 'Assistant appraisal, Teacher appraisal');
    fireEvent.click(formsPill());
    pick('Teacher appraisal');
    await waitFor(() => expect(param('forms')).toBe('fa'));
    expect(formsPill()).toHaveAccessibleName('Form: Assistant appraisal');
  });

  it('ticks every form with “Select all” — and unticks them all with it again, leaving “Form  None” and the empty grid (AC-AA-53)', async () => {
    fake.matrix = matrixData({ formList: [FA, FT, FO] });
    openAt(`${MATRIX}?forms=ft`);
    await waitFor(() => expect(formsPill()).toHaveAccessibleName('Form: Teacher appraisal'));
    fireEvent.click(formsPill());
    pick('Select all');
    await waitFor(() => expect(param('forms')).toBe('fa,ft,fo'));
    await waitFor(() => expect(api.fetchTalentMatrix).toHaveBeenCalledWith(['fa', 'ft', 'fo'], 'latest'));
    expect(optionRow('Select all')).toHaveAttribute('aria-selected', 'true');
    expect(formsPill()).toHaveAccessibleName('Forms: 3 selected');
    expect(formsPill()).toHaveAttribute('title', 'Assistant appraisal, Teacher appraisal, Teacher appraisal 2025 (retired)');
    pick('Select all');
    await waitFor(() => expect(param('forms')).toBe('none'));
    expect(await screen.findByText(NO_FORM)).toBeInTheDocument();
    expect(formsPill()).toHaveAccessibleName('Form: None');
    expect(api.fetchTalentMatrix).toHaveBeenLastCalledWith([], 'latest');
  });

  it('keeps the grid with no form ticked — the nine boxes at 0, “No form is ticked…”, no people list, no count line — kept as forms=none (AC-AA-53, BR-AA-57, 58)', async () => {
    fake.matrix = matrixData({ selfExcluded: true });
    openAt(`${MATRIX}?forms=fa&box=2&branch=b1&staff=ann`);
    expect(await screen.findByLabelText(/^Box 1, Star: 1 person\./)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(formsPill());
    pick('Assistant appraisal'); // the last one ticked — it can come off
    await waitFor(() => expect(param('forms')).toBe('none'));
    expect(await screen.findByText(NO_FORM)).toBeInTheDocument();
    expect(api.fetchTalentMatrix).toHaveBeenLastCalledWith([], 'latest');
    // The nine named boxes stay, each empty and nothing to pick; the box waits in the address until a form is ticked.
    for (const name of ['Box 6, Wild dog', 'Box 1, Star', 'Box 9, Dog', 'Box 5, Rabbit']) expect(boxEl(new RegExp(`^${name}: 0 people\\.`))).toHaveAttribute('role', 'img');
    expect(screen.getAllByLabelText(/^Box [38427], core team ?: 0 people\./i)).toHaveLength(5);
    expect(screen.queryByRole('button', { pressed: true })).toBeNull();
    expect(screen.queryAllByRole('row')).toEqual([]);
    expect(screen.queryByText(/All boxes|Show all boxes|No one in /)).toBeNull(); // no people list, not even an empty one
    expect(screen.queryByText(/aren’t placed|isn’t placed|You aren’t included|isn’t on the matrix|No one is placed/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Check section tags' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    expect([param('box'), param('branch'), param('staff')]).toEqual(['2', 'b1', 'ann']);
    // Forms still opens; the who-filters have nothing to pick, with no reason line (the grid says why).
    expect(formsPill()).toBeEnabled();
    expect(formsPill()).toHaveAccessibleName('Form: None');
    expect(optionRow('Assistant appraisal')).toHaveAttribute('aria-selected', 'false');
    closeList();
    expect(branchSelect()).toBeDisabled();
    expect(positionSelect()).toBeDisabled();
    expect(staffPill()).toBeDisabled();
    expect(staffPillLabel()).toBe('All');
    expect(pillValue(branchSelect())).toBe('All');
    expect(reasonLine()).toBeNull();
    for (const el of [branchSelect(), positionSelect(), staffPill()]) expect(el).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByRole('button', { name: /Clear (branch|staff) filter/ })).toBeNull();
    // Ticking a form brings back everything that waited in the address.
    fireEvent.click(formsPill());
    pick('Assistant appraisal');
    await waitFor(() => expect(param('forms')).toBe('fa'));
    expect(await screen.findByLabelText(/^Box 1, Star: 1 person\./)).toHaveAttribute('aria-pressed', 'true');
    expect(listed()).toEqual(['Ann']);
  });

  it('opens with no form ticked from forms=none — after Back or a reload — asking for none and ticking nothing by itself (AC-AA-53, BR-AA-58)', async () => {
    fake.matrix = matrixData({ months: MONTHS3 });
    openAt(`${MATRIX}?forms=none&period=2026-11`);
    expect(await screen.findByText(NO_FORM)).toBeInTheDocument();
    await settle();
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[[], '2026-11']]);
    expect(param('forms')).toBe('none'); // the server answered none — nothing to rewrite
    expect(param('period')).toBeNull(); // no month to list without a form: Latest appraisal
    expect(periodOptions()).toEqual(['Latest appraisal', '12-month average']);
    expect(formsPill()).toHaveAccessibleName('Form: None');
    expect(screen.queryAllByRole('row')).toEqual([]);
    expect(screen.queryByText(/All boxes|No one in /)).toBeNull();
  });

  it('drops forms in the address that aren’t listed — keeping the listed one, or the first form when none is left — rewriting the address in place with no second request (AC-AA-53)', async () => {
    fake.matrix = matrixData({ formList: [FA, FT, FO] });
    const first = openAt(`${MATRIX}?forms=ft,ghost&branch=b1`);
    await waitFor(() => expect(param('forms')).toBe('ft'));
    expect(where.type).toBe('REPLACE');
    expect(param('branch')).toBe('b1');
    await waitFor(() => expect(formsPill()).toHaveAccessibleName('Form: Teacher appraisal'));
    expect(screen.queryByRole('alert')).toBeNull();
    await settle();
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[['ft', 'ghost'], 'latest']]);
    first.unmount();
    api.fetchTalentMatrix.mockClear();
    openAt(`${MATRIX}?forms=ghost,nope`);
    await waitFor(() => expect(param('forms')).toBe('fa'));
    await waitFor(() => expect(formsPill()).toHaveAccessibleName('Form: Assistant appraisal'));
    await settle();
    expect(api.fetchTalentMatrix.mock.calls).toEqual([[['ghost', 'nope'], 'latest']]);
  });

  it('keeps the forms just ticked on the pill while the new matrix loads, with the period, branch and staff filters kept', async () => {
    fake.matrix = matrixData({ formList: [FA, FT, FO] });
    const release = holdWhen(forms => !!forms?.includes('ft'));
    openAt(`${MATRIX}?forms=fa&branch=b1&staff=ann`);
    await screen.findByLabelText(/^Box 1, Star:/);
    fireEvent.click(formsPill());
    pick('Teacher appraisal');
    await waitFor(() => expect(param('forms')).toBe('fa,ft'));
    expect(await screen.findByRole('status', { name: 'Loading' })).toBeInTheDocument();
    closeList();
    expect(formsPill()).toHaveAccessibleName('Forms: 2 selected'); // not the last answer's one form
    expect(branchSelect().value).toBe('b1');
    expect(staffPillLabel()).toBe('Ann');
    expect(periodSelect().value).toBe('latest');
    release(['fa', 'ft'], 'latest');
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(formsPill()).toHaveAccessibleName('Forms: 2 selected');
    expect([param('forms'), param('branch'), param('staff')]).toEqual(['fa,ft', 'b1', 'ann']);
  });

  it('falls back to Latest appraisal when the forms change and the picked month is no longer listed, keeping the branch (AC-AA-52)', async () => {
    fake.matrix = matrixData({ formList: [FA, FT], points: [...POINTS, pt('hal', 'Hal', 2, 'b1', 'Junior EI', 90, 90, 'ft')] });
    fake.monthsByForm = { fa: ['2026-11', '2026-10'], ft: ['2026-06'] };
    openAt(`${MATRIX}?forms=fa&period=2026-10&branch=b1`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(periodOptions()).toEqual(['Latest appraisal', '12-month average', 'One month: Nov 2026, Oct 2026']);
    fireEvent.click(formsPill());
    pick('Teacher appraisal');
    await waitFor(() => expect(api.fetchTalentMatrix).toHaveBeenCalledWith(['fa', 'ft'], '2026-10'));
    await waitFor(() => expect(periodOptions()).toEqual(['Latest appraisal', '12-month average', 'One month: Nov 2026, Oct 2026, Jun 2026']));
    expect(periodText()).toBe('Oct 2026');
    pick('Assistant appraisal');
    await waitFor(() => expect(api.fetchTalentMatrix).toHaveBeenCalledWith(['ft'], '2026-10'));
    await waitFor(() => expect(param('period')).toBeNull());
    expect([param('forms'), param('branch')]).toEqual(['ft', 'b1']);
    expect(periodSelect().value).toBe('latest');
    expect(periodOptions()).toEqual(['Latest appraisal', '12-month average', 'One month: Jun 2026']);
    await settle();
    expect(api.fetchTalentMatrix).not.toHaveBeenCalledWith(['ft'], 'latest'); // the answer was reused, not asked for again
  });

  it('lays the filters out as one wrapping row in two groups — Form · Period, then Branch · Position · Staff — with the reasons line under it', async () => {
    fake.matrix = matrixData({ formList: [FA] });
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    await waitFor(() => expect(reasonLine()).not.toBeNull());
    const groupOf = (el: HTMLElement, up: number) => { let e = el; for (let i = 0; i < up; i++) e = e.parentElement!; return e; };
    const what = groupOf(formsPill(), 2); // button → its pill → the group
    const who = groupOf(branchSelect(), 2); // select → its pill → the group
    expect(groupOf(periodSelect(), 2)).toBe(what);
    expect(groupOf(positionSelect(), 2)).toBe(who);
    expect(groupOf(staffPill(), 2)).toBe(who);
    expect([what.children.length, who.children.length]).toEqual([2, 3]);
    expect([what.style.flexWrap, who.style.flexWrap, what.style.gap]).toEqual(['wrap', 'wrap', '8px']);
    const row = what.parentElement!;
    expect(who.parentElement).toBe(row);
    expect([row.style.flexWrap, row.style.columnGap, row.style.rowGap]).toEqual(['wrap', '16px', '8px']);
    expect(row.nextElementSibling).toBe(reasonLine()!.parentElement); // the line sits under the bar
    expect(row.parentElement!.style.flexDirection).toBe('column');
  });
});

describe('Talent matrix — two or more forms', () => {
  it('shows someone on two ticked forms twice — a place per form, each in its own box — counting “places”, saying so above the reasons, with the form under each name (AC-AA-54)', async () => {
    fake.matrix = twoForms();
    openAt(`${MATRIX}?forms=fa,ft`);
    expect(await screen.findByLabelText(/^Box 1, Star: 1 place\. High performance/)).toBeInTheDocument();
    expect(boxEl(/^Box 9, Dog: 1 place\. Low performance/)).toBeInTheDocument();
    expect(boxEl(/^Box 3, Core team: 1 place\./)).toBeInTheDocument();
    expect(boxEl(/^Box 6, Wild dog: 0 places\./)).toBeInTheDocument();
    expect(notPlacedText()).toBe('1 staff is placed twice, once per form. 2 staff aren’t placed: 1 hasn’t been appraised on any of these forms in the last 12 months · 1 has appraisals that don’t score both Performance and Values. Check section tags ');
    expect(listedWithForm()).toEqual([['Ann', 'Assistant appraisal'], ['Ann', 'Teacher appraisal'], ['Ben', 'Teacher appraisal']]);
  });

  it('opens the appraisal of the place picked — the Teacher appraisal place opens the Teacher appraisal (AC-AA-54)', async () => {
    fake.matrix = twoForms();
    openAt(`${MATRIX}?forms=fa,ft`);
    await screen.findByLabelText(/^Box 1, Star:/);
    const annTeacher = screen.getAllByRole('row').slice(1)[1];
    fireEvent.click(within(annTeacher).getByRole('button', { name: 'Open appraisal' }));
    expect(await screen.findByText('Opened a-ann-ft')).toBeInTheDocument();
  });

  it('with one form ticked, shows the same person once, counted as “people”, with no form line (AC-AA-54)', async () => {
    fake.matrix = twoForms();
    openAt(`${MATRIX}?forms=fa`);
    expect(await screen.findByLabelText(/^Box 1, Star: 1 person\./)).toBeInTheDocument();
    expect(boxEl(/^Box 9, Dog: 0 people\./)).toBeInTheDocument();
    expect(listedWithForm()).toEqual([['Ann', null]]);
    expect(screen.queryByText(/placed twice/)).toBeNull();
    expect(notPlacedText()).toContain('1 hasn’t been appraised on this form in the last 12 months');
  });

  it('writes someone with two places in one box once, as “Ann (2)”, and counts places in “and 2 more”', async () => {
    fake.matrix = twoForms({
      notPlaced: [],
      points: [
        pt('dee', 'Dee', 2, 'b1', 'Assistant', 90, 90, 'fa'), pt('ann', 'Ann', 2, 'b1', 'Junior EI', 85, 85, 'fa'), pt('ben', 'Ben', 2, 'b1', 'Junior EI', 85, 85, 'fa'),
        pt('cal', 'Cal', 2, 'b1', 'Assistant', 85, 85, 'fa'), pt('ann', 'Ann', 2, 'b1', 'Junior EI', 82, 82, 'ft'), pt('dee', 'Dee', 2, 'b1', 'Assistant', 81, 81, 'ft'),
      ],
    });
    openAt(`${MATRIX}?forms=fa,ft`);
    const star = await screen.findByLabelText(/^Box 1, Star: 6 places\./);
    expect(star.textContent).toContain('Ann (2), Ben, Cal and 2 more');
    expect(notPlacedText()).toBeNull();
    expect(screen.getByText('2 staff are placed twice, once per form.')).toBeInTheDocument();
  });

  it('says “placed more than once” when someone has a place on three ticked forms', async () => {
    fake.matrix = twoForms({ forms: ['fa', 'ft', 'fo'], notPlaced: [], points: [
      pt('ann', 'Ann', 2, 'b1', 'Junior EI', 85, 85, 'fa'), pt('ann', 'Ann', 6, 'b1', 'Junior EI', 50, 50, 'ft'), pt('ann', 'Ann', 4, 'b1', 'Junior EI', 70, 70, 'fo'),
    ] });
    openAt(`${MATRIX}?forms=fa,ft,fo`);
    await screen.findByLabelText(/^Box 1, Star: 1 place\./);
    expect(screen.getByText('1 staff is placed more than once, once per form.')).toBeInTheDocument();
    expect(listedWithForm().map(r => r[1])).toEqual(['Assistant appraisal', 'Teacher appraisal', 'Teacher appraisal 2025 (retired)']);
  });

  it('lists each person once in the staff filter however many places they have, and picking them shows all their places (AC-AA-55)', async () => {
    fake.matrix = twoForms();
    openAt(`${MATRIX}?forms=fa,ft`);
    await screen.findByLabelText(/^Box 1, Star:/);
    fireEvent.click(staffPill());
    expect(staffRows()).toEqual([['Ann', 'Junior EI'], ['Ben', 'Junior EI'], ['Fay', 'Assistant · not placed'], ['Zed', 'Junior EI · not placed']]);
    pick('Ann');
    await waitFor(() => expect(param('staff')).toBe('ann'));
    expect(listedWithForm()).toEqual([['Ann', 'Assistant appraisal'], ['Ann', 'Teacher appraisal']]);
  });

  it('keeps each person’s rows together when two staff share a name, in name order', async () => {
    fake.matrix = twoForms({ notPlaced: [], points: [
      pt('ann1', 'Ann', 2, 'b1', 'Junior EI', 85, 85, 'fa'), pt('ann2', 'Ann', 2, 'b1', 'Cook', 85, 85, 'fa'), pt('ann1', 'Ann', 6, 'b1', 'Junior EI', 50, 50, 'ft'),
    ] });
    openAt(`${MATRIX}?forms=fa,ft`);
    await screen.findByLabelText(/^Box 1, Star:/);
    const rows = screen.getAllByRole('row').slice(1).map(r => { const c = within(r).getAllByRole('cell'); return `${c[0].textContent} · ${c[1].textContent}`; });
    expect(rows).toEqual(['AnnAssistant appraisal · Junior EI', 'AnnTeacher appraisal · Junior EI', 'AnnAssistant appraisal · Cook']);
  });

  it('on a phone, puts the form under the name on each card, and in a month drops “· Nov 2026” from the scores', async () => {
    screenSize.isMobile = true;
    fake.matrix = twoForms({ months: MONTHS3 });
    const cards = () => within(screen.getByRole('list')).getAllByRole('button').map(b => [...(b.children[0] as HTMLElement).children].map(c => c.textContent));
    const first = openAt(`${MATRIX}?forms=fa,ft`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(cards()[0]).toEqual(['Ann', 'Assistant appraisal', 'Box 1Star · Junior EI', 'Performance 85 · Values 85 · Nov 2026']);
    first.unmount();
    openAt(`${MATRIX}?forms=fa,ft&period=2026-11`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(cards()[1]).toEqual(['Ann', 'Teacher appraisal', 'Box 9Dog · Junior EI', 'Performance 50 · Values 50']);
  });
});

describe('Talent matrix — the 12-month average on a phone', () => {
  it('says “average of 3” on a card whose place averages three appraisals — only in the 12-month average, and not for just one', async () => {
    screenSize.isMobile = true;
    fake.matrix = matrixData({ points: [{ ...POINTS[0], count: 3 }, POINTS[1]], notPlaced: [] });
    const scores = () => within(screen.getByRole('list')).getAllByRole('button').map(b => (b.children[0] as HTMLElement).lastElementChild!.textContent);
    const first = openAt(`${MATRIX}?forms=fa&period=year`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(scores()).toEqual(['Performance 90 · Values 85 · Nov 2026 · average of 3', 'Performance 85 · Values 70 · Nov 2026']);
    first.unmount();
    openAt(`${MATRIX}?forms=fa`);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(scores()[0]).toBe('Performance 90 · Values 85 · Nov 2026');
  });
});

describe('Talent matrix — empty and not set up', () => {
  it('says it isn’t set up, and offers whole-school HR the way to fix what is missing — the box names, the section tags, or both (AC-AA-19)', async () => {
    const blank = { ...matrixData().setting, boxes: Array(9).fill('') };
    fake.matrix = matrixData({ configured: false, notSetUp: 'NO_NAMES_OR_FORM', points: [], notPlaced: [], setting: blank });
    const first = openAt(MATRIX);
    expect(await screen.findByText('The Talent matrix isn’t set up yet.')).toBeInTheDocument();
    expect(screen.getByText('Name the nine boxes and tag the Performance and Values sections of your appraisal forms.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Set up Talent matrix' })).toHaveAttribute('href', '/settings/talent-matrix');
    expect(screen.queryByRole('button', { name: /^Forms?: / })).toBeNull(); // no filters on a matrix that isn't there
    first.unmount();
    fake.matrix = matrixData({ configured: false, notSetUp: 'NO_NAMES', points: [], notPlaced: [], setting: blank });
    const names = openAt(MATRIX);
    expect(await screen.findByText('Name the nine boxes.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Name boxes' })).toHaveAttribute('href', '/settings/talent-matrix');
    names.unmount();
    fake.matrix = matrixData({ configured: false, notSetUp: 'NO_FORM_BOTH_AXES', points: [], notPlaced: [] });
    openAt(MATRIX);
    expect(await screen.findByText('No live appraisal form has both a Performance and a Values section tagged (a draft form counts once it’s live).')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tag sections' })).toHaveAttribute('href', '/settings/talent-matrix#section-tags');
  });

  it('tells a manager to ask HR, with no link (AC-AA-19)', async () => {
    fake.matrix = matrixData({ configured: false, notSetUp: 'NO_NAMES', canEditSettings: false, points: [], notPlaced: [] });
    openAt(MATRIX);
    expect(await screen.findByText('Ask HR to set it up.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says no staff match the filters, with a way to clear them', async () => {
    openAt(`${MATRIX}?branch=b3`);
    expect(await screen.findByText('No staff match these filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(param('branch')).toBeNull());
    expect(await screen.findByLabelText(/^Box 1, Star:/)).toBeInTheDocument();
  });

  it('says “No one in Wild dog with these filters.” when a filter empties the picked box', async () => {
    openAt(`${MATRIX}?box=0&branch=b1`);
    expect(await screen.findByText('No one in Wild dog with these filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all boxes' }));
    await waitFor(() => expect(param('box')).toBeNull());
    expect(listed()).toEqual(['Ann', 'Cal', 'Eve']);
  });

  it('says so when no one is placed, still giving the not-placed counts', async () => {
    fake.matrix = matrixData({ points: [] });
    openAt(MATRIX);
    expect(await screen.findByText('No one is placed yet.')).toBeInTheDocument();
    expect(notPlacedText()).toContain('5 staff aren’t placed');
  });
});

describe('Talent matrix — filters with one choice or none', () => {
  const ONE_BRANCH = async () => ({ company_branches: [{ id: 'b1', name: 'Skudai' }] });
  const NO_BRANCHES = async () => ({ company_branches: [] });

  it('keeps every filter on with one choice — the one form, branch, position and person can be picked — saying why in a line under the bar (AC-AA-57)', async () => {
    api.fetchSettings.mockImplementationOnce(ONE_BRANCH);
    fake.matrix = matrixData({ formList: [FA], points: POINTS.slice(0, 1), notPlaced: [] });
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    await waitFor(() => expect(reasonLine()?.textContent).toBe('Only one form is set up for the matrix. The school has one branch. Only Ann is on this form.'));
    expect(reasonLine()!.parentElement!.tagName).toBe('P');
    for (const el of [formsPill(), periodSelect(), branchSelect(), positionSelect(), staffPill()]) {
      expect(el).toBeEnabled();
      expect(el).not.toHaveAttribute('aria-describedby'); // the reason only points from a pill that's off
    }
    expect(formsPill()).toHaveAccessibleName('Form: Assistant appraisal');
    expect([...branchSelect().options].map(o => o.textContent)).toEqual(['All branches', 'Skudai']);
    expect([...positionSelect().options].map(o => o.textContent)).toEqual(['All positions', 'Junior EI']);
    // The one branch, position and person can each be picked.
    fireEvent.change(branchSelect(), { target: { value: 'b1' } });
    fireEvent.change(positionSelect(), { target: { value: 'Junior EI' } });
    await waitFor(() => expect([param('branch'), param('position')]).toEqual(['b1', 'Junior EI']));
    expect(screen.getByRole('button', { name: 'Clear branch filter' })).toBeInTheDocument();
    fireEvent.click(staffPill());
    expect(openRows()).toEqual([['All staff'], ['Ann', 'Junior EI']]);
    pick('Ann');
    await waitFor(() => expect(param('staff')).toBe('ann'));
    expect(listed()).toEqual(['Ann']);
    // The one form can come off too.
    closeList();
    fireEvent.click(formsPill());
    expect(openRows()).toEqual([['Assistant appraisal']]); // one form: no "Select all"
    pick('Assistant appraisal');
    await waitFor(() => expect(param('forms')).toBe('none'));
  });

  it('turns off only a filter with nothing to pick — greyed, “All”, its reason as the tooltip and read out from the line (AC-AA-57)', async () => {
    api.fetchSettings.mockImplementationOnce(NO_BRANCHES);
    fake.matrix = matrixData({ points: [], notPlaced: [] });
    openAt(MATRIX);
    expect(await screen.findByText('There’s no one to show yet.')).toBeInTheDocument();
    await waitFor(() => expect(reasonLine()?.textContent).toBe('No branches are set up. No one is on this form yet.'));
    const line = reasonLine()!.parentElement!;
    expect(line.id).not.toBe('');
    expect(formsPill()).toBeEnabled();
    expect(branchSelect()).toBeDisabled();
    expect(branchSelect().parentElement).toHaveAttribute('title', 'No branches are set up.');
    expect(branchSelect().parentElement).toHaveClass('pill-select--disabled');
    expect(pillValue(branchSelect())).toBe('All');
    expect(positionSelect()).toBeDisabled();
    expect(positionSelect().parentElement).toHaveAttribute('title', 'No one is on this form yet.');
    expect(staffPill()).toBeDisabled();
    expect(staffPillLabel()).toBe('All');
    expect(staffPill().parentElement).toHaveAttribute('title', 'No one is on this form yet.');
    for (const el of [branchSelect(), positionSelect(), staffPill()]) expect(el.getAttribute('aria-describedby')).toBe(line.id);
    expect(formsPill()).not.toHaveAttribute('aria-describedby');
  });

  it('keeps usable filters on beside one that is off, and reads out no reason for them', async () => {
    fake.matrix = matrixData({ points: POINTS.map(p => ({ ...p, position: null })), notPlaced: [] });
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    await waitFor(() => expect(reasonLine()?.textContent).toBe('No one on this form has a position.'));
    expect(branchSelect()).toBeEnabled();
    expect(branchSelect()).not.toHaveAttribute('aria-describedby');
    expect(staffPill()).toBeEnabled();
    expect(staffPill()).not.toHaveAttribute('aria-describedby');
    expect(positionSelect()).toBeDisabled();
    expect(positionSelect().parentElement).toHaveAttribute('title', 'No one on this form has a position.');
  });

  it('ignores a branch, position or staff pick in the address while that filter is off — everyone shows (AC-AA-57)', async () => {
    api.fetchSettings.mockImplementationOnce(NO_BRANCHES);
    fake.matrix = matrixData({ points: POINTS.map(p => ({ ...p, position: null })), notPlaced: [] });
    const first = openAt(`${MATRIX}?branch=b1&position=Assistant`);
    await screen.findByLabelText(/^Box 1, Star:/);
    await waitFor(() => expect(branchSelect()).toBeDisabled());
    expect(listed()).toEqual(EVERYONE);
    expect([branchSelect().value, positionSelect().value]).toEqual(['', '']);
    expect(screen.queryByText('No staff match these filters.')).toBeNull();
    expect(screen.queryByRole('button', { name: /Clear filters|Clear (branch|position) filter/ })).toBeNull();
    first.unmount();
    fake.matrix = matrixData({ points: [], notPlaced: [], selfExcluded: true });
    openAt(`${MATRIX}?staff=ann`);
    expect(await screen.findByText('There’s no one to show yet.')).toBeInTheDocument();
    expect(staffPill()).toBeDisabled();
    expect(staffPillLabel()).toBe('All');
    expect(screen.queryByRole('button', { name: 'Clear staff filter' })).toBeNull();
    expect(screen.queryByText(/isn’t on the matrix/)).toBeNull();
  });

  it('turns Form, Position and Staff off with no reason while the matrix first loads, so a wrong “No one is on this form” never flashes', async () => {
    const release = holdWhen(() => true);
    openAt(MATRIX);
    await waitFor(() => expect(staffPill()).toBeDisabled());
    expect(formsPill()).toBeDisabled();
    expect(positionSelect()).toBeDisabled();
    expect(staffPill().parentElement).not.toHaveAttribute('title');
    for (const el of [formsPill(), staffPill(), positionSelect()]) expect(el).not.toHaveAttribute('aria-describedby'); // no reason to point at
    expect(screen.queryByText(/No one is on|Only .* is on|position is/)).toBeNull();
    release(null, 'latest');
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(staffPill()).toBeEnabled();
    expect(positionSelect()).toBeEnabled();
    expect(formsPill()).toBeEnabled();
  });
});

describe('Talent matrix — the Branch filter while the branches load', () => {
  it('keeps Branch off with no reason until the branches are in — never a wrong “No branches are set up.” — then turns it on', async () => {
    let answer!: (v: unknown) => void;
    api.fetchSettings.mockImplementationOnce(() => new Promise(r => { answer = r; }) as never);
    openAt(MATRIX);
    await screen.findByLabelText(/^Box 1, Star:/);
    expect(branchSelect()).toBeDisabled();
    expect(branchSelect().parentElement).not.toHaveAttribute('title');
    expect(branchSelect()).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(/branch/i, { selector: 'p > span' })).toBeNull();
    answer({ company_branches: [{ id: 'b1', name: 'Skudai' }, { id: 'b2', name: 'Tebrau' }] });
    await waitFor(() => expect(branchSelect()).toBeEnabled());
  });
});
