import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MissionWithProgress } from '../../api/career-missions.js';
import { ASSISTANT, JUNIOR, TINA_USER, careerOf, mission } from '../fixtures/myCareer.js';

// The staff app's Mission board (/teachers/:id/career/missions; staff-desktop AUDIT page 1, 2026-12-31), the same at
// every width: a "Category" dropdown beside the title (HR's categories can grow), four fixed views (All / Required /
// Optional / Done), then the missions under Required, Optional and Done with their counts — the whole list, "Show 5
// more" past 10 — and a category's own card when one is picked. HR's browse (?view=hr) keeps its own page. The page
// runs for real; only the server's answers and which missions they focus on are faked. Tina is an Assistant EI.

const server = vi.hoisted(() => ({
  career: null as unknown,
  categories: [
    { code: 'TEACHING', name: 'Teaching', achievementName: 'Lesson Maker', description: null, icon: 'faStar', color: '#7c3aed', sortOrder: 1, createdAt: '', updatedAt: '' },
    { code: 'SAFETY', name: 'Safety', achievementName: 'Safe Hands', description: null, icon: 'faRoad', color: '#0ea5e9', sortOrder: 2, createdAt: '', updatedAt: '' },
    { code: 'CARE', name: 'Care', achievementName: 'Kind Heart', description: null, icon: 'faStar', color: '#16a34a', sortOrder: 3, createdAt: '', updatedAt: '' },
  ],
}));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()),
  fetchTeacherCareer: async () => server.career,
  fetchMissionCategories: async () => server.categories,
}));
vi.mock('../../api/mission-categories.js', async orig => ({
  ...(await orig<typeof import('../../api/mission-categories.js')>()),
  fetchMissionCategories: async () => server.categories,
}));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
const { default: TeacherMissionBoardPage } = await import('../../pages/TeacherMissionBoardPage.js');

/** How long a wait may take under a full run's load (the 1 s default ran out there, code review 2026-12-31). */
const SLOW = 5000;
vi.setConfig({ testTimeout: 15_000 });

let at = '';
function Where() { const l = useLocation(); at = l.search; return null; }
const open = (search = '') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[`/teachers/t-1/career/missions${search}`]}>
      <Routes><Route path="/teachers/:id/career/missions" element={<><TeacherMissionBoardPage /><Where /></>} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

/** A mission for Tina's own rank (Assistant EI) — required unless said — or, with `later`, for the next rank. */
const own = (id: string, opts: Parameters<typeof mission>[1] & { optional?: boolean; later?: boolean } = {}): MissionWithProgress => ({
  ...mission(id, opts), positionId: opts.later ? JUNIOR.positionId : ASSISTANT.positionId, required: !opts.optional,
});
/** A quest row's title (the ring and its state words sit beside it). */
const titleOf = (li: HTMLElement) => [...li.querySelectorAll('span')].map(sp => sp.textContent ?? '').find(t => /^Mission [a-z]\d+$/.test(t));
/** The groups shown, each as [its heading, the mission titles in it]. */
const groups = () => screen.queryAllByRole('region').map(g => [
  g.querySelector('h2')!.textContent, within(g).queryAllByRole('listitem').map(titleOf),
]);
const category = () => screen.getByRole('combobox', { name: 'Category' }) as HTMLSelectElement;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('user', JSON.stringify(TINA_USER));
  server.career = careerOf({
    missions: [
      own('r1'), own('r2', { category: 'SAFETY' }), own('o1', { optional: true }), own('n1', { later: true, category: 'SAFETY' }),
      own('d1', { done: true }),
    ],
  });
});
afterEach(cleanup);

describe('Staff Mission board — the groups', () => {
  it('shows Required (their rank’s required ones), Optional (the next rank’s required ones first, then their optional ones) and Done, each with its count', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Mission board' }, { timeout: SLOW })).toBeTruthy();
    await waitFor(() => expect(groups()).toEqual([
      ['Required · 2', ['Mission r1', 'Mission r2']],
      ['Optional · 2', ['Mission n1', 'Mission o1']],
      ['Done · 1', ['Mission d1']],
    ]), { timeout: SLOW });
  });

  it('shows only the picked view — Required, Optional or Done — and says so when that one is empty, while All hides empty groups', async () => {
    server.career = careerOf({ missions: [own('r1'), own('o1', { optional: true })] });
    open();
    await waitFor(() => expect(groups().map(g => g[0])).toEqual(['Required · 1', 'Optional · 1']));
    const views = screen.getByRole('tablist', { name: 'Show' });
    expect(within(views).getAllByRole('tab').map(t => t.textContent)).toEqual(['All', 'Required', 'Optional', 'Done']);
    fireEvent.click(within(views).getByRole('tab', { name: 'Required' }));
    expect(groups()).toEqual([['Required · 1', ['Mission r1']]]);
    fireEvent.click(within(views).getByRole('tab', { name: 'Done' }));
    expect(groups()).toEqual([['Done · 0', []]]);
    expect(screen.getByText('Nothing done here yet.')).toBeTruthy();
  });

  it('shows the first 10 of a group, then “Show 5 more”, then the rest', async () => {
    server.career = careerOf({ missions: Array.from({ length: 13 }, (_, i) => own(`r${i + 1}`)) });
    open();
    await waitFor(() => expect(groups()[0][1]).toHaveLength(10));
    fireEvent.click(screen.getByRole('button', { name: 'Show 3 more' }));
    expect(groups()[0][1]).toHaveLength(13);
    expect(screen.queryByRole('button', { name: /more$/ })).toBeNull();
  });
});

describe('Staff Mission board — the category dropdown', () => {
  it('offers “All categories”, then only the categories that have missions, by name — and picking one puts it in the address and shows its card', async () => {
    open();
    await waitFor(() => expect([...category().options].map(o => o.textContent)).toEqual(['All categories', 'Lesson Maker', 'Safe Hands']));
    fireEvent.change(category(), { target: { value: 'SAFETY' } });
    await waitFor(() => expect(new URLSearchParams(at).get('category')).toBe('SAFETY'));
    expect(groups()).toEqual([['Required · 1', ['Mission r2']], ['Optional · 1', ['Mission n1']]]);
    const card = screen.getByRole('heading', { level: 2, name: 'Safe Hands' }).closest('div')!.parentElement!;
    expect(within(card).getByText('0 of 1 done')).toBeTruthy();
    expect(within(card).getByText('1 mission to go')).toBeTruthy();
    fireEvent.change(category(), { target: { value: 'ALL' } });
    await waitFor(() => expect(new URLSearchParams(at).has('category')).toBe(false));
  });

  it('opens on the category in the address (a skill badge’s link), and says so with a way back when it has no missions', async () => {
    open('?category=TEACHING');
    await waitFor(() => expect(category().value).toBe('TEACHING'));
    expect(groups().map(g => g[0])).toEqual(['Required · 1', 'Optional · 1', 'Done · 1']);
    cleanup();
    open('?category=CARE');
    expect(await screen.findByText('No missions in this category yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all categories' }));
    await waitFor(() => expect(groups().map(g => g[0])).toEqual(['Required · 2', 'Optional · 2', 'Done · 1']));
  });
});

// As the old board did, these replace the lists (code review 2026-12-31): with no position, or a position kept off the
// career ladder, no mission counts toward a promotion.
describe('Staff Mission board — no position, or one off the career ladder', () => {
  it('says “No position assigned” and “Ask HR to give you a position to start your missions.” for someone with no position — no mission lists, views or category dropdown', async () => {
    server.career = { ...careerOf({ missions: [own('r1'), own('o1', { optional: true })] }), currentPosition: null };
    open();
    await screen.findByRole('heading', { level: 1, name: 'Mission board' }, { timeout: SLOW });
    expect(await screen.findByText('No position assigned', {}, { timeout: SLOW })).toBeTruthy();
    expect(screen.getByText('Ask HR to give you a position to start your missions.')).toBeTruthy();
    expect(groups()).toEqual([]);
    expect(screen.queryByRole('tablist', { name: 'Show' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Category' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mission r1/ })).toBeNull();
  });

  it('says “Your position isn’t on the career ladder.” when their position is kept off it — no mission lists or views', async () => {
    server.career = careerOf({ missions: [own('r1'), own('o1', { optional: true })], inLadder: false });
    open();
    await screen.findByRole('heading', { level: 1, name: 'Mission board' }, { timeout: SLOW });
    expect(await screen.findByText('Your position isn’t on the career ladder.', {}, { timeout: SLOW })).toBeTruthy();
    expect(groups()).toEqual([]);
    expect(screen.queryByRole('tablist', { name: 'Show' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mission r1/ })).toBeNull();
  });
});

describe('Mission board — HR’s view', () => {
  it('keeps HR’s own page with ?view=hr — its “Mission Board” title, no staff Category dropdown and no Show views', async () => {
    open('?view=hr');
    expect(await screen.findByRole('heading', { level: 1, name: 'Mission Board' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Category' })).toBeNull();
    expect(screen.queryByRole('tablist', { name: 'Show' })).toBeNull();
  });
});
