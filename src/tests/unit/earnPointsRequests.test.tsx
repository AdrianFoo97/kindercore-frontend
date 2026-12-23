import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Rewards → How to earn points → the card above the rules: "Nominate" and "My nominations" (ADR 0045 piece 5, ADR 0055;
// UI-CONVENTIONS §5 "Nominate"; app rule "never hide a control: off, with the reason").
// Each row is a link, or — off — still there, greyed, reachable by keyboard and with why under it. Only the points requests
// are faked; the page renders for real.

const api = vi.hoisted(() => ({
  rules: [] as unknown[] | null,
  rulesHang: false,
  mine: [] as unknown[],
  mineCalls: 0,
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchEarningRules: async () => {
    if (api.rulesHang) return new Promise(() => {});
    if (!api.rules) throw new Error('offline');
    return api.rules;
  },
  fetchMyPointsRequests: async () => { api.mineCalls += 1; return api.mine; },
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
}));
const { default: TeacherEarnPointsPage } = await import('../../pages/TeacherEarnPointsPage.js');

const rule = (id: string, over: object = {}) =>
  ({ id, icon: 'star', label: `Rule ${id}`, description: null, amount: 10, coreValues: [], active: true, staffCanRequest: false, createdAt: '', updatedAt: '', ...over });
const waiting = (id: string, status = 'WAITING') => ({ id, status });

function open(path = '/teachers/t-1/rewards/earn') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/teachers/:id/rewards/earn" element={<TeacherEarnPointsPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const card = () => screen.getAllByRole('list')[0];
/** A row of the card, by its words: a real link when on, an off "link" when not. */
const row = (name: RegExp) => within(card()).getByRole('link', { name });
const ASK = /^Nominate/;
const MINE = /^My nominations/;
const signIn = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));

beforeEach(() => {
  api.rules = [rule('a', { staffCanRequest: true }), rule('b')];
  api.rulesHang = false;
  api.mine = [];
  api.mineCalls = 0;
  signIn('t-1');
});

describe('How to earn points — nominating for points', () => {
  it('links to the Nominate form and to My nominations when a rule that is on allows nominations', async () => {
    open();
    await waitFor(() => expect(row(ASK)).toHaveAttribute('href', '/teachers/t-1/rewards/requests/new'));
    expect(row(MINE)).toHaveAttribute('href', '/teachers/t-1/rewards/requests');
    expect(row(ASK)).not.toHaveAttribute('aria-disabled');
  });

  it('turns Nominate on for a rule that allows only nominating yourself (ADR 0055)', async () => {
    api.rules = [rule('a', { staffCanRequestSelf: true }), rule('b')];
    open();
    await waitFor(() => expect(row(ASK)).toHaveAttribute('href', '/teachers/t-1/rewards/requests/new'));
    expect(row(ASK)).not.toHaveAttribute('aria-disabled');
  });

  it('says how many of the person’s nominations wait, counting no other kind, and nothing when none waits', async () => {
    api.mine = [waiting('1'), waiting('2'), waiting('3', 'APPROVED'), waiting('4', 'DECLINED'), waiting('5', 'WITHDRAWN')];
    const page = open();
    await waitFor(() => expect(row(MINE).textContent).toBe('My nominations2 waiting'));
    page.unmount();
    api.mine = [waiting('3', 'APPROVED')];
    open();
    await waitFor(() => expect(row(MINE)).toHaveAttribute('href'));
    await waitFor(() => expect(api.mineCalls).toBe(2));
    expect(row(MINE).textContent).toBe('My nominations');
  });

  it('keeps the Nominate row, off with why, when no rule allows it — a rule that allows it but is off doesn’t count — and My nominations stays on', async () => {
    api.rules = [rule('a'), rule('b', { staffCanRequest: true, active: false }), rule('c', { staffCanRequestSelf: true, active: false })];
    open();
    await waitFor(() => expect(row(ASK)).toHaveAccessibleDescription('No earning rule allows nominations yet.'));
    expect(row(ASK)).toHaveAttribute('aria-disabled', 'true');
    expect(row(ASK)).not.toHaveAttribute('href');
    expect(row(ASK)).toHaveAttribute('tabindex', '0');
    expect(row(MINE)).toHaveAttribute('href', '/teachers/t-1/rewards/requests');
  });

  it('turns the Nominate row off with why when the rules can’t be loaded', async () => {
    api.rules = null;
    open();
    await waitFor(() => expect(row(ASK)).toHaveAccessibleDescription('Couldn’t load the earning rules.'));
    expect(row(ASK)).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the Nominate row off while the rules load, saying nothing at first and “Loading…” after a moment', async () => {
    api.rulesHang = true;
    open();
    expect(row(ASK)).toHaveAttribute('aria-disabled', 'true');
    expect(row(ASK)).not.toHaveAttribute('aria-describedby');
    expect(row(ASK).textContent).toBe('Nominate');
    await waitFor(() => expect(row(ASK)).toHaveAccessibleDescription('Loading…'));
  });

  it('turns both rows off for anyone but the owner, saying only she can use them — the preview too — and asks for nobody’s nominations', async () => {
    signIn('t-hr');
    const page = open();
    await waitFor(() => expect(row(ASK)).toHaveAccessibleDescription('Only Amelia can use this.'));
    expect(row(MINE)).toHaveAccessibleDescription('Only Amelia can use this.');
    expect(row(MINE)).toHaveAttribute('aria-disabled', 'true');
    page.unmount();
    signIn('t-1');
    open('/teachers/t-1/rewards/earn?preview=1');
    await waitFor(() => expect(row(MINE)).toHaveAccessibleDescription('Only Amelia can use this.'));
    expect(row(ASK)).toHaveAttribute('aria-disabled', 'true');
    expect(api.mineCalls).toBe(0);
  });
});
