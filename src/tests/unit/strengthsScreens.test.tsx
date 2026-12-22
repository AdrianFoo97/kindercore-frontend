import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// My strengths (FB-116; ADR 0052; points-rewards.md BR-PTS-183 to 199; UI-CONVENTIONS §5 "My strengths"): the staff app's
// own page, the Home row that leads to it, and the staff record's view-only Strengths section. Only the strengths requests
// are faked (no server here); the screens render for real.

const api = vi.hoisted(() => ({
  strengths: null as unknown,
  moments: [] as unknown[],
  fails: false,
}));
vi.mock('../../api/strengths.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/strengths.js')>()),
  fetchStrengths: async () => { if (api.fails) throw new Error('offline'); return api.strengths; },
  fetchStrengthMoments: async () => api.moments,
}));
const { default: MyStrengthsPage } = await import('../../pages/strengths/MyStrengthsPage.js');
const { StaffStrengthsSection } = await import('../../pages/strengths/StaffStrengthsSection.js');
const { default: StrengthsRow } = await import('../../pages/teacherHome/StrengthsRow.js');
const { strengthLine, timesLabel } = await import('../../api/strengths.js');

const value = (id: string, name: string, count: number, over: Record<string, unknown> = {}) => ({
  id, name, count, level: 'Starter', next: { level: 'Role Model', more: 3 }, removed: false, ...over,
});
const LOVE = value('cv-love', 'Love', 12, { level: 'Role Model', next: { level: 'Champion', more: 8 } });
const CARE = value('cv-care', 'Care', 4);
const OLD = value('cv-old', 'Grit', 6, { removed: true });
const STRENGTHS = { name: 'Amelia', coreValuesSetUp: true, top: LOVE, values: [LOVE, CARE, OLD] };
const MOMENT = { id: 'g-1', date: '2026-03-04', rule: 'Helped a colleague', values: ['Love', 'Care'], suggestedByName: 'Siti' };

const signedInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
const wrap = (ui: React.ReactNode, path = '/') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
  </QueryClientProvider>,
);
const page = (id: string) => wrap(<Routes><Route path="/teachers/:id/my-strengths" element={<MyStrengthsPage />} /></Routes>, `/teachers/${id}/my-strengths`);

beforeEach(() => {
  api.strengths = STRENGTHS; api.moments = [MOMENT]; api.fails = false;
  signedInAs('t-1');
});

describe('My strengths — the words', () => {
  it('says how many times, and the level with what’s next — or “No longer a core value” for a removed one', () => {
    expect([timesLabel(1), timesLabel(12), timesLabel(1200)]).toEqual(['1 time', '12 times', '1,200 times']);
    expect(strengthLine(CARE as never)).toBe('Starter · 3 more to Role Model');
    expect(strengthLine(value('x', 'X', 30, { level: 'Champion', next: null }) as never)).toBe('Champion');
    expect(strengthLine(OLD as never)).toBe('Starter · No longer a core value');
    expect(strengthLine(value('x', 'X', 1, { level: null, next: { level: 'Starter', more: 2 } }) as never)).toBe('2 more to Starter');
  });
});

describe('My strengths — the person’s own page', () => {
  it('shows what they’re known for with its level, count and what’s next, then the others and the moments — never points', async () => {
    page('t-1');
    const top = await screen.findByRole('region', { name: 'Known for' });
    expect(within(top).getByText('Love')).toBeTruthy();
    expect(within(top).getByText('Role Model')).toBeTruthy();
    expect(within(top).getByText('12 times')).toBeTruthy();
    expect(within(top).getByText('8 more to Champion')).toBeTruthy();
    const others = screen.getByRole('region', { name: 'Also recognised for' });
    expect(within(others).getAllByRole('listitem').map(li => li.textContent)).toEqual([
      'CareStarter · 3 more to Role Model4 times', 'GritStarter · No longer a core value6 times',
    ]);
    const moments = await screen.findByRole('region', { name: 'Moments' });
    expect(within(moments).getByText('Helped a colleague')).toBeTruthy();
    expect(within(moments).getByText('Love · Care')).toBeTruthy();
    expect(within(moments).getByText(/Suggested by Siti/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/points?\b|%/i);
    expect(screen.queryByRole('note')).toBeNull(); // no view-only band on their own page
  });

  it('with no top value lists them all under “Recognised for”', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [OLD] };
    page('t-1');
    expect(await screen.findByRole('region', { name: 'Recognised for' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Known for' })).toBeNull();
  });

  it('says nothing is here yet — and why — before any recognition, or when the school has no core values', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [] };
    const first = page('t-1');
    expect(await screen.findByText('Nothing here yet.')).toBeTruthy();
    expect(screen.getByText('When you’re recognised for a core value, it shows here.')).toBeTruthy();
    first.unmount();
    api.strengths = { ...STRENGTHS, top: null, values: [], coreValuesSetUp: false };
    page('t-1');
    expect(await screen.findByText('Your school hasn’t added its core values.')).toBeTruthy();
  });

  it('to someone else looking says whose strengths these are — from points given, not an appraisal', async () => {
    signedInAs('t-boss');
    page('t-1');
    const band = await screen.findByRole('note');
    // Before the reply names them it says “their”; the strengths reply carries the name.
    await waitFor(() => expect(band.textContent).toContain('Viewing Amelia’s strengths. From points given. Not an appraisal.'));
  });

  it('says it couldn’t load their strengths, with a way to try again', async () => {
    api.fails = true;
    page('t-1');
    expect(await screen.findByRole('button', { name: /retry|try again/i })).toBeTruthy();
  });
});

describe('My strengths — the Home row', () => {
  it('reads “Known for Love · 12 times” and opens My strengths', async () => {
    wrap(<StrengthsRow teacherId="t-1" />);
    const link = await screen.findByRole('link', { name: 'My strengths: known for Love, 12 times' });
    expect(link.getAttribute('href')).toBe('/teachers/t-1/my-strengths');
    expect(link.textContent).toBe('Known for Love · 12 times');
  });

  it('says their strengths will show here with nothing yet, and on a failure is still the link — never an error on Home', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [] };
    const first = wrap(<StrengthsRow teacherId="t-1" />);
    expect(await screen.findByText('Your strengths will show here')).toBeTruthy();
    first.unmount();
    api.fails = true;
    wrap(<StrengthsRow teacherId="t-1" />);
    await waitFor(() => expect(screen.getByRole('link', { name: 'My strengths' }).textContent).toBe('My strengths'));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('My strengths — the staff record’s Strengths section (BR-PTS-195)', () => {
  it('lists each value with its level and count — removed ones say so — and the moments, view-only, with no bar or “more to”', async () => {
    wrap(<StaffStrengthsSection teacherId="t-1" />);
    expect(screen.getByRole('note').textContent).toContain('From points given. Not an appraisal.');
    const section = await screen.findByRole('region', { name: 'Strengths' });
    await waitFor(() => expect(within(section).getAllByRole('row')).toHaveLength(4));
    const rows = within(section).getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell').map(c => c.textContent));
    expect(rows).toEqual([
      ['Love', 'Role Model', '12 times'], ['Care', 'Starter', '4 times'], ['GritNo longer a core value', 'Starter', '6 times'],
    ]);
    expect(section.textContent).not.toMatch(/more to/);
    const moments = await screen.findByRole('region', { name: 'Moments' });
    expect(within(moments).getByText('Helped a colleague')).toBeTruthy();
    expect(within(moments).getByText('Love, Care')).toBeTruthy();
    expect(within(moments).getByText('Siti')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says they’re not recognised yet, or that no core values are set up, and shows no Moments with none', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [] }; api.moments = [];
    const first = wrap(<StaffStrengthsSection teacherId="t-1" />);
    expect(await screen.findByText('Not recognised for a core value yet.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Moments' })).toBeNull());
    first.unmount();
    api.strengths = { ...STRENGTHS, top: null, values: [], coreValuesSetUp: false };
    wrap(<StaffStrengthsSection teacherId="t-1" />);
    expect(await screen.findByText('No core values set up yet.')).toBeTruthy();
  });
});
