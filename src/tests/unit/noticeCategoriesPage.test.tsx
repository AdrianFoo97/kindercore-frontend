import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';
import type { NoticeCategory } from '../../api/staffNoticeCategories.js';

// Settings → HRMS → Employee Relations → Notice categories (staff-noticeboard.md §14, AC-NB-45, 46, 48, 52, 53 — the
// screen's side): the list, the New / Edit category pop-up (name, an icon from the grid, a colour set by the app with
// Change colour, two starting values), New students' name-and-colour-only edit, and deleting — moving the notices that
// use a category. The server calls are faked (no server in frontend tests); the page, pop-up and delete dialog run for real.

const SERVER_ICONS = [
  'faBullhorn', 'faFileLines', 'faClipboardCheck', 'faScaleBalanced', 'faListCheck', 'faLightbulb',
  'faShieldHalved', 'faKitMedical', 'faFireExtinguisher', 'faHandsBubbles', 'faVirus', 'faSmog', 'faCloudShowersHeavy',
  'faCalendarXmark', 'faCalendarCheck', 'faUmbrellaBeach', 'faDoorClosed',
  'faStar', 'faMusic', 'faGraduationCap', 'faTrophy', 'faCakeCandles', 'faPaintbrush', 'faFutbol',
  'faUsers', 'faChalkboardUser', 'faHandshake', 'faUserPlus', 'faClock', 'faBus', 'faUtensils', 'faBroom', 'faScrewdriverWrench',
];
const cat = (id: string, name: string, icon: string, color: string, sortOrder: number, noticeCount: number | null = 0, over: Partial<NoticeCategory> = {}): NoticeCategory =>
  ({ id, name, icon, color, sortOrder, builtIn: null, noticeCount, newNoticesAskConfirm: false, newNoticesNoEnd: false, ...over });
const START = [
  cat('gen', 'General', 'faBullhorn', '#14b8a6', 0, 3, { builtIn: 'DEFAULT' }),
  cat('policy', 'Policy & procedure', 'faFileLines', '#3b82f6', 1, 0, { newNoticesAskConfirm: true, newNoticesNoEnd: true }),
  cat('events', 'Events', 'faStar', '#ec4899', 2, 4),
  cat('reminders', 'Reminders & deadlines', 'faClock', '#f59e0b', 3, 1),
  cat('news', 'New students', 'faChildren', '#84cc16', 4, null, { builtIn: 'SCHOOL_NEWS', newNoticesAskConfirm: null, newNoticesNoEnd: null }),
];
const fake = vi.hoisted(() => ({ categories: [] as NoticeCategory[], views: ['HR_NOTICES_POST'] as string[] }));
const api = vi.hoisted(() => ({
  noticeCategoriesKey: ['staff-notices', 'categories'] as const,
  fetchNoticeCategories: vi.fn(async () => ({ categories: fake.categories, icons: SERVER_ICONS })),
  createNoticeCategory: vi.fn(async (_d: unknown) => ({ id: 'new' })),
  updateNoticeCategory: vi.fn(async (_id: string, _d: unknown) => ({ ok: true })),
  reorderNoticeCategories: vi.fn(async (ids: string[]) => { fake.categories = ids.map(id => fake.categories.find(c => c.id === id)!); return { ok: true }; }),
  deleteNoticeCategory: vi.fn(async (_id: string, _moveTo?: string): Promise<{ moved: number }> => ({ moved: 0 })),
  invalidateNoticeCategories: vi.fn(async () => []),
}));
vi.mock('../../api/staffNoticeCategories.js', () => api);
vi.mock('../../api/settings.js', () => ({ fetchSettings: async () => ({}) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: (m: string) => m === 'HR', hasView: (v: string) => fake.views.includes(v), loading: false }),
}));
const { default: NoticeCategoriesPage } = await import('../../pages/settings/NoticeCategoriesPage.js');

function page() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/settings/notice-categories']}>
        <DeleteDialogProvider><NoticeCategoriesPage /></DeleteDialogProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const dialog = () => screen.getByRole('dialog', { name: /category/ });
const nameBox = () => within(dialog()).getByRole('textbox', { name: 'Name' });
const button = (name: string) => within(dialog()).getByRole('button', { name }) as HTMLButtonElement;
const iconChoices = () => within(dialog()).queryAllByRole('radio');
const checkedIcon = () => iconChoices().find(r => r.getAttribute('aria-checked') === 'true')?.getAttribute('aria-label');
async function openNew() {
  page();
  fireEvent.click(await screen.findByRole('button', { name: 'Add category' }));
}
async function openEdit(name: string) {
  page();
  fireEvent.click(await screen.findByRole('button', { name: `Edit ${name}` }));
}
const deleteDialog = () => document.querySelector('[aria-labelledby="delete-dialog-title"]') as HTMLElement | null;

beforeEach(() => {
  fake.categories = START.map(c => ({ ...c }));
  fake.views = ['HR_NOTICES_POST'];
  for (const f of Object.values(api)) if (typeof f === 'function') f.mockClear();
});

describe('Settings → Notice categories — the list', () => {
  it('lists the categories in order with their notice counts — General marked Default, New students Built in, with School news instead of a count', async () => {
    page();
    const rows = await screen.findAllByRole('listitem');
    expect(rows.map(r => r.textContent)).toEqual([
      'GeneralDefault3 notices', 'Policy & procedureNew notices ask to confirm · no end dateNo notices', 'Events4 notices',
      'Reminders & deadlines1 notice', 'New studentsBuilt inSchool news',
    ]);
    expect(screen.getByText('5 categories')).toBeTruthy();
  });

  it('without “Post staff notices” shows the list read-only: no Add, no edit, no reordering (AC-NB-52)', async () => {
    fake.views = [];
    page();
    await screen.findAllByRole('listitem');
    expect(screen.queryByRole('button', { name: 'Add category' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull();
  });
});

describe('Settings → Notice categories — the New category pop-up', () => {
  it('starts on the first icon no category has and a colour no notice category has — Change colour, no colour grid — with Add off until it’s named (AC-NB-45, 46)', async () => {
    await openNew();
    expect(checkedIcon()).toBe('Procedure'); // faClipboardCheck — faBullhorn and faFileLines are taken
    expect(screen.getByRole('button', { name: 'Change colour' })).toBeTruthy();
    expect(document.querySelector('input[type="color"]')).toBeNull();
    expect(within(dialog()).getAllByRole('textbox')).toHaveLength(1);
    expect(button('Add category').disabled).toBe(true);
    fireEvent.change(nameBox(), { target: { value: 'Inspection & compliance' } });
    expect(button('Add category').disabled).toBe(false);
    fireEvent.click(button('Add category'));
    await waitFor(() => expect(api.createNoticeCategory).toHaveBeenCalledTimes(1));
    const sent = api.createNoticeCategory.mock.calls[0][0] as Record<string, unknown>;
    expect(sent).toMatchObject({ name: 'Inspection & compliance', icon: 'faClipboardCheck', newNoticesAskConfirm: false, newNoticesNoEnd: false });
    expect(START.map(c => c.color)).not.toContain(sent.color);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('offers the server’s icons in the grid but never the children icon (AC-NB-46)', async () => {
    await openNew();
    const labels = iconChoices().map(r => r.getAttribute('aria-label'));
    expect(labels).toHaveLength(SERVER_ICONS.length);
    expect(labels).not.toContain('New students');
  });

  it('refuses “ general ” and “new students” as names already used: Add off, with the reason (AC-NB-45)', async () => {
    await openNew();
    for (const [typed, owner] of [[' general ', 'General'], ['new students', 'New students']]) {
      fireEvent.change(nameBox(), { target: { value: typed } });
      expect(button('Add category').disabled, typed).toBe(true);
      expect(within(dialog()).getByRole('alert').textContent).toBe(`There’s already a category called “${owner}”.`);
      expect(button('Add category').title).toBe(`There’s already a category called “${owner}”.`);
    }
  });

  it('keeps a 31-character name exactly as typed, says why, and keeps Add off (AC-NB-45)', async () => {
    await openNew();
    const long = 'Inspection, compliance & audits'; // 31 characters
    expect(long).toHaveLength(31);
    fireEvent.change(nameBox(), { target: { value: long } });
    expect((nameBox() as HTMLInputElement).value).toBe(long);
    expect(within(dialog()).getByRole('alert').textContent).toBe('Keep the name to 30 characters (now 31).');
    expect(button('Add category').disabled).toBe(true);
  });

  it('says quietly when another category has the icon picked — Events has the star — and still lets it be added (AC-NB-46)', async () => {
    await openNew();
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Event' }));
    expect(within(dialog()).getByText('Events has this icon too.')).toBeTruthy();
    fireEvent.change(nameBox(), { target: { value: 'Concerts' } });
    fireEvent.click(button('Add category'));
    await waitFor(() => expect(api.createNoticeCategory).toHaveBeenCalledWith(expect.objectContaining({ name: 'Concerts', icon: 'faStar' })));
  });
});

describe('Settings → Notice categories — editing', () => {
  it('New students: no icon to pick (fixed for school news) and no starting values — a save sends only its name and colour (AC-NB-53)', async () => {
    await openEdit('New students');
    expect(iconChoices()).toHaveLength(0);
    expect(within(dialog()).getByText('Fixed for school news.')).toBeTruthy();
    expect(within(dialog()).queryByRole('switch')).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Delete category' })).toBeNull();
    // Save is on with nothing changed (never off just because nothing changed): pressing it closes, sending nothing.
    expect(button('Save').disabled).toBe(false);
    fireEvent.click(button('Save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.updateNoticeCategory).not.toHaveBeenCalled();
    await openEdit('New students');
    fireEvent.change(nameBox(), { target: { value: 'New friends' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change colour' }));
    fireEvent.click(button('Save'));
    await waitFor(() => expect(api.updateNoticeCategory).toHaveBeenCalledTimes(1));
    const [id, sent] = api.updateNoticeCategory.mock.calls[0] as [string, Record<string, unknown>];
    expect(id).toBe('news');
    expect(Object.keys(sent).sort()).toEqual(['color', 'name']);
    expect(sent.name).toBe('New friends');
    expect(sent.color).not.toBe('#84cc16');
  });

  it('General: no Delete, says it’s the default — and its icon and starting values can change (AC-NB-43)', async () => {
    await openEdit('General');
    expect(within(dialog()).queryByRole('button', { name: 'Delete category' })).toBeNull();
    expect(within(dialog()).getByText(/It’s the default, so it can’t be deleted\./)).toBeTruthy();
    expect(within(dialog()).getByText(/3 notices\. Changes show on all of them\./)).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Meeting' }));
    fireEvent.click(within(dialog()).getByRole('switch', { name: /New notices ask staff to confirm/ }));
    fireEvent.click(button('Save'));
    await waitFor(() => expect(api.updateNoticeCategory).toHaveBeenCalledWith('gen', expect.objectContaining({ icon: 'faUsers', newNoticesAskConfirm: true })));
  });

  it('Events, built in for school events: marked Built in, no Delete, says why — and its name, icon and starting values can change (AC-NB-59)', async () => {
    fake.categories = fake.categories.map(c => (c.id === 'events' ? { ...c, builtIn: 'EVENTS' as const } : c));
    page();
    const row = (await screen.findByRole('button', { name: 'Edit Events' })).closest('li') ?? document.body;
    expect(within(row as HTMLElement).getByText('Built in')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Events' }));
    expect(within(dialog()).queryByRole('button', { name: 'Delete category' })).toBeNull();
    expect(within(dialog()).getByText(/4 notices and school events\. Changes show on all of them\. It’s built in for school events, so it can’t be deleted\./)).toBeTruthy();
    fireEvent.change(nameBox(), { target: { value: 'School events' } });
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Concert' }));
    fireEvent.click(within(dialog()).getByRole('switch', { name: /New notices ask staff to confirm/ }));
    fireEvent.click(button('Save'));
    await waitFor(() => expect(api.updateNoticeCategory).toHaveBeenCalledWith('events', expect.objectContaining({ name: 'School events', icon: 'faMusic', newNoticesAskConfirm: true })));
  });

  it('says Events is used by school events whether or not any notice is in it — “1 notice and school events”, or just “School events” (AC-NB-59)', async () => {
    const events = (noticeCount: number) => { fake.categories = START.map(c => (c.id === 'events' ? { ...c, builtIn: 'EVENTS' as const, noticeCount } : { ...c })); };
    events(0);
    const first = page();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Events' }));
    expect(within(dialog()).getByText(/^School events\. Changes show on all of them\. It’s built in, so it can’t be deleted\.$/)).toBeTruthy();
    expect(within(dialog()).queryByText(/No notices yet/)).toBeNull();
    first.unmount();
    events(1);
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Events' }));
    expect(within(dialog()).getByText(/^1 notice and school events\. Changes show on all of them\. It’s built in for school events, so it can’t be deleted\.$/)).toBeTruthy();
  });
});

describe('Settings → Notice categories — deleting', () => {
  it('deletes a category no notice uses after a confirmation — Cancel leaves it', async () => {
    await openEdit('Policy & procedure');
    fireEvent.click(button('Delete category'));
    expect(screen.getByText('Delete “Policy & procedure”?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.deleteNoticeCategory).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Policy & procedure' }));
    fireEvent.click(button('Delete category'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.deleteNoticeCategory).toHaveBeenCalledWith('policy', undefined));
  });

  it('deleting Events says 4 notices use it and asks where to move them — General first, never New students or Events — and sends the one picked (AC-NB-48)', async () => {
    await openEdit('Events');
    fireEvent.click(button('Delete category'));
    expect(screen.getByText('4 notices use it.')).toBeTruthy();
    const moveTo = screen.getByRole('combobox', { name: /Move them to/ }) as HTMLSelectElement;
    expect([...moveTo.options].map(o => o.textContent)).toEqual(['General', 'Policy & procedure', 'Reminders & deadlines']);
    expect(screen.getByText('They’ll show as General. Nothing else about them changes.')).toBeTruthy();
    fireEvent.change(moveTo, { target: { value: 'reminders' } });
    expect(screen.getByText('They’ll show as Reminders & deadlines. Nothing else about them changes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Move and delete' }));
    await waitFor(() => expect(api.deleteNoticeCategory).toHaveBeenCalledWith('events', 'reminders'));
  });

  it('moves the notices to General when the choice is left as it opened', async () => {
    await openEdit('Events');
    fireEvent.click(button('Delete category'));
    fireEvent.click(screen.getByRole('button', { name: 'Move and delete' }));
    await waitFor(() => expect(api.deleteNoticeCategory).toHaveBeenCalledWith('events', 'gen'));
  });

  it('a refusal because the page was out of date refreshes the list and closes the dialog; any other failure keeps it open to try again', async () => {
    api.deleteNoticeCategory.mockRejectedValueOnce(new ApiError('1 notice uses it — pick a category to move it to.', 409));
    await openEdit('Policy & procedure');
    fireEvent.click(button('Delete category'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleteDialog()).toBeNull());
    expect(api.invalidateNoticeCategories).toHaveBeenCalled();

    api.invalidateNoticeCategories.mockClear();
    api.deleteNoticeCategory.mockRejectedValueOnce(new ApiError('Server error', 500));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Policy & procedure' }));
    fireEvent.click(button('Delete category'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.invalidateNoticeCategories).toHaveBeenCalled());
    expect(deleteDialog()).not.toBeNull();
  });
});
