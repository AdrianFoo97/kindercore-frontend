import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/common/Toast';
import { NO_HOURS_TEXT } from '../../pages/branches/branchHours';

// Settings → Company → Branches (requirement: docs/requirements/branches.md). A branch — name, address and opening
// hours — is added in the "New branch" pop-up and changed in the "Edit branch" pop-up (the pencil); Add / Done only
// change the list on screen, the card's Save writes it, the card's Cancel puts it back. Saving branches also moves
// classes, subjects, teachers and timetables made before any branch existed onto the first branch (server side), so
// the Planner's lists must be refreshed. The Planner's "Add a branch" link opens this page on the Branches tab.
// Only the settings API is faked; the page runs for real.

type Branch = Record<string, unknown>;
const api = vi.hoisted(() => ({
  fetchSettings: vi.fn(async () => ({ company_branches: [] as unknown[] })),
  patchSetting: vi.fn(async (key: string, value: unknown) => ({ key, value })),
}));
vi.mock('../../api/settings.js', () => api);

const { default: CompanySettingsPage } = await import('../../pages/CompanySettingsPage.js');

const PLANNER_KEYS = ['planner-classrooms', 'planner-subjects', 'planner-teachers', 'planner-blocks', 'saved-timetables'];
const SKUDAI = { id: 'b1', name: 'Skudai', address: '1 Jalan Skudai', openDays: [0, 1, 2, 3], openMinute: 540, closeMinute: 720 };
const INDAH = { id: 'b2', name: 'Bukit Indah', address: '12 Jalan Indah 1' };

let client: QueryClient;
const show = (branches: Branch[] = []) => {
  api.fetchSettings.mockImplementation(async () => ({ company_branches: branches }));
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // What the Planner had loaded before the branch existed.
  for (const key of PLANNER_KEYS) client.setQueryData([key], []);
  client.setQueryData(['staff'], []);
  return render(<QueryClientProvider client={client}><ToastProvider><CompanySettingsPage /></ToastProvider></QueryClientProvider>);
};
const invalidated = (key: string) => client.getQueryState([key])?.isInvalidated;
const asRole = (role: string) => localStorage.setItem('user', JSON.stringify({ role }));
const dialog = () => screen.getByRole('dialog');
const inDialog = () => within(dialog());
const button = (name: string) => screen.getByRole('button', { name });
/** The card's own Cancel / Save (the pop-up's are inside the dialog). */
const cardButton = (name: string) => screen.getAllByRole('button', { name }).find(b => !b.closest('[role="dialog"]'))!;
const sent = (call = 0) => api.patchSetting.mock.calls[call][1] as Branch[];

/** Opens "New branch" and types the name and address. */
const startNew = async (name: string, address: string) => {
  fireEvent.click(await screen.findByRole('button', { name: 'Add branch' }));
  fireEvent.change(inDialog().getByLabelText('Name'), { target: { value: name } });
  fireEvent.change(inDialog().getByLabelText('Address'), { target: { value: address } });
};

beforeEach(() => {
  localStorage.clear();
  asRole('ADMIN');
  api.fetchSettings.mockClear();
  api.patchSetting.mockReset();
  api.patchSetting.mockImplementation(async (key: string, value: unknown) => ({ key, value }));
  window.location.hash = '#branches';
});
afterEach(() => { window.location.hash = ''; });

describe('Settings → Company → Branches', () => {
  it('opens on the Branches tab, under the page title “Company”, when reached from the Planner’s “Add a branch” link', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'Company', level: 1 })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Branches' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Branches', level: 2 })).toBeTruthy();
    expect(screen.getByText('No branches yet.')).toBeTruthy();
  });

  it('opens on the Company tab when reached any other way', async () => {
    window.location.hash = '';
    show();
    expect(await screen.findByRole('heading', { name: 'Company', level: 1 })).toBeTruthy();
    expect(screen.queryByText('No branches yet.')).toBeNull();
  });

  it('with no branches yet, says so and offers one “Add branch” button', async () => {
    show();
    await screen.findByText('No branches yet.');
    expect(screen.getAllByRole('button', { name: 'Add branch' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull(); // nothing changed yet
  });

  it('lists each branch with its address and opening hours — or says it has none and what that means', async () => {
    show([SKUDAI, INDAH, { id: 'b3', name: 'Tebrau', address: '3 Jalan Tebrau', openDays: [0, 1, 2, 3, 4, 5], openMinute: 450, closeMinute: 1080 }]);
    expect(await screen.findByText('Mon–Thu · 9 AM–12 PM')).toBeTruthy();
    expect(screen.getByText('1 Jalan Skudai')).toBeTruthy();
    expect(screen.getByText('12 Jalan Indah 1')).toBeTruthy();
    expect(screen.getByText(NO_HOURS_TEXT)).toBeTruthy(); // Bukit Indah: no hours set
    expect(screen.getByText('Mon–Sat · 7:30 AM–6 PM')).toBeTruthy(); // a Saturday is shown too (AC-BRANCH-13)
    expect(screen.queryByText('No branches yet.')).toBeNull();
    // The one Add branch button moves to the card's header; each row has its own pencil and ×.
    expect(screen.getAllByRole('button', { name: 'Add branch' })).toHaveLength(1);
    for (const name of ['Skudai', 'Bukit Indah', 'Tebrau']) {
      expect(button(`Edit ${name}`)).toBeTruthy();
      expect(button(`Remove ${name}`)).toBeTruthy();
    }
  });

  it('never draws a stored map link — a javascript: or http: one is replaced by the Google Maps search for the branch’s address, so “Open in Google Maps” is always https', async () => {
    show([
      { ...SKUDAI, mapsUrl: 'javascript:alert(1)' },
      { ...INDAH, mapsUrl: 'http://maps.example/indah' },
    ]);
    await screen.findByText('1 Jalan Skudai');
    const links = screen.getAllByRole('link', { name: /Open in Google Maps/ });
    expect(links.map(a => a.getAttribute('href'))).toEqual([
      'https://www.google.com/maps/search/?api=1&query=1%20Jalan%20Skudai',
      'https://www.google.com/maps/search/?api=1&query=12%20Jalan%20Indah%201',
    ]);
    for (const a of links) expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    expect(document.body.innerHTML).not.toContain('javascript:');
  });

  it('shows someone who isn’t an admin every branch’s name, address and hours — with no Add branch, pencil or remove', async () => {
    asRole('STAFF');
    show([SKUDAI, INDAH]);
    expect(await screen.findByText('Mon–Thu · 9 AM–12 PM')).toBeTruthy();
    expect(screen.getByText('Skudai')).toBeTruthy();
    expect(screen.getByText('12 Jalan Indah 1')).toBeTruthy();
    expect(screen.getByText(NO_HOURS_TEXT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add branch' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
  });

  it('adds a branch with its opening hours left off: it shows “No opening hours set”, and Save sends it with no hours', async () => {
    show();
    await startNew('Bukit Indah', '12 Jalan Indah 1');
    expect(inDialog().getByRole('heading', { name: 'New branch' })).toBeTruthy();
    expect((inDialog().getByRole('checkbox', { name: 'Set opening hours' }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(inDialog().getByRole('button', { name: 'Add' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Bukit Indah')).toBeTruthy();
    expect(screen.getByText(NO_HOURS_TEXT)).toBeTruthy();
    expect(api.patchSetting).not.toHaveBeenCalled(); // Add only changes the list on screen

    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(api.patchSetting.mock.calls[0][0]).toBe('company_branches');
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).toMatchObject({ name: 'Bukit Indah', address: '12 Jalan Indah 1' });
    expect(sent()[0].openDays ?? null).toBeNull();
    expect(sent()[0].openMinute ?? null).toBeNull();
    expect(sent()[0].closeMinute ?? null).toBeNull();
    expect(within(await screen.findByRole('status')).getByText('Saved')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull(); // saved: the Save bar goes
  });

  it('turning opening hours on starts at Mon–Fri, 7 AM–7 PM; picking Mon–Thu, 9 AM–12 PM shows in the list and is what Save sends', async () => {
    show();
    await startNew('Skudai', '1 Jalan Skudai');
    fireEvent.click(inDialog().getByRole('checkbox', { name: 'Set opening hours' }));
    const pressed = (d: string) => inDialog().getByRole('button', { name: d }).getAttribute('aria-pressed');
    expect(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(pressed)).toEqual(['true', 'true', 'true', 'true', 'true', 'false', 'false']);
    expect((inDialog().getByLabelText('Opens') as HTMLSelectElement).value).toBe('420');
    expect((inDialog().getByLabelText('Closes') as HTMLSelectElement).value).toBe('1140');

    fireEvent.click(inDialog().getByRole('button', { name: 'Fri' }));
    fireEvent.change(inDialog().getByLabelText('Opens'), { target: { value: '540' } });
    fireEvent.change(inDialog().getByLabelText('Closes'), { target: { value: '720' } });
    fireEvent.click(inDialog().getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Mon–Thu · 9 AM–12 PM')).toBeTruthy();

    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(sent()[0]).toMatchObject({ name: 'Skudai', openDays: [0, 1, 2, 3], openMinute: 540, closeMinute: 720 });
  });

  it('a Saturday can be ticked — the pop-up says the planner still covers Monday to Friday only — and it is saved and shown', async () => {
    show();
    await startNew('Tebrau', '3 Jalan Tebrau');
    fireEvent.click(inDialog().getByRole('checkbox', { name: 'Set opening hours' }));
    expect(inDialog().queryByText(/planner covers Monday to Friday only/)).toBeNull();
    fireEvent.click(inDialog().getByRole('button', { name: 'Sat' }));
    expect(inDialog().getByText('Saturday and Sunday are saved, but the planner covers Monday to Friday only.')).toBeTruthy();
    fireEvent.click(inDialog().getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Mon–Sat · 7 AM–7 PM')).toBeTruthy();
    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(sent()[0].openDays).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('keeps Add off, with the reason, until the name and address are filled in — a cleared field says what’s missing', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Add branch' }));
    const add = () => inDialog().getByRole('button', { name: 'Add' }) as HTMLButtonElement;
    expect(add().disabled).toBe(true);
    expect(add().title).toBe('Add the branch name.');
    expect(inDialog().queryByRole('alert')).toBeNull(); // nothing typed yet — no red line

    fireEvent.change(inDialog().getByLabelText('Name'), { target: { value: 'Skudai' } });
    expect(add().disabled).toBe(true);
    expect(add().title).toBe('Add the address.');
    fireEvent.change(inDialog().getByLabelText('Address'), { target: { value: '1 Jalan Skudai' } });
    expect(add().disabled).toBe(false);

    fireEvent.change(inDialog().getByLabelText('Name'), { target: { value: '   ' } });
    expect(add().disabled).toBe(true);
    expect(inDialog().getByRole('alert').textContent).toBe('Add the branch name.');
    fireEvent.change(inDialog().getByLabelText('Name'), { target: { value: 'Skudai' } });
    fireEvent.change(inDialog().getByLabelText('Address'), { target: { value: '' } });
    expect(inDialog().getByRole('alert').textContent).toBe('Add the address.');
    expect(add().disabled).toBe(true);
  });

  it('keeps Add off, with the reason, for hours with no day or closing not after opening — never changing what was picked', async () => {
    show();
    await startNew('Skudai', '1 Jalan Skudai');
    fireEvent.click(inDialog().getByRole('checkbox', { name: 'Set opening hours' }));
    const add = () => inDialog().getByRole('button', { name: 'Add' }) as HTMLButtonElement;
    for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']) fireEvent.click(inDialog().getByRole('button', { name: d }));
    expect(add().disabled).toBe(true);
    expect(inDialog().getByRole('alert').textContent).toBe('Pick at least one opening day.');
    expect(inDialog().queryAllByRole('button', { pressed: true })).toHaveLength(0); // still none — not put back silently

    fireEvent.click(inDialog().getByRole('button', { name: 'Wed' }));
    fireEvent.change(inDialog().getByLabelText('Opens'), { target: { value: '600' } });
    fireEvent.change(inDialog().getByLabelText('Closes'), { target: { value: '600' } });
    expect(add().disabled).toBe(true);
    expect(add().title).toBe('Closing time must be after opening time.');
    expect(inDialog().getByRole('alert').textContent).toBe('Closing time must be after opening time.');
    expect((inDialog().getByLabelText('Opens') as HTMLSelectElement).value).toBe('600');
    expect((inDialog().getByLabelText('Closes') as HTMLSelectElement).value).toBe('600');

    fireEvent.change(inDialog().getByLabelText('Closes'), { target: { value: '660' } });
    expect(add().disabled).toBe(false);
    expect(inDialog().queryByRole('alert')).toBeNull();
  });

  it('the pencil opens “Edit branch” with the name, address and hours; Cancel or Escape changes nothing', async () => {
    show([SKUDAI]);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Skudai' }));
    expect(inDialog().getByRole('heading', { name: 'Edit branch' })).toBeTruthy();
    expect((inDialog().getByLabelText('Name') as HTMLInputElement).value).toBe('Skudai');
    expect((inDialog().getByLabelText('Address') as HTMLInputElement).value).toBe('1 Jalan Skudai');
    expect((inDialog().getByRole('checkbox', { name: 'Set opening hours' }) as HTMLInputElement).checked).toBe(true);
    expect((inDialog().getByLabelText('Opens') as HTMLSelectElement).value).toBe('540');
    expect(inDialog().getByRole('button', { name: 'Fri' }).getAttribute('aria-pressed')).toBe('false');

    const changeAll = () => {
      fireEvent.change(inDialog().getByLabelText('Name'), { target: { value: 'Skudai Jaya' } });
      fireEvent.change(inDialog().getByLabelText('Address'), { target: { value: '9 Jalan Jaya' } });
      fireEvent.click(inDialog().getByRole('button', { name: 'Fri' }));
    };
    changeAll();
    fireEvent.click(inDialog().getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(button('Edit Skudai'));
    changeAll();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    expect(screen.getByText('Skudai')).toBeTruthy();
    expect(screen.getByText('1 Jalan Skudai')).toBeTruthy();
    expect(screen.getByText('Mon–Thu · 9 AM–12 PM')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('Done shows the edit in the list but saves nothing; the card’s Cancel puts the branch back', async () => {
    show([SKUDAI]);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Skudai' }));
    fireEvent.change(inDialog().getByLabelText('Name'), { target: { value: 'Skudai Jaya' } });
    fireEvent.change(inDialog().getByLabelText('Closes'), { target: { value: '1020' } });
    fireEvent.click(inDialog().getByRole('button', { name: 'Done' }));

    expect(screen.getByText('Skudai Jaya')).toBeTruthy();
    expect(screen.getByText('Mon–Thu · 9 AM–5 PM')).toBeTruthy();
    expect(api.patchSetting).not.toHaveBeenCalled();

    fireEvent.click(cardButton('Cancel'));
    expect(screen.getByText('Skudai')).toBeTruthy();
    expect(screen.getByText('Mon–Thu · 9 AM–12 PM')).toBeTruthy();
    expect(screen.queryByText('Skudai Jaya')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(api.patchSetting).not.toHaveBeenCalled();
  });

  it('Done with nothing changed leaves the list alone — no Save bar appears', async () => {
    show([SKUDAI]);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Skudai' }));
    fireEvent.click(inDialog().getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('a renamed branch is saved with its own id and opening hours, so its classes stay with it', async () => {
    show([SKUDAI, INDAH]);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Skudai' }));
    fireEvent.change(inDialog().getByLabelText('Name'), { target: { value: 'Skudai Jaya' } });
    fireEvent.click(inDialog().getByRole('button', { name: 'Done' }));
    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(sent()[0]).toMatchObject({ id: 'b1', name: 'Skudai Jaya', address: '1 Jalan Skudai', openDays: [0, 1, 2, 3], openMinute: 540, closeMinute: 720 });
    expect(sent()[1]).toMatchObject({ id: 'b2', name: 'Bukit Indah' });
  });

  it('× takes a branch off the list on screen; Save sends the list without it, Cancel brings it back', async () => {
    show([SKUDAI, INDAH]);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Bukit Indah' }));
    expect(screen.queryByText('Bukit Indah')).toBeNull();
    fireEvent.click(cardButton('Cancel'));
    expect(screen.getByText('Bukit Indah')).toBeTruthy();

    fireEvent.click(button('Remove Bukit Indah'));
    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(sent().map(b => b.id)).toEqual(['b1']);
  });

  it('a refused Save shows the server’s reason and keeps the changes on screen', async () => {
    show([SKUDAI]);
    api.patchSetting.mockImplementationOnce(async () => { throw new Error('Skudai still has classes — move or delete them first.'); });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Skudai' }));
    fireEvent.click(cardButton('Save'));
    expect((await screen.findByRole('alert')).textContent).toBe('Skudai still has classes — move or delete them first.');
    expect(screen.queryByText('Skudai')).toBeNull(); // still removed on screen, still to be saved
    expect(cardButton('Save')).toBeTruthy();
  });

  it('after branches are saved, the Planner’s classes, subjects, teachers, blocks and timetables are refreshed — nothing else', async () => {
    show();
    await startNew('Bukit Indah', '12 Jalan Indah 1, Johor Bahru');
    fireEvent.click(inDialog().getByRole('button', { name: 'Add' }));
    for (const key of PLANNER_KEYS) expect(invalidated(key)).toBe(false); // not before the save

    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(api.patchSetting.mock.calls[0][0]).toBe('company_branches');
    await waitFor(() => { for (const key of PLANNER_KEYS) expect(invalidated(key), key).toBe(true); });
    await waitFor(() => expect(api.fetchSettings).toHaveBeenCalledTimes(2)); // the settings themselves are re-read too
    expect(invalidated('staff')).toBe(false);
  });

  it('a branch added and saved, then edited and saved again, keeps the id the server gave it — not counted as removed and re-added', async () => {
    show();
    // The server gives a new branch its lasting id and sends the saved list back.
    api.patchSetting.mockImplementation(async (key: string, value: unknown) =>
      ({ key, value: (value as Branch[]).map(b => (b.id ? b : { ...b, id: 'b-new' })) }));
    await startNew('Bukit Indah', '12 Jalan Indah 1');
    fireEvent.click(inDialog().getByRole('button', { name: 'Add' }));
    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(sent(0)[0].id).toBeUndefined();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull());

    fireEvent.click(button('Edit Bukit Indah'));
    fireEvent.click(inDialog().getByRole('checkbox', { name: 'Set opening hours' }));
    fireEvent.click(inDialog().getByRole('button', { name: 'Done' }));
    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(2));
    expect(sent(1)).toHaveLength(1);
    expect(sent(1)[0]).toMatchObject({ id: 'b-new', name: 'Bukit Indah', openDays: [0, 1, 2, 3, 4], openMinute: 420, closeMinute: 1140 });
  });

  it('after a Save, the card’s Cancel goes back to what was saved — not to the list before it', async () => {
    show([SKUDAI]);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Skudai' }));
    fireEvent.click(cardButton('Save'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull());
    await startNew('Tebrau', '3 Jalan Tebrau');
    fireEvent.click(inDialog().getByRole('button', { name: 'Add' }));
    fireEvent.click(cardButton('Cancel'));
    expect(screen.getByText('No branches yet.')).toBeTruthy();
    expect(screen.queryByText('Skudai')).toBeNull();
  });
});
