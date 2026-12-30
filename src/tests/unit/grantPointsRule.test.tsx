import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { CoreValue } from '../../types/index.js';
import type { PointsEarningRule, StaffPointsRow } from '../../api/points.js';

// HR's Grant points pop-up for an earning rule (pages/hr/points/GrantPointsModal.tsx; ADR 0044; points-rewards.md BR-PTS-161;
// AC-PTS-178, 180, 210 — the screen's half): it names the rule's core values; a picked rule stays as picked until the server
// says it changed or is gone; everything is off while it's sent; and after a refusal it says what changed, shows the rule as
// it is now and puts the focus where the person goes on. Who is granted when one of several fails: grantPointsModal.test.tsx.
// Only the server's answers are faked.

const server = vi.hoisted(() => ({
  rules: [] as unknown[],
  rulesAsked: 0,
  /** What the grant to each person answers: nothing (ok), or the error it throws. */
  fails: {} as Record<string, unknown>,
  /** While set, every grant waits for it. */
  hold: null as Promise<void> | null,
  granted: [] as { teacherId: string; amount: unknown; label: unknown; ruleId: unknown }[],
}));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchEarningRules: async () => { server.rulesAsked += 1; return structuredClone(server.rules); },
  fetchStaffPoints: async () => ({ staff: [], leftCount: 0, viewer: VIEWER }),
  grantPoints: async (teacherId: string, { amount, label, ruleId }: Record<string, unknown>) => {
    if (server.hold) await server.hold;
    if (server.fails[teacherId]) throw server.fails[teacherId];
    server.granted.push({ teacherId, amount, label, ruleId });
    return {};
  },
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: GrantPointsModal } = await import('../../pages/hr/points/GrantPointsModal.js');
const { ToastProvider } = await import('../../components/common/Toast.js');

const VIEWER = { canGrant: true, scope: 'all' as const, onStaff: false };
const person = (teacherId: string, name: string): StaffPointsRow =>
  ({ teacherId, name, positionName: 'Teacher', balance: 0, earnedThisMonth: 0, lastGrant: null, lastWorkingDay: null, hasLeft: false, changeRefusal: null });
const STAFF = [person('t-a', 'Aisyah Rahman'), person('t-b', 'Bea Lim'), person('t-c', 'Chen Wei')];
const KINDNESS: CoreValue = { id: 'cv-1', name: 'Kindness' };
const RESPECT: CoreValue = { id: 'cv-2', name: 'Respect' };
const rule = (id: string, label: string, over: Partial<PointsEarningRule> = {}): PointsEarningRule =>
  ({ id, icon: 'star', label, description: null, amount: 20, coreValues: [], active: true, createdAt: '', updatedAt: '', ...over });
const HELPED = rule('rule-help', 'Helped a colleague', { coreValues: [KINDNESS, RESPECT] });
const ON_TIME = rule('rule-time', 'On time', { amount: 5 });
/** The server's refusals about the rule itself. */
const changedTo = (now: Pick<PointsEarningRule, 'label' | 'amount' | 'coreValues'>) =>
  new ApiError('The points changed.', 409, 'RULE_CHANGED', { code: 'RULE_CHANGED', rule: now });
const gone = () => new ApiError('This earning rule was deleted.', 409, 'RULE_GONE', { code: 'RULE_GONE' });

let client: QueryClient;
let onClose: ReturnType<typeof vi.fn>;
async function open(initial = ['t-a']) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  onClose = vi.fn();
  render(
    <QueryClientProvider client={client}><ToastProvider>
      <GrantPointsModal staff={STAFF} viewer={VIEWER} initial={initial} onClose={onClose} />
    </ToastProvider></QueryClientProvider>,
  );
  await screen.findByRole('option', { name: 'On time (5)' });
}
const forBox = () => screen.getByLabelText('For') as HTMLSelectElement;
const pick = (id: string) => fireEvent.change(forBox(), { target: { value: id } });
const pointsBox = () => screen.getByLabelText('Happiness points') as HTMLInputElement;
const noteBox = () => screen.getByLabelText('Note') as HTMLTextAreaElement;
const picked = () => (screen.getByLabelText('Staff') as HTMLInputElement).value;
const grantButton = () => screen.getByRole('button', { name: /^Grant/ }) as HTMLButtonElement;
const says = async () => (await screen.findByRole('alert')).textContent;
/** The core values named under For, or none. */
const values = () => screen.queryByText(/^Core values:/)?.textContent ?? null;
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
/** The list is fetched again, as when someone comes back to the page. */
const refreshRules = async (...rules: PointsEarningRule[]) => {
  server.rules = rules;
  await act(async () => { await client.invalidateQueries({ queryKey: ['points-rules'] }); });
  await settle();
};
/** Presses Grant and stops while it's being sent; the function given back lets the answer come. */
async function sending() {
  let letGo: () => void = () => {};
  server.hold = new Promise(done => { letGo = done; });
  fireEvent.click(grantButton());
  await settle();
  return async () => { server.hold = null; letGo(); await settle(); };
}

beforeEach(() => {
  server.rules = [HELPED, ON_TIME]; server.rulesAsked = 0; server.fails = {}; server.hold = null; server.granted = [];
});

describe('Grant points for an earning rule — its core values', () => {
  it('names the picked rule’s core values under For, and nothing for a rule with none or another reason (AC-PTS-178, 180)', async () => {
    await open();
    expect(values()).toBeNull();
    pick('rule-help');
    expect(values()).toBe('Core values: Kindness\u00A0· Respect');
    pick('rule-time');
    expect(values()).toBeNull();
    pick('rule-help');
    pick('other');
    expect(values()).toBeNull();
  });
});

describe('Grant points — a picked rule stays as picked when the list changes behind the pop-up', () => {
  it('keeps its points, name and values when HR changes them, and sends what it shows, so new points never go through unnoticed', async () => {
    await open();
    pick('rule-help');
    await refreshRules(rule('rule-help', 'Went out of their way', { amount: 300 }), ON_TIME);
    expect([forBox().selectedOptions[0].textContent, pointsBox().value, values()]).toEqual(['Helped a colleague (20)', '20', 'Core values: Kindness\u00A0· Respect']);
    fireEvent.click(grantButton());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(server.granted).toEqual([{ teacherId: 't-a', amount: 20, label: 'Helped a colleague', ruleId: 'rule-help' }]);
  });

  it('stays in the list and can still be granted when it’s switched off or no longer listed', async () => {
    for (const rules of [[{ ...HELPED, active: false }, ON_TIME], [ON_TIME], []]) {
      server.rules = [HELPED, ON_TIME]; server.granted = [];
      await open();
      pick('rule-help');
      await refreshRules(...rules);
      expect([forBox().value, pointsBox().value]).toEqual(['rule-help', '20']);
      expect(screen.queryByText(/No earning rules yet/)).toBeNull();
      fireEvent.click(grantButton());
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(server.granted.map(g => g.ruleId)).toEqual(['rule-help']);
      cleanup();
    }
  });
});

describe('Grant points — while it’s being sent', () => {
  it('turns off every field and the button, so the answer is about what was chosen, and turns them back on after a refusal', async () => {
    server.fails['t-a'] = new ApiError('Aisyah Rahman has left.', 409);
    await open();
    pick('rule-help');
    const fields = () => [screen.getByLabelText('Staff'), forBox(), pointsBox(), noteBox()];
    for (const f of fields()) expect(f).toBeEnabled();
    const letGo = await sending();
    for (const f of fields()) expect(f).toBeDisabled();
    expect([grantButton().textContent, grantButton().disabled]).toEqual(['Granting…', true]);
    await letGo();
    for (const f of fields()) expect(f).toBeEnabled();
    expect(await says()).toBe('Couldn’t grant to Aisyah: Aisyah Rahman has left.');
  });

  it('puts the focus back where it was after a refusal, but not when the person has moved on to Cancel', async () => {
    server.fails['t-a'] = new ApiError('Aisyah Rahman has left.', 409);
    await open();
    pick('rule-help');
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    // A browser takes the focus off a field that's turned off; the test browser doesn't, so it's done by hand.
    for (const [meanwhile, after] of [[() => noteBox().blur(), noteBox()], [() => cancel.focus(), cancel]] as const) {
      act(() => noteBox().focus());
      const letGo = await sending();
      act(() => meanwhile());
      await letGo();
      expect(document.activeElement).toBe(after);
    }
  });
});

describe('Grant points — the rule’s points changed meanwhile (AC-PTS-210)', () => {
  const NOW = { label: 'Went out of their way', amount: 30, coreValues: [RESPECT] };

  it('says “The points changed from 20 to 30. Check before you grant.”, shows the rule as it is now, and grants nobody until they press again', async () => {
    server.fails['t-a'] = changedTo(NOW);
    await open(['t-a', 't-b']);
    pick('rule-help');
    const asked = server.rulesAsked;
    server.rules = [rule('rule-help', NOW.label, NOW), ON_TIME];
    fireEvent.click(grantButton());
    expect(await says()).toBe('The happiness points changed from 20 to 30. Check before you grant.');
    expect([forBox().selectedOptions[0].textContent, pointsBox().value, values()]).toEqual(['Went out of their way (30)', '30', 'Core values: Respect']);
    expect([server.granted, picked()]).toEqual([[], 'Aisyah Rahman and Bea Lim']);
    await waitFor(() => expect(server.rulesAsked).toBeGreaterThan(asked));
    server.fails = {};
    fireEvent.click(grantButton());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(server.granted).toEqual(['t-a', 't-b'].map(teacherId => ({ teacherId, amount: 30, label: NOW.label, ruleId: 'rule-help' })));
  });

  it('says who was granted first when it changed half-way, and leaves only the rest to grant', async () => {
    server.fails['t-b'] = changedTo({ ...NOW, amount: 1500 });
    await open(['t-a', 't-b', 't-c']);
    pick('rule-help');
    fireEvent.click(grantButton());
    expect(await says()).toBe('Granted to Aisyah. Then the happiness points changed from 20 to 1,500. Check before you grant to the rest.');
    expect([server.granted.map(g => [g.teacherId, g.amount]), picked(), pointsBox().value]).toEqual([[['t-a', 20]], 'Bea Lim and Chen Wei', '1500']);
  });
});

describe('Grant points — the rule was deleted meanwhile (AC-PTS-210)', () => {
  it('says “Helped a colleague” was deleted, empties For and Points, takes the rule off the list and puts the focus on For, even from Cancel', async () => {
    server.fails['t-a'] = gone();
    await open();
    pick('rule-help');
    server.rules = [ON_TIME];
    // The pop-up opened with For focused; they typed a note, pressed Grant, then went to Cancel.
    act(() => noteBox().focus());
    const letGo = await sending();
    act(() => screen.getByRole('button', { name: 'Cancel' }).focus());
    await letGo();
    expect(await says()).toBe('“Helped a colleague” was deleted. Choose another reason.');
    expect([forBox().value, pointsBox().value, values()]).toEqual(['', '', null]);
    expect([...forBox().options].map(o => o.textContent)).toEqual(['Choose a reason', 'On time (5)', 'Other reason']);
    expect(document.activeElement).toBe(forBox());
    expect([server.granted, grantButton().disabled]).toEqual([[], true]);
    // Choosing another reason goes on from there.
    pick('rule-time');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(grantButton()).toBeEnabled();
  });

  it('says who was granted first when it was deleted half-way, and leaves only the rest to grant', async () => {
    server.fails['t-c'] = gone();
    await open(['t-a', 't-b', 't-c']);
    pick('rule-help');
    fireEvent.click(grantButton());
    expect(await says()).toBe('Granted to Aisyah and Bea. Then “Helped a colleague” was deleted. Choose another reason for the rest.');
    expect([server.granted.map(g => g.teacherId), picked()]).toEqual([['t-a', 't-b'], 'Chen Wei']);
  });
});
