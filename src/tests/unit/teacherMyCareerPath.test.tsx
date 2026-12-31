import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TINA_USER, careerOf, missions } from '../fixtures/myCareer.js';

// Staff app → My career, redesigned (user, 2026-12-31: "more gamify … preserve the ui i want, e.g. calm"), then the hero
// with the badge in the centre (user, 2026-12-31: "change it back to showing the badge in the center. i want the user feel
// proud with the title"; the designer's spec). Their badge and title lead, with a level row ("Level 2" and its stars).
// Under them one "next step" strip: "Next", the next position's name, how many missions are left ("5 missions to go",
// "1 mission to go", "All 7 missions done", "No missions set yet"), and a row of stones — a bar past 7 — named for screen
// readers ("Assistant EI to Junior EI: 2 of 7 promotion missions done"). At the top of the ladder, or off it, no strip and
// no "View career map"; the badge still opens the career journey. The page runs for real; only the server's answers and
// the medals strip (its own tests) are faked.

const server = vi.hoisted(() => ({ career: null as unknown }));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()),
  fetchTeacherCareer: async () => server.career,
  fetchMissionCategories: async () => [],
}));
vi.mock('../../components/career/AchievementStrip.js', async orig => ({
  ...(await orig<typeof import('../../components/career/AchievementStrip.js')>()), AchievementStrip: () => null,
}));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
const { default: TeacherMyCareerPage } = await import('../../pages/TeacherMyCareerPage.js');

const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1/my-career']}>
      <Routes><Route path="/teachers/:id/my-career" element={<TeacherMyCareerPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
/** The page has drawn her career (her rank's name is in the hero). */
const loaded = async () => { await screen.findAllByText('Assistant EI'); };
/** The smallest part of the page holding both — what sits together on screen. */
const together = (a: Element, b: Element) => { let el: Element | null = a; while (el && !el.contains(b)) el = el.parentElement; return el!; };
/** Anything of the next step's strip. */
const TRAIL_OR_STRIP = /promotion missions|to go|missions done|of \d+ done|No missions set/;
/** The next step's stones (or bar), as screen readers hear them. */
const stonesRow = (name: string | RegExp) => screen.findByRole('img', { name });
/** A badge's artwork: the picture, or the shield drawn when there is none. */
const BADGE_ART = 'img, svg[data-icon="shield-halved"]';
/** How many stones are done: each done stone carries a tick. */
const doneStones = (row: Element) => row.querySelectorAll('svg[data-icon="check"]').length;
const JOURNEY = '/teachers/t-1/my-career/journey';

beforeEach(() => { localStorage.clear(); localStorage.setItem('user', JSON.stringify(TINA_USER)); });

describe('My career — the hero and the next step’s strip', () => {
  it('names the next step’s missions for screen readers on the stones row: “Assistant EI to Junior EI: 2 of 7 promotion missions done”', async () => {
    server.career = careerOf({ missions: missions(7, 2) });
    open();
    const row = await stonesRow('Assistant EI to Junior EI: 2 of 7 promotion missions done');
    // The label is the stones row's own — no badge inside it — with a stone ticked for each mission done.
    expect(row.querySelector(BADGE_ART)).toBeNull();
    expect(doneStones(row)).toBe(2);
  });

  it('says “5 missions to go” under the next position’s name', async () => {
    server.career = careerOf({ missions: missions(7, 2) });
    open();
    const toGo = await screen.findByText('5 missions to go');
    const strip = together(screen.getByText('Next'), toGo);
    // The next step's strip: "Next", the next position's name, then how many are left — not my own title.
    expect(strip.textContent).toContain('Junior EI');
    expect(strip.textContent).not.toContain('Assistant EI');
    const name = [...strip.querySelectorAll('*')].find(el => el.textContent === 'Junior EI')!;
    expect(name.compareDocumentPosition(toGo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/All done|All \d+ missions done/)).toBeNull();
  });

  it('says “1 mission to go” when one is left', async () => {
    server.career = careerOf({ missions: missions(7, 6) });
    open();
    expect(await screen.findByText('1 mission to go')).toBeTruthy();
    expect(screen.queryByText(/missions to go/)).toBeNull();
  });

  it('shows a bar instead of stones for more than 7 missions — named the same for screen readers — and neither stones nor a bar when none are set', async () => {
    server.career = careerOf({ missions: missions(9, 3) });
    const { unmount } = open();
    const bar = await stonesRow('Assistant EI to Junior EI: 3 of 9 promotion missions done');
    expect(doneStones(bar)).toBe(0);
    expect(bar.querySelector(BADGE_ART)).toBeNull();
    // Its fill is the share done: 3 of 9.
    const fills = [...bar.querySelectorAll<HTMLElement>('*')].map(el => el.style.width).filter(w => w.endsWith('%')).map(parseFloat);
    expect(fills.some(w => Math.abs(w - 100 / 3) < 0.5)).toBe(true);
    unmount();

    server.career = careerOf({ missions: [] });
    open();
    await screen.findByText('No missions set yet');
    expect(screen.queryByRole('img', { name: /promotion missions/ })).toBeNull();
  });

  it('says “All 7 missions done” once every promotion mission is met — not “All done”', async () => {
    server.career = careerOf({ missions: missions(7, 7) });
    open();
    expect(await screen.findByText('All 7 missions done')).toBeTruthy();
    expect(screen.queryByText(/to go|^All done$/)).toBeNull();
  });

  it('says “No missions set yet” in the next step’s strip when the next position has no promotion missions', async () => {
    server.career = careerOf({ missions: [] });
    open();
    const none = await screen.findByText('No missions set yet');
    const strip = together(screen.getByText('Next'), none);
    expect(strip.textContent).toContain('Junior EI');
    expect(strip.textContent).not.toContain('Assistant EI');
    expect(screen.queryByText(/to go|missions done|of \d+ done/)).toBeNull();
  });

  it('shows no next step and no “View career map” at the top of the ladder — the badge still opens the career journey', async () => {
    server.career = careerOf({ next: null, missions: [] });
    const { container } = open();
    await loaded();
    expect(screen.queryByText('Junior EI')).toBeNull();
    expect(screen.queryByText('Next')).toBeNull();
    expect(screen.queryByRole('img', { name: /promotion missions/ })).toBeNull();
    expect(container.textContent).not.toMatch(TRAIL_OR_STRIP);
    expect(screen.queryByRole('link', { name: /View career map/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open career journey' })).toHaveAttribute('href', JOURNEY);
  });

  it('shows no next step and no “View career map” for someone whose position isn’t on the career ladder — the badge still opens the career journey', async () => {
    server.career = careerOf({ missions: missions(7, 2), inLadder: false });
    const { container } = open();
    await loaded();
    expect(screen.queryByText('Next')).toBeNull();
    expect(screen.queryByRole('img', { name: /promotion missions/ })).toBeNull();
    expect(container.textContent).not.toMatch(TRAIL_OR_STRIP);
    expect(screen.queryByRole('link', { name: /View career map/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open career journey' })).toHaveAttribute('href', JOURNEY);
  });

  it('shows the next rank’s name under “Next”', async () => {
    server.career = careerOf({ missions: missions(7, 2) });
    open();
    const next = await screen.findByText('Next');
    const named = screen.getAllByText('Junior EI').find(el => !together(next, el).textContent?.includes('Assistant EI'));
    expect(named).toBeTruthy();
    expect(next.compareDocumentPosition(named!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // A star per level of the rank (maxLevel 3 here), the first `level` filled. Each star says which it is through
  // data-filled="true" / "false" (the hook agreed with the builder) — never read from its colour.
  it('shows their level as “Level 2” with three stars, the first two filled', async () => {
    server.career = careerOf({ missions: missions(7, 2), level: 2 });
    open();
    const level = await screen.findByText('Level 2');
    const stars = [...level.parentElement!.querySelectorAll('[data-filled]')];
    expect(stars.map(st => st.getAttribute('data-filled'))).toEqual(['true', 'true', 'false']);
    expect(stars.every(st => st.matches('svg[data-icon="star"]') || st.querySelector('svg[data-icon="star"]'))).toBe(true);
    // The stars come before the words.
    expect(stars[2].compareDocumentPosition(level) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
