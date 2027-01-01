import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SchoolNewsPost } from '../../api/schoolNews.js';

// Staff Home's redesign (user, 2026-12-30; UI-CONVENTIONS §5 "Inline states"): the identity card's own states — while their
// career (or, with no name yet, who they are) is on its way, an empty card for the first 250 ms, then the ring's track and two bars, never "Welcome back" or a
// "?" that then swaps; when their career can't be read, one "Couldn’t load your progress." line whose Retry reads it
// again. The page's own "Home" title at every width. And School news' ×: remembered at once, the banner goes, and focus
// moves on to the next section's heading — or stays on × when another post takes its place. The real Home page and its
// identity card run; only the server's answers (and the screen size) are faked.

vi.setConfig({ testTimeout: 30_000 });

const fake = vi.hoisted(() => ({
  isMobile: true,
  /** The staff list: null = still loading (never answers). */
  staff: null as unknown[] | null,
  /** Their career: 'pending' = never answers; an Error = the read fails; a Promise = answers when the test says. */
  career: 'pending' as unknown,
  careerReads: 0,
  news: [] as unknown[],
  /** Their latest appraisal makes them a High Performer. */
  high: false,
  appraisals: [] as { year: number; month: number; score: number }[],
  /** Their top value (null: none has reached Starter yet). */
  top: null as unknown,
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.isMobile, isTablet: fake.isMobile, width: fake.isMobile ? 390 : 1280 }) }));
vi.mock('../../pages/teacherHome/useHighPerformer.js', () => ({ useIsHighPerformer: () => () => fake.high }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => false, hasView: () => false, loading: false }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: () => (fake.staff ? Promise.resolve(fake.staff) : new Promise(() => {})),
}));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()),
  fetchTeacherCareer: () => {
    fake.careerReads++;
    if (fake.career === 'pending') return new Promise(() => {});
    if (fake.career instanceof Promise) return fake.career;
    return fake.career instanceof Error ? Promise.reject(fake.career) : Promise.resolve(fake.career);
  },
}));
vi.mock('../../api/profilePhoto.js', async orig => ({ ...(await orig<typeof import('../../api/profilePhoto.js')>()), fetchMyPhoto: async () => null }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({ ...(await orig<typeof import('../../api/teacher-appraisals.js')>()), fetchTeacherAppraisals: async () => ({ items: fake.appraisals }) }));
vi.mock('../../api/sop-observations.js', async orig => ({ ...(await orig<typeof import('../../api/sop-observations.js')>()), fetchMyTraining: async () => ({ asTrainer: [], asTrainee: [] }) }));
vi.mock('../../api/appraisal-runs.js', async orig => ({ ...(await orig<typeof import('../../api/appraisal-runs.js')>()), fetchMyAppraisalTasks: async () => [] }));
vi.mock('../../api/schoolNews.js', async orig => ({ ...(await orig<typeof import('../../api/schoolNews.js')>()), fetchSchoolNews: async () => fake.news }));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: async () => ({ teacherName: 'Tina', workHours: { startMinute: null, endMinute: null, days: [] }, branches: [], blocks: [] }),
}));
vi.mock('../../api/strengths.js', async orig => ({ ...(await orig<typeof import('../../api/strengths.js')>()), fetchStrengths: async () => ({ name: 'Tina', coreValuesSetUp: true, top: fake.top, values: fake.top ? [fake.top] : [] }) }));
vi.mock('../../api/points.js', async orig => ({ ...(await orig<typeof import('../../api/points.js')>()), fetchEarningRules: async () => [] }));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: async () => ({}) }));
const { default: TeacherHomePage } = await import('../../pages/TeacherHomePage.js');

const showHome = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-me/home']}>
      <Routes><Route path="/teachers/:id/home" element={<TeacherHomePage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const TINA = [{ id: 't-me', name: 'Tina Tan', color: '#10b981' }];
const CAREER = {
  teacher: { name: 'Tina Tan', level: 2 }, currentPosition: { name: 'Teacher', maxLevel: 5, badgeUrl: null },
  nextPosition: { name: 'Senior Teacher', positionId: 'p-senior' }, readiness: { isFinalStage: false, missions: { completed: 1, total: 4 } }, missions: [],
};
const loadingCard = () => screen.getByRole('region', { name: 'Your profile' });

beforeEach(() => {
  fake.isMobile = true; fake.staff = TINA; fake.career = CAREER; fake.careerReads = 0; fake.news = []; fake.high = false; fake.appraisals = []; fake.top = null;
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-me' }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); window.name = ''; });

describe('Staff Home — the identity card while it loads, and when their career can’t be read', () => {
  it('shows an empty card for the first 250 ms, then the ring and two bars — never “Welcome back” or “?”', async () => {
    fake.staff = null; fake.career = 'pending';
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    showHome();
    const card = loadingCard();
    expect(card.getAttribute('aria-busy')).toBe('true');
    expect(card.querySelector('svg')).toBeNull();
    expect(card.querySelectorAll('span[aria-hidden] > span')).toHaveLength(0);
    act(() => { vi.advanceTimersByTime(200); });
    expect(loadingCard().querySelector('svg')).toBeNull(); // still nothing at 200 ms
    act(() => { vi.advanceTimersByTime(60); });
    expect(loadingCard().querySelector('svg circle')).not.toBeNull(); // the ring's track
    expect(loadingCard().querySelectorAll('span[aria-hidden] > span')).toHaveLength(2); // two bars
    expect(loadingCard().textContent).toBe('');
    expect(screen.queryByText('Welcome back')).toBeNull();
    expect(screen.queryByText('?')).toBeNull();
  });

  it('keeps the loading card up while their name is known but their career hasn’t arrived — then shows their card with its progress, so it never grows after it shows', async () => {
    let answer!: (v: unknown) => void;
    fake.career = new Promise(r => { answer = r; });
    showHome();
    // The staff list (their name) has answered; their career hasn't.
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    expect(loadingCard().getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('region', { name: /^Tina/ })).toBeNull();
    expect(screen.queryByText('Tina')).toBeNull();
    // Their career arrives: the real card, with its progress line, in the stand-in's place.
    await act(async () => { answer(CAREER); });
    const card = await screen.findByRole('region', { name: /^Tina/ });
    expect(within(card).getByText('25% of the way to Senior Teacher')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Your profile' })).toBeNull();
  });

  it('says “Couldn’t load your progress.” with Retry when their career fails — and Retry reads it again, showing their rank', async () => {
    fake.career = new Error('Server error');
    showHome();
    const line = await screen.findByText(/Couldn’t load your progress\./);
    expect(screen.getByText('Tina')).toBeTruthy(); // their name still shows
    expect(screen.queryByText('Teacher')).toBeNull();
    const reads = fake.careerReads;
    fake.career = CAREER;
    fireEvent.click(within(line).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('25% of the way to Senior Teacher')).toBeTruthy();
    expect(fake.careerReads).toBe(reads + 1);
    expect(screen.queryByText(/Couldn’t load your progress/)).toBeNull();
  });
});

describe('Staff Home — Retry on the identity card', () => {
  it('says “Trying again…” with the button off while Retry reads their career again, then shows their rank', async () => {
    fake.career = new Error('Server error');
    showHome();
    const line = await screen.findByText(/Couldn’t load your progress\./);
    let answer!: (v: unknown) => void;
    fake.career = new Promise(r => { answer = r; });
    fireEvent.click(within(line).getByRole('button', { name: 'Retry' }));
    const busy = await screen.findByRole('button', { name: 'Trying again…' }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    const reads = fake.careerReads;
    fireEvent.click(busy);
    expect(fake.careerReads).toBe(reads); // a second tap sends nothing more
    await act(async () => { answer(CAREER); });
    expect(await screen.findByText('25% of the way to Senior Teacher')).toBeTruthy();
    expect(screen.queryByText(/Trying again|Couldn’t load your progress/)).toBeNull();
  });
});

describe('Staff Home — the identity card’s greeting and progress line', () => {
  /** The progress ring's coloured arc, if any (the second circle; the first is its track). */
  const arc = () => screen.getByRole('region', { name: /Tina/ }).querySelectorAll('svg circle')[1] as SVGCircleElement | undefined;

  it('greets them by the Malaysian clock above their name — “Good afternoon,” at 2 PM there', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T06:00:00Z')); // 2 PM in Malaysia
    showHome();
    const name = await screen.findByText('Tina');
    expect(name.previousElementSibling?.textContent).toBe('Good afternoon,');
  });

  it('shows no greeting on the loading card, nor on the “Welcome back” card when their name isn’t known', async () => {
    fake.staff = null; fake.career = 'pending';
    const first = showHome();
    expect(screen.queryByText(/^Good (morning|afternoon|evening),$/)).toBeNull();
    first.unmount();
    localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'tina@kindertech.test', role: 'USER', teacherId: 't-me' }));
    fake.staff = []; fake.career = { ...CAREER, teacher: { name: '', level: 2 } };
    showHome();
    expect(await screen.findByText('Welcome back')).toBeTruthy();
    expect(screen.queryByText(/^Good (morning|afternoon|evening),$/)).toBeNull();
  });

  it('says “25% of the way to Senior Teacher” with a quarter of the ring filled', async () => {
    showHome();
    expect(await screen.findByText('25% of the way to Senior Teacher')).toBeTruthy();
    const ring = arc()!;
    expect(Number(ring.getAttribute('stroke-dashoffset'))).toBeCloseTo(Number(ring.getAttribute('stroke-dasharray')) * 0.75, 3);
  });

  it('says “25% of the way to your next role” when no next role is set', async () => {
    fake.career = { ...CAREER, nextPosition: null };
    showHome();
    expect(await screen.findByText('25% of the way to your next role')).toBeTruthy();
  });

  it('says “Top role reached” with the ring full at the top role', async () => {
    fake.career = { ...CAREER, nextPosition: null, readiness: { isFinalStage: true, missions: { completed: 0, total: 0 } } };
    showHome();
    expect(await screen.findByText('Top role reached')).toBeTruthy();
    expect(Number(arc()!.getAttribute('stroke-dashoffset'))).toBe(0);
  });
});

describe('Staff Home — the page title', () => {
  it('shows the “Home” title on a computer too, not only on a phone', async () => {
    fake.isMobile = false;
    showHome();
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Home');
    cleanup();
    fake.isMobile = true;
    showHome();
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Home');
  });
});

describe('Staff Home — School news × and where focus goes', () => {
  const post = (id: string, title: string, hoursAgo: number): SchoolNewsPost => ({
    id, kind: 'ENROLMENT', title, body: 'Let’s give them a warm welcome.', postedAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(), category: null,
  });
  const dismiss = async () => {
    const x = await screen.findByRole('button', { name: 'Dismiss this news' });
    x.focus();
    fireEvent.click(x);
    return x;
  };

  it('remembers the dismissal at once, then the banner goes and focus moves to the next section’s heading', async () => {
    fake.news = [post('n1', 'A new student is joining Full Day (4Y)', 1)];
    showHome();
    await dismiss();
    expect(JSON.parse(localStorage.getItem('kc.homeNewsDismissed.t-me')!)).toEqual(['n1']); // before the banner goes
    await waitFor(() => expect(screen.queryByRole('region', { name: 'School news' })).toBeNull());
    const focused = document.activeElement as HTMLElement;
    expect(focused.tagName).toBe('H2');
    expect(focused.textContent).toBe(screen.getAllByRole('heading', { level: 2 })[0].textContent);
  });

  it('keeps focus on × when another post takes the banner’s place', async () => {
    fake.news = [post('n1', 'A new student is joining Full Day (4Y)', 1), post('n2', 'A new student has joined Half Day (5Y)', 20)];
    showHome();
    await dismiss();
    expect(await screen.findByText('A new student has joined Half Day (5Y)')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Dismiss this news' }));
  });
});

describe('Staff Home — no personal icon on the identity card (AC-STAFF-57)', () => {
  /** The server still holds an icon they picked before the feature was retired (BR-STAFF-73): anything that asked would get it. */
  const pickedBefore = (icon: string) => vi.stubGlobal('fetch', async (url: string) => (String(url).includes('/api/auth/me/icon')
    ? new Response(JSON.stringify({ icon }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    : new Response(JSON.stringify({ message: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } })));
  /** Home, once the card has drawn everything it was sent (a moment for any late answer, such as an icon). */
  const homeCard = async (name: RegExp) => {
    const card = await screen.findByRole('region', { name });
    await screen.findByText('25% of the way to Senior Teacher');
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    return card;
  };
  /** The pictures drawn on the card: only ones that say what something is (level stars, the goal flag, the trophy). */
  const picturesOn = (card: HTMLElement) => [...new Set([...card.querySelectorAll('svg[data-icon]')].map(s => s.getAttribute('data-icon')))].sort();

  it('shows no icon on the card of someone who picked the rocket — on their own Home, in View Staff App, and when someone else opens it', async () => {
    pickedBefore('rocket');
    const own = showHome();
    expect(picturesOn(await homeCard(/^Tina/))).toEqual(['flag', 'star']);
    // The Around school tiles keep the icons that say what each tile is.
    expect(screen.getByRole('region', { name: 'Around school' }).querySelectorAll('svg[data-icon]').length).toBeGreaterThan(0);
    own.unmount();

    // An admin's View Staff App window for Tina.
    window.name = 'kc-staff-app-t-me';
    localStorage.setItem('user', JSON.stringify({ id: 'u-admin', email: 'admin@kindertech.test', name: 'Admin', role: 'ADMIN', teacherId: null }));
    const viewed = showHome();
    expect(picturesOn(await homeCard(/^Tina/))).toEqual(['flag', 'star']);
    viewed.unmount();

    // A colleague opening Tina's Home page.
    window.name = '';
    localStorage.setItem('user', JSON.stringify({ id: 'u-ben', email: 'ben@kindertech.test', name: 'Ben', role: 'USER', teacherId: 't-ben' }));
    showHome();
    expect(picturesOn(await homeCard(/^Tina/))).toEqual(['flag', 'star']);
  });

  it('shows no icon on a High Performer’s gold card either, though they never picked one — only the trophy on their pill', async () => {
    pickedBefore('seedling');
    fake.high = true;
    fake.appraisals = [{ year: 2026, month: 10, score: 95 }];
    showHome();
    expect(picturesOn(await homeCard(/^Tina, High performer/))).toEqual(['flag', 'star', 'trophy']);
  });
});

describe('Staff Home — “Known for” on the identity card (BR-PTS-191)', () => {
  it('shows “Known for Love” as a chip under the progress line, in the card’s body, opening My strengths', async () => {
    fake.top = { id: 'cv-love', name: 'Love', icon: 'heart', count: 12, level: 'Role Model', next: { level: 'Champion', more: 3 }, removed: false };
    showHome();
    const chip = await screen.findByRole('link', { name: 'Known for Love: recognised 12 times, my values in action' });
    expect([chip.textContent, chip.getAttribute('href')]).toEqual(['Known for Love', '/teachers/t-me/my-strengths']);
    const card = screen.getByRole('region', { name: /^Tina/ });
    const progress = within(card).getByText('25% of the way to Senior Teacher');
    expect(card.contains(chip)).toBe(true);
    expect(progress.compareDocumentPosition(chip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // With the progress line, not in a row of its own across the card's foot: the part holding both doesn't hold the name.
    let body: HTMLElement | null = progress;
    while (body && !body.contains(chip)) body = body.parentElement;
    expect(body?.textContent).not.toContain('Tina');
  });
});
