import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

// The staff app's Guides on a phone (?app=teacher; the user's mock-up, 2026-12-27): the search names what it searches,
// a square filter button, an "N guides" count line with a quiet sort, cards with a tile in the category's colour, one
// line of purpose, up to three category chips and "+n", and the star top-right that stars without opening the guide. On
// screen "label" is "category" (user, 2026-12-27); the addresses (?view=labels, ?label=) and code names stay. The admin
// How-To Guides keep their own look. The real page runs; the server and the screen size are faked.

vi.setConfig({ testTimeout: 15_000 });

const api = vi.hoisted(() => ({
  mobile: true,
  favourites: ['g3'] as string[],
  templates: null as unknown[] | null, // null = still loading
  /** Set by a test that answers the guides request itself (a failure, then a retry it holds). */
  answerTemplates: null as null | (() => Promise<unknown[]>),
  setFavorite: vi.fn(async () => undefined),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({
  useIsMobile: () => ({ isMobile: api.mobile, isTablet: api.mobile, width: api.mobile ? 390 : 1280 }),
}));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ hasView: () => false }) }));
vi.mock('../../api/sop-templates.js', () => ({
  fetchTemplates: () => (api.answerTemplates ? api.answerTemplates() : api.templates ? Promise.resolve(api.templates) : new Promise(() => {})),
}));
vi.mock('../../api/sop-steps.js', () => ({ fetchSteps: async () => [{ section: 'A' }, { section: 'A' }, { section: 'B' }] }));
vi.mock('../../api/sop-categories.js', () => ({ fetchCategories: async () => LABELS }));
vi.mock('../../api/sop-favorites.js', () => ({
  fetchFavorites: async () => [...api.favourites],
  setFavorite: api.setFavorite,
}));
const { default: SopLibraryPage } = await import('../../pages/operations/SopLibraryPage.js');
const { categoryToneStyle } = await import('../../components/common/categoryTone.js');

const label = (id: string, name: string, color: string) => ({ id, name, color });
const HEALTH = label('c-health', 'Health', '#0d9488');
const SAFETY = label('c-safety', 'Safety', '#dc2626');
const DAILY = label('c-daily', 'Daily', '#5a67d8');
const OUTDOOR = label('c-outdoor', 'Outdoor', '#b45309');
const MUSIC = label('c-music', 'Music', '#be185d');
const LABELS = [HEALTH, SAFETY, DAILY, OUTDOOR, MUSIC].map((l, i) => ({ ...l, displayOrder: i, deletedAt: null, createdAt: '2026-01-01', updatedAt: '2026-01-01' }));

const guide = (id: string, title: string, goal: string | null, categories: ReturnType<typeof label>[]) => ({
  id, title, goal, categories, icon: 'faBook', videoUrl: null, currentVersion: 1, posterImageId: null, posterVersion: null,
  posterMadeAt: null, posterDraftImageId: null, displayOrder: 0, deletedAt: null, createdAt: '2026-03-01T00:00:00Z', updatedAt: '2026-03-01T00:00:00Z',
});
const GUIDES = [
  guide('g1', 'Arrival routine', 'Greet every child at the door', [HEALTH, SAFETY, DAILY, OUTDOOR, MUSIC]),
  guide('g2', 'Nap time', null, []),
  guide('g3', 'Snack time', 'Healthy snacks, served calmly', [HEALTH]),
];

function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.pathname}{l.search}</output>;
}
function open(search = '?app=teacher') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[`/operations/sops${search}`]}>
        <Routes>
          <Route path="/operations/sops" element={<SopLibraryPage />} />
          <Route path="/operations/sops/:id" element={<p>The guide</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const where = () => screen.getByTestId('where').textContent;
const search = () => screen.getByRole('searchbox') as HTMLInputElement;
const cardOf = (title: string) => screen.getByText(title).closest('.sop-tpl-row') as HTMLElement;
/** "3 guides", "1 guide in Safety" — the staff count line. */
const COUNT_LINE = /^\d+ guides?( in .+)?$/;
/** The count line above the list — not a category card's own “2 guides”. */
const countLines = () => screen.queryAllByText(COUNT_LINE).filter(el => !el.closest('[role="listitem"]'));

beforeEach(() => {
  api.mobile = true;
  api.favourites = ['g3'];
  api.templates = GUIDES;
  api.answerTemplates = null;
  api.setFavorite.mockClear();
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', role: 'USER', teacherId: 't-1' }));
});

describe('Staff Guides on a phone — the search, the filter and the count line', () => {
  it('names what the search looks through: favourites, all guides, categories, or the open category', async () => {
    open();
    await screen.findByText('Snack time');
    expect(search().placeholder).toBe('Search favourites');
    expect(search().getAttribute('aria-label')).toBe('Search favourites');

    fireEvent.click(screen.getByRole('tab', { name: 'All guides' }));
    await screen.findByText('Arrival routine');
    expect(search().placeholder).toBe('Search all guides');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    await waitFor(() => expect(search().placeholder).toBe('Search categories'));

    fireEvent.click(screen.getByText('Health'));
    await waitFor(() => expect(search().placeholder).toBe('Search Health'));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Health');
  });

  it('counts the guides shown — “1 guide”, “3 guides”, “2 guides” in an open category — with the sort as quiet text beside it', async () => {
    open();
    expect(await screen.findByText('1 guide')).toBeTruthy(); // Favourites: one starred guide
    cleanupAndOpen('?app=teacher&view=all');
    expect(await screen.findByText('3 guides')).toBeTruthy();
    const sort = screen.getByRole('combobox', { name: 'Sort guides' }) as HTMLSelectElement;
    expect(sort.value).toBe('name');
    // The words beside it are the picked order, no box round them.
    expect(sort.closest('label')!.querySelector('span[aria-hidden]')!.textContent).toBe('Name (A–Z)');
    expect(sort.style.opacity).toBe('0'); // the phone's own picker opens over the words
    fireEvent.change(sort, { target: { value: 'newest' } });
    await waitFor(() => expect(sort.closest('label')!.querySelector('span[aria-hidden]')!.textContent).toBe('Newest'));
    cleanupAndOpen('?app=teacher&view=labels&label=c-health');
    expect(await screen.findByText('2 guides')).toBeTruthy();
  });

  it('the filter is a square button; picking a category names it in the count line and on the button', async () => {
    open('?app=teacher&view=all');
    await screen.findByText('3 guides');
    const filter = screen.getByRole('button', { name: 'Filter by category' });
    expect(filter.textContent).toBe(''); // icon only
    expect([filter.style.width, filter.style.height]).toEqual(['48px', '48px']); // the v4 look (Guides SPEC)
    fireEvent.click(filter);
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Filter by category' })).getByRole('option', { name: 'Safety' }));
    expect(await screen.findByText('1 guide in Safety')).toBeTruthy();
    const picked = screen.getByRole('button', { name: 'Filter by category: Safety' });
    // The dot in the category's colour marks that a filter is on.
    expect(picked.querySelector('span[aria-hidden]')).not.toBeNull();
    expect(screen.queryByText('Nap time')).toBeNull();
  });

  it('hides the count line while loading, over the Categories list, and on “No favourites yet”', async () => {
    api.templates = null;
    open('?app=teacher&view=all');
    expect(countLines()).toHaveLength(0);

    api.templates = GUIDES;
    cleanupAndOpen('?app=teacher&view=labels');
    expect(await screen.findByText('5 categories, plus guides with no category')).toBeTruthy();
    expect(countLines()).toHaveLength(0);

    api.favourites = [];
    cleanupAndOpen('?app=teacher');
    expect(await screen.findByText('No favourites yet')).toBeTruthy();
    expect(countLines()).toHaveLength(0);
    expect(screen.queryByRole('combobox', { name: 'Sort guides' })).toBeNull();
  });
});

describe('Staff Guides on a phone — the cards', () => {
  it('tints a guide’s tile in its first category’s colour, and gives a guide with no category the violet tile', async () => {
    open('?app=teacher&view=all');
    await screen.findByText('Arrival routine');
    const tile = cardOf('Arrival routine').firstElementChild as HTMLElement;
    expect([tile.style.width, tile.style.height]).toEqual(['44px', '44px']); // quieter since 2026-12-28 (user: the title took too much focus)
    // Health, the first category: its shared tone (categoryTone — the colour deepened so it reads on its wash), as the
    // browser writes it.
    const health = document.createElement('i');
    Object.assign(health.style, categoryToneStyle(HEALTH.color));
    expect([tile.style.color, tile.style.background]).toEqual([health.style.color, health.style.background]);
    expect(tile.style.color).toContain('rgb(13, 148, 136)');
    const plain = cardOf('Nap time').firstElementChild as HTMLElement;
    expect(plain.style.color).toBe('var(--sop-accent)');
    expect(plain.style.background).toBe('var(--sop-accent-soft)');
  });

  it('shows the title, one line of purpose (none when it has no purpose), and at most three category chips then “+n”', async () => {
    open('?app=teacher&view=all');
    await screen.findByText('Arrival routine');
    const arrival = cardOf('Arrival routine');
    const title = within(arrival).getByText('Arrival routine');
    expect([title.style.fontSize, title.style.fontWeight]).toEqual(['15px', '700']);
    const purpose = within(arrival).getByText('Greet every child at the door');
    expect([purpose.style.whiteSpace, purpose.style.textOverflow]).toEqual(['nowrap', 'ellipsis']);
    expect(within(arrival).getByText('Health')).toBeTruthy();
    expect(within(arrival).getByText('Safety')).toBeTruthy();
    expect(within(arrival).getByText('Daily')).toBeTruthy();
    expect(within(arrival).queryByText('Outdoor')).toBeNull();
    expect(within(arrival).queryByText('Music')).toBeNull();
    expect(within(arrival).getByText('+2')).toBeTruthy();

    // No purpose → no empty line; no categories → no chips.
    const nap = cardOf('Nap time');
    expect(nap.querySelectorAll('p')).toHaveLength(0);
    expect(within(nap).queryByText(/^\+\d+$/)).toBeNull();
    // One category → its chip, no "+n".
    expect(within(cardOf('Snack time')).getByText('Health')).toBeTruthy();
    expect(within(cardOf('Snack time')).queryByText(/^\+\d+$/)).toBeNull();
    // The admin's step / section / date line and the chevron are not on the staff card.
    expect(within(arrival).queryByText(/sections?$/)).toBeNull();
    expect(within(arrival).queryByText(/^Added /)).toBeNull();
  });

  it('stars and unstars a guide from its card without opening it; tapping the card opens the guide', async () => {
    open('?app=teacher&view=all');
    await screen.findByText('Arrival routine');
    const star = screen.getByRole('button', { name: 'Add Arrival routine to favourites' });
    expect([star.style.width, star.style.height]).toEqual(['44px', '44px']);
    expect(star.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(star);
    expect(api.setFavorite).toHaveBeenCalledWith('g1', true);
    const starred = await screen.findByRole('button', { name: 'Remove Arrival routine from favourites' });
    expect(starred.getAttribute('aria-pressed')).toBe('true');
    expect(starred.style.color).toBe('rgb(217, 119, 6)'); // amber
    expect(where()).toBe('/operations/sops?app=teacher&view=all');

    fireEvent.click(starred);
    expect(api.setFavorite).toHaveBeenLastCalledWith('g1', false);
    expect(await screen.findByRole('button', { name: 'Add Arrival routine to favourites' })).toBeTruthy();
    expect(where()).toBe('/operations/sops?app=teacher&view=all');

    fireEvent.click(screen.getByText('Arrival routine'));
    expect(await screen.findByText('The guide')).toBeTruthy();
    expect(where()).toBe('/operations/sops/g1?app=teacher');
  });

  it('opens a guide from its card with Enter or Space — but Enter on its star doesn’t open it', async () => {
    open('?app=teacher&view=all');
    await screen.findByText('Arrival routine');
    const card = () => screen.getByRole('link', { name: 'Arrival routine' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Add Arrival routine to favourites' }), { key: 'Enter' });
    expect(where()).toBe('/operations/sops?app=teacher&view=all');
    fireEvent.keyDown(card(), { key: 'Enter' });
    expect(await screen.findByText('The guide')).toBeTruthy();
    expect(where()).toBe('/operations/sops/g1?app=teacher');
    cleanup();

    open('?app=teacher&view=all');
    await screen.findByText('Arrival routine');
    fireEvent.keyDown(card(), { key: ' ' });
    expect(await screen.findByText('The guide')).toBeTruthy();
  });

  it('lists the categories under an “N categories” line, each card with how many guides it holds', async () => {
    open('?app=teacher&view=labels');
    expect(await screen.findByText('5 categories, plus guides with no category')).toBeTruthy();
    const health = screen.getByText('Health').closest('[role="listitem"]') as HTMLElement;
    expect(within(health).getByText('2 guides')).toBeTruthy();
  });

  it('offers “Show all guides” on No favourites yet, and it opens all the guides', async () => {
    api.favourites = [];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Show all guides' }));
    expect(await screen.findByText('3 guides')).toBeTruthy();
  });

  // The look, kept to the few choices that change how the page reads (Guides SPEC, the v4 look) — the pixel values are
  // the SPEC's, not repeated here: category cards are soft rounded cards with no border, and “Show all guides” is a
  // solid lilac button, never a dashed outline.
  it('draws the staff look: borderless rounded category cards, and a solid lilac “Show all guides” — not dashed', async () => {
    open('?app=teacher&view=labels');
    await screen.findByText('5 categories, plus guides with no category');
    const health = screen.getByText('Health').closest('[role="listitem"]') as HTMLElement;
    expect([health.style.border, health.style.borderRadius]).toEqual(['', '20px']);
    cleanup();

    api.favourites = [];
    open();
    const show = await screen.findByRole('button', { name: 'Show all guides' });
    expect(show.style.border).not.toContain('dashed');
    expect(show.style.background).toBe('rgb(237, 233, 254)'); // STAFF.lilac
  });
});

describe('Staff Guides on a phone — when the list didn’t come, or a search or filter finds nothing', () => {
  it('says “Couldn’t load guides.” when they fail, and on Retry keeps that card saying “Trying again…”, unavailable, until they come', async () => {
    let answer: (list: unknown[]) => void = () => {};
    api.answerTemplates = () => Promise.reject(new Error('offline'));
    open('?app=teacher&view=all');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Couldn’t load guides.');

    api.answerTemplates = () => new Promise(res => { answer = res; });
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    const busy = await screen.findByRole('button', { name: 'Trying again…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load guides.');

    answer(GUIDES);
    expect(await screen.findByText('Arrival routine')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  const typeSearch = (text: string) => fireEvent.change(search(), { target: { value: text } });
  const pickCategory = (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: /^Filter by category/ }));
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Filter by category' })).getByRole('option', { name }));
  };

  /** The “found nothing” card's own button — not the search field's ✕, which has the same name. */
  const emptyButton = (line: string, name: string) => {
    let box: HTMLElement | null = screen.getByText(line);
    while (box && !within(box).queryByRole('button', { name })) box = box.parentElement;
    return within(box!).getByRole('button', { name });
  };

  it('says what found nothing, and its one button clears just that — the search, the category, or both', async () => {
    api.templates = GUIDES.filter(g => g.id !== 'g1'); // nothing in Safety
    open('?app=teacher&view=all');
    await screen.findByText('2 guides');

    typeSearch('zebra');
    expect(await screen.findByText('No guides match “zebra”.')).toBeTruthy();
    // The search field has its own ✕ “Clear search” too; this is the card's.
    expect(emptyButton('No guides match “zebra”.', 'Clear search')).not.toBe(within(search().parentElement!).queryByRole('button', { name: 'Clear search' }));
    fireEvent.click(emptyButton('No guides match “zebra”.', 'Clear search'));
    expect(await screen.findByText('2 guides')).toBeTruthy();
    expect(search().value).toBe('');

    pickCategory('Safety');
    expect(await screen.findByText('No guides in Safety.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all guides' }));
    expect(await screen.findByText('2 guides')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filter by category' })).toBeTruthy();

    pickCategory('Safety');
    typeSearch('Snack');
    expect(await screen.findByText('No guides match “Snack” in Safety.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search and filter' }));
    expect(await screen.findByText('2 guides')).toBeTruthy();
    expect(search().value).toBe('');
    expect(screen.getByRole('button', { name: 'Filter by category' })).toBeTruthy();
  });
});

describe('The admin How-To Guides — unchanged', () => {
  it('tells an admin with no guides “No How-To Guides yet” and why to add one — everyone else, and the staff app, just “No guides yet.”', async () => {
    api.templates = [];
    api.mobile = false;
    localStorage.setItem('user', JSON.stringify({ id: 'u-admin', role: 'ADMIN', teacherId: null }));
    open('');
    expect(await screen.findByText('No How-To Guides yet')).toBeTruthy();
    expect(screen.getByText(/Capture the first one/)).toBeTruthy();
    cleanup();

    localStorage.setItem('user', JSON.stringify({ id: 'u-1', role: 'USER', teacherId: 't-1' }));
    open('');
    expect(await screen.findByText('No guides yet.')).toBeTruthy();
    expect(screen.queryByText('No How-To Guides yet')).toBeNull();
    expect(screen.queryByText(/Capture the first one/)).toBeNull();
    cleanup();

    // An admin in the staff app is staff there: the same plain line, with Suggest a guide.
    localStorage.setItem('user', JSON.stringify({ id: 'u-admin', role: 'ADMIN', teacherId: null }));
    api.mobile = true;
    open('?app=teacher&view=all');
    expect(await screen.findByText('No guides yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Suggest a guide' })).toBeTruthy();
    expect(screen.queryByText('No How-To Guides yet')).toBeNull();
  });

  /** The admin library as it was, at this address and screen size. */
  async function expectAdminLook(mobile: boolean, address: string) {
    api.mobile = mobile;
    open(address);
    await screen.findByText('Arrival routine');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('How-To Guides');
    expect(screen.getByRole('searchbox').getAttribute('placeholder')).toBe('Search guides…');
    expect(screen.getByText('3 How-To Guides')).toBeTruthy();
    expect(countLines()).toHaveLength(0);
    // The sort is the boxed dropdown in the toolbar, the filter the "All categories" dropdown.
    const sort = screen.getByRole('combobox') as HTMLSelectElement;
    expect(sort.title).toBe('Sort guides');
    // A visible boxed select, not the staff app's invisible picker over quiet words.
    expect([sort.style.opacity, sort.style.borderRadius, sort.style.minHeight]).toEqual(['', '10px', '36px']);
    expect(screen.getByRole('button', { name: 'All categories' })).toBeTruthy();
    const arrival = cardOf('Arrival routine');
    for (const name of ['Health', 'Safety', 'Daily', 'Outdoor', 'Music']) expect(within(arrival).getByText(name)).toBeTruthy();
    expect(within(arrival).queryByText('+2')).toBeNull();
    expect(await within(arrival).findByText('2 sections')).toBeTruthy();
    expect(within(arrival).getByText('Added 01 Mar 2026')).toBeTruthy();
    const tile = arrival.firstElementChild as HTMLElement;
    expect(tile.style.width).toBe('36px');
    // The chevron after the star.
    expect(arrival.lastElementChild!.tagName.toLowerCase()).toBe('svg');
  }

  it('keeps its own look on a computer outside the staff app: “How-To Guides”, “Search guides…”, the sort box, every chip, the step line and the chevron', async () => {
    await expectAdminLook(false, '?view=all');
  });

  // The staff app is the staff look at every width (staff-desktop AUDIT §2 page 10): inside it (?app=teacher) a computer
  // gets the phone's Guides — the title, the count line, the quiet sort and three chips then “+n” — not the admin library.
  it('uses the staff look on a computer inside the staff app (?app=teacher) — “Guides”, the “3 guides” line, the quiet sort and “+2” — never the admin library', async () => {
    api.mobile = false;
    open('?app=teacher&view=all');
    expect(await screen.findByText('3 guides')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Guides');
    expect(search().placeholder).toBe('Search all guides');
    expect(screen.queryByText('3 How-To Guides')).toBeNull();
    expect(screen.queryByRole('button', { name: 'All categories' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filter by category' })).toBeTruthy();
    const sort = screen.getByRole('combobox', { name: 'Sort guides' }) as HTMLSelectElement;
    expect(sort.style.opacity).toBe('0');
    expect(within(cardOf('Arrival routine')).getByText('+2')).toBeTruthy();
  });

  it('keeps its own look on a phone outside the staff app: “How-To Guides”, “Search guides…”, the sort box, every chip, the step line and the chevron', async () => {
    await expectAdminLook(true, '?view=all');
  });
});

function cleanupAndOpen(search: string) {
  cleanup();
  open(search);
}
