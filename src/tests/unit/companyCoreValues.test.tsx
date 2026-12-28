import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// Settings → Company → Core Values (and Mission, the same kind of list) — ADR 0044 piece 1; points-rewards.md BR-PTS-154,
// 156, 158, 162; AC-PTS-177. Each core value has a lasting id: the page must send the right name with the right id whatever
// else happens on the list meanwhile, keep what's typed, and say why a name can't be used. Removing one that earning rules
// use is asked about first (BR-PTS-157, AC-PTS-176). The page renders for real; only the settings requests are faked.

const api = vi.hoisted(() => ({ fetchSettings: vi.fn(), patchSetting: vi.fn(), saveCoreValues: vi.fn(), toast: vi.fn((_message: string, _type?: string) => {}) }));
vi.mock('../../api/settings.js', () => ({ fetchSettings: api.fetchSettings, patchSetting: api.patchSetting, saveCoreValues: api.saveCoreValues }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: CompanySettingsPage } = await import('../../pages/CompanySettingsPage.js');

const INTEGRITY = { id: 'cv-1', name: 'Integrity' };
const KINDNESS = { id: 'cv-2', name: 'Kindness' };
const LOVE = { id: 'cv-3', name: 'Love' };
/** What the server has stored now. */
let server: Record<string, unknown>;
let client: QueryClient;

beforeEach(() => {
  vi.clearAllMocks();
  window.location.hash = '';
  localStorage.setItem('user', JSON.stringify({ role: 'ADMIN' }));
  server = { company_missions: ['Safe days', 'Happy days'], company_core_values: [INTEGRITY, KINDNESS] };
  api.fetchSettings.mockImplementation(async () => structuredClone(server));
  api.patchSetting.mockImplementation(async (key: string, value: unknown) => { server = { ...server, [key]: value }; return { key, value }; });
  // The server's save: a known id keeps it, a new value gets one.
  api.saveCoreValues.mockImplementation(async (values: { id?: string; name: string; icon?: string }[]) => {
    const value = values.map(v => ({ id: v.id ?? `cv-${v.name}`, name: v.name, ...(v.icon ? { icon: v.icon } : {}) }));
    server = { ...server, company_core_values: value };
    return { key: 'company_core_values', value };
  });
});

async function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><CompanySettingsPage /></QueryClientProvider>);
  await screen.findByRole('heading', { name: 'Core Values' });
}
/** Lets everything already on its way arrive and be drawn. */
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
const refresh = async () => { await act(async () => { await client.invalidateQueries({ queryKey: ['settings'] }); }); await settle(); };
/** The whole card under a heading: the nearest box around it that also has the list or its "none yet" line. */
function cardOf(title: string) {
  let el: HTMLElement = screen.getByRole('heading', { name: title });
  while (!el.querySelector('[draggable]') && !/added yet/.test(el.textContent ?? '')) el = el.parentElement!;
  return el;
}
const card = (title = 'Core Values') => within(cardOf(title));
const rows = (title = 'Core Values') => [...cardOf(title).querySelectorAll<HTMLElement>('[draggable]')];
/** The names on the card, top to bottom; an open rename box shows as [what's typed]. */
const nameIn = (row: HTMLElement) => (row.textContent ?? '').replace('⠿', '').trim(); // ⠿ = the drag handle
const names = (title?: string) => rows(title).map(r => { const box = r.querySelector('input'); return box ? `[${box.value}]` : nameIn(r); });
const rowOf = (name: string, title?: string) => rows(title).find(r => nameIn(r) === name)!;
const rename = (name: string, title?: string) => { fireEvent.click(button(`Rename ${name}`, title)); return card(title).getByRole('textbox', { name: `Rename ${name}` }) as HTMLInputElement; };
const remove = (name: string) => fireEvent.click(button(`Remove ${name}`));
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const enter = (box: HTMLElement) => fireEvent.keyDown(box, { key: 'Enter' });
/** Every row's Rename and Remove (its icon button is iconButtons). */
const rowButtons = () => (rows().flatMap(r => within(r).queryAllByRole('button')) as HTMLButtonElement[])
  .filter(b => !/^Change the icon/.test(b.getAttribute('aria-label') ?? ''));
/** Every row's icon button (admins only). */
const iconButtons = () => rows().flatMap(r => within(r).queryAllByRole('button', { name: /^Change the icon for / })) as HTMLButtonElement[];
/** The icon drawn on a row, by its Font Awesome name. */
const iconOn = (row: HTMLElement) => row.querySelector('svg[data-icon]:not([data-icon="grip-vertical"])')?.getAttribute('data-icon');
const addBox = (title = 'Core Values') => card(title).getByPlaceholderText(title === 'Mission' ? 'Add a mission statement…' : 'Add a core value…') as HTMLInputElement;
const button = (name: string, title?: string) => card(title).getByRole('button', { name }) as HTMLButtonElement;
const add = (name: string) => { type(addBox(), name); fireEvent.click(button('Add')); };
const saveBar = (title?: string) => card(title).queryByRole('button', { name: 'Save Changes' });
const sent = (call = 0) => api.saveCoreValues.mock.calls[call];
const problem = () => card().queryByRole('alert')?.textContent?.trim() ?? null;
/** The line a screen reader reads with a box. */
const readWith = (box: HTMLElement) => document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent?.trim() ?? null;

// The Company page renders all its settings cards; with the full run’s other files 5 s ran out (2026-12-26).
vi.setConfig({ testTimeout: 15_000 });

describe('Settings → Company — core values keep their ids', () => {
  it('sends a renamed, a moved and a new value with the right ids, on the list they were made on (BR-PTS-156)', async () => {
    server.company_core_values = [INTEGRITY, KINDNESS, LOVE];
    await open();
    const box = rename('Kindness');
    type(box, ' Care ');
    enter(box);
    // Love dragged to the top.
    fireEvent.dragStart(rowOf('Love'));
    fireEvent.drop(rowOf('Integrity'));
    expect(names()).toEqual(['Love', 'Integrity', 'Care']);
    remove('Integrity');
    add(' Joy ');
    expect(names()).toEqual(['Love', 'Care', 'Joy']);
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
    // A new value's icon is suggested from its name: "Joy" gets the smile (BR-PTS-272; AC-PTS-319).
    expect(sent()).toEqual([[LOVE, { id: 'cv-2', name: 'Care' }, { id: undefined, name: 'Joy', icon: 'smile' }], [INTEGRITY, KINDNESS, LOVE], []]);
    expect(api.patchSetting).not.toHaveBeenCalled();
    expect(saveBar()).toBeNull();

    // The new value's id is known from then on: a second save keeps it.
    const joy = rename('Joy');
    type(joy, 'Fun');
    enter(joy);
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.saveCoreValues).toHaveBeenCalledTimes(2));
    // A rename keeps the saved icon: the suggestion is only for a value being added.
    expect(sent(1)[0]).toEqual([LOVE, { id: 'cv-2', name: 'Care' }, { id: 'cv-Joy', name: 'Fun', icon: 'smile' }]);
  });

  it('renames a value to a name another one has, once that other one is removed — the renamed value’s id gets the name', async () => {
    await open();
    const box = rename('Integrity');
    type(box, 'Kindness');
    expect(problem()).toBe('“Kindness” is already in the list.');
    fireEvent.blur(box); // pressing the other row's × leaves the box first
    expect(names()).toEqual(['[Kindness]', 'Kindness']);
    remove('Kindness');
    expect(problem()).toBeNull();
    enter(card().getByRole('textbox', { name: 'Rename Integrity' }));
    expect(names()).toEqual(['Kindness']);
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.saveCoreValues).toHaveBeenCalledTimes(1));
    expect(sent()).toEqual([[{ id: 'cv-1', name: 'Kindness' }], [INTEGRITY, KINDNESS], []]);
  });

  it('saves the name that is showing in an open box when Save is pressed straight after the clash is gone', async () => {
    await open();
    const box = rename('Integrity');
    type(box, 'Kindness');
    fireEvent.blur(box);
    remove('Kindness');
    // The box was already left, so pressing Save doesn't leave it again.
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.saveCoreValues).toHaveBeenCalledTimes(1));
    expect(sent()[0]).toEqual([{ id: 'cv-1', name: 'Kindness' }]);
  });

  it('closes that box once saved; when the save fails the new name stays in the list, with Save still on', async () => {
    await open();
    api.saveCoreValues.mockImplementationOnce(async () => { throw new Error('No connection'); });
    const box = rename('Integrity');
    type(box, 'Kindness');
    fireEvent.blur(box);
    remove('Kindness');
    fireEvent.click(button('Save Changes'));
    expect((await card().findByRole('alert')).textContent?.trim()).toBe('No connection');
    expect(names()).toEqual(['Kindness']); // the new name, its box closed
    expect(button('Save Changes').disabled).toBe(false);
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
    expect(sent(1)).toEqual([[{ id: 'cv-1', name: 'Kindness' }], [INTEGRITY, KINDNESS], []]);
    expect(names()).toEqual(['Kindness']);
    expect(card().queryByRole('textbox', { name: /^Rename/ })).toBeNull();
    expect(saveBar()).toBeNull();
  });

  it('keeps an open rename on its own value when the list comes back from the server in a new order', async () => {
    await open();
    const box = rename('Integrity');
    type(box, 'Honesty');
    server.company_core_values = [KINDNESS, INTEGRITY];
    await refresh();
    expect(names()).toEqual(['[Honesty]', 'Kindness']);
    enter(card().getByRole('textbox', { name: 'Rename Integrity' }));
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.saveCoreValues).toHaveBeenCalledTimes(1));
    // Sent with the list the change was made on, so the server refuses it if that has changed.
    expect(sent()).toEqual([[{ id: 'cv-1', name: 'Honesty' }, KINDNESS], [INTEGRITY, KINDNESS], []]);
  });

  it('shows a newer list from the server when nothing is being changed — also after a rename is left as it was', async () => {
    await open();
    server.company_core_values = [KINDNESS, INTEGRITY];
    await refresh();
    expect(names()).toEqual(['Kindness', 'Integrity']);
    const box = rename('Integrity');
    type(box, 'Honesty');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(names()).toEqual(['Kindness', 'Integrity']);
    expect(saveBar()).toBeNull();
    server.company_core_values = [LOVE];
    await refresh();
    expect(names()).toEqual(['Love']);
  });
});

describe('Settings → Company — saving core values', () => {
  it('locks the whole list while it saves, so no change made meanwhile is lost', async () => {
    await open();
    let finish: (v: unknown) => void = () => {};
    api.saveCoreValues.mockImplementationOnce(() => new Promise(done => { finish = done; }));
    add('Love');
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(button('Saving…').disabled).toBe(true));
    expect(button('Cancel').disabled).toBe(true);
    expect(addBox().disabled).toBe(true);
    expect(button('Add').disabled).toBe(true);
    expect(rowButtons().map(b => b.disabled)).toEqual(Array(6).fill(true));
    expect(iconButtons().map(b => b.disabled)).toEqual(Array(3).fill(true));
    fireEvent.dragStart(rowOf('Love'));
    fireEvent.drop(rowOf('Integrity'));
    expect(names()).toEqual(['Integrity', 'Kindness', 'Love']);
    server.company_core_values = [INTEGRITY, KINDNESS, LOVE];
    await act(async () => { finish({ key: 'company_core_values', value: server.company_core_values }); });
    await waitFor(() => expect(saveBar()).toBeNull());
    expect(names()).toEqual(['Integrity', 'Kindness', 'Love']);
    expect(rowButtons().map(b => b.disabled)).toEqual(Array(6).fill(false));
    expect(iconButtons().map(b => b.disabled)).toEqual(Array(3).fill(false));
  });

  it('says when someone else changed the list meanwhile and keeps the changes; Cancel then shows theirs (BR-PTS-162)', async () => {
    await open();
    const TOLD = 'Someone else changed the core values. Cancel to see the latest list, then make your change again.';
    api.saveCoreValues.mockImplementationOnce(async () => { throw new ApiError(TOLD, 409, 'CORE_VALUES_CHANGED'); });
    add('Love');
    server.company_core_values = [INTEGRITY, { id: 'cv-2', name: 'Care' }];
    fireEvent.click(button('Save Changes'));
    expect((await card().findByRole('alert')).textContent?.trim()).toBe(TOLD);
    await settle();
    expect(names()).toEqual(['Integrity', 'Kindness', 'Love']);
    expect(api.toast).not.toHaveBeenCalledWith('Core Values saved');
    fireEvent.click(button('Cancel'));
    expect(names()).toEqual(['Integrity', 'Care']);
    expect(card().queryByText(TOLD)).toBeNull();
  });

  it('keeps the changes and can be tried again when a save fails for another reason', async () => {
    await open();
    api.saveCoreValues.mockImplementationOnce(async () => { throw new Error('No connection'); });
    add('Love');
    fireEvent.click(button('Save Changes'));
    expect((await card().findByRole('alert')).textContent?.trim()).toBe('No connection'); // read out at once
    expect(names()).toEqual(['Integrity', 'Kindness', 'Love']);
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
  });

  it('keeps the page, and what is being changed on it, when a refresh fails', async () => {
    await open();
    add('Love');
    const box = rename('Integrity');
    type(box, 'Hones');
    api.fetchSettings.mockImplementationOnce(async () => { throw new Error('offline'); });
    await refresh();
    expect(client.getQueryState(['settings'])?.status).toBe('error');
    expect(screen.queryByText(/Couldn’t load/)).toBeNull();
    expect(names()).toEqual(['[Hones]', 'Kindness', 'Love']);
  });
});

describe('Settings → Company — removing a core value that earning rules use', () => {
  const question = () => screen.queryByRole('alertdialog');
  const answer = (name: string) => fireEvent.click(within(question()!).getByRole('button', { name }));
  /** The server's refusal while a removed value is still on rules. */
  const inUse = (...values: { id: string; name: string; rules: number }[]) => new ApiError('In use', 409, 'CORE_VALUES_IN_USE', { code: 'CORE_VALUES_IN_USE', inUse: values });
  const refuseOnce = (...values: { id: string; name: string; rules: number }[]) => api.saveCoreValues.mockImplementationOnce(async () => { throw inUse(...values); });

  it('asks first and says how many rules use it; Cancel saves nothing and keeps the list as they had it, to save or cancel (AC-PTS-176)', async () => {
    await open();
    refuseOnce({ id: 'cv-2', name: 'Kindness', rules: 2 });
    remove('Kindness');
    add('Love');
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(question()).not.toBeNull());
    expect(within(question()!).getByText('Remove “Kindness”?')).toBeInTheDocument();
    expect(within(question()!).getByText('2 earning rules use “Kindness”. They’ll lose it.')).toBeInTheDocument();
    answer('Cancel');
    await settle();
    expect(question()).toBeNull();
    expect(api.saveCoreValues).toHaveBeenCalledTimes(1); // the refused one
    expect(server.company_core_values).toEqual([INTEGRITY, KINDNESS]);
    expect([names(), problem()]).toEqual([['Integrity', 'Love'], null]);
    expect(api.toast).not.toHaveBeenCalled();
    expect(button('Save Changes').disabled).toBe(false);
    fireEvent.click(button('Cancel'));
    expect(names()).toEqual(['Integrity', 'Kindness']);
  });

  it('on Remove, saves it off those rules, and the rules are read again so they stop naming it', async () => {
    await open();
    client.setQueryData(['points-rules', 'all'], []);
    refuseOnce({ id: 'cv-2', name: 'Kindness', rules: 1 });
    remove('Kindness');
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(question()).not.toBeNull());
    expect(within(question()!).getByText('1 earning rule uses “Kindness”. It’ll lose it.')).toBeInTheDocument();
    answer('Remove');
    await waitFor(() => expect(api.toast.mock.calls).toEqual([['Core Values saved']]));
    expect(api.saveCoreValues.mock.calls).toEqual([[[INTEGRITY], [INTEGRITY, KINDNESS], expect.any(Array)], [[INTEGRITY], [INTEGRITY, KINDNESS], ['cv-2']]]);
    expect([names(), question(), saveBar()]).toEqual([['Integrity'], null, null]);
    expect(client.getQueryState(['points-rules', 'all'])!.isInvalidated).toBe(true);
  });

  it('asks a second time, about the new one only, when a rule was linked to another removed value meanwhile — and then sends both answers', async () => {
    server.company_core_values = [INTEGRITY, KINDNESS, LOVE];
    await open();
    refuseOnce({ id: 'cv-2', name: 'Kindness', rules: 2 });
    refuseOnce({ id: 'cv-3', name: 'Love', rules: 1 });
    remove('Kindness');
    remove('Love');
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(question()).not.toBeNull());
    answer('Remove');
    expect(await screen.findByText('Remove “Love”?')).toBeInTheDocument();
    expect(within(question()!).queryByText(/Kindness/)).toBeNull();
    expect(server.company_core_values).toHaveLength(3); // nothing saved yet
    answer('Remove');
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
    expect(sent(2)[2]).toEqual(['cv-2', 'cv-3']);
  });

  it('asks once about several, with how many rules each', async () => {
    await open();
    refuseOnce({ id: 'cv-1', name: 'Integrity', rules: 1 }, { id: 'cv-2', name: 'Kindness', rules: 4 });
    remove('Integrity');
    remove('Kindness');
    fireEvent.click(button('Save Changes'));
    expect(await screen.findByText('Remove 2 core values?')).toBeInTheDocument();
    expect(within(question()!).getByText('1 earning rule uses “Integrity”. It’ll lose it.')).toBeInTheDocument();
    expect(within(question()!).getByText('4 earning rules use “Kindness”. They’ll lose it.')).toBeInTheDocument();
  });
});

describe('Settings → Company — leaving while a list is being saved', () => {
  it('says it wasn’t saved, wherever they are now, when the save then fails for any reason — and asks nothing', async () => {
    for (const [title, save, failure, toast] of [
      ['Core Values', api.saveCoreValues, new Error('No connection'), 'Couldn’t save the core values.'],
      ['Core Values', api.saveCoreValues, new ApiError('Changed', 409, 'CORE_VALUES_CHANGED'), 'Couldn’t save the core values.'],
      ['Core Values', api.saveCoreValues, new ApiError('In use', 409, 'CORE_VALUES_IN_USE', { inUse: [{ id: 'cv-2', name: 'Kindness', rules: 2 }] }), 'Couldn’t save the core values.'],
      ['Mission', api.patchSetting, new Error('No connection'), 'Couldn’t save the missions.'],
    ] as const) {
      api.toast.mockClear();
      save.mockClear();
      let fail: (e: unknown) => void = () => {};
      save.mockImplementationOnce(() => new Promise((_, no) => { fail = no; }));
      await open();
      type(addBox(title), 'Something new');
      enter(addBox(title));
      fireEvent.click(button('Save Changes', title));
      await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      cleanup(); // they went to another page
      await act(async () => { fail(failure); });
      await settle();
      expect(api.toast.mock.calls, `${title}: ${failure.message}`).toEqual([[toast, 'error']]);
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(save).toHaveBeenCalledTimes(1);
    }
  });

  it('says it on the card alone, with no toast, while they are still there', async () => {
    await open();
    api.saveCoreValues.mockImplementationOnce(async () => { throw new Error('No connection'); });
    add('Love');
    fireEvent.click(button('Save Changes'));
    expect((await card().findByRole('alert')).textContent?.trim()).toBe('No connection');
    expect(api.toast).not.toHaveBeenCalled();
  });
});

describe('Settings → Company — names that can’t be used (AC-PTS-177)', () => {
  const LONG = 'x'.repeat(192);

  it('refuses adding a name already in the list, whatever its capitals and spaces, or one over 191 characters — keeping what was typed', async () => {
    await open();
    expect(button('Add').disabled).toBe(true); // nothing typed
    for (const [text, why] of [['kindness ', '“kindness” is already in the list.'], [LONG, 'Keep it to 191 characters. This has 192.']]) {
      type(addBox(), text);
      expect(problem()).toBe(why);
      expect(readWith(addBox())).toBe(why);
      expect(button('Add').disabled).toBe(true);
      enter(addBox());
      expect(addBox().value).toBe(text);
      expect(names()).toEqual(['Integrity', 'Kindness']);
    }
    type(addBox(), '   ');
    expect(button('Add').disabled).toBe(true);
    type(addBox(), 'x'.repeat(191));
    expect(problem()).toBeNull();
    enter(addBox());
    expect(names()).toEqual(['Integrity', 'Kindness', 'x'.repeat(191)]);
  });

  it('refuses renaming to a name another value has, or one over 191 characters: the box stays open with the reason and Save is off', async () => {
    await open();
    add('Love');
    const box = rename('Integrity');
    for (const [text, why] of [['KINDNESS', '“KINDNESS” is already in the list.'], [LONG, 'Keep it to 191 characters. This has 192.']]) {
      type(box, text);
      enter(box);
      expect(names()).toEqual([`[${text}]`, 'Kindness', 'Love']);
      expect(readWith(box)).toBe(why);
      expect(button('Save Changes').disabled).toBe(true);
      // No second name can be opened on top of it.
      expect(rowButtons().map(b => b.disabled)).toEqual([true, false, true, false]); // Kindness and Love: Rename off, Remove on
    }
    // Its own name in other capitals is fine.
    type(box, 'INTEGRITY');
    expect(problem()).toBeNull();
    enter(box);
    expect(names()).toEqual(['INTEGRITY', 'Kindness', 'Love']);
  });

  it('says “Enter a name.” only once an emptied box is left, not while it’s being retyped — it goes as soon as they type again — and Escape puts the name back', async () => {
    await open();
    const box = rename('Integrity');
    type(box, '');
    expect(problem()).toBeNull();
    fireEvent.blur(box);
    expect(problem()).toBe('Enter a name.');
    expect(names()).toEqual(['[]', 'Kindness']);
    type(box, 'H');
    expect(problem()).toBeNull();
    type(box, '');
    expect(problem()).toBeNull();
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(names()).toEqual(['Integrity', 'Kindness']);
    expect(saveBar()).toBeNull();
  });
});

describe('Settings → Company — renaming from the keyboard', () => {
  it('puts the focus back on the row’s pencil after Return or Escape, and stops Return there — it would press the pencil and open the box again', async () => {
    await open();
    type(rename('Kindness'), 'Care');
    // fireEvent gives false when the page stopped the key: the browser then doesn't also press the pencil now in focus.
    expect(enter(card().getByRole('textbox', { name: 'Rename Kindness' }))).toBe(false);
    expect(document.activeElement).toBe(button('Rename Care'));
    expect(names()).toEqual(['Integrity', 'Care']);
    const box = rename('Integrity');
    type(box, 'Honesty');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(document.activeElement).toBe(button('Rename Integrity'));
  });

  it('keeps the focus in the box when Return is pressed on a name that can’t be used', async () => {
    await open();
    const box = rename('Integrity');
    type(box, 'kindness');
    enter(box);
    expect(document.activeElement).toBe(box);
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(document.activeElement).toBe(button('Rename Integrity'));
  });
});

describe('Settings → Company — when the core values can’t be read, and who may change them', () => {
  it('says the settings couldn’t be loaded, with a Retry that loads them', async () => {
    api.fetchSettings.mockImplementationOnce(async () => { throw new Error('offline'); });
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><CompanySettingsPage /></QueryClientProvider>);
    expect(await screen.findByText(/Couldn’t load the settings\./)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Core Values' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Core Values' })).toBeInTheDocument();
    expect(names()).toEqual(['Integrity', 'Kindness']);
  });

  it('says they couldn’t be loaded, with Retry — never that there are none — when they come back in an unknown shape', async () => {
    for (const odd of [['Integrity', 'Kindness'], { note: 'x' }, 'Integrity']) {
      server.company_core_values = odd;
      await open();
      const alert = screen.getByRole('alert');
      expect(alert.textContent).toContain('Couldn’t load the core values.');
      expect(screen.queryByText('No core values added yet.')).toBeNull();
      expect(screen.queryByPlaceholderText('Add a core value…')).toBeNull();
      server.company_core_values = [INTEGRITY];
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByPlaceholderText('Add a core value…')).toBeInTheDocument();
      expect(names()).toEqual(['Integrity']);
      cleanup();
    }
  });

  it('says there are none when a school has none', async () => {
    delete server.company_core_values;
    await open();
    expect(screen.getByText('No core values added yet.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows someone who isn’t an admin the list with nothing to change it by (BR-PTS-154)', async () => {
    localStorage.setItem('user', JSON.stringify({ role: 'USER' }));
    await open();
    expect(screen.getByText('Kindness')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Add a core value…')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /^(Rename|Remove|Add)/ })).toEqual([]);
  });
});

describe('Settings → Company — each core value’s icon (ADR 0056; BR-PTS-270 to 278)', () => {
  const picker = () => screen.getByRole('listbox', { name: /^Icon for / });
  const pick = (value: string, label: string) => {
    fireEvent.click(button(`Change the icon for ${value}`));
    fireEvent.click(within(picker()).getByRole('option', { name: label }));
  };

  it('shows the heart on values saved before icons, on every row (AC-PTS-300)', async () => {
    await open();
    expect(rows().map(iconOn)).toEqual(['heart', 'heart']);
  });

  it('offers exactly the 62 icons under their 9 headings, in order, each with its word label — none that means rank or status — opening on the one picked, with the focus in the search box (AC-PTS-305)', async () => {
    await open();
    fireEvent.click(button('Change the icon for Kindness'));
    const groups = within(picker()).getAllByRole('group');
    const groupName = (g: HTMLElement) => document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent;
    const labelsIn = (g: HTMLElement) => within(g).getAllByRole('option').map(t => t.getAttribute('aria-label'));
    expect(groups.map(g => [groupName(g), labelsIn(g)])).toEqual([
      ['Care & kindness', ['Heart', 'Hand holding a heart', 'Helping hand', 'Open hands', 'Warm drink']],
      ['Children & family', ['Hands holding a child', 'Two children', 'Child reaching up', 'Baby', 'Pram', 'Family under a roof']],
      ['Teamwork & communication', ['Group of people', 'Handshake', 'Two people carrying a box', 'Clapping hands', 'Puzzle piece', 'Speech bubbles', 'Listening ear']],
      ['Integrity & trust', ['Scales', 'Anchor', 'Fingerprint', 'Raised hand']],
      ['Growth & learning', ['Seedling', 'Stairs', 'Open book', 'Person reading', 'Pencil', 'Graduation cap', 'Brain', 'Flask', 'Light bulb']],
      ['Excellence & purpose', ['Gem', 'Target', 'Compass', 'Mountain and sun', 'Rocket', 'Flame', 'Stopwatch']],
      ['Joy & creativity', ['Smile', 'Laughing face', 'Sun', 'Rainbow', 'Palette', 'Paintbrush', 'Music notes', 'Shapes', 'Building blocks']],
      ['Wellbeing & safety', ['Dove', 'Lotus flower', 'Leaf', 'Heartbeat', 'Apple', 'Water drop', 'Umbrella', 'First aid kit']],
      ['Community & world', ['Globe', 'Hands around a circle', 'Person in a circle', 'Languages', 'Bridge', 'Tree', 'Recycle arrows']],
    ]);
    const tiles = within(picker()).getAllByRole('option');
    expect(tiles).toHaveLength(62);
    expect(tiles.map(t => t.getAttribute('aria-label')).join(' | ')).not.toMatch(/\b(shield|star|medal|award|trophy|crown|lock|ring|tick|check|magnifying|hourglass|flag|eye|house|bullhorn|link|gift|key)\b/i);
    // A desktop: 9 to a row, so every group fits one row.
    expect((groups[0].querySelector('[style*="grid-template-columns"]') as HTMLElement).style.gridTemplateColumns).toMatch(/^repeat\(9,/);
    expect(tiles.filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.getAttribute('aria-label'))).toEqual(['Heart']);
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search icons' }));
  });

  it('marks an icon another value has with a dot, explained as “Used by another value” — the value’s own icon has none (AC-PTS-304)', async () => {
    server.company_core_values = [{ ...INTEGRITY, icon: 'gem' }, KINDNESS];
    await open();
    fireEvent.click(button('Change the icon for Kindness'));
    const dotted = within(picker()).getAllByRole('option').filter(t => t.querySelector('span')).map(t => t.getAttribute('aria-label'));
    expect(dotted).toEqual(['Gem']);
    expect(within(document.body).getByText('Used by another value')).toBeInTheDocument();
  });

  it('shows no dot and no key when no other value has an icon from the set', async () => {
    server.company_core_values = [{ ...INTEGRITY, icon: 'trophy' }, KINDNESS];
    await open();
    fireEvent.click(button('Change the icon for Integrity'));
    // Kindness has no icon, so it shows the heart: the heart is used by another value.
    expect(within(picker()).getAllByRole('option').filter(t => t.querySelector('span')).map(t => t.getAttribute('aria-label'))).toEqual(['Heart']);
    fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search icons' }), { key: 'Escape' });
    cleanup();
    server.company_core_values = [{ ...INTEGRITY, icon: 'gem' }];
    await open();
    fireEvent.click(button('Change the icon for Integrity'));
    expect(within(picker()).getAllByRole('option').filter(t => t.querySelector('span'))).toEqual([]);
    expect(within(document.body).queryByText('Used by another value')).toBeNull();
  });

  it('searches by word: “team” shows Group of people and Two people carrying a box in one grid with no headings and says how many; “art” shows Palette, not Heart (AC-PTS-318)', async () => {
    await open();
    fireEvent.click(button('Change the icon for Kindness'));
    const search = screen.getByRole('searchbox', { name: 'Search icons' });
    type(search, 'team');
    const found = within(picker()).getAllByRole('option').map(t => t.getAttribute('aria-label'));
    expect(found).toContain('Group of people');
    expect(found).toContain('Two people carrying a box');
    expect(within(picker()).queryAllByRole('group')).toEqual([]);
    expect(within(document.body).getByText(`${found.length} icons`)).toBeInTheDocument();
    type(search, 'art');
    const art = within(picker()).getAllByRole('option').map(t => t.getAttribute('aria-label'));
    expect(art).toContain('Palette');
    expect(art).not.toContain('Heart');
  });

  it('says “No icons match “unicorn”.” with Clear search, keeps the chosen icon, and shows the 9 groups again once cleared (AC-PTS-318)', async () => {
    await open();
    fireEvent.click(button('Change the icon for Kindness'));
    type(screen.getByRole('searchbox', { name: 'Search icons' }), 'unicorn');
    expect(within(document.body).getByText('No icons match “unicorn”.')).toBeInTheDocument();
    expect(screen.queryByRole('listbox', { name: /^Icon for / })).toBeNull();
    // The line's own Clear search (the box's × is called the same).
    fireEvent.click(within(document.body).getAllByRole('button', { name: 'Clear search' }).find(b => b.textContent === 'Clear search')!);
    expect((screen.getByRole('searchbox', { name: 'Search icons' }) as HTMLInputElement).value).toBe('');
    expect(within(picker()).getAllByRole('group')).toHaveLength(9);
    expect(within(picker()).getAllByRole('option').filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.getAttribute('aria-label'))).toEqual(['Heart']);
    expect(saveBar()).toBeNull();
  });

  it('picks the first result with Return in the search box on a desktop', async () => {
    await open();
    fireEvent.click(button('Change the icon for Kindness'));
    const search = screen.getByRole('searchbox', { name: 'Search icons' });
    type(search, 'seedling');
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(screen.queryByRole('listbox', { name: /^Icon for / })).toBeNull();
    expect(iconOn(rowOf('Kindness'))).toBe('seedling');
  });

  it('suggests a new value’s icon from its name as it’s typed — “Growth-minded” gets Seedling — and once an icon is picked, typing no longer changes it (AC-PTS-319)', async () => {
    await open();
    const addIconOn = () => card().getByRole('button', { name: 'Icon for the new core value' }).querySelector('svg[data-icon]')?.getAttribute('data-icon');
    type(addBox(), 'Growth-minded');
    expect(addIconOn()).toBe('seedling');
    type(addBox(), 'Teamwork');
    expect(addIconOn()).toBe('people-group');
    fireEvent.click(card().getByRole('button', { name: 'Icon for the new core value' }));
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Icon for the new core value' })).getByRole('option', { name: 'Gem' }));
    expect(addIconOn()).toBe('gem');
    type(addBox(), 'Teamwork and growth');
    expect(addIconOn()).toBe('gem');
    fireEvent.click(button('Add'));
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
    expect(sent()[0][2]).toEqual({ id: undefined, name: 'Teamwork and growth', icon: 'gem' });
  });

  it('gives a new value whose name suggests nothing the first icon no value has', async () => {
    server.company_core_values = [{ ...INTEGRITY, icon: 'heart' }, { ...KINDNESS, icon: 'hand-heart' }];
    await open();
    add('Ikhlas');
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
    expect(sent()[0][2]).toEqual({ id: undefined, name: 'Ikhlas', icon: 'helping-hand' });
  });

  it('saves the icon an admin picks with the list, and shows it on the row (AC-PTS-301)', async () => {
    await open();
    pick('Kindness', 'Group of people');
    expect(iconOn(rowOf('Kindness'))).toBe('people-group');
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
    // The untouched value goes as it was (no icon: the server keeps what it has).
    expect(sent()[0]).toEqual([INTEGRITY, { ...KINDNESS, icon: 'people' }]);
    expect(iconOn(rowOf('Kindness'))).toBe('people-group');
  });

  it('says another value has the icon too, and lets both have it (AC-PTS-304)', async () => {
    server.company_core_values = [{ ...INTEGRITY, icon: 'gem' }, KINDNESS];
    await open();
    fireEvent.click(button('Change the icon for Kindness'));
    fireEvent.focus(within(picker()).getByRole('option', { name: 'Gem' }));
    expect(within(document.body).getByText('Integrity has this icon too.')).toBeInTheDocument();
    fireEvent.click(within(picker()).getByRole('option', { name: 'Gem' }));
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
    expect(sent()[0]).toEqual([{ ...INTEGRITY, icon: 'gem' }, { ...KINDNESS, icon: 'gem' }]);
    expect(rows().map(iconOn)).toEqual(['gem', 'gem']);
  });

  it('closes the picker on Escape with nothing changed', async () => {
    await open();
    fireEvent.click(button('Change the icon for Kindness'));
    fireEvent.keyDown(within(picker()).getByRole('option', { name: 'Heart' }), { key: 'Escape' });
    expect(screen.queryByRole('listbox', { name: /^Icon for / })).toBeNull();
    expect(saveBar()).toBeNull();
  });

  it('keeps an icon-only change when someone else changed the list meanwhile, until Cancel (AC-PTS-307)', async () => {
    await open();
    const TOLD = 'Someone else changed the core values. Cancel to see the latest list, then make your change again.';
    api.saveCoreValues.mockImplementationOnce(async () => { throw new ApiError(TOLD, 409, 'CORE_VALUES_CHANGED'); });
    pick('Kindness', 'Dove');
    fireEvent.click(button('Save Changes'));
    expect((await card().findByRole('alert')).textContent?.trim()).toBe(TOLD);
    await settle();
    expect(iconOn(rowOf('Kindness'))).toBe('dove');
    fireEvent.click(button('Cancel'));
    expect(iconOn(rowOf('Kindness'))).toBe('heart');
  });

  it('shows the heart for a stored icon no longer in the set, and leaves it out of the save so the server keeps it (AC-PTS-310)', async () => {
    server.company_core_values = [{ ...INTEGRITY, icon: 'trophy' }, KINDNESS];
    await open();
    expect(iconOn(rowOf('Integrity'))).toBe('heart');
    add('Love');
    fireEvent.click(button('Save Changes'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core Values saved'));
    expect(sent()[0][0]).toEqual({ id: 'cv-1', name: 'Integrity', icon: undefined });
    expect(sent()[0][0]).not.toHaveProperty('icon', 'heart');
  });

  it('shows someone who isn’t an admin each value’s icon, but not as a button (AC-PTS-303)', async () => {
    localStorage.setItem('user', JSON.stringify({ role: 'USER' }));
    server.company_core_values = [{ ...INTEGRITY, icon: 'gem' }, KINDNESS];
    await open();
    expect(rows().map(iconOn)).toEqual(['gem', 'heart']);
    expect(screen.queryAllByRole('button', { name: /icon/i })).toEqual([]);
  });
});

describe('Settings → Company — missions stay plain text', () => {
  it('saves the missions as a list of names through the general save, and shows them', async () => {
    await open();
    const box = rename('Safe days', 'Mission');
    type(box, 'Safe and calm days');
    enter(box);
    type(addBox('Mission'), 'Learning every day');
    enter(addBox('Mission'));
    fireEvent.click(button('Save Changes', 'Mission'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Mission saved'));
    expect(api.patchSetting.mock.calls).toEqual([['company_missions', ['Safe and calm days', 'Happy days', 'Learning every day']]]);
    expect(api.saveCoreValues).not.toHaveBeenCalled();
    expect(names('Mission')).toEqual(['Safe and calm days', 'Happy days', 'Learning every day']);
    // The name in a box left open is saved too, once the clash is gone.
    const open2 = rename('Happy days', 'Mission');
    type(open2, 'Learning every day');
    fireEvent.blur(open2);
    fireEvent.click(button('Remove Learning every day', 'Mission'));
    fireEvent.click(button('Save Changes', 'Mission'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(2));
    expect(api.patchSetting.mock.calls[1]).toEqual(['company_missions', ['Safe and calm days', 'Learning every day']]);
    await waitFor(() => expect(saveBar('Mission')).toBeNull());
    expect(names('Mission')).toEqual(['Safe and calm days', 'Learning every day']);
    // A long mission is fine: the 191-character limit is for core values only.
    type(addBox('Mission'), 'x'.repeat(192));
    expect(button('Add', 'Mission').disabled).toBe(false);
  });
});
