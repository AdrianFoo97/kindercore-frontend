import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { PointsEarningRule, ReceivedOfRule, StaffPointsRow, StaffPointsViewer } from '../../api/points.js';

// HR's Grant points pop-up and a rule's monthly limit per person received (pages/hr/points/GrantPointsModal.tsx; ADR 0071;
// points-rewards.md BR-PTS-286, 289, 294; AC-PTS-328, 331): one read of the chosen rule's counts — not one per person; a
// person at the limit is listed off, and one picked before the rule was chosen keeps Grant off, saying why; one person
// picked under a limit hears where they stand, grey; and a grant refused at the limit meanwhile doesn't stop the others —
// "Granted to … Not granted: …", or an info toast when nobody else was to be granted. The pop-up runs for real; only the
// server's answers are faked, and the clock is set to 15 December 2026 in Malaysia.

const server = vi.hoisted(() => ({
  rules: [] as unknown[],
  /** The chosen rule's counts this month, by rule id. */
  received: {} as Record<string, ReceivedOfRule>,
  receivedAsked: [] as string[],
  fails: {} as Record<string, unknown>,
  granted: [] as string[],
}));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchEarningRules: async () => server.rules,
  fetchStaffPoints: async () => ({ staff: [], leftCount: 0, viewer: VIEWER }),
  fetchReceivedOfRule: async (ruleId: string) => {
    server.receivedAsked.push(ruleId);
    return server.received[ruleId] ?? { limit: null, counts: [] };
  },
  grantPoints: async (teacherId: string) => {
    if (server.fails[teacherId]) throw server.fails[teacherId];
    server.granted.push(teacherId);
    return {};
  },
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: GrantPointsModal } = await import('../../pages/hr/points/GrantPointsModal.js');
const { ToastProvider } = await import('../../components/common/Toast.js');

const VIEWER: StaffPointsViewer = { canGrant: true, scope: 'all', onStaff: false };
const row = (teacherId: string, name: string): StaffPointsRow => ({
  teacherId, name, positionName: 'Teacher', balance: 0, earnedThisMonth: 0, lastGrant: null, lastWorkingDay: null, hasLeft: false, changeRefusal: null,
});
const STAFF = [row('t-a', 'Aisyah Rahman'), row('t-b', 'Bea Lim'), row('t-c', 'Chen Wei')];
const rule = (id: string, label: string, amount: number): PointsEarningRule =>
  ({ id, icon: 'star', label, description: null, amount, coreValues: [], active: true, createdAt: '', updatedAt: '' });
const HELPED = rule('rule-help', 'Helped a colleague', 20);
const ON_TIME = rule('rule-time', 'On time', 5);
/** "Helped a colleague" may be given 3 times a month: Aisyah has had it twice, Bea three times; Chen not yet. */
const HELPED_COUNTS: ReceivedOfRule = { limit: 3, counts: [{ teacherId: 't-a', count: 2 }, { teacherId: 't-b', count: 3 }] };
const limitHit = (month = '2026-12') => new ApiError('Bea has received “Helped a colleague” 3 times in December, the most this rule allows.', 409, 'RECEIVE_LIMIT', { code: 'RECEIVE_LIMIT', month });

let client: QueryClient;
let onClose: ReturnType<typeof vi.fn>;
async function open(initial: string[]) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  onClose = vi.fn();
  render(
    <QueryClientProvider client={client}><ToastProvider>
      <GrantPointsModal staff={STAFF} viewer={VIEWER} initial={initial} onClose={onClose} />
    </ToastProvider></QueryClientProvider>,
  );
  await screen.findByRole('option', { name: 'On time (5)' });
}
const pick = (id: string) => fireEvent.change(screen.getByLabelText('For'), { target: { value: id } });
const grantButton = () => screen.getByRole('button', { name: /^Grant/ }) as HTMLButtonElement;
const picked = () => (screen.getByLabelText('Staff') as HTMLInputElement).value;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-15T04:00:00Z'));
  server.rules = [HELPED, ON_TIME];
  server.received = { 'rule-help': HELPED_COUNTS };
  server.receivedAsked = [];
  server.fails = {};
  server.granted = [];
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('Grant points — a rule’s limit per person (ADR 0071; BR-PTS-289, 294)', () => {
  it('reads the chosen rule’s counts once for everyone picked — not once a person — and nothing for “Other reason”', async () => {
    await open(['t-a', 't-b', 't-c']);
    expect(server.receivedAsked).toEqual([]);
    pick('rule-help');
    await waitFor(() => expect(server.receivedAsked).toEqual(['rule-help']));
    pick('other');
    pick('rule-time');
    await waitFor(() => expect(server.receivedAsked).toEqual(['rule-help', 'rule-time']));
    expect(server.receivedAsked).not.toContain('other');
  });

  it('with one person picked, says in grey where they stand — “Aisyah has received this 2 of 3 times in December.” — and nothing with two picked or under a rule with no limit', async () => {
    await open(['t-a']);
    pick('rule-help');
    const line = await screen.findByText('Aisyah has received this 2 of 3 times in December.');
    expect(line.closest('[role="alert"]')).toBeNull();
    expect(grantButton()).toBeEnabled();
    expect(screen.getByRole('status').textContent).toBe('Aisyah gets 20 happiness points and is told now.');
    pick('rule-time');
    await waitFor(() => expect(server.receivedAsked).toContain('rule-time'));
    expect(screen.queryByText(/has received this/)).toBeNull();
    cleanup();
    server.receivedAsked = [];
    await open(['t-a', 't-c']);
    pick('rule-help');
    await waitFor(() => expect(server.receivedAsked).toContain('rule-help'));
    expect(screen.queryByText(/has received this/)).toBeNull();
  });

  it('lists someone at the limit off, saying “Limit reached in December” — and one picked before the rule was chosen keeps Grant off until they’re removed', async () => {
    await open(['t-b']);
    pick('rule-help');
    const why = 'Bea has received “Helped a colleague” 3 times in December, the most this rule allows. Remove Bea to grant.';
    expect(await screen.findByText(why)).toBeInTheDocument();
    expect(grantButton()).toBeDisabled();
    expect(screen.queryByRole('status')).toBeNull();
    // Grey: a limit, not a mistake.
    expect(screen.queryByRole('alert')).toBeNull();
    const box = screen.getByLabelText('Staff');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: 'bea' } });
    const bea = await screen.findByRole('option', { name: /Bea Lim/ });
    expect(bea).toHaveAttribute('aria-disabled', 'true');
    expect(bea.textContent).toContain('Teacher · Limit reached in December');
    expect(server.granted).toEqual([]);
  });

  it('names several picked at the limit together — “… have reached this rule’s limit for December. Remove them to grant.”', async () => {
    server.received['rule-help'] = { limit: 2, counts: [{ teacherId: 't-a', count: 2 }, { teacherId: 't-b', count: 3 }] };
    await open(['t-a', 't-b', 't-c']);
    pick('rule-help');
    expect(await screen.findByText('Aisyah and Bea have reached this rule’s limit for December. Remove them to grant.')).toBeInTheDocument();
    expect(grantButton()).toBeDisabled();
  });

  it('carries on past someone refused at the limit meanwhile: grants the others and says “Granted to Aisyah and Chen. Not granted: Bea has reached this rule’s limit for December.”', async () => {
    server.received['rule-help'] = { limit: 3, counts: [] };
    server.fails['t-b'] = limitHit();
    await open(['t-a', 't-b', 't-c']);
    pick('rule-help');
    await waitFor(() => expect(server.receivedAsked).toEqual(['rule-help']));
    fireEvent.click(grantButton());
    expect(await screen.findByText('Granted to Aisyah and Chen. Not granted: Bea has reached this rule’s limit for December.')).toBeInTheDocument();
    expect(server.granted).toEqual(['t-a', 't-c']);
    // Bea stays picked; the pop-up stays open, and her count is read again.
    expect(picked()).toBe('Bea Lim');
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(server.receivedAsked.length).toBeGreaterThan(1));
  });

  it('with nobody else to grant, says it in a toast — “Couldn’t grant: Bea has reached this rule’s limit for January.”, the month the server named — and keeps Bea picked', async () => {
    server.received['rule-help'] = { limit: 3, counts: [] };
    server.fails['t-b'] = limitHit('2027-01');
    await open(['t-b']);
    pick('rule-help');
    await waitFor(() => expect(server.receivedAsked).toEqual(['rule-help']));
    fireEvent.click(grantButton());
    expect(await screen.findByText('Couldn’t grant: Bea has reached this rule’s limit for January.')).toBeInTheDocument();
    expect(screen.queryByText(/^Not granted:/)).toBeNull();
    expect(server.granted).toEqual([]);
    expect(picked()).toBe('Bea Lim');
    expect(onClose).not.toHaveBeenCalled();
  });
});

