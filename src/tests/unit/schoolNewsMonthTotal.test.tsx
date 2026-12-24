import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SchoolNewsPost } from '../../api/schoolNews.js';
import type { BoardNews } from '../../api/staffNotices.js';

// The month's total in a school news post, in bold (staff-noticeboard.md BR-NB-87; UI-CONVENTIONS §5 "The month's count in
// the text"; user, 2026-12-15: "the 2 should be emphasized"): on Home's School news banner and on the Notices board, the whole
// count phrase is in <strong>, 800, the strong text colour (#0f172a) — never the category hue — and the last two words are
// held together. An older post (no total) shows its text as it was. The card and the row run for real; only the server's
// answer is faked.

const news = vi.hoisted(() => ({ posts: [] as SchoolNewsPost[] }));
vi.mock('../../api/schoolNews.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolNews.js')>()),
  fetchSchoolNews: async () => news.posts,
}));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasAnyModule: false, hasModule: () => false, hasView: () => false, loading: false }) }));
const { SchoolNewsCard } = await import('../../pages/teacherHome/SchoolNewsCard.js');
const { SchoolNewsRow, STAFF_THEME } = await import('../../pages/staffNotices/NoticeParts.js');

const NEW_STUDENTS = { id: 'cat-news', name: 'New students', icon: 'faChildren', color: '#84cc16' };
const THIRD = 'Starting Mon 4 Jan 2027. Let\'s give them a warm welcome. That\'s 3 new enrolments in December so far!';
const FIRST = 'Started Mon 30 Nov 2026. Say hello and give them a warm welcome. Our first new enrolment in December!';
const OLDER = 'Starting Tue 5 Jan 2027. Let\'s give them a warm welcome.';

/** A post on Home, `minutesAgo` minutes back (Home shows only the newest one). */
const homePost = (id: string, title: string, body: string, minutesAgo = 1): SchoolNewsPost => ({
  id, kind: 'ENROLMENT', title, body, postedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(), category: NEW_STUDENTS,
});
const boardPost = (id: string, title: string, body: string): BoardNews => ({
  type: 'SCHOOL_NEWS', id, title, body, at: new Date().toISOString(), pinned: false, waiting: false, seen: true, category: NEW_STUDENTS,
});
const showHome = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><SchoolNewsCard teacherId="t-me" noticesHref="/teachers/t-me/notices" /></MemoryRouter>
  </QueryClientProvider>,
);
const showBoardRow = (n: BoardNews) => render(<SchoolNewsRow n={n} t={STAFF_THEME} divider={false} />);

/** The element holding a post's text — the one whose words (spaces evened out) are the post's body. */
const bodyOf = (body: string): HTMLElement => {
  const even = (s: string | null) => (s ?? '').replace(/ /g, ' ');
  const found = [...document.querySelectorAll<HTMLElement>('span, div')].filter(el => even(el.textContent) === body);
  expect(found.length, `no element shows “${body}”`).toBeGreaterThan(0);
  return found[found.length - 1];
};
/** What's in bold in a post's text, with its weight and colour. */
const bold = (body: string) => [...bodyOf(body).querySelectorAll('strong')].map(s => ({ text: s.textContent, weight: s.style.fontWeight, color: s.style.color }));
const STRONG = { weight: '800', color: 'rgb(15, 23, 42)' };

beforeEach(() => { news.posts = []; localStorage.clear(); });

describe('School news — the month’s total in bold, on Home and on the board (BR-NB-87)', () => {
  it('on Home’s School news banner, shows “3 new enrolments” and “first new enrolment” in bold dark text, and an older post as plain text', async () => {
    // Home shows one post at a time (the newest), so each is shown on its own.
    // Home leaves out a leading “Started …” sentence (the board keeps it), so FIRST reads from “Say hello”.
    for (const [id, title, body, shown, want] of [
      ['n1', 'Great news — a new student is joining Full Day (4Y)!', THIRD, THIRD, [{ text: '3 new enrolments', ...STRONG }]],
      ['n2', 'Great news — a new student has joined Half Day (5Y)!', FIRST, 'Say hello and give them a warm welcome. Our first new enrolment in December!', [{ text: 'first new enrolment', ...STRONG }]],
      ['n3', 'Great news — a new student is joining Kindy (6Y)!', OLDER, OLDER, []],
    ] as const) {
      news.posts = [homePost(id, title, body)];
      const home = showHome();
      expect(await screen.findByText(title)).toBeTruthy();
      expect(bold(shown)).toEqual(want);
      if (want.length === 0) expect(bodyOf(shown).textContent).toBe(shown); // no total: the text exactly as written
      home.unmount();
    }
  });

  it('on the Notices board, shows the total in bold dark text the same way, and an older post as plain text', () => {
    const r1 = showBoardRow(boardPost('b1', 'Great news — a new student is joining Full Day (4Y)!', THIRD));
    expect(bold(THIRD)).toEqual([{ text: '3 new enrolments', ...STRONG }]);
    r1.unmount();
    const r2 = showBoardRow(boardPost('b2', 'Great news — a new student has joined Half Day (5Y)!', FIRST));
    expect(bold(FIRST)).toEqual([{ text: 'first new enrolment', ...STRONG }]);
    r2.unmount();
    showBoardRow(boardPost('b3', 'Great news — a new student is joining Kindy (6Y)!', OLDER));
    expect(bold(OLDER)).toEqual([]);
    expect(bodyOf(OLDER).textContent).toBe(OLDER);
  });

  it('shows a post in the shorter wording beside an older “Great news” one, each total in bold, each text as written (AC-NB-91)', async () => {
    const NOW_THIRD = 'Starts Mon 4 Jan 2027. That\'s 3 new enrolments in December so far!';
    const NOW_FIRST = 'Started Mon 30 Nov. Our first new enrolment in December!';
    // Home: the newest (shorter wording) shows, its total in bold; the older “Great news” one waits on the board.
    news.posts = [homePost('n1', 'New student joining Full Day (4Y)', NOW_THIRD, 1), homePost('n2', 'Great news — a new student is joining Kindy (6Y)!', FIRST, 60)];
    const home = showHome();
    expect(await screen.findByText('New student joining Full Day (4Y)')).toBeTruthy();
    // On Home without its “Starts …” sentence.
    expect(bold('That\'s 3 new enrolments in December so far!')).toEqual([{ text: '3 new enrolments', ...STRONG }]);
    expect(screen.queryByText(/Starts Mon 4 Jan/)).toBeNull();
    expect(screen.queryByText('Great news — a new student is joining Kindy (6Y)!')).toBeNull();
    home.unmount();
    news.posts = [homePost('n2', 'Great news — a new student is joining Kindy (6Y)!', FIRST)]; // once it is the newest
    const oldOnHome = showHome();
    expect(await screen.findByText('Great news — a new student is joining Kindy (6Y)!')).toBeTruthy();
    expect(bold('Say hello and give them a warm welcome. Our first new enrolment in December!')).toEqual([{ text: 'first new enrolment', ...STRONG }]);
    oldOnHome.unmount();
    const rows = [
      showBoardRow(boardPost('b1', 'New student joined Half Day (5Y)', NOW_FIRST)),
      showBoardRow(boardPost('b2', 'Great news — a new student is joining Full Day (4Y)!', THIRD)),
    ];
    expect(screen.getByText('New student joined Half Day (5Y)')).toBeTruthy();
    expect(bold(NOW_FIRST)).toEqual([{ text: 'first new enrolment', ...STRONG }]);
    expect(bold(THIRD)).toEqual([{ text: '3 new enrolments', ...STRONG }]);
    rows.forEach(r => r.unmount());
  });

  it('keeps the last words together, so “far!” or “December!” never sits alone on a line', () => {
    const r3 = showBoardRow(boardPost('b1', 'Third this month', THIRD));
    expect(bodyOf(THIRD).textContent).toMatch(/so far!$/);
    r3.unmount();
    showBoardRow(boardPost('b2', 'First this month', FIRST));
    expect(bodyOf(FIRST).textContent).toMatch(/in December!$/);
  });
});
