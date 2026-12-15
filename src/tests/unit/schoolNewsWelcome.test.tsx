import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SchoolNewsPost } from '../../api/schoolNews.js';

// Home → School news, dressed as a welcome (staff-noticeboard.md BR-NB-76, AC-NB-49, AC-NB-77; UI-CONVENTIONS §5 "School
// news is a welcome"): the card is tinted in the New students category's colour, each post with that category's icon on a
// stronger tile wearing a heart — the heart never pops on Home (Home doesn't know what's been read). If New students is
// missing, the staff app's violet and the children icon. The card runs for real; only the server's answer is faked.

const news = vi.hoisted(() => ({ posts: [] as SchoolNewsPost[] }));
vi.mock('../../api/schoolNews.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolNews.js')>()),
  fetchSchoolNews: async () => news.posts,
}));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasAnyModule: false, hasModule: () => false, hasView: () => false, loading: false }) }));
const { SchoolNewsCard } = await import('../../pages/teacherHome/SchoolNewsCard.js');

const NEW_STUDENTS = { id: 'cat-news', name: 'New students', icon: 'faChildren', color: '#84cc16' };
const post = (id: string, title: string, category: SchoolNewsPost['category'] = NEW_STUDENTS): SchoolNewsPost => ({
  id, kind: 'ENROLMENT', title, body: 'Starting Tue 5 Jan 2027. Let’s give them a warm welcome.', postedAt: new Date().toISOString(), category,
});
const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><SchoolNewsCard sectionLabelStyle={{}} noticesHref="/teachers/t-me/notices" /></MemoryRouter>
  </QueryClientProvider>,
);
/** Each post's tile: its category icon, and the heart badge (with any animation on it). */
const tiles = () => screen.getAllByRole('listitem').map(li => {
  const svgs = [...li.querySelectorAll('svg')];
  const heart = svgs.find(s => s.getAttribute('data-icon') === 'heart');
  return { icon: svgs[0]?.getAttribute('data-icon'), heart: !!heart, pops: (heart?.parentElement as HTMLElement | undefined)?.style.animation ?? '' };
});
/** The browser writes colours as rgb(): #84cc16 → rgb(132, 204, 22). */
const rgb = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const card = () => screen.getAllByRole('listitem')[0].parentElement as HTMLElement;

beforeEach(() => { news.posts = []; });

describe('Home → School news, dressed as a welcome (AC-NB-77)', () => {
  it('tints the card in New students’ colour, each post with its children icon wearing a heart that never pops — and doesn’t show the category’s name', async () => {
    news.posts = [post('n1', 'Great news — a new student is joining Full Day (4Y)!'), post('n2', 'Great news — a new student has joined Half Day (5Y)!')];
    show();
    expect(await screen.findByText('Great news — a new student is joining Full Day (4Y)!')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'School news' })).toBeTruthy();
    expect(card().style.background).toContain(rgb('#84cc16'));
    expect(tiles()).toEqual([{ icon: 'children', heart: true, pops: '' }, { icon: 'children', heart: true, pops: '' }]);
    expect(screen.queryByText(/New students/)).toBeNull();
  });

  it('follows a recolour of New students — the card takes the colour the server sends now', async () => {
    news.posts = [post('n1', 'Great news — a new student is joining Full Day (4Y)!', { ...NEW_STUDENTS, color: '#0ea5e9' })];
    show();
    expect(await screen.findByText('Great news — a new student is joining Full Day (4Y)!')).toBeTruthy();
    expect(card().style.background).toContain(rgb('#0ea5e9'));
    expect(card().style.background).not.toContain(rgb('#84cc16'));
  });

  it('with New students missing, uses the staff app’s violet and the children icon, and still lists every post', async () => {
    news.posts = [post('n1', 'Great news — a new student is joining Full Day (4Y)!', null), post('n2', 'Great news — a new student has joined Half Day (5Y)!', null)];
    show();
    expect(await screen.findByText('Great news — a new student has joined Half Day (5Y)!')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(card().style.background).toContain(rgb('#7c3aed'));
    expect(tiles().map(t => [t.icon, t.heart])).toEqual([['children', true], ['children', true]]);
  });
});

describe('Home → School news, “See all” (Home shows only the newest post)', () => {
  it('opens the Notices board filtered to New students — the post’s own category', async () => {
    news.posts = [post('n1', 'Great news — a new student is joining Full Day (4Y)!')];
    show();
    const seeAll = await screen.findByRole('link', { name: 'See all' });
    expect(seeAll.getAttribute('href')).toBe('/teachers/t-me/notices?category=cat-news');
  });

  it('opens the whole board when the post has no category', async () => {
    news.posts = [post('n1', 'Great news — a new student is joining Full Day (4Y)!', null)];
    show();
    const seeAll = await screen.findByRole('link', { name: 'See all' });
    expect(seeAll.getAttribute('href')).toBe('/teachers/t-me/notices');
  });
});
