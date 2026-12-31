import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import { iconFor } from '../../constants/coreValueIcons.js';
import { valueTile } from '../../utils/companyProfile.js';

// Settings → Company (company-profile.md BR-CO-1 to 7, AC-CO-1 to 5; points-rewards.md §6.13b BR-PTS-282 to 285,
// AC-PTS-321 to 323; ADR 0044, 0056, 0070): the Vision banner, the Mission card and the Core values card. Every add, edit,
// delete and move saves at once, through a pop-up for adding and editing; nothing is picked for a new core value, and Add
// stays off until a name and an icon are chosen; Chinese text shows under the English; a value's tile colour comes from its
// place in the list. The page renders for real; only the settings requests are faked.

const api = vi.hoisted(() => ({ fetchSettings: vi.fn(), patchSetting: vi.fn(), saveCoreValues: vi.fn(), toast: vi.fn((_message: string, _type?: string) => {}) }));
vi.mock('../../api/settings.js', () => ({ fetchSettings: api.fetchSettings, patchSetting: api.patchSetting, saveCoreValues: api.saveCoreValues }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: CompanySettingsPage } = await import('../../pages/CompanySettingsPage.js');

interface Value { id: string; name: string; icon?: string; nameZh?: string | null }
const INTEGRITY: Value = { id: 'cv-1', name: 'Integrity', icon: 'scales', nameZh: '诚信' };
const KINDNESS: Value = { id: 'cv-2', name: 'Kindness', icon: 'hand-heart', nameZh: '仁爱' };
const JOY: Value = { id: 'cv-3', name: 'Joy', icon: 'smile' };
const TEAMWORK: Value = { id: 'cv-4', name: 'Teamwork', icon: 'people' };
/** What the server has stored now. */
let server: Record<string, unknown>;
let client: QueryClient;

beforeEach(() => {
  vi.clearAllMocks();
  window.location.hash = '';
  localStorage.setItem('user', JSON.stringify({ role: 'ADMIN' }));
  server = {
    company_vision: 'To nurture every child',
    company_missions: ['Safe days', 'Happy days'],
    company_core_values: [INTEGRITY, KINDNESS],
  };
  api.fetchSettings.mockImplementation(async () => structuredClone(server));
  api.patchSetting.mockImplementation(async (key: string, value: unknown) => { server = { ...server, [key]: value }; return { key, value }; });
  // The server's save: a known id keeps it (and its icon when none is sent), a new value gets one; a blank Chinese name is none.
  api.saveCoreValues.mockImplementation(async (values: Value[]) => {
    const stored = server.company_core_values as Value[];
    const value = values.map(v => ({
      id: v.id ?? `cv-${v.name}`, name: v.name, icon: v.icon ?? stored.find(s => s.id === v.id)?.icon ?? 'heart', nameZh: v.nameZh || null,
    }));
    server = { ...server, company_core_values: value };
    return { key: 'company_core_values', value };
  });
});

// The Company page renders all its cards; with the full run's other files 5 s can run out (2026-12-26).
vi.setConfig({ testTimeout: 15_000 });

async function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><CompanySettingsPage /></QueryClientProvider>);
  await screen.findByRole('heading', { name: 'Core values' });
}
/** Lets everything already on its way arrive and be drawn. */
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
const card = (title: 'Core values' | 'Mission' | 'Vision') => screen.getByRole('region', { name: title });
const rows = (title: 'Core values' | 'Mission') => [...card(title).querySelectorAll('li')];
/** Each row's words, top to bottom — not a mission tile's number, which is drawn for the eye only (aria-hidden). */
const texts = (title: 'Core values' | 'Mission') => rows(title).map(r => {
  const copy = r.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden]').forEach(h => h.remove());
  return copy.textContent?.trim();
});
/** A row's icon tile: its colours, and the icon it draws. */
const tileOf = (row: HTMLElement) => {
  const tile = row.querySelector<HTMLElement>('span[aria-hidden]')!;
  return { background: tile.style.background, color: tile.style.color, icon: tile.querySelector('svg')?.getAttribute('data-icon'), text: tile.textContent };
};
/** A colour as the browser writes it back. */
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
};
const dialog = () => screen.getByRole('dialog');
const inDialog = () => within(dialog());
const field = (label: string) => inDialog().getByLabelText(label) as HTMLInputElement | HTMLTextAreaElement;
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const mainButton = (name: string) => inDialog().getByRole('button', { name }) as HTMLButtonElement;
/** The pop-up's line under the header: what's missing, or why it can't be saved. */
const problemLine = () => [...dialog().querySelectorAll('svg[data-icon="circle-info"], svg[data-icon="circle-exclamation"]')]
  .map(svg => svg.parentElement!).find(el => el.tagName === 'DIV')?.textContent?.trim() ?? null;
/** The icons shown as picked — once each, though one can show twice (under Suggested and in its own group). */
const chosenIcons = () => [...new Set(inDialog().queryAllByRole('option').filter(o => o.getAttribute('aria-selected') === 'true').map(o => o.getAttribute('aria-label')))];
/** Picks an icon in its own group (it can show under Suggested too). */
const pickIcon = (label: string) => { const tiles = inDialog().getAllByRole('option', { name: label }); fireEvent.click(tiles[tiles.length - 1]); };
const press = (name: string, where: HTMLElement = document.body) => fireEvent.click(within(where).getByRole('button', { name }));

describe('Settings → Company — the core values card', () => {
  it('shows each value with its Chinese name under the English, and colours the tiles by place in the list (AC-PTS-322, 323)', async () => {
    server.company_core_values = [INTEGRITY, KINDNESS, JOY, TEAMWORK];
    await open();
    expect(texts('Core values')).toEqual(['Integrity诚信', 'Kindness仁爱', 'Joy', 'Teamwork']);
    const zh = card('Core values').querySelectorAll('[lang="zh"]');
    expect([...zh].map(z => z.textContent)).toEqual(['诚信', '仁爱']);
    const tiles = rows('Core values').map(tileOf);
    expect(tiles.map(t => t.background)).toEqual([0, 1, 2, 3].map(i => rgb(valueTile(i).background)));
    expect(new Set(tiles.map(t => t.background)).size).toBe(4);
    expect(tiles.map(t => t.icon)).toEqual(['scale-balanced', iconFor('hand-heart').iconName, iconFor('smile').iconName, iconFor('people').iconName]);
  });

  it('saves a new order at once when a value is dragged, with the list as it was loaded, and its colour follows its new place (AC-PTS-323; AC-CO-5)', async () => {
    server.company_core_values = [INTEGRITY, KINDNESS, JOY, TEAMWORK];
    await open();
    const [first, , , fourth] = rows('Core values');
    fireEvent.dragStart(fourth);
    fireEvent.dragOver(first);
    fireEvent.drop(first);
    await waitFor(() => expect(api.saveCoreValues).toHaveBeenCalledTimes(1));
    const [values, before, takeOff] = api.saveCoreValues.mock.calls[0];
    expect([values.map((v: Value) => v.id), before.map((v: Value) => v.id), takeOff]).toEqual([['cv-4', 'cv-1', 'cv-2', 'cv-3'], ['cv-1', 'cv-2', 'cv-3', 'cv-4'], []]);
    await settle();
    expect(texts('Core values')).toEqual(['Teamwork', 'Integrity诚信', 'Kindness仁爱', 'Joy']);
    expect(rows('Core values').map(r => tileOf(r).background)).toEqual([0, 1, 2, 3].map(i => rgb(valueTile(i).background)));
  });

  it('puts the old order back and says so when a new order can’t be saved', async () => {
    await open();
    api.saveCoreValues.mockImplementationOnce(async () => { throw new Error('offline'); });
    const [first, second] = rows('Core values');
    fireEvent.dragStart(second);
    fireEvent.drop(first);
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Couldn’t save the order.', 'error'));
    expect(texts('Core values')).toEqual(['Integrity诚信', 'Kindness仁爱']);
  });
});

describe('Settings → Company — adding a core value (BR-PTS-283; AC-PTS-321)', () => {
  const openAdd = async () => { await open(); press('Add value', card('Core values')); };

  it('opens with an empty name and Chinese name and no icon picked, with Add off and saying what’s missing', async () => {
    await openAdd();
    expect(screen.getByRole('dialog', { name: 'Add core value' })).toBeInTheDocument();
    expect([field('Name').value, field('Name in Chinese').value]).toEqual(['', '']);
    expect(chosenIcons()).toEqual([]);
    expect(inDialog().queryByRole('group', { name: 'Suggested' })).toBeNull();
    expect(mainButton('Add').disabled).toBe(true);
    expect(problemLine()).toBe('Enter a name.');
    // A name alone isn't enough: the icon is still to be chosen.
    type('Name', 'Respect');
    expect([mainButton('Add').disabled, problemLine()]).toEqual([true, 'Choose an icon.']);
    expect(inDialog().queryByLabelText('Position')).toBeNull();
  });

  it('lists the icons that suit the typed name first, under Suggested, without picking one — Add stays off until an icon is picked', async () => {
    await openAdd();
    type('Name', 'Growth-minded');
    const suggested = within(inDialog().getByRole('group', { name: 'Suggested' })).getAllByRole('option').map(o => o.getAttribute('aria-label'));
    expect(suggested[0]).toBe('Seedling');
    expect(suggested.length).toBeLessThanOrEqual(3);
    expect(chosenIcons()).toEqual([]);
    expect(mainButton('Add').disabled).toBe(true);
    pickIcon('Seedling');
    expect(chosenIcons()).toEqual(['Seedling']);
    expect(mainButton('Add').disabled).toBe(false);
    // Typing more of the name never changes the pick.
    type('Name', 'Teamwork');
    expect(chosenIcons()).toEqual(['Seedling']);
    expect(mainButton('Add').disabled).toBe(false);
  });

  it('adds the value with its icon and Chinese name, saved at once with the list as loaded, and shows it last', async () => {
    await openAdd();
    type('Name', 'Joy');
    type('Name in Chinese', '快乐');
    pickIcon('Smile');
    fireEvent.click(mainButton('Add'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core value added'));
    const [values, before] = api.saveCoreValues.mock.calls[0];
    expect(values).toEqual([
      { id: 'cv-1', name: 'Integrity', icon: 'scales', nameZh: '诚信' }, { id: 'cv-2', name: 'Kindness', icon: 'hand-heart', nameZh: '仁爱' },
      { name: 'Joy', icon: 'smile', nameZh: '快乐' },
    ]);
    expect(before).toEqual([INTEGRITY, KINDNESS]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(texts('Core values')).toEqual(['Integrity诚信', 'Kindness仁爱', 'Joy快乐']);
  });

  it('refuses a name or a Chinese name another value has — whatever the capitals and spaces — and one over 191 characters, keeping what was typed (AC-PTS-322)', async () => {
    await openAdd();
    pickIcon('Smile');
    type('Name', ' kindness ');
    expect([problemLine(), mainButton('Add').disabled, field('Name').value]).toEqual(['“Kindness” is already a core value.', true, ' kindness ']);
    expect(field('Name').getAttribute('aria-invalid')).toBe('true');
    type('Name', 'Joy');
    type('Name in Chinese', '仁爱');
    expect([problemLine(), mainButton('Add').disabled]).toEqual(['仁爱 is already a core value.', true]);
    type('Name in Chinese', '快乐');
    type('Name', 'x'.repeat(192));
    expect([problemLine(), mainButton('Add').disabled, field('Name').value.length]).toEqual(['Keep it to 191 characters. This has 192.', true, 192]);
    type('Name', 'x'.repeat(191));
    expect(mainButton('Add').disabled).toBe(false);
    expect(api.saveCoreValues).not.toHaveBeenCalled();
  });

  it('keeps the pop-up open with the server’s reason when the save is refused, and says when someone changed the list meanwhile', async () => {
    await openAdd();
    type('Name', 'Joy');
    pickIcon('Smile');
    api.saveCoreValues.mockImplementationOnce(async () => { throw new ApiError('快乐 is already a core value.', 400); });
    fireEvent.click(mainButton('Add'));
    await waitFor(() => expect(problemLine()).toBe('快乐 is already a core value.'));
    expect(field('Name').value).toBe('Joy');
    api.saveCoreValues.mockImplementationOnce(async () => { throw new ApiError('Someone else changed the core values.', 409, 'CORE_VALUES_CHANGED'); });
    fireEvent.click(mainButton('Add'));
    const loads = api.fetchSettings.mock.calls.length;
    await waitFor(() => expect(problemLine()).toBe('Someone changed the list meanwhile. Close this and try again.'));
    // The latest list is fetched, for when the pop-up is closed.
    await waitFor(() => expect(api.fetchSettings.mock.calls.length).toBeGreaterThan(loads));
    expect(api.toast).not.toHaveBeenCalled();
  });
});

describe('Settings → Company — the core value icon picker in the pop-up (BR-PTS-271, 274; AC-PTS-304, 305, 318)', () => {
  const groups = () => inDialog().getAllByRole('group').filter(g => g.getAttribute('aria-labelledby')?.startsWith('icon-group-'))
    .map(g => [document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent, within(g).getAllByRole('option').length]);

  it('offers the 62 icons under their 9 headings, in order, with a search box — and marks one another value has with a dot, said as “Used by another value”', async () => {
    await open();
    press('Add value', card('Core values'));
    expect(groups()).toEqual([
      ['Care & kindness', 5], ['Children & family', 6], ['Teamwork & communication', 7], ['Integrity & trust', 4],
      ['Growth & learning', 9], ['Excellence & purpose', 7], ['Joy & creativity', 9], ['Wellbeing & safety', 8], ['Community & world', 7],
    ]);
    expect(inDialog().getByRole('searchbox', { name: 'Search icons' })).toBeInTheDocument();
    // Integrity has the scales and Kindness the hand holding a heart: each of those tiles carries the dot.
    const dotted = inDialog().getAllByRole('option').filter(o => o.querySelector('span[aria-hidden]')).map(o => o.getAttribute('aria-label'));
    expect(dotted).toEqual(['Hand holding a heart', 'Scales']);
    expect(inDialog().getByText('Used by another value')).toBeInTheDocument();
  });

  it('says which other value has an icon too when it’s focused, and lets a new value have it as well (AC-PTS-304)', async () => {
    await open();
    press('Add value', card('Core values'));
    type('Name', 'Fairness');
    const scales = inDialog().getAllByRole('option', { name: 'Scales' });
    fireEvent.focus(scales[scales.length - 1]);
    expect(inDialog().getByText('Integrity has this icon too.')).toBeInTheDocument();
    pickIcon('Scales');
    expect(mainButton('Add').disabled).toBe(false);
  });

  it('searches by word — “team” shows Group of people in one grid with no headings and says how many — Return picks the first, and “unicorn” says nothing matches, with Clear search (AC-PTS-318)', async () => {
    await open();
    press('Add value', card('Core values'));
    type('Name', 'Joy');
    const search = inDialog().getByRole('searchbox', { name: 'Search icons' });
    fireEvent.change(search, { target: { value: 'team' } });
    const found = inDialog().getAllByRole('option').map(o => o.getAttribute('aria-label'));
    expect(found).toContain('Group of people');
    expect(groups()).toEqual([]);
    expect(inDialog().getByText(`${found.length} icons`)).toBeInTheDocument();
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(chosenIcons()).toEqual([found[0]]);
    expect(screen.getByRole('dialog', { name: 'Add core value' })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'unicorn' } });
    expect(inDialog().getByText('No icons match “unicorn”.')).toBeInTheDocument();
    // The words under “No icons match” (the box has its own ×, also “Clear search”).
    fireEvent.click(inDialog().getAllByRole('button', { name: 'Clear search' }).find(b => b.textContent === 'Clear search')!);
    // The headings are back — Suggested (for “Joy”) first, then the 9 groups.
    expect(groups().map(([name]) => name)).toEqual(['Suggested', 'Care & kindness', 'Children & family', 'Teamwork & communication', 'Integrity & trust',
      'Growth & learning', 'Excellence & purpose', 'Joy & creativity', 'Wellbeing & safety', 'Community & world']);
    expect(chosenIcons()).toEqual([found[0]]);
  });
});

describe('Settings → Company — editing and deleting a core value', () => {
  it('opens Edit on the value’s own name, Chinese name and icon, and saves a new Chinese name, a cleared one as none, and a new position', async () => {
    server.company_core_values = [INTEGRITY, KINDNESS, JOY];
    await open();
    press('Edit Kindness', card('Core values'));
    expect(screen.getByRole('dialog', { name: 'Edit core value' })).toBeInTheDocument();
    expect([field('Name').value, field('Name in Chinese').value, chosenIcons()]).toEqual(['Kindness', '仁爱', ['Hand holding a heart']]);
    type('Name in Chinese', '慈爱');
    fireEvent.change(field('Position'), { target: { value: '0' } });
    fireEvent.click(mainButton('Save'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core value saved'));
    expect(api.saveCoreValues.mock.calls[0][0].map((v: Value) => [v.id, v.nameZh])).toEqual([['cv-2', '慈爱'], ['cv-1', '诚信'], ['cv-3', null]]);
    expect(texts('Core values')).toEqual(['Kindness慈爱', 'Integrity诚信', 'Joy']);

    press('Edit Integrity', card('Core values'));
    type('Name in Chinese', '');
    fireEvent.click(mainButton('Save'));
    await waitFor(() => expect(api.saveCoreValues).toHaveBeenCalledTimes(2));
    expect(api.saveCoreValues.mock.calls[1][0][1]).toEqual({ id: 'cv-1', name: 'Integrity', icon: 'scales', nameZh: null });
  });

  it('leaves a stored icon no longer in the set out of the save, so the server keeps it, unless another is picked (BR-PTS-278)', async () => {
    server.company_core_values = [{ id: 'cv-1', name: 'Integrity', icon: 'retired-icon' }, KINDNESS];
    await open();
    expect(tileOf(rows('Core values')[0]).icon).toBe('heart');
    press('Edit Integrity', card('Core values'));
    expect(chosenIcons()).toEqual(['Heart']);
    type('Name', 'Honesty');
    fireEvent.click(mainButton('Save'));
    await waitFor(() => expect(api.saveCoreValues).toHaveBeenCalledTimes(1));
    expect(api.saveCoreValues.mock.calls[0][0][0]).toEqual({ id: 'cv-1', name: 'Honesty', icon: undefined, nameZh: null });
    press('Edit Honesty', card('Core values'));
    pickIcon('Gem');
    fireEvent.click(mainButton('Save'));
    await waitFor(() => expect(api.saveCoreValues).toHaveBeenCalledTimes(2));
    expect(api.saveCoreValues.mock.calls[1][0][0].icon).toBe('gem');
  });

  it('asks before deleting a value earning rules use, saying how many, and deletes it off those rules once confirmed (BR-PTS-157)', async () => {
    await open();
    client.setQueryData(['points-rules', 'all'], []);
    api.saveCoreValues.mockImplementationOnce(async () => {
      throw new ApiError('In use', 409, 'CORE_VALUES_IN_USE', { code: 'CORE_VALUES_IN_USE', inUse: [{ ...KINDNESS, rules: 2 }] });
    });
    press('Delete Kindness', card('Core values'));
    const confirm = () => within(screen.getByRole('dialog')).getAllByRole('button').find(b => /^Delete/.test(b.textContent ?? ''))!;
    fireEvent.click(confirm());
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByText('2 earning rules use “Kindness”. They’ll lose it.')).toBeInTheDocument());
    expect(server.company_core_values).toEqual([INTEGRITY, KINDNESS]);
    fireEvent.click(confirm());
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Core value deleted'));
    expect(api.saveCoreValues.mock.calls.map(c => c[2])).toEqual([[], ['cv-2']]);
    expect(texts('Core values')).toEqual(['Integrity诚信']);
    expect(client.getQueryState(['points-rules', 'all'])!.isInvalidated).toBe(true);
  });
});

describe('Settings → Company — the mission card (BR-CO-4, 5)', () => {
  const missionIcon = (i: number) => tileOf(rows('Mission')[i]).icon;

  /** A mission tile's number: what it shows in place of an icon. */
  const missionNumber = (i: number) => tileOf(rows('Mission')[i]).text;

  it('shows a mission with no icon as its number in the whole list — 1, 3 and 4 around mission 2’s icon — never the old bullseye (AC-CO-3)', async () => {
    server.company_missions = [
      'Safe days', { text: 'Happy days', zh: null, title: 'Joy', icon: 'heart' }, 'Kind days', { text: 'Brave days', zh: null, title: null, icon: null },
    ];
    await open();
    expect(texts('Mission')).toEqual(['Safe days', 'JoyHappy days', 'Kind days', 'Brave days']);
    expect([0, 1, 2, 3].map(missionNumber)).toEqual(['1', '', '3', '4']);
    expect([0, 1, 2, 3].map(missionIcon)).toEqual([undefined, iconFor('heart').iconName, undefined, undefined]);
    expect(card('Mission').querySelector('svg[data-icon="bullseye"]')).toBeNull();
    // Its buttons still name it by its place.
    expect(within(card('Mission')).getByRole('button', { name: 'Edit mission 1' })).toBeInTheDocument();
  });

  it('in the pop-up, a mission with no icon previews the number it will have — “No icon, shows its number” — following the Position field; a new one shows the next number (AC-CO-3)', async () => {
    server.company_missions = ['Safe days', 'Happy days', 'Kind days'];
    await open();
    const preview = () => inDialog().getByRole('group', { name: 'Icon' }).querySelector<HTMLElement>('span[aria-hidden]')!;
    press('Edit mission 1', card('Mission'));
    expect(preview().textContent).toBe('1');
    expect(preview().querySelector('svg')).toBeNull();
    expect(inDialog().getByText('No icon, shows its number')).toBeInTheDocument();
    fireEvent.change(field('Position'), { target: { value: '2' } });
    expect(preview().textContent).toBe('3');
    cleanup();
    await open();
    press('Add mission', card('Mission'));
    expect(preview().textContent).toBe('4');
    // An icon chosen: the icon in place of the number; “Remove icon” brings the number back.
    press('Choose icon', dialog());
    pickIcon('Group of people');
    expect([preview().textContent, preview().querySelector('svg')?.getAttribute('data-icon')]).toEqual(['', iconFor('people').iconName]);
    press('Remove icon', dialog());
    expect(preview().textContent).toBe('4');
  });

  it('lays out Add mission as Title and Icon, then Mission and Mission in Chinese — no Position on Add — with Add off until the mission is typed (AC-CO-4)', async () => {
    await open();
    press('Add mission', card('Mission'));
    const labels = [...dialog().querySelectorAll('label, span[id$="-icon-label"]')].map(l => l.textContent);
    expect(labels).toEqual(['Title', 'Icon', 'Mission', 'Mission in Chinese']);
    expect(inDialog().queryByLabelText('Position')).toBeNull();
    expect([mainButton('Add').disabled, problemLine()]).toEqual([true, 'Enter the mission.']);
    type('Title', 'Teachers');
    expect(mainButton('Add').disabled).toBe(true);
    type('Mission', 'Grow as teachers');
    expect(mainButton('Add').disabled).toBe(false);
  });

  it('adds a mission with its title, icon and Chinese text, saving the whole list at once in the new shape (AC-CO-3)', async () => {
    await open();
    press('Add mission', card('Mission'));
    type('Title', 'Teachers');
    type('Mission', 'Grow as teachers');
    type('Mission in Chinese', '成长');
    press('Choose icon', dialog());
    pickIcon('Group of people');
    fireEvent.click(mainButton('Add'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Mission added'));
    expect(api.patchSetting.mock.calls).toEqual([['company_missions', [
      { text: 'Safe days', zh: null, title: null, icon: null }, { text: 'Happy days', zh: null, title: null, icon: null },
      { text: 'Grow as teachers', zh: '成长', title: 'Teachers', icon: 'people' },
    ]]]);
    expect(texts('Mission')).toEqual(['Safe days', 'Happy days', 'TeachersGrow as teachers成长']);
    expect(missionIcon(2)).toBe(iconFor('people').iconName);
    expect(card('Mission').querySelector('[lang="zh"]')?.textContent).toBe('成长');
  });

  it('flags a 41-character title and a 501-character mission, keeps them as typed and keeps Save off (AC-CO-4)', async () => {
    await open();
    press('Edit mission 1', card('Mission'));
    type('Title', 't'.repeat(41));
    expect([problemLine(), mainButton('Save').disabled, field('Title').value.length]).toEqual(['Keep it to 40 characters. This has 41.', true, 41]);
    type('Title', 't'.repeat(40));
    type('Mission', 'x'.repeat(501));
    expect([problemLine(), mainButton('Save').disabled, field('Mission').value.length]).toEqual(['Keep it to 500 characters. This has 501.', true, 501]);
    type('Mission', '   ');
    expect([problemLine(), mainButton('Save').disabled]).toEqual(['Enter the mission.', true]);
    expect(api.patchSetting).not.toHaveBeenCalled();
  });

  it('in the icon step, Escape goes back to the fields with what was typed kept, and the focus returns to “Choose icon”', async () => {
    await open();
    press('Add mission', card('Mission'));
    type('Title', 'Families');
    type('Mission', 'Partner with families');
    press('Choose icon', dialog());
    const search = inDialog().getByRole('searchbox', { name: 'Search icons' });
    expect(document.activeElement).toBe(search);
    expect(inDialog().getByRole('button', { name: 'Back' })).toBeInTheDocument();
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Add mission' })).toBeInTheDocument();
    expect([field('Title').value, field('Mission').value]).toEqual(['Families', 'Partner with families']);
    expect(document.activeElement).toBe(inDialog().getByRole('button', { name: 'Choose icon' }));
    // Back does the same; a pick returns too, with the icon shown.
    press('Choose icon', dialog());
    press('Back', dialog());
    expect(document.activeElement).toBe(inDialog().getByRole('button', { name: 'Choose icon' }));
    press('Choose icon', dialog());
    pickIcon('Family under a roof');
    expect(document.activeElement).toBe(inDialog().getByRole('button', { name: 'Choose icon' }));
    expect(inDialog().getByRole('button', { name: 'Remove icon' })).toBeInTheDocument();
  });

  it('saves a mission whose icon is removed with none, so its number shows (AC-CO-3)', async () => {
    server.company_missions = [{ text: 'Grow as teachers', zh: null, title: 'Teachers', icon: 'people' }];
    await open();
    expect(missionIcon(0)).toBe(iconFor('people').iconName);
    press('Edit Teachers', card('Mission'));
    press('Remove icon', dialog());
    expect(inDialog().queryByRole('button', { name: 'Remove icon' })).toBeNull();
    fireEvent.click(mainButton('Save'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Mission saved'));
    expect(api.patchSetting.mock.calls[0]).toEqual(['company_missions', [{ text: 'Grow as teachers', zh: null, title: 'Teachers', icon: null }]]);
    expect([missionNumber(0), missionIcon(0)]).toEqual(['1', undefined]);
  });

  it('at 10 missions, “Add mission” stays in reach but says why it can’t add an 11th, and opens nothing (AC-CO-4)', async () => {
    server.company_missions = Array.from({ length: 10 }, (_, i) => `Mission ${i + 1}`);
    await open();
    const add = within(card('Mission')).getByRole('button', { name: 'Add mission' });
    expect(add.getAttribute('aria-disabled')).toBe('true');
    expect(add.hasAttribute('disabled')).toBe(false);
    expect(within(card('Mission')).getByText('Up to 10 missions.')).toBeInTheDocument();
    expect(document.getElementById(add.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Up to 10 missions.');
    fireEvent.click(add);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('deletes a mission and moves one, each saved at once and still there after a reload (AC-CO-5)', async () => {
    server.company_missions = ['Safe days', 'Happy days', 'Kind days'];
    await open();
    press('Delete mission 2', card('Mission'));
    fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button').find(b => /^Delete/.test(b.textContent ?? ''))!);
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Mission deleted'));
    expect(api.patchSetting.mock.calls[0][1].map((m: { text: string }) => m.text)).toEqual(['Safe days', 'Kind days']);
    const [first, second] = rows('Mission');
    fireEvent.dragStart(second);
    fireEvent.drop(first);
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(2));
    expect(api.patchSetting.mock.calls[1][1].map((m: { text: string }) => m.text)).toEqual(['Kind days', 'Safe days']);
    cleanup();
    await open();
    expect(texts('Mission')).toEqual(['Kind days', 'Safe days']);
  });
});

describe('Settings → Company — the vision (BR-CO-3)', () => {
  it('saves the vision with its Chinese text and shows the Chinese under the English; cleared, only the English shows (AC-CO-2)', async () => {
    await open();
    expect(card('Vision').querySelector('[lang="zh"]')).toBeNull();
    press('Edit vision', card('Vision'));
    expect([field('Vision').value, field('Vision in Chinese').value]).toEqual(['To nurture every child', '']);
    type('Vision in Chinese', '培育每一个孩子');
    fireEvent.click(mainButton('Save'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Vision saved'));
    expect(api.patchSetting.mock.calls[0]).toEqual(['company_vision', { text: 'To nurture every child', zh: '培育每一个孩子' }]);
    expect(card('Vision').querySelector('[lang="zh"]')?.textContent).toBe('培育每一个孩子');
    press('Edit vision', card('Vision'));
    type('Vision in Chinese', '');
    fireEvent.click(mainButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(2));
    await settle();
    expect(card('Vision').querySelector('[lang="zh"]')).toBeNull();
    expect(within(card('Vision')).getByText('To nurture every child')).toBeInTheDocument();
  });

  it('keeps 1,001 characters as typed, flags them and keeps Save off — and the English is required (AC-CO-2)', async () => {
    await open();
    press('Edit vision', card('Vision'));
    type('Vision in Chinese', '育'.repeat(1001));
    expect([problemLine(), mainButton('Save').disabled, field('Vision in Chinese').value.length]).toEqual(['Keep it to 1,000 characters. This has 1,001.', true, 1001]);
    type('Vision in Chinese', '育'.repeat(1000));
    type('Vision', '');
    expect([problemLine(), mainButton('Save').disabled]).toEqual(['Enter the vision.', true]);
    expect(api.patchSetting).not.toHaveBeenCalled();
  });
});

describe('Settings → Company — who may change it, and when it can’t be read', () => {
  it('shows someone who isn’t an admin the vision, missions and core values with nothing to change them by (AC-CO-1; BR-PTS-154)', async () => {
    localStorage.setItem('user', JSON.stringify({ role: 'USER' }));
    await open();
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(texts('Core values')).toEqual(['Integrity诚信', 'Kindness仁爱']);
    expect(texts('Mission')).toEqual(['Safe days', 'Happy days']);
    expect(within(card('Vision')).getByText('To nurture every child')).toBeInTheDocument();
    for (const title of ['Vision', 'Mission', 'Core values'] as const) expect(within(card(title)).queryAllByRole('button'), title).toEqual([]);
    expect(rows('Core values').every(r => r.getAttribute('draggable') !== 'true')).toBe(true);
  });

  it('says the core values couldn’t be loaded, with Retry — never that there are none — when they come back in an unknown shape', async () => {
    for (const odd of [['Integrity', 'Kindness'], { note: 'x' }, 'Integrity']) {
      server.company_core_values = odd;
      await open();
      expect(within(card('Core values')).getByRole('alert').textContent).toContain('Couldn’t load the core values.');
      expect(screen.queryByText('No core values yet.')).toBeNull();
      expect(within(card('Core values')).queryByRole('button', { name: 'Add value' })).toBeNull();
      server.company_core_values = [INTEGRITY];
      press('Retry', card('Core values'));
      await waitFor(() => expect(texts('Core values')).toEqual(['Integrity诚信']));
      cleanup();
    }
  });

  it('says there are none when a school has none, with Add value', async () => {
    delete server.company_core_values;
    server.company_missions = [];
    await open();
    expect(within(card('Core values')).getByText('No core values yet.')).toBeInTheDocument();
    expect(within(card('Mission')).getByText('No missions yet.')).toBeInTheDocument();
    expect(within(card('Core values')).getByRole('button', { name: 'Add value' })).toBeInTheDocument();
  });

  it('says the settings couldn’t be loaded, with a Retry that loads them', async () => {
    api.fetchSettings.mockImplementationOnce(async () => { throw new Error('offline'); });
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><CompanySettingsPage /></QueryClientProvider>);
    expect(await screen.findByText(/Couldn’t load the settings\./)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Core values' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Core values' })).toBeInTheDocument();
    expect(texts('Core values')).toEqual(['Integrity诚信', 'Kindness仁爱']);
  });
});
