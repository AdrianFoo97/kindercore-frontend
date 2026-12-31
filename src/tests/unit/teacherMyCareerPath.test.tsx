import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TINA_USER, careerOf, missions } from '../fixtures/myCareer.js';

// Staff app → My career, redesigned (user, 2026-12-31: "more gamify … preserve the ui i want, e.g. calm"). The hero is a
// scene from their rank to the next, named for screen readers ("Assistant EI to Junior EI: 2 of 7 promotion missions
// done"), with the next rank's name under "Next" and a level row ("Level 2" and its stars). Under it a status strip:
// "5 missions to go" with "2 of 7 done"; "1 mission to go"; "All 7 missions done" once all are met; "No missions set for
// Junior EI yet" when the next rank has none. At the top of the ladder, or off it, no trail and no strip. The page runs for
// real; only the server's answers and the medals strip (its own tests) are faked.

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
/** Anything of the trail or the strip. */
const TRAIL_OR_STRIP = /promotion missions|to go|missions done|of \d+ done|No missions set/;

beforeEach(() => { localStorage.clear(); localStorage.setItem('user', JSON.stringify(TINA_USER)); });

describe('My career — the hero and the status strip', () => {
  it('names the hero’s scene for screen readers: “Assistant EI to Junior EI: 2 of 7 promotion missions done”', async () => {
    server.career = careerOf({ missions: missions(7, 2) });
    open();
    expect(await screen.findByRole('img', { name: 'Assistant EI to Junior EI: 2 of 7 promotion missions done' })).toBeTruthy();
  });

  it('says “5 missions to go” with “2 of 7 done” in the status strip', async () => {
    server.career = careerOf({ missions: missions(7, 2) });
    open();
    expect(await screen.findByText('5 missions to go')).toBeTruthy();
    expect(screen.getByText('2 of 7 done')).toBeTruthy();
    expect(screen.queryByText(/All done|promotion missions done/)).toBeNull();
  });

  it('says “1 mission to go” when one is left', async () => {
    server.career = careerOf({ missions: missions(7, 6) });
    open();
    expect(await screen.findByText('1 mission to go')).toBeTruthy();
    expect(screen.getByText('6 of 7 done')).toBeTruthy();
  });

  it('says “All 7 missions done” once every promotion mission is met — not “All done”', async () => {
    server.career = careerOf({ missions: missions(7, 7) });
    open();
    expect(await screen.findByText('All 7 missions done')).toBeTruthy();
    expect(screen.queryByText(/to go|^All done$/)).toBeNull();
  });

  it('says “No missions set for Junior EI yet” when the next rank has no promotion missions', async () => {
    server.career = careerOf({ missions: [] });
    open();
    expect(await screen.findByText('No missions set for Junior EI yet')).toBeTruthy();
    expect(screen.queryByText(/to go|missions done|of \d+ done/)).toBeNull();
  });

  it('shows no trail and no strip at the top of the ladder', async () => {
    server.career = careerOf({ next: null, missions: [] });
    const { container } = open();
    await loaded();
    expect(screen.queryByText('Junior EI')).toBeNull();
    expect(screen.queryByRole('img', { name: /promotion missions/ })).toBeNull();
    expect(container.textContent).not.toMatch(TRAIL_OR_STRIP);
  });

  it('shows no trail and no strip for someone whose rank isn’t on the career ladder', async () => {
    server.career = careerOf({ missions: missions(7, 2), inLadder: false });
    const { container } = open();
    await loaded();
    expect(screen.queryByRole('img', { name: /promotion missions/ })).toBeNull();
    expect(container.textContent).not.toMatch(TRAIL_OR_STRIP);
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
