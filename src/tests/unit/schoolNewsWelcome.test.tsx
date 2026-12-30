import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SchoolNewsPost } from '../../api/schoolNews.js';

// Home → School news, a slim banner above Next class (user, 2026-12-24), still dressed as a welcome (staff-noticeboard.md
// BR-NB-76, AC-NB-49, AC-NB-77; UI-CONVENTIONS §5 "School news is a welcome"): only the newest post from the last 3 days,
// tinted in the New students category's colour, its icon on a stronger tile wearing a heart that never pops on Home. One
// line of words — the title (cut short) and the text (two lines at most) — that opens the Notices board on the post's
// category. × hides that post for this person on this device (remembered in localStorage) — the only button, for everyone;
// hiding a post for everyone is on the Notices board, not here. The card runs for real; only the server's answers are faked.

const news = vi.hoisted(() => ({ posts: [] as SchoolNewsPost[], hidden: [] as string[], modules: [] as string[] }));
vi.mock('../../api/schoolNews.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolNews.js')>()),
  fetchSchoolNews: async () => news.posts.filter(p => !news.hidden.includes(p.id)),
  hideSchoolNews: async (id: string) => { news.hidden.push(id); },
}));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: news.modules.length > 0, hasModule: (m: string) => news.modules.includes(m), hasView: () => false, loading: false }),
}));
const { SchoolNewsCard, withoutStartDate } = await import('../../pages/teacherHome/SchoolNewsCard.js');

const NEW_STUDENTS = { id: 'cat-news', name: 'New students', icon: 'faChildren', color: '#84cc16' };
const HOUR = 60 * 60 * 1000;
/** A post from `hoursAgo` hours back. */
const post = (id: string, title: string, hoursAgo = 1, category: SchoolNewsPost['category'] = NEW_STUDENTS): SchoolNewsPost => ({
  id, kind: 'ENROLMENT', title, body: 'Starting Tue 5 Jan 2027. Let’s give them a warm welcome.', postedAt: new Date(Date.now() - hoursAgo * HOUR).toISOString(), category,
});
const show = (teacherId = 't-me') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><SchoolNewsCard teacherId={teacherId} noticesHref={`/teachers/${teacherId}/notices`} /></MemoryRouter>
  </QueryClientProvider>,
);
/** The banner itself — the tinted box inside the “School news” section. */
const banner = () => screen.getByRole('region', { name: 'School news' }).firstElementChild as HTMLElement;
/** The post's tile: its category icon, and the heart badge (with any animation on it). */
const tile = () => {
  const svgs = [...banner().querySelectorAll('span[aria-hidden] svg')];
  const heart = svgs.find(s => s.getAttribute('data-icon') === 'heart');
  return { icon: svgs[0]?.getAttribute('data-icon'), heart: !!heart, pops: (heart?.parentElement as HTMLElement | undefined)?.style.animation ?? '' };
};
/** The browser writes colours as rgb(): #84cc16 → rgb(132, 204, 22). */
const rgb = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const FULL_DAY = 'Great news — a new student is joining Full Day (4Y)!';
const HALF_DAY = 'Great news — a new student has joined Half Day (5Y)!';
const KEY = 'kc.homeNewsDismissed.t-me';

beforeEach(() => { news.posts = []; news.hidden = []; news.modules = []; localStorage.clear(); });
afterEach(() => { localStorage.clear(); });

describe('Home → School news, a slim welcome banner (AC-NB-77)', () => {
  it('shows only the newest post, tinted in New students’ colour, its children tile wearing a heart that never pops — no heading, no category name, no “more”', async () => {
    news.posts = [post('n1', HALF_DAY, 5), post('n2', FULL_DAY, 1)];
    show();
    const link = await screen.findByRole('link', { name: `${FULL_DAY}. Open school news` });
    expect(screen.queryByText(HALF_DAY)).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull(); // named by its section's label, no heading
    expect(banner().style.background).toContain(rgb('#84cc16'));
    expect(tile()).toEqual({ icon: 'children', heart: true, pops: '' });
    expect(screen.queryByText(/New students/)).toBeNull();
    expect(screen.getByRole('region', { name: 'School news' }).textContent).not.toMatch(/more|See all|ago|AM|PM/);
    expect(link.textContent).toBe(`${FULL_DAY}Starting Tue 5 Jan 2027. Let’s give them a warm welcome.`);
  });

  it('keeps it to one slim line: the title in 14 px cut short with “…”, the text at most two lines', async () => {
    news.posts = [post('n1', FULL_DAY)];
    show();
    const link = await screen.findByRole('link', { name: `${FULL_DAY}. Open school news` });
    const [title, body] = [...link.children] as HTMLElement[];
    expect([title.textContent, title.style.fontSize, title.style.whiteSpace, title.style.overflow, title.style.textOverflow]).toEqual([FULL_DAY, '14px', 'nowrap', 'hidden', 'ellipsis']);
    expect([body.style.webkitLineClamp || body.style.getPropertyValue('-webkit-line-clamp'), body.style.overflow]).toEqual(['2', 'hidden']);
  });

  it('follows a recolour of New students — the banner takes the colour the server sends now', async () => {
    news.posts = [post('n1', FULL_DAY, 1, { ...NEW_STUDENTS, color: '#0ea5e9' })];
    show();
    await screen.findByText(FULL_DAY);
    expect(banner().style.background).toContain(rgb('#0ea5e9'));
    expect(banner().style.background).not.toContain(rgb('#84cc16'));
  });

  it('with New students missing, uses the staff app’s violet and the children icon', async () => {
    news.posts = [post('n1', FULL_DAY, 1, null)];
    show();
    await screen.findByText(FULL_DAY);
    expect(banner().style.background).toContain(rgb('#7c3aed'));
    expect([tile().icon, tile().heart]).toEqual(['children', true]);
  });
});

describe('Home → School news, only for 3 days', () => {
  it('shows a post just under 3 days old, and none once it is 3 days old — Home has nothing, not even an empty section', async () => {
    news.posts = [post('n1', FULL_DAY, 71)];
    const fresh = show();
    expect(await screen.findByText(FULL_DAY)).toBeTruthy();
    fresh.unmount();
    news.posts = [post('n1', FULL_DAY, 72.1), post('n2', HALF_DAY, 24 * 10)];
    const { container } = show();
    await act(() => new Promise(r => setTimeout(r, 50))); // the news read answers inside act
    expect(container.textContent).toBe('');
    expect(screen.queryByRole('region', { name: 'School news' })).toBeNull();
  });

  it('skips past an older post to show the newest still within 3 days', async () => {
    news.posts = [post('old', HALF_DAY, 24 * 5), post('new', FULL_DAY, 30)];
    show();
    expect(await screen.findByText(FULL_DAY)).toBeTruthy();
    expect(screen.queryByText(HALF_DAY)).toBeNull();
  });
});

describe('Home → School news, opening the board', () => {
  it('opens the Notices board filtered to New students — the post’s own category', async () => {
    news.posts = [post('n1', FULL_DAY)];
    show();
    const link = await screen.findByRole('link', { name: `${FULL_DAY}. Open school news` });
    expect(link.getAttribute('href')).toBe('/teachers/t-me/notices?category=cat-news');
  });

  it('opens the whole board when the post has no category', async () => {
    news.posts = [post('n1', FULL_DAY, 1, null)];
    show();
    const link = await screen.findByRole('link', { name: `${FULL_DAY}. Open school news` });
    expect(link.getAttribute('href')).toBe('/teachers/t-me/notices');
  });

  it('is plain text, not a link, where there is no board to open', async () => {
    news.posts = [post('n1', FULL_DAY)];
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><SchoolNewsCard teacherId="t-me" /></MemoryRouter>
      </QueryClientProvider>,
    );
    const title = await screen.findByText(FULL_DAY);
    expect(title.closest('a')).toBeNull();
    expect(title.parentElement!.tagName).toBe('DIV');
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('Home → School news, × hides it for this person on this device', () => {
  it('× remembers that post for this person at once and fades the banner away — still gone after Home opens again', async () => {
    news.posts = [post('n1', FULL_DAY)];
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss this news' }));
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(['n1']);
    // It fades out first (150 ms), then leaves the layout.
    expect(screen.getByRole('region', { name: 'School news' }).style.opacity).toBe('0');
    // The fade's timer runs inside act, so its update is React's to apply (no act() warning).
    await act(() => new Promise(r => setTimeout(r, 200)));
    expect(screen.queryByRole('region', { name: 'School news' })).toBeNull();
    cleanup();
    const again = show();
    await act(() => new Promise(r => setTimeout(r, 50)));
    expect(again.container.textContent).toBe('');
    expect(news.hidden).toEqual([]); // nothing sent to the server — others still see it
  });

  it('shows no × on someone else’s Home (a manager looking, or an admin’s View Staff App window) — hiding it is the person’s own choice', async () => {
    news.posts = [post('n1', FULL_DAY)];
    localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' }));
    show('t-amy');
    expect(await screen.findByRole('link', { name: `${FULL_DAY}. Open school news` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dismiss this news' })).toBeNull();
    cleanup();
    window.name = 'kc-staff-app-t-amy';
    try {
      show('t-amy');
      expect(await screen.findByRole('link', { name: `${FULL_DAY}. Open school news` })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Dismiss this news' })).toBeNull();
    } finally { window.name = ''; }
    cleanup();
    show('t-me');
    expect(await screen.findByRole('button', { name: 'Dismiss this news' })).toBeTruthy();
  });

  it('after dismissing the newest, shows the next newest still within 3 days', async () => {
    news.posts = [post('n1', HALF_DAY, 20), post('n2', FULL_DAY, 1)];
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss this news' }));
    expect(await screen.findByText(HALF_DAY)).toBeTruthy();
    expect(screen.queryByText(FULL_DAY)).toBeNull();
  });

  it('remembers it only for the person who dismissed it — someone else signed in on the same device still sees it', async () => {
    news.posts = [post('n1', FULL_DAY)];
    show('t-me');
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss this news' }));
    cleanup();
    show('t-other');
    expect(await screen.findByText(FULL_DAY)).toBeTruthy();
    expect(localStorage.getItem('kc.homeNewsDismissed.t-other')).toBeNull();
  });

  it('keeps only the last 50 dismissed posts, and treats an unreadable record as none dismissed', async () => {
    localStorage.setItem(KEY, JSON.stringify(Array.from({ length: 50 }, (_, i) => `old-${i}`)));
    news.posts = [post('n1', FULL_DAY)];
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss this news' }));
    const kept = JSON.parse(localStorage.getItem(KEY)!) as string[];
    expect(kept).toHaveLength(50);
    expect([kept[0], kept[49]]).toEqual(['old-1', 'n1']);
    cleanup();
    localStorage.setItem(KEY, '{not json');
    show();
    expect(await screen.findByText(FULL_DAY)).toBeTruthy();
  });
});

describe('Home → School news, no hide-for-everyone on Home (the Notices board has it)', () => {
  it('has only × on the banner — no “Hide this news for everyone”, with or without the Students module', async () => {
    for (const modules of [[], ['STUDENTS']]) {
      news.modules = modules;
      news.posts = [post('n1', FULL_DAY)];
      const home = show();
      await screen.findByText(FULL_DAY);
      expect(screen.queryByRole('button', { name: /Hide this news for everyone/ })).toBeNull();
      expect(screen.getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['Dismiss this news']);
      expect(screen.queryByRole('alertdialog')).toBeNull();
      home.unmount();
    }
    expect(news.hidden).toEqual([]);
  });
});

describe('Home → School news, without the start date (user, 2026-12-24: “no need to say when to start”)', () => {
  it('leaves out a leading “Starts …” or “Started …” sentence and keeps the rest exactly as written', () => {
    expect(withoutStartDate('Starts Wed 23 Dec. That’s 5 new enrolments in December so far!')).toBe('That’s 5 new enrolments in December so far!');
    expect(withoutStartDate('Started Mon 30 Nov. Our first new enrolment in December!')).toBe('Our first new enrolment in December!');
    expect(withoutStartDate('Started Mon 30 Nov 2026. Say hello and give them a warm welcome.')).toBe('Say hello and give them a warm welcome.');
  });

  it('keeps a text that doesn’t open with one — “Starting …”, or the date later on — and the whole text when nothing else would be left', () => {
    for (const body of ['Starting Tue 5 Jan 2027. Let’s give them a warm welcome.', 'A warm welcome! Starts Wed 23 Dec.', 'Welcome to Full Day (4Y).']) {
      expect(withoutStartDate(body), body).toBe(body);
    }
    expect(withoutStartDate('Starts Wed 23 Dec.')).toBe('Starts Wed 23 Dec.');
    expect(withoutStartDate('Starts Wed 23 Dec.   ')).toBe('Starts Wed 23 Dec.   ');
  });

  it('shows the banner without the start date — and its name still says the title', async () => {
    news.posts = [{ ...post('n1', FULL_DAY), body: 'Starts Wed 23 Dec. That’s 5 new enrolments in December so far!' }];
    show();
    const link = await screen.findByRole('link', { name: `${FULL_DAY}. Open school news` });
    expect(link.textContent!.replace(/\u00a0/g, ' ')).toBe(`${FULL_DAY}That’s 5 new enrolments in December so far!`);
    expect(screen.queryByText(/Starts Wed 23 Dec/)).toBeNull();
  });
});
