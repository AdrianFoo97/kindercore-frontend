import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff Home's identity card turns gold for a High performer (their latest appraisal score in the top band of Settings →
// Score bands). The user, 2027-01-01: the card must never show violet and then switch to gold — so the loading card stays
// until what decides the look (their appraisals and the score bands) has arrived. The real Home page, its identity card
// and the real High performer rule run; only the server's answers (and the screen size) are faked. The mark comes from
// the Score bands defaults (80 and above is the top band) — nothing is saved, so the settings answer is empty.

vi.setConfig({ testTimeout: 30_000 });

const fake = vi.hoisted(() => ({
  /** Their appraisal history: a Promise answers when the test says. */
  appraisals: null as Promise<unknown> | null,
  /** Their career: a Promise answers when the test says (else at once). */
  career: null as Promise<unknown> | null,
  /** The saved settings: a Promise answers when the test says. */
  settings: null as Promise<unknown> | null,
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => false, hasView: () => false, loading: false }) }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), fetchTeachers: async () => TINA }));
vi.mock('../../api/career-missions.js', async orig => ({ ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: () => fake.career ?? Promise.resolve(CAREER) }));
vi.mock('../../api/profilePhoto.js', async orig => ({ ...(await orig<typeof import('../../api/profilePhoto.js')>()), fetchMyPhoto: async () => null }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({
  ...(await orig<typeof import('../../api/teacher-appraisals.js')>()),
  fetchTeacherAppraisals: () => fake.appraisals ?? Promise.resolve({ items: [] }),
}));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), fetchSettings: () => fake.settings ?? Promise.resolve({}) }));
vi.mock('../../api/sop-observations.js', async orig => ({ ...(await orig<typeof import('../../api/sop-observations.js')>()), fetchMyTraining: async () => ({ asTrainer: [], asTrainee: [] }) }));
vi.mock('../../api/appraisal-runs.js', async orig => ({ ...(await orig<typeof import('../../api/appraisal-runs.js')>()), fetchMyAppraisalTasks: async () => [] }));
vi.mock('../../api/schoolNews.js', async orig => ({ ...(await orig<typeof import('../../api/schoolNews.js')>()), fetchSchoolNews: async () => [] }));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: async () => ({ teacherName: 'Tina', workHours: { startMinute: null, endMinute: null, days: [] }, branches: [], blocks: [] }),
}));
vi.mock('../../api/strengths.js', async orig => ({ ...(await orig<typeof import('../../api/strengths.js')>()), fetchStrengths: async () => ({ name: 'Tina', coreValuesSetUp: true, top: null, values: [] }) }));
vi.mock('../../api/points.js', async orig => ({ ...(await orig<typeof import('../../api/points.js')>()), fetchEarningRules: async () => [] }));
const { default: TeacherHomePage } = await import('../../pages/TeacherHomePage.js');

const TINA = [{ id: 't-me', name: 'Tina Tan', color: '#10b981' }];
const CAREER = {
  teacher: { name: 'Tina Tan', level: 2 }, currentPosition: { name: 'Teacher', maxLevel: 5, badgeUrl: null },
  nextPosition: { name: 'Senior Teacher', positionId: 'p-senior' }, readiness: { isFinalStage: false, missions: { completed: 1, total: 4 } }, missions: [],
};

/** Every name the identity card has had while the page was open — the loading card is "Your profile", Tina's card starts "Tina". */
let cardsSeen: string[] = [];
let watcher: MutationObserver | null = null;
const noteCards = () => {
  for (const s of document.querySelectorAll('section[aria-label]')) {
    const name = s.getAttribute('aria-label') ?? '';
    if ((name === 'Your profile' || name.startsWith('Tina')) && cardsSeen[cardsSeen.length - 1] !== name) cardsSeen.push(name);
  }
};
/** The page's own query client, so a test can play a background refresh or a retry. */
let client: QueryClient;
const showHome = () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  watcher = new MutationObserver(noteCards);
  watcher.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/teachers/t-me/home']}>
        <Routes><Route path="/teachers/:id/home" element={<TeacherHomePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  noteCards();
};
/** A server answer the test gives when it chooses. */
function later<T>() {
  let answer!: (v: T) => void;
  const promise = new Promise<T>(r => { answer = r; });
  return { promise, answer };
}
const aMoment = () => act(async () => { await new Promise(r => setTimeout(r, 50)); });

beforeEach(() => {
  fake.appraisals = null; fake.career = null; fake.settings = null; cardsSeen = [];
  localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-me' }));
});
afterEach(() => { watcher?.disconnect(); watcher = null; cleanup(); localStorage.clear(); vi.useRealTimers(); });

describe('Staff Home — a High performer’s card never shows violet first (the user, 2027-01-01)', () => {
  it('keeps the loading card while their appraisal is still on its way, then shows the gold High performer card — never the violet one first', async () => {
    const appraisals = later<unknown>();
    fake.appraisals = appraisals.promise;
    showHome();
    // Their name and career have arrived; their appraisal hasn't.
    await aMoment();
    expect(screen.getByRole('region', { name: 'Your profile' }).getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('region', { name: /^Tina/ })).toBeNull();
    // Their appraisal arrives: 95 in November 2026, in the top band (80 and above).
    await act(async () => { appraisals.answer({ items: [{ year: 2026, month: 10, score: 95 }] }); });
    expect(await screen.findByRole('region', { name: /^Tina, High performer/ })).toBeTruthy();
    expect(cardsSeen, 'the cards shown, in order').toEqual(['Your profile', 'Tina, High performer, Teacher, 25% of the way to Senior Teacher']);
  });

  it('keeps the loading card while the school’s score bands are still on their way — never gold from the usual 80 when the school’s top band starts at 90', async () => {
    const settings = later<unknown>();
    fake.settings = settings.promise;
    // Their latest appraisal, 85, has arrived: gold under the usual bands (80 and above), not under this school's.
    fake.appraisals = Promise.resolve({ items: [{ year: 2026, month: 10, score: 85 }] });
    showHome();
    await aMoment();
    expect(screen.getByRole('region', { name: 'Your profile' }).getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('region', { name: /^Tina/ })).toBeNull();
    // The school's saved bands arrive: the top band starts at 90, so 85 is not a High performer.
    await act(async () => {
      settings.answer({ appraisal_score_bands: [
        { label: 'Outstanding', min: 90, tone: 'green' },
        { label: 'Satisfactory', min: 60, tone: 'amber' },
        { label: 'Needs improvement', min: 0, tone: 'red' },
      ] });
    });
    expect(await screen.findByRole('region', { name: /^Tina/ })).toBeTruthy();
    expect(cardsSeen, 'the cards shown, in order').toEqual(['Your profile', 'Tina, Teacher, 25% of the way to Senior Teacher']);
  });

  it('waits at most 1 second after their career arrives: then shows the violet card, and turns it gold when their appraisal arrives later', async () => {
    const career = later<unknown>();
    const appraisals = later<unknown>();
    fake.career = career.promise;
    fake.appraisals = appraisals.promise;
    showHome();
    await aMoment();
    // The second counts from when their career arrives. The page's clock is played by hand from here, because drawing the
    // whole Home in jsdom takes a real few hundred milliseconds that a phone doesn't.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    await act(async () => { career.answer(CAREER); });
    await pass(0);
    await pass(700);
    expect(screen.getByRole('region', { name: 'Your profile' }).getAttribute('aria-busy'), 'still loading at 0.7 s').toBe('true');
    expect(screen.queryByRole('region', { name: /^Tina/ })).toBeNull();
    // Past 1 second: no more waiting — their card, violet for now.
    await pass(400);
    expect(screen.getByRole('region', { name: 'Tina, Teacher, 25% of the way to Senior Teacher' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Your profile' })).toBeNull();
    // Their appraisal arrives at last: 95, in the top band — the card turns gold.
    await act(async () => { appraisals.answer({ items: [{ year: 2026, month: 10, score: 95 }] }); });
    await pass(50);
    expect(screen.getByRole('region', { name: /^Tina, High performer/ })).toBeTruthy();
    expect(cardsSeen, 'the cards shown, in order').toEqual([
      'Your profile', 'Tina, Teacher, 25% of the way to Senior Teacher', 'Tina, High performer, Teacher, 25% of the way to Senior Teacher',
    ]);
  });

  it('shows the loading card without colour — no violet or gold cover and no toys; after 250 ms only pale outlines of the cover, ring and bars', async () => {
    // Their career never arrives here, so the loading card stays. Its clock is played by hand.
    fake.career = new Promise(() => {});
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    showHome();
    const card = () => screen.getByRole('region', { name: 'Your profile' });
    const colourless = () => {
      for (const [what, hex] of [['violet cover', '#D4C5FC'], ['gold cover', '#FDE08A'], ['toy house', '#A7E8CF'], ['toy ball', '#C4B5FD'], ['violet ring track', '#DDD6FE']]) {
        expect(hasColour(card(), hex), `no ${what}`).toBe(false);
      }
    };
    colourless();
    expect(paleCover(card()), 'nothing at all for the first 250 ms').toBeNull();
    act(() => { vi.advanceTimersByTime(260); });
    colourless();
    expect(paleCover(card()), 'a pale cover after 250 ms').not.toBeNull();
    expect(hasColour(card(), HAIRLINE), 'the ring and bars in the same pale colour').toBe(true);
  });
});

/**
 * Home opened, then their career arrives with the page's clock played by hand from that moment — so a card that shows
 * "straight away" is proved to show well inside the 1 second wait, not because the wait ran out.
 */
async function openWithCareerJustArrived() {
  const career = later<unknown>();
  fake.career = career.promise;
  showHome();
  await aMoment();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await act(async () => { career.answer(CAREER); });
  await act(async () => { await vi.advanceTimersByTimeAsync(50); });
}
const VIOLET_CARD = 'Tina, Teacher, 25% of the way to Senior Teacher';
/** The violet card is showing, and no error of any kind is said on it. */
function violetCardWithoutError() {
  const card = screen.getByRole('region', { name: VIOLET_CARD });
  expect(screen.queryByRole('region', { name: 'Your profile' })).toBeNull();
  expect(card.textContent).not.toMatch(/couldn|can.t|error|retry|try again/i);
  expect(card.querySelector('[role="alert"], [role="status"]')).toBeNull();
}

describe('Staff Home — when what decides the gold look can’t be read, the card shows anyway, in violet (UI-CONVENTIONS §6)', () => {
  it('shows the violet card straight away, with no error on it, when their appraisals can’t be read', async () => {
    fake.appraisals = Promise.reject(new Error('Server error'));
    fake.appraisals.catch(() => {});
    await openWithCareerJustArrived();
    violetCardWithoutError();
  });

  it('shows the violet card straight away, with no error on it, when the school’s score bands can’t be read — never gold from the usual 80, even for a 95', async () => {
    fake.appraisals = Promise.resolve({ items: [{ year: 2026, month: 10, score: 95 }] });
    fake.settings = Promise.reject(new Error('Server error'));
    fake.settings.catch(() => {});
    await openWithCareerJustArrived();
    violetCardWithoutError();
    expect(cardsSeen.some(name => name.includes('High performer')), 'never gold').toBe(false);
  });
});

describe('Staff Home — the card never goes back a step once shown (code review, 2027-01-01)', () => {
  it('keeps a High performer’s card gold when a later refresh of the score bands fails — the bands already read still decide', async () => {
    fake.appraisals = Promise.resolve({ items: [{ year: 2026, month: 10, score: 95 }] });
    showHome();
    expect(await screen.findByRole('region', { name: /^Tina, High performer/ })).toBeTruthy();
    // A refresh in the background (coming back to the app, say) can't read the bands this time.
    fake.settings = Promise.reject(new Error('Server error'));
    fake.settings.catch(() => {});
    await act(async () => { await client.refetchQueries({ queryKey: ['settings'] }); });
    expect(client.getQueryState(['settings'])?.status, 'the refresh failed').toBe('error');
    await aMoment();
    expect(screen.getByRole('region', { name: /^Tina, High performer/ })).toBeTruthy();
    expect(cardsSeen, 'the cards shown, in order').toEqual(['Your profile', 'Tina, High performer, Teacher, 25% of the way to Senior Teacher']);
  });

  it('keeps the violet card, never the loading card again, while their appraisals are read again after failing — then turns gold if they show a High performer', async () => {
    fake.appraisals = Promise.reject(new Error('Server error'));
    fake.appraisals.catch(() => {});
    showHome();
    expect(await screen.findByRole('region', { name: VIOLET_CARD })).toBeTruthy();
    // Read again (a retry, or a refresh): on its way, then 95.
    const again = later<unknown>();
    fake.appraisals = again.promise;
    await act(async () => { void client.invalidateQueries({ queryKey: ['teacher-appraisals', 't-me'] }); });
    await aMoment();
    expect(client.getQueryState(['teacher-appraisals', 't-me'])?.status, 'their appraisals are on their way again').toBe('pending');
    expect(screen.queryByRole('region', { name: 'Your profile' }), 'no loading card while it is read again').toBeNull();
    expect(screen.getByRole('region', { name: VIOLET_CARD })).toBeTruthy();
    await act(async () => { again.answer({ items: [{ year: 2026, month: 10, score: 95 }] }); });
    expect(await screen.findByRole('region', { name: /^Tina, High performer/ })).toBeTruthy();
    expect(cardsSeen, 'the cards shown, in order').toEqual(['Your profile', VIOLET_CARD, 'Tina, High performer, Teacher, 25% of the way to Senior Teacher']);
  });
});

describe('Staff Home — slow score bands past the 1 second wait (UI-CONVENTIONS §6)', () => {
  it('shows the violet card once the second is up while the score bands are still on their way — never gold judged from the usual 80 — then gold when they arrive', async () => {
    fake.appraisals = Promise.resolve({ items: [{ year: 2026, month: 10, score: 95 }] });
    const settings = later<unknown>();
    fake.settings = settings.promise;
    await openWithCareerJustArrived();
    await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
    expect(screen.getByRole('region', { name: VIOLET_CARD })).toBeTruthy();
    // The school's bands arrive: the top band starts at 90, so 95 is a High performer.
    await act(async () => {
      settings.answer({ appraisal_score_bands: [
        { label: 'Outstanding', min: 90, tone: 'green' },
        { label: 'Satisfactory', min: 60, tone: 'amber' },
        { label: 'Needs improvement', min: 0, tone: 'red' },
      ] });
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(cardsSeen, 'the cards shown, in order').toEqual(['Your profile', VIOLET_CARD, 'Tina, High performer, Teacher, 25% of the way to Senior Teacher']);
  });
});

describe('Staff Home — someone who isn’t a High performer sees their card as soon as it’s decided', () => {
  it('shows the violet card as soon as their appraisal and the score bands are in, for a score below the top band', async () => {
    // 70 is under the usual top band (80 and above).
    fake.appraisals = Promise.resolve({ items: [{ year: 2026, month: 10, score: 70 }] });
    await openWithCareerJustArrived();
    expect(screen.getByRole('region', { name: VIOLET_CARD })).toBeTruthy();
    expect(cardsSeen, 'the cards shown, in order').toEqual(['Your profile', VIOLET_CARD]);
  });

  it('shows the violet card without waiting for the score bands when they have no appraisal yet', async () => {
    fake.appraisals = Promise.resolve({ items: [] });
    fake.settings = new Promise(() => {});
    await openWithCareerJustArrived();
    expect(screen.getByRole('region', { name: VIOLET_CARD })).toBeTruthy();
    expect(cardsSeen, 'the cards shown, in order').toEqual(['Your profile', VIOLET_CARD]);
  });
});

/** The staff app's hairline colour (STAFF.hairline): the only colour the loading card may use. */
const HAIRLINE = '#F0EBFD';
const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
/** Whether a colour is drawn anywhere in this part of the page (however it's written: hex in an attribute, rgb in a style). */
function hasColour(el: HTMLElement, hex: string): boolean {
  const html = el.outerHTML.toLowerCase();
  return html.includes(hex.toLowerCase()) || html.includes(rgbOf(hex));
}
/** The card's cover in the pale hairline colour: the band across the top, the same 156 px as the real card's colour. */
function paleCover(card: HTMLElement): HTMLElement | null {
  return [...card.querySelectorAll<HTMLElement>('div')].find(d => d.style.backgroundColor === rgbOf(HAIRLINE) && d.style.height === '156px') ?? null;
}
