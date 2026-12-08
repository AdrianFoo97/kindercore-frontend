import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import { MATRIX_SETTING_KEY, talentMatrixKey, type MatrixAxis, type MatrixForm, type MatrixSettingView } from '../../api/appraisalAnalysis.js';

// Settings → Talent matrix → one form's own page (appraisal-analysis.md BR-AA-12..15, 21, 38, 41, 62..64; AC-AA-2, 3, 4, 5,
// 30, 32, 33, 58, 59, 60; ADR 0030), drawn for real with the server calls faked: each section's tag and weight, how the
// tagged sections add up, what is new, saving this form alone (no box names needed), the form having changed meanwhile
// (409 and Reload), leaving with unsaved tags, and the loading / not-found states. The main page is
// talentMatrixSettingsPage.test.tsx.

type Tags = Record<string, MatrixAxis>;
const EI: MatrixForm = {
  familyId: 'fa', name: 'Monthly EI appraisal', status: 'ACTIVE', sections: ['KPI', 'Lesson', 'Core Values', 'Old habits'], olderOnly: ['Old habits'],
  weights: { KPI: 30, Lesson: 20, 'Core Values': 50, 'Old habits': 25 },
};
const NURSERY: MatrixForm = { familyId: 'fn', name: 'Nursery appraisal', status: 'ACTIVE', sections: ['KPI', 'Core Values'], olderOnly: [], weights: { KPI: 50, 'Core Values': 50 } };
const view = (sections: Record<string, Tags> = {}, forms: MatrixForm[] = [EI, NURSERY]): MatrixSettingView => ({
  setting: {
    performance: { low: 60, high: 80 }, values: { low: 60, high: 80 }, boxes: Array(9).fill(''), sections, changedByName: null, changedAt: null,
    formChanges: Object.fromEntries(Object.keys(sections).map(id => [id, { changedByName: id === 'fa' ? 'Ada Admin' : 'Nur HR', changedAt: '2026-12-06T02:05:00.000Z' }])),
  },
  defaults: { performance: { low: 60, high: 80 }, values: { low: 60, high: 80 } },
  forms,
});
const TAGGED: Tags = { KPI: 'PERFORMANCE', Lesson: 'NOT_COUNTED', 'Core Values': 'VALUES', 'Old habits': 'NOT_COUNTED' };

const fake = vi.hoisted(() => ({
  view: null as unknown as MatrixSettingView, fail: false, pending: false, refuse: null as null | { message: string; status: number }, toasts: [] as string[], mobile: false,
  /** A save waits for this, so something can be done while it says Saving…. */
  hold: null as null | Promise<void>,
}));
const api = vi.hoisted(() => ({
  fetchMatrixSetting: vi.fn(async () => {
    if (fake.pending) return new Promise<never>(() => {});
    if (fake.fail) throw new Error('down');
    return fake.view;
  }),
  saveFormTags: vi.fn(async (familyId: string, tags: Record<string, 'PERFORMANCE' | 'VALUES' | 'NOT_COUNTED'>) => {
    if (fake.hold) await fake.hold;
    if (fake.refuse) throw new ApiError(fake.refuse.message, fake.refuse.status);
    const s = fake.view.setting;
    fake.view = { ...fake.view, setting: { ...s, sections: { ...s.sections, [familyId]: tags }, formChanges: { ...s.formChanges, [familyId]: { changedByName: 'Hana HR', changedAt: '2026-12-07T01:00:00.000Z' } } } };
    return fake.view;
  }),
}));
vi.mock('../../api/appraisalAnalysis.js', async orig => ({
  ...(await orig<typeof import('../../api/appraisalAnalysis.js')>()),
  fetchMatrixSetting: () => api.fetchMatrixSetting(),
  saveFormTags: (id: string, tags: Tags) => api.saveFormTags(id, tags),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string) => { fake.toasts.push(m); } }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
const { default: TalentMatrixFormPage } = await import('../../pages/settings/TalentMatrixFormPage.js');

const MAIN = '/settings/talent-matrix';
const at = (id: string) => `${MAIN}/forms/${id}`;
const where = { path: '', go: (_to: string) => {} };
function Where() { where.path = useLocation().pathname; where.go = useNavigate(); return null; }
let client: QueryClient;
/** The page, opened at the last of `history` (the ones before it are what Back goes to). */
const tree = (history: string[]) => (
  <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      <Where />
      <Routes><Route path={`${MAIN}/forms/:familyId`} element={<TalentMatrixFormPage />} /><Route path="*" element={<p>Another page</p>} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>
);
const newClient = () => { client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); };
const open = (...history: string[]) => { newClient(); return render(tree(history.length ? history : [at('fa')])); };
const loaded = async (...history: string[]) => { const r = open(...history); await screen.findByRole('button', { name: 'Save' }); return r; };
const saveBtn = () => screen.getByRole('button', { name: /^(Save|Saving…)$/ }) as HTMLButtonElement;
const group = (section: string) => screen.getByRole('radiogroup', { name: new RegExp(`— ${section}$`) });
/** The tag shown for a section. */
const tagged = (section: string) => within(group(section)).getAllByRole('radio').filter(o => o.getAttribute('aria-checked') === 'true').map(o => o.textContent).join(' + ');
const pick = (section: string, axis: 'Performance' | 'Values' | 'Not counted') => fireEvent.click(within(group(section)).getByRole('radio', { name: axis }));
/** A section's own row: its name, weight and any "new" mark. */
const sectionRow = (section: string) => group(section).previousElementSibling as HTMLElement;
const sent = () => api.saveFormTags.mock.calls;
const asking = () => screen.queryByRole('alertdialog', { name: 'Leave without saving?' });
const tabAsks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
const follows = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const parentLink = () => screen.getByRole('link', { name: 'Talent matrix' });
const discard = () => screen.queryByRole('button', { name: 'Discard' });
/** The page reading the setting again by itself (a colleague's save, a lost connection). */
const refetch = () => act(async () => { await client.refetchQueries({ queryKey: MATRIX_SETTING_KEY }); await new Promise(r => setTimeout(r, 10)); }); // the page hears of it a moment later
/** Makes saves wait; call the answer to let them through. */
const holdSaves = () => { let letGo!: () => void; fake.hold = new Promise<void>(r => { letGo = r; }); return () => act(async () => { letGo(); await fake.hold; }); };
/** Presses Save and gets "This form has changed since you opened it." — a section, Teamwork, was added meanwhile and a colleague's tags are now `tags`. */
async function changedMeanwhile(tags: Tags) {
  fake.refuse = { message: 'This form has changed since you opened it.', status: 409 };
  fireEvent.click(saveBtn());
  await screen.findByRole('button', { name: 'Reload' });
  fake.refuse = null;
  fake.view = view({ fa: tags }, [{ ...EI, sections: [...EI.sections, 'Teamwork'] }, NURSERY]);
}
const reload = async () => { fireEvent.click(screen.getByRole('button', { name: 'Reload' })); await waitFor(() => expect(group('Teamwork')).toBeInTheDocument()); };

beforeEach(() => {
  Object.assign(fake, { view: view(), fail: false, pending: false, refuse: null, toasts: [], mobile: false, hold: null });
  for (const f of Object.values(api)) f.mockClear();
});

describe('Settings → Talent matrix → a form — its sections', () => {
  it('lists every section the form has had, with its weight, each starting as Not counted — the ones only in older versions under their own heading (AC-AA-2, 33, 58)', async () => {
    await loaded();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Monthly EI appraisal$/);
    expect(screen.getAllByRole('radiogroup').map(g => g.getAttribute('aria-label'))).toEqual(EI.sections.map(n => `Monthly EI appraisal — ${n}`));
    expect(EI.sections.map(tagged)).toEqual(Array(4).fill('Not counted'));
    expect(EI.sections.map(n => sectionRow(n).textContent)).toEqual(['KPI30%', 'Lesson20%', 'Core Values50%', 'Old habits25%']);
    const older = screen.getByText('Only in older versions');
    expect([follows(group('Core Values'), older), follows(older, group('Old habits'))]).toEqual([true, true]);
    expect(screen.getByRole('note')).toHaveTextContent('Changes apply to everyone on this form at once, past months included.');
  });

  it('has no “Only in older versions” heading when every section is still in the form', async () => {
    await loaded(at('fn'));
    expect(screen.queryByText('Only in older versions')).toBeNull();
  });

  it('says how each axis adds up from today’s section weights — KPI 60% and Lesson 40% — leaving out sections only in older versions (AC-AA-58)', async () => {
    await loaded();
    pick('KPI', 'Performance');
    expect(screen.queryByText(/score:/)).toBeNull(); // one section is the whole score: nothing to add up
    pick('Lesson', 'Performance');
    pick('Old habits', 'Performance');
    expect(screen.getByText('Performance score: KPI 60% · Lesson 40%, by section weight.')).toBeInTheDocument();
    pick('Lesson', 'Values');
    pick('Core Values', 'Values');
    expect(screen.queryByText(/^Performance score:/)).toBeNull();
    expect(screen.getByText('Values score: Lesson 29% · Core Values 71%, by section weight.')).toBeInTheDocument();
  });

  it('warns when an axis’s sections all weigh 0%, so it can’t be scored', async () => {
    fake.view = view({}, [{ ...EI, weights: { KPI: 0, Lesson: 0, 'Core Values': 100, 'Old habits': 0 } }]);
    await loaded();
    pick('KPI', 'Performance');
    pick('Lesson', 'Performance');
    expect(screen.getByText('Performance sections all weigh 0%, so it can’t be scored.')).toBeInTheDocument();
  });

  it('warns that staff can’t be placed while only one axis is tagged — Save stays on — and stops once both are (AC-AA-4)', async () => {
    await loaded();
    expect(screen.queryByText(/can’t be placed/)).toBeNull(); // nothing tagged: not counted, not half done
    pick('KPI', 'Performance');
    expect(screen.getByText('No Values section yet, so staff on this form can’t be placed.')).toBeInTheDocument();
    expect(saveBtn()).toBeEnabled();
    pick('KPI', 'Values');
    expect(screen.getByText('No Performance section yet, so staff on this form can’t be placed.')).toBeInTheDocument();
    pick('Lesson', 'Performance');
    expect(screen.queryByText(/can’t be placed/)).toBeNull();
  });

  it('marks a section with no saved tag “New, not counted yet” once any form’s tags have been saved — never before (AC-AA-2)', async () => {
    const first = await loaded();
    expect(screen.queryByText(/not counted yet/)).toBeNull();
    first.unmount();
    fake.view = view({ fa: { KPI: 'PERFORMANCE', 'Core Values': 'VALUES', 'Old habits': 'NOT_COUNTED' } });
    await loaded();
    expect(screen.getAllByText('New, not counted yet')).toHaveLength(1);
    expect(sectionRow('Lesson')).toHaveTextContent('New, not counted yet');
    expect(tagged('Old habits')).toBe('Not counted'); // chosen, so not new
  });

  it('marks a form with no saved tags at all “New form, not counted yet” beside its name, and its sections not one by one (AC-AA-32)', async () => {
    fake.view = view({ fn: { KPI: 'PERFORMANCE', 'Core Values': 'VALUES' } });
    await loaded();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('New form, not counted yet');
    expect(screen.queryByText('New, not counted yet')).toBeNull();
  });

  it('marks a draft form Draft and a retired one Retired beside its name', async () => {
    fake.view = view({}, [{ ...EI, status: 'DRAFT' }, { ...NURSERY, status: 'RETIRED' }]);
    const first = await loaded();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Monthly EI appraisalDraft');
    first.unmount();
    await loaded(at('fn'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Nursery appraisalRetired');
  });

  it('treats a section HR named “constructor” as any other name — Not counted, with its own weight or none, and saved as tagged', async () => {
    fake.view = view({ fn: { KPI: 'VALUES' } }, [{ ...NURSERY, sections: ['constructor', 'toString'], weights: { toString: 60 } as unknown as Record<string, number> }]);
    await loaded(at('fn'));
    expect([tagged('constructor'), tagged('toString')]).toEqual(['Not counted', 'Not counted']);
    expect(sectionRow('constructor').textContent).not.toMatch(/%|function/);
    expect(sectionRow('toString').textContent).toContain('60%');
    pick('toString', 'Values');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(Object.entries(sent()[0][1])).toEqual([['constructor', 'NOT_COUNTED'], ['toString', 'VALUES']]);
  });
});

describe('Settings → Talent matrix → a form — saving', () => {
  it('saves with no box named yet: every section of this form, Not counted included, and nothing of any other form (AC-AA-3, AC-AA-5)', async () => {
    await loaded();
    expect(saveBtn()).toBeEnabled();
    pick('KPI', 'Performance');
    pick('Core Values', 'Values');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(sent()).toEqual([['fa', TAGGED]]);
    expect(fake.view.setting.sections.fn).toBeUndefined(); // the Nursery form's own "Core Values" is untouched
    expect(tagged('Core Values')).toBe('Values');
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
  });

  it('shows who last saved this form’s tags and when, in Malaysia time — not another form’s save — and updates after Save (AC-AA-30)', async () => {
    fake.view = view({ fa: { ...TAGGED } });
    const first = await loaded();
    expect(screen.getByText('Last changed by Ada Admin on 6 Dec 2026, 10:05 AM')).toBeInTheDocument();
    pick('Lesson', 'Performance');
    fireEvent.click(saveBtn());
    expect(await screen.findByText('Last changed by Hana HR on 7 Dec 2026, 9:00 AM')).toBeInTheDocument();
    first.unmount();
    await loaded(at('fn')); // never saved itself
    expect(screen.getByText('Not saved yet')).toBeInTheDocument();
  });

  it('just says Saved when nothing has changed and every section is already saved — no request', async () => {
    fake.view = view({ fa: { ...TAGGED } });
    await loaded();
    fireEvent.click(saveBtn());
    expect(fake.toasts).toEqual(['Saved']);
    expect(sent()).toEqual([]);
  });

  it('saves a new section as Not counted when Save is pressed without changing anything — so it stops being new', async () => {
    fake.view = view({ fa: { KPI: 'PERFORMANCE', 'Core Values': 'VALUES', 'Old habits': 'NOT_COUNTED' } });
    await loaded();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0][1].Lesson).toBe('NOT_COUNTED');
    await waitFor(() => expect(screen.queryByText('New, not counted yet')).toBeNull());
  });

  it('makes the matrix load again after a save, without reading the setting a second time', async () => {
    await loaded();
    const key = talentMatrixKey(['fa'], 'latest');
    client.setQueryData(key, { configured: true });
    pick('KPI', 'Performance');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(api.fetchMatrixSetting).toHaveBeenCalledTimes(1);
  });

  it('goes back to the saved tags with Discard, which shows only while something has changed (AC-AA-60)', async () => {
    fake.view = view({ fa: { ...TAGGED } });
    await loaded();
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
    pick('KPI', 'Values');
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(tagged('KPI')).toBe('Performance');
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
    expect(sent()).toEqual([]);
  });

  it('says a save failed, keeping the picks and offering no Reload — the next pick clears the message', async () => {
    fake.refuse = { message: 'Tag each section Performance, Values or Not counted.', status: 400 };
    await loaded();
    pick('KPI', 'Performance');
    fireEvent.click(saveBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent('Tag each section Performance, Values or Not counted.');
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
    expect([tagged('KPI'), fake.toasts]).toEqual(['Performance', []]);
    pick('Lesson', 'Values');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('when the form changed meanwhile, says so with Reload — which brings the form’s new sections, keeps the picks for those that remain, and can then be saved', async () => {
    await loaded();
    pick('KPI', 'Performance');
    pick('Lesson', 'Values');
    fake.refuse = { message: 'This form has changed since you opened it.', status: 409 };
    fireEvent.click(saveBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent('This form has changed since you opened it.');
    expect(tagged('KPI')).toBe('Performance');
    // Lesson was taken out of the form and Teamwork added.
    fake.view = view({}, [{ ...EI, sections: ['KPI', 'Teamwork', 'Core Values'], olderOnly: [], weights: { KPI: 40, Teamwork: 20, 'Core Values': 40 } }, NURSERY]);
    fake.refuse = null;
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(group('Teamwork')).toBeInTheDocument());
    expect(screen.queryByRole('radiogroup', { name: /Lesson/ })).toBeNull();
    expect([tagged('KPI'), tagged('Teamwork'), tagged('Core Values')]).toEqual(['Performance', 'Not counted', 'Not counted']);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(sent()[1]).toEqual(['fa', { KPI: 'PERFORMANCE', Teamwork: 'NOT_COUNTED', 'Core Values': 'NOT_COUNTED' }]);
  });
});

describe('Settings → Talent matrix → a form — a colleague saving it too', () => {
  it('after Reload, shows a colleague’s new tag for a section this person didn’t change, keeps this person’s own pick, and saves both', async () => {
    fake.view = view({ fa: { ...TAGGED } });
    await loaded();
    pick('Lesson', 'Values');
    await changedMeanwhile({ ...TAGGED, KPI: 'VALUES' }); // the colleague moved KPI from Performance to Values
    await reload();
    expect([tagged('KPI'), tagged('Lesson')]).toEqual(['Values', 'Values']);
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(sent()[1]).toEqual(['fa', { KPI: 'VALUES', Lesson: 'VALUES', 'Core Values': 'VALUES', 'Old habits': 'NOT_COUNTED', Teamwork: 'NOT_COUNTED' }]);
  });

  it('forgets a pick put back to its saved tag: nothing is unsaved, and after Reload a colleague’s tag shows', async () => {
    fake.view = view({ fa: { ...TAGGED } });
    await loaded();
    pick('KPI', 'Values');
    expect(discard()).toBeInTheDocument();
    pick('KPI', 'Performance');
    expect([discard(), tabAsks()]).toEqual([null, false]);
    pick('Lesson', 'Values');
    await changedMeanwhile({ ...TAGGED, KPI: 'VALUES' });
    await reload();
    expect(tagged('KPI')).toBe('Values');
  });

  it('shows a colleague’s tags as soon as the page reads them again, with this person’s picks on top', async () => {
    fake.view = view({ fa: { ...TAGGED } });
    await loaded();
    pick('Lesson', 'Values');
    fake.view = view({ fa: { ...TAGGED, KPI: 'VALUES', Lesson: 'PERFORMANCE' } });
    await refetch();
    expect([tagged('KPI'), tagged('Lesson')]).toEqual(['Values', 'Values']);
    fireEvent.click(discard()!);
    expect(tagged('Lesson')).toBe('Performance'); // the colleague's, now the saved one
  });

  it('keeps “This form has changed…” and Reload when reloading fails, with the picks, until it works', async () => {
    await loaded();
    pick('KPI', 'Performance');
    await changedMeanwhile({});
    fake.fail = true;
    const before = api.fetchMatrixSetting.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(api.fetchMatrixSetting.mock.calls.length).toBe(before + 1));
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    expect(screen.getByRole('alert')).toHaveTextContent('This form has changed since you opened it.');
    expect(tagged('KPI')).toBe('Performance');
    fake.fail = false;
    await reload();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(tagged('KPI')).toBe('Performance');
  });
});

describe('Settings → Talent matrix → a form — keeping what was picked', () => {
  it('doesn’t count clicking the Not counted already shown as a change — nothing to discard, nothing asked', async () => {
    await loaded();
    pick('KPI', 'Not counted');
    expect([discard(), tabAsks()]).toEqual([null, false]);
    fireEvent.click(parentLink());
    expect([asking(), where.path]).toEqual([null, MAIN]);
  });

  it('keeps tags changed while it says Saving… — another section’s, or the same one put back — as unsaved changes', async () => {
    await loaded();
    const letGo = holdSaves();
    pick('KPI', 'Performance');
    fireEvent.click(saveBtn());
    await screen.findByRole('button', { name: 'Saving…' });
    pick('KPI', 'Not counted'); // what's saved now, but not once this save lands
    pick('Lesson', 'Values');
    await letGo();
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(sent()).toEqual([['fa', { KPI: 'PERFORMANCE', Lesson: 'NOT_COUNTED', 'Core Values': 'NOT_COUNTED', 'Old habits': 'NOT_COUNTED' }]]);
    expect([tagged('KPI'), tagged('Lesson')]).toEqual(['Not counted', 'Values']);
    expect(discard()).toBeInTheDocument();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sent()[1][1]).toMatchObject({ KPI: 'NOT_COUNTED', Lesson: 'VALUES' });
    await waitFor(() => expect(discard()).toBeNull());
  });

  it('keeps the form and the picks on screen when reading it again fails — and leaving still asks', async () => {
    await loaded();
    pick('KPI', 'Performance');
    fake.fail = true;
    await refetch();
    expect(client.getQueryState(MATRIX_SETTING_KEY)?.status).toBe('error');
    expect(screen.queryByText(/Couldn’t load/)).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Monthly EI appraisal');
    expect(tagged('KPI')).toBe('Performance');
    fireEvent.click(parentLink());
    expect(asking()).toBeInTheDocument();
  });

  it('keeps a “New” badge until Save — picking a tag alone doesn’t make a section counted', async () => {
    fake.view = view({ fa: { KPI: 'PERFORMANCE', 'Core Values': 'VALUES', 'Old habits': 'NOT_COUNTED' } });
    const first = await loaded();
    pick('Lesson', 'Values');
    expect(sectionRow('Lesson')).toHaveTextContent('New, not counted yet');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(sectionRow('Lesson')).not.toHaveTextContent('New'));
    first.unmount();
    await loaded(at('fn')); // a wholly new form
    pick('KPI', 'Performance');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('New form, not counted yet');
    expect(screen.queryByText('New, not counted yet')).toBeNull();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Nursery appraisal$/));
  });

  it('never carries one form’s picks to another form’s page', async () => {
    await loaded();
    pick('KPI', 'Performance');
    act(() => where.go(at('fn'))); // both forms have a section called KPI
    expect(await screen.findByRole('heading', { level: 1, name: 'Nursery appraisal' })).toBeInTheDocument();
    expect([tagged('KPI'), discard(), tabAsks()]).toEqual(['Not counted', null, false]);
  });
});

describe('Settings → Talent matrix → a form — leaving', () => {
  it('goes back to Talent matrix by the link above the title without asking when nothing has changed (AC-AA-60)', async () => {
    await loaded();
    fireEvent.click(parentLink());
    expect([asking(), where.path]).toEqual([null, MAIN]);
  });

  it('asks “Leave without saving?” with unsaved tags — Cancel stays and keeps them, Leave goes (AC-AA-60)', async () => {
    await loaded();
    pick('KPI', 'Performance');
    fireEvent.click(parentLink());
    expect(asking()).toHaveTextContent('Your changes to Monthly EI appraisal’s tags aren’t saved.');
    expect(where.path).toBe(at('fa'));
    fireEvent.click(within(asking()!).getByRole('button', { name: 'Cancel' }));
    expect([asking(), tagged('KPI'), where.path]).toEqual([null, 'Performance', at('fa')]);
    fireEvent.click(parentLink());
    fireEvent.click(within(asking()!).getByRole('button', { name: 'Leave' }));
    expect(where.path).toBe(MAIN);
    expect(sent()).toEqual([]);
  });

  it('lets a Ctrl click open Talent matrix in a new tab as usual, with no question', async () => {
    await loaded();
    pick('KPI', 'Performance');
    expect(fireEvent.click(parentLink(), { ctrlKey: true })).toBe(true); // left to the browser
    expect([asking(), where.path]).toEqual([null, at('fa')]);
  });

  it('on a phone, has one 44 px “Talent matrix” back button that returns to where you came from — or to Talent matrix when opened directly', async () => {
    fake.mobile = true;
    const first = await loaded('/hr/appraisal-analysis', at('fa'));
    expect(screen.queryByRole('link', { name: 'Talent matrix' })).toBeNull();
    const back = screen.getByRole('button', { name: 'Talent matrix' });
    expect(back.style.minHeight).toBe('44px');
    fireEvent.click(back);
    expect(where.path).toBe('/hr/appraisal-analysis');
    first.unmount();
    await loaded(at('fa'));
    fireEvent.click(screen.getByRole('button', { name: 'Talent matrix' }));
    expect(where.path).toBe(MAIN);
  });

  it('on a phone, asks before going back with unsaved tags — then goes back to where you came from (AC-AA-60)', async () => {
    fake.mobile = true;
    await loaded('/hr/appraisal-analysis', at('fa'));
    pick('KPI', 'Performance');
    fireEvent.click(screen.getByRole('button', { name: 'Talent matrix' }));
    expect(asking()).toBeInTheDocument();
    expect(where.path).toBe(at('fa'));
    fireEvent.click(within(asking()!).getByRole('button', { name: 'Leave' }));
    expect(where.path).toBe('/hr/appraisal-analysis');
  });

  it('makes the browser ask before closing or reloading the tab, only while tags are unsaved', async () => {
    await loaded();
    expect(tabAsks()).toBe(false);
    pick('KPI', 'Performance');
    expect(tabAsks()).toBe(true);
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fake.toasts).toEqual(['Saved']));
    expect(tabAsks()).toBe(false);
  });
});

describe('Settings → Talent matrix → a form — loading and not found', () => {
  it('shows no title, error or “isn’t on the Talent matrix” while it loads — not even for the first moment when the setting is already loaded', async () => {
    fake.pending = true;
    const loading = open();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^$/);
    expect(screen.queryByText(/isn’t on the Talent matrix|Couldn’t load/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    loading.unmount();
    // Coming from the main page the setting is already there: what is drawn first, before anything else runs.
    newClient();
    client.setQueryData(MATRIX_SETTING_KEY, view());
    const firstMoment = renderToString(tree([at('fa')]));
    expect(firstMoment).toContain('<h1');
    expect(firstMoment).not.toContain('isn’t on the Talent matrix');
  });

  it('says it couldn’t load, with Retry and no title or editor — and Retry brings the form up', async () => {
    fake.fail = true;
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load this form’s tags.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^$/);
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    fake.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Monthly EI appraisal' })).toBeInTheDocument();
  });

  it('says a form that doesn’t exist isn’t on the Talent matrix, with the way back and nothing to save', async () => {
    open(at('no-such-form'));
    expect(await screen.findByText('This form isn’t on the Talent matrix.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Talent matrix' })).toHaveAttribute('href', MAIN);
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});
