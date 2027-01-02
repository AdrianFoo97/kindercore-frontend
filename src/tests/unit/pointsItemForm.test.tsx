import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// Settings → Earning rules / Rewards → add or edit one, as redesigned (UI-CONVENTIONS §5 "The earning rule and reward form,
// redesigned"): no advice lines under the fields — no child-safety hint (BR-PTS-41, AC-PTS-35, 241, 312); the points box
// keeps exactly what was typed (never clamped), says what's wrong under it — tied to the box for screen readers — and keeps
// Save off until it's within the server's limits (points-rewards.md; app rule "never silently change what the user typed");
// the icon picker; a reward's RM value; a rule's core values (BR-PTS-152 to 155, 162); who may nominate under a rule and
// how often, each limit shown only while its switch is on (BR-PTS-223, 244; AC-PTS-255, 277); what's sent — on an edit only
// what was changed. Getting in and out of the form is pointsItemPage.test.tsx. The points and settings requests are faked
// (no server here); the page renders for real.

const api = vi.hoisted(() => ({
  rules: [] as unknown[],
  rewards: [] as unknown[],
  createRule: vi.fn(async (_d: unknown) => ({ id: 'new' })),
  createReward: vi.fn(async (_d: unknown) => ({ id: 'new' })),
  updateRule: vi.fn(async (_id: string, _d: unknown) => ({ id: 'x' })),
  updateReward: vi.fn(async (_id: string, _d: unknown) => ({ id: 'x' })),
  fetchSettings: vi.fn(),
  isAdmin: true,
  toast: vi.fn((_message: string, _type?: string) => {}),
  /** How many redeemed ones turning HR's OK off would free, as the server counts it at Save (ADR 0073 §2). */
  freed: vi.fn(async (_id: string) => ({ count: 0 })),
}));
vi.mock('../../api/rewardReceipts.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/rewardReceipts.js')>()),
  fetchFreedByUseApprovalOff: api.freed,
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchAllEarningRules: async () => api.rules,
  fetchAllRewards: async () => api.rewards,
  createRule: api.createRule,
  createReward: api.createReward,
  updateRule: api.updateRule,
  updateReward: api.updateReward,
}));
vi.mock('../../api/settings.js', async importOriginal => ({ ...(await importOriginal<typeof import('../../api/settings.js')>()), fetchSettings: api.fetchSettings }));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => ({ isAdmin: api.isAdmin, modules: ['HR'], views: ['HR_SEE_ALL_STAFF'] }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: PointsItemPage } = await import('../../pages/settings/points/PointsItemPage.js');

const INTEGRITY = { id: 'cv-9', name: 'Integrity' };
const KINDNESS = { id: 'cv-2', name: 'Kindness' };
const LOVE = { id: 'cv-3', name: 'Love' };
let client: QueryClient;
function open(path: string) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/settings/earning-rules/new" element={<PointsItemPage kind="rule" />} />
          <Route path="/settings/earning-rules/:id/edit" element={<PointsItemPage kind="rule" />} />
          <Route path="/settings/rewards/new" element={<PointsItemPage kind="reward" />} />
          <Route path="/settings/rewards/:id/edit" element={<PointsItemPage kind="reward" />} />
          <Route path="*" element={<p>Left the form</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const rule = (id: string, amount = 50) => ({
  id, icon: 'star', label: 'A saved rule', description: null, amount, coreValues: [] as { id: string; name: string }[], active: true,
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
});
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const saveButton = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
/** What a screen reader reads after a box's name, through aria-describedby: its hint, then what's wrong with it. */
const describedBy = (box: HTMLElement) => (box.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
  .map(id => document.getElementById(id) as HTMLElement);
const described = (box: HTMLElement) => describedBy(box).map(el => el.textContent?.trim());

const points = () => screen.getByRole('textbox', { name: /^(Happiness points granted|Cost \(happiness points\))$/ }) as HTMLInputElement;
/** Lets everything already on its way arrive and be drawn. */
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.isAdmin = true;
  api.fetchSettings.mockReset();
  api.fetchSettings.mockImplementation(async () => ({ company_core_values: [INTEGRITY, KINDNESS, LOVE] }));
  api.rules = []; api.rewards = [];
  api.createRule.mockClear(); api.createReward.mockClear(); api.updateRule.mockClear();
  api.createReward.mockImplementation(async () => ({ id: 'new' }));
  api.updateReward.mockClear(); api.toast.mockClear();
  api.updateReward.mockImplementation(async () => ({ id: 'x' }));
  api.freed.mockReset(); api.freed.mockImplementation(async () => ({ count: 0 }));
});

describe('Settings — an earning rule’s or a reward’s form', () => {
  it('shows no child-safety hint under the activity on a rule’s form — adding and editing — nor anything about it on a reward’s (AC-PTS-35, 241)', async () => {
    api.rules = [rule('r-1')];
    for (const path of ['/settings/earning-rules/new', '/settings/earning-rules/r-1/edit']) {
      const page = open(path);
      const activity = await screen.findByRole('textbox', { name: 'Activity' });
      type(activity, 'No incidents this term');
      type(points(), '20');
      // Only a problem line may stand under the activity, and there is none.
      expect(described(activity), path).toEqual([]);
      expect(document.body.textContent, path).not.toMatch(/incidents, complaints|stops people reporting/);
      expect(saveButton(path.endsWith('new') ? 'Add rule' : 'Save').disabled, path).toBe(false);
      page.unmount();
    }
    open('/settings/rewards/new');
    expect(document.body.textContent).not.toContain('incidents');
    expect(document.body.textContent).not.toMatch(/per point/i); // no RM per point anywhere (AC-PTS-241)
  }, 15_000); // the form opens three times

  it('keeps the button off without a name — nothing, or only spaces — saying why in grey, not as an error', () => {
    for (const [path, label, why, button] of [
      ['/settings/earning-rules/new', 'Activity', 'Enter the activity.', 'Add rule'], ['/settings/rewards/new', 'Reward name', 'Enter the reward’s name.', 'Add reward'],
    ]) {
      const page = open(path);
      const name = screen.getByRole('textbox', { name: label });
      type(points(), '50');
      if (label === 'Reward name') type(screen.getByRole('textbox', { name: 'RM value' }), '15');
      for (const text of ['', '   ']) {
        if (text) type(name, text);
        expect(described(name).pop(), path).toBe(why);
        expect((screen.getByText(why) as HTMLElement).style.color).toBe('rgb(100, 116, 139)');
        expect(screen.queryByRole('alert')).toBeNull();
        expect(saveButton(button).disabled, path).toBe(true);
      }
      type(name, 'Something');
      expect(screen.queryByText(why)).toBeNull();
      expect(saveButton(button).disabled, path).toBe(false);
      page.unmount();
    }
  });

  it('sends a new rule exactly as filled in: icon, name without spaces around it, description, points, switched off, the request limit it starts with and evidence Optional', async () => {
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), '  Bring a friend ');
    type(points(), ' 50 ');
    type(screen.getByRole('textbox', { name: 'Description' }), 'When they join');
    // The icon leads the name's box and opens the picker on the chosen one; a pick shows at once and closes it.
    const iconButton = screen.getByRole('button', { name: 'Icon: Road' });
    fireEvent.click(iconButton);
    const picker = screen.getByRole('listbox', { name: 'Icon for this rule' });
    const tiles = within(picker).getAllByRole('option');
    expect(tiles.map(t => t.getAttribute('aria-label'))).toEqual(['Road', 'Calendar', 'Star', 'Graduation cap', 'New person', 'Trophy', 'Medal', 'Handshake', 'Open book']);
    expect(tiles.map(t => t.getAttribute('aria-selected'))).toEqual(['true', ...Array(8).fill('false')]);
    fireEvent.click(within(picker).getByRole('option', { name: 'Star' })); // named in words, not by what's stored
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Icon: Star' })).toBe(document.activeElement);
    // Active has no line under it on a rule, on or off; switched off, the nominations say why no one can nominate.
    const active = screen.getByRole('switch', { name: 'Active' });
    expect(described(active)).toEqual([]);
    fireEvent.click(active);
    expect(described(active)).toEqual([]);
    expect(screen.getByText('No one can nominate for this rule while it’s inactive.')).toBeInTheDocument();
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls).toEqual([[
      {
        icon: 'excellence', label: 'Bring a friend', description: 'When they join', amount: 50, coreValueIds: [], active: false,
        receiveLimit: null, staffCanRequest: false, requestLimit: 1, staffCanRequestSelf: false, selfRequestLimit: 1, evidenceRequired: false,
      },
    ]]));
  });

  it('closes the icon picker with no change on Escape or a press outside it, and puts the focus back on the icon after Escape', () => {
    open('/settings/rewards/new');
    const iconButton = () => screen.getByRole('button', { name: /^Icon: / });
    expect(iconButton()).toHaveAccessibleName('Icon: Coffee cup');
    fireEvent.click(iconButton());
    expect(iconButton()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(within(screen.getByRole('listbox', { name: 'Icon for this reward' })).getByRole('option', { name: 'Gift' }), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(iconButton()).toBe(document.activeElement);
    fireEvent.click(iconButton());
    fireEvent.pointerDown(screen.getByRole('textbox', { name: 'Reward name' }));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(iconButton()).toHaveAccessibleName('Icon: Coffee cup');
  });

  it('sends only what was changed on a reward: cost, stock, an emptied description and switched off — not its name, icon or RM value', async () => {
    api.rewards = [{ id: 'w-1', icon: 'gift', label: 'Coffee voucher', sub: 'Any drink', cost: 80, rmValue: '15.00', stock: 'in', category: 'other', active: true, waiting: 2 }];
    open('/settings/rewards/w-1/edit');
    type(await screen.findByRole('textbox', { name: 'Cost (happiness points)' }), '120');
    type(screen.getByRole('combobox', { name: 'Stock' }), 'out');
    type(screen.getByRole('textbox', { name: 'Description' }), ' ');
    const active = screen.getByRole('switch', { name: 'Active' });
    expect(described(active)).toEqual([]);
    fireEvent.click(active);
    // A fact, not advice: what's still owed while it's off (BR-PTS-211; AC-PTS-312).
    expect(described(active)).toEqual(['2 already redeemed still need delivering.']);
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward.mock.calls).toEqual([
      ['w-1', { sub: null, cost: 120, stock: 'out', active: false }],
    ]));
  });

  it('keeps the form and what was typed when saving a rule fails, says so, and it can be tried again', async () => {
    api.createRule.mockImplementationOnce(async () => { throw new ApiError('Something went wrong', 500); });
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Bring a friend');
    type(points(), '50');
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.toast.mock.calls).toEqual([['Couldn’t save the rule.', 'error']]));
    expect((screen.getByRole('textbox', { name: 'Activity' }) as HTMLInputElement).value).toBe('Bring a friend');
    fireEvent.click(saveButton('Add rule'));
    expect(await screen.findByText('Left the form')).toBeTruthy();
  });

  it('keeps what was typed in a rule’s points, shows why it can’t be saved, and keeps Save off', async () => {
    open('/settings/earning-rules/new');
    type(screen.getByPlaceholderText('Complete a mission'), 'Complete a mission');
    const points = screen.getByRole('textbox', { name: 'Happiness points granted' });
    type(points, '50');
    expect(saveButton('Add rule').disabled).toBe(false);

    for (const [text, reason] of [
      ['10001', 'Use 1 to 10,000 points.'], ['0', 'Use 1 to 10,000 points.'], ['1.5', 'Use a whole number.'],
      ['abc', 'Use a whole number.'],
    ] as const) {
      type(points, text);
      expect((points as HTMLInputElement).value, text).toBe(text);
      expect(screen.getByRole('alert').textContent, text).toBe(reason);
      expect(described(points), text).toEqual([reason]);
      expect(points.getAttribute('aria-invalid'), text).toBe('true');
      expect(saveButton('Add rule').disabled, text).toBe(true);
    }
    fireEvent.click(saveButton('Add rule'));
    expect(api.createRule).not.toHaveBeenCalled();
  });

  it('takes a rule worth exactly 10,000 points: the reason goes and Save sends that number', async () => {
    open('/settings/earning-rules/new');
    type(screen.getByPlaceholderText('Complete a mission'), 'Run the open day');
    const points = screen.getByRole('textbox', { name: 'Happiness points granted' });
    type(points, '10001');
    type(points, '10000');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(points.getAttribute('aria-describedby')).toBeNull();
    expect(points.getAttribute('aria-invalid')).toBe('false');
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule).toHaveBeenCalledTimes(1));
    expect(api.createRule.mock.calls[0][0]).toMatchObject({ label: 'Run the open day', amount: 10_000 });
  });

  it('refuses a reward costing more than 100,000 points, keeping the number as typed', async () => {
    open('/settings/rewards/new');
    type(screen.getByPlaceholderText('Coffee voucher'), 'Weekend away');
    const cost = screen.getByRole('textbox', { name: 'Cost (happiness points)' });
    type(screen.getByRole('textbox', { name: 'RM value' }), '800');
    type(cost, '100001');
    expect((cost as HTMLInputElement).value).toBe('100001');
    expect(described(cost)).toEqual(['Use 1 to 100,000 points.']);
    expect(saveButton('Add reward').disabled).toBe(true);
    type(cost, '100000');
    expect(saveButton('Add reward').disabled).toBe(false);
  });

  it('opens with the points empty — no number filled in to save by accident — and keeps the button off, saying so in grey', () => {
    for (const [path, name, button] of [['/settings/earning-rules/new', 'Activity', 'Add rule'], ['/settings/rewards/new', 'Reward name', 'Add reward']]) {
      const page = open(path);
      type(screen.getByRole('textbox', { name }), 'Something');
      if (button === 'Add reward') type(screen.getByRole('textbox', { name: 'RM value' }), '15');
      expect(points().value, path).toBe('');
      for (const text of ['5', '']) if (points().value !== text) type(points(), text);
      expect(described(points()).pop(), path).toBe('Enter the happiness points.');
      expect([points().getAttribute('aria-invalid'), screen.queryByRole('alert'), saveButton(button).disabled], path).toEqual(['false', null, true]);
      fireEvent.submit(saveButton(button).closest('form')!);
      type(points(), '50');
      expect(saveButton(button).disabled, path).toBe(false);
      page.unmount();
    }
    expect(api.createRule).not.toHaveBeenCalled();
    expect(api.createReward).not.toHaveBeenCalled();
  });

  it('puts no line under the points, the description, the core values or Active — only a problem when there is one (AC-PTS-312)', async () => {
    api.rules = [rule('r-1', 9000), rule('r-2', 20), rule('r-3', 1500)];
    const edit = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('9000');
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Core values (optional)' })).toBeEnabled());
    for (const box of [points(), screen.getByRole('textbox', { name: 'Description' }), screen.getByRole('combobox', { name: 'Core values (optional)' }), screen.getByRole('switch', { name: 'Active' })]) {
      expect(described(box), box.getAttribute('aria-label') ?? box.id).toEqual([]);
    }
    // No comparison with the other rules either.
    expect(document.body.textContent).not.toMatch(/Other rules give/);
    edit.unmount();
    api.rewards = [80, 80, 80].map((cost, i) => ({ id: `w-${i}`, icon: 'gift', label: `Voucher ${i}`, sub: null, cost, rmValue: '1.00', stock: 'in', category: 'other', active: true }));
    open('/settings/rewards/w-0/edit');
    await screen.findByDisplayValue('Voucher 0');
    for (const box of [points(), screen.getByRole('textbox', { name: 'Description' }), screen.getByRole('textbox', { name: 'RM value' }), screen.getByRole('combobox', { name: 'Stock' }), screen.getByRole('switch', { name: 'Active' })]) {
      expect(described(box), box.id).toEqual([]);
    }
    expect(document.body.textContent).not.toMatch(/Other rewards cost|What staff spend|Staff never see this|Staff see this under the name/);
  });

  it('puts a reward’s Stock first in the last group, before Active — and a rule’s nominations after Active', async () => {
    open('/settings/rewards/new');
    const stock = screen.getByRole('combobox', { name: 'Stock' });
    expect(stock.compareDocumentPosition(screen.getByRole('switch', { name: 'Active' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(points().compareDocumentPosition(stock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    open('/settings/earning-rules/new');
    const nominations = screen.getByRole('group', { name: 'Nominations' });
    expect(screen.getByRole('switch', { name: 'Active' }).compareDocumentPosition(nominations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(nominations).getAllByRole('switch').map(s => s.getAttribute('aria-labelledby') && document.getElementById(s.getAttribute('aria-labelledby')!)?.textContent))
      .toEqual(['Staff can nominate a colleague', 'Staff can nominate themselves']);
  });

  it('shows a name or a description that is too long in red with Save off, and keeps every letter typed', () => {
    for (const [path, name, nameMax, box, boxMax, button] of [
      ['/settings/earning-rules/new', 'Activity', 191, 'Description', 2000, 'Add rule'], ['/settings/rewards/new', 'Reward name', 191, 'Description', 191, 'Add reward'],
    ] as const) {
      const page = open(path);
      type(screen.getByRole('textbox', { name }), 'Something');
      type(points(), '50');
      if (button === 'Add reward') type(screen.getByRole('textbox', { name: 'RM value' }), '15');
      for (const [label, max] of [[name, nameMax], [box, boxMax]] as const) {
        const field = screen.getByRole('textbox', { name: label }) as HTMLInputElement;
        const why = `Use ${max === 2000 ? '2,000' : max} characters or fewer.`;
        type(field, 'x'.repeat(max + 1));
        expect(field.value, `${path} ${label}`).toHaveLength(max + 1);
        expect(screen.getByRole('alert').textContent).toBe(why);
        expect(described(field).pop()).toBe(why);
        expect([field.getAttribute('aria-invalid'), saveButton(button).disabled]).toEqual(['true', true]);
        // Exactly the limit is fine; spaces around it don't count, as they aren't saved.
        type(field, ` ${'x'.repeat(max)} `);
        expect(screen.queryByRole('alert')).toBeNull();
        expect(saveButton(button).disabled, `${path} ${label} at the limit`).toBe(false);
      }
      page.unmount();
    }
  });

  it('opens a saved rule worth more than 10,000 points as it was saved — not cut down — with the reason and Save off', async () => {
    api.rules = [rule('r-big', 20_000)];
    open('/settings/earning-rules/r-big/edit');
    const points = await screen.findByDisplayValue('20000');
    expect(described(points)).toEqual(['Use 1 to 10,000 points.']);
    expect(saveButton('Save').disabled).toBe(true);
  });
});

// A reward's RM value (points-rewards.md BR-PTS-26 a–c, AC-PTS-31, 94, 97, 312): HR's only, with no line saying so. A new
// reward needs one; once set it can't be cleared; a reward made before release saves other changes without one (amber, Save
// on). Nothing typed yet or "15." is still being typed (grey, not an error); a real mistake is red and announced.
describe('Settings — a reward’s RM value', () => {
  /** A reward saved with RM 15.00, and one made before release that has none. */
  const saved = (id: string, rmValue: string | null) => ({
    id, icon: 'gift', label: id === 'r-old' ? 'Lunch voucher' : 'Coffee voucher', sub: null, cost: 80, rmValue, stock: 'in',
    category: 'other', active: true, createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
  });
  const rmBox = () => screen.getByRole('textbox', { name: 'RM value' }) as HTMLInputElement;
  const TONE: Record<string, string> = { 'rgb(100, 116, 139)': 'grey', 'rgb(180, 83, 9)': 'amber', 'rgb(185, 28, 28)': 'red' };
  /** What the line under the RM value says, in what colour, and how: red and announced, or not. */
  const rmLine = () => {
    // Only the problem line describes the box: there is no hint under it (AC-PTS-312).
    const lines = describedBy(rmBox());
    expect(lines.length).toBeLessThanOrEqual(1);
    const line = lines[0]?.firstElementChild as HTMLElement | null | undefined;
    return {
      text: line?.textContent?.trim() ?? null, tone: line ? TONE[line.style.color] ?? line.style.color : null,
      alert: screen.queryByRole('alert')?.textContent ?? null, invalid: rmBox().getAttribute('aria-invalid'),
    };
  };

  it('puts the RM value next to the cost, with no line under either, and no RM figure suggested in the description staff read (AC-PTS-97, 312)', () => {
    open('/settings/rewards/new');
    expect(points().compareDocumentPosition(rmBox()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('What staff spend.')).toBeNull();
    expect(screen.queryByText('Staff never see this.')).toBeNull();
    expect(rmBox().getAttribute('inputmode')).toBe('decimal');
    expect(rmBox().getAttribute('placeholder')).toBe('0.00');
    expect(screen.queryByText(/Staff see this under the name/)).toBeNull();
    expect(screen.getByPlaceholderText('Any drink at the café')).toBeTruthy();
    expect(screen.queryByPlaceholderText('RM 15 value')).toBeNull();
    expect(document.body.textContent).not.toContain('RM 15 value');
  });

  it('keeps Save off on a new reward until an RM value is typed — saying so in grey, not as an error — then sends it exactly as typed (AC-PTS-31)', async () => {
    open('/settings/rewards/new');
    type(screen.getByPlaceholderText('Coffee voucher'), 'Movie ticket');
    type(points(), '100');
    expect(rmLine()).toEqual({ text: 'Enter the RM value.', tone: 'grey', alert: null, invalid: 'false' });
    expect(saveButton('Add reward').disabled).toBe(true);
    type(rmBox(), '15.');
    expect(rmLine()).toEqual({ text: 'Add the cents, e.g. 15.50.', tone: 'grey', alert: null, invalid: 'false' });
    expect(saveButton('Add reward').disabled).toBe(true);
    fireEvent.click(saveButton('Add reward'));
    expect(api.createReward).not.toHaveBeenCalled();
    type(rmBox(), '15.5');
    expect(rmBox().value).toBe('15.5');
    expect(rmLine()).toEqual({ text: null, tone: null, alert: null, invalid: 'false' });
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(api.createReward).toHaveBeenCalledTimes(1));
    expect(api.createReward.mock.calls[0][0]).toMatchObject({ label: 'Movie ticket', cost: 100, rmValue: '15.5' });
  });

  it('shows a real mistake in the RM value in red, read out, with Save off — and keeps the text exactly as typed', () => {
    open('/settings/rewards/new');
    type(screen.getByPlaceholderText('Coffee voucher'), 'Movie ticket');
    type(points(), '100');
    for (const [text, reason] of [
      ['-1', 'The RM value can’t be below 0.'], ['1.234', 'Use at most 2 decimal places.'], ['1,200', 'Use numbers only, e.g. 15.00.'],
      ['RM15', 'Use numbers only, e.g. 15.00.'], ['100000000', 'Use RM 99,999,999.99 or less.'],
    ] as const) {
      type(rmBox(), text);
      expect(rmBox().value, text).toBe(text);
      expect(rmLine(), text).toEqual({ text: reason, tone: 'red', alert: reason, invalid: 'true' });
      expect(saveButton('Add reward').disabled, text).toBe(true);
    }
    type(rmBox(), '0');
    expect(rmLine()).toEqual({ text: null, tone: null, alert: null, invalid: 'false' });
    expect(saveButton('Add reward').disabled).toBe(false);
  });

  it('opens a reward’s RM value as saved and won’t let it be cleared — Save goes off with “Enter the RM value.” and nothing is sent (AC-PTS-94)', async () => {
    api.rewards = [saved('r-coffee', '15.00')];
    open('/settings/rewards/r-coffee/edit');
    await screen.findByDisplayValue('15.00');
    expect(saveButton('Save').disabled).toBe(false);
    type(rmBox(), '');
    expect(rmLine()).toEqual({ text: 'Enter the RM value.', tone: 'grey', alert: null, invalid: 'false' });
    expect(saveButton('Save').disabled).toBe(true);
    fireEvent.click(saveButton('Save'));
    expect(api.updateReward).not.toHaveBeenCalled();
    type(rmBox(), '18.50');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(1));
    expect(api.updateReward.mock.calls[0]).toEqual(['r-coffee', expect.objectContaining({ rmValue: '18.50' })]);
  });

  it('saves a name change to a reward made before release without an RM value — an amber note, Save on, and the value left out of what’s sent (AC-PTS-94)', async () => {
    api.rewards = [saved('r-old', null)];
    open('/settings/rewards/r-old/edit');
    const name = await screen.findByDisplayValue('Lunch voucher');
    expect(rmBox().value).toBe('');
    expect(rmLine()).toEqual({ text: 'No RM value yet. Other changes still save.', tone: 'amber', alert: null, invalid: 'false' });
    expect(saveButton('Save').disabled).toBe(false);
    type(name, 'Lunch voucher (any café)');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(1));
    const [id, sent] = api.updateReward.mock.calls[0] as [string, Record<string, unknown>];
    expect(id).toBe('r-old');
    expect(sent).toMatchObject({ label: 'Lunch voucher (any café)' });
    expect(sent).not.toHaveProperty('rmValue');
  });

  it('on a reward made before release, still refuses a mistyped RM value in red, and sends one typed correctly', async () => {
    api.rewards = [saved('r-old', null)];
    open('/settings/rewards/r-old/edit');
    await screen.findByDisplayValue('Lunch voucher');
    type(rmBox(), 'RM15');
    expect(rmLine()).toEqual({ text: 'Use numbers only, e.g. 15.00.', tone: 'red', alert: 'Use numbers only, e.g. 15.00.', invalid: 'true' });
    expect(saveButton('Save').disabled).toBe(true);
    type(rmBox(), '12');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(1));
    expect(api.updateReward.mock.calls[0][1]).toMatchObject({ rmValue: '12' });
  });

  it('shows the server’s words under the RM value when it refuses the value, until it’s edited; any other failure shows a toast', async () => {
    const SERVER_SAYS = 'Give the RM value as RM 0.00 or more, with at most 2 decimals.';
    api.createReward.mockImplementationOnce(async () => {
      throw new ApiError('Validation error', 400, undefined, { message: 'Validation error', errors: [{ path: ['rmValue'], message: SERVER_SAYS }] });
    });
    open('/settings/rewards/new');
    type(screen.getByPlaceholderText('Coffee voucher'), 'Movie ticket');
    type(points(), '100');
    type(rmBox(), '15');
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(rmLine()).toEqual({ text: SERVER_SAYS, tone: 'red', alert: SERVER_SAYS, invalid: 'true' }));
    expect(saveButton('Add reward').disabled).toBe(true);
    expect(api.toast).not.toHaveBeenCalled();
    expect(screen.queryByText('Left the form')).toBeNull();
    type(rmBox(), '16');
    expect(rmLine()).toEqual({ text: null, tone: null, alert: null, invalid: 'false' });

    api.createReward.mockImplementationOnce(async () => { throw new ApiError('Something went wrong', 500); });
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Couldn’t save the reward.', 'error'));
    expect(rmLine()).toEqual({ text: null, tone: null, alert: null, invalid: 'false' });
  });

  it('says “Saving…” with the button off while it saves, so it can’t be sent twice', async () => {
    let finish: () => void = () => {};
    api.createReward.mockImplementationOnce(() => new Promise(done => { finish = () => done({ id: 'new' }); }));
    open('/settings/rewards/new');
    type(screen.getByPlaceholderText('Coffee voucher'), 'Movie ticket');
    type(points(), '100');
    type(rmBox(), '15');
    fireEvent.click(saveButton('Add reward'));
    const busy = await screen.findByRole('button', { name: 'Saving…' }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    fireEvent.submit(busy.closest('form')!);
    expect(api.createReward).toHaveBeenCalledTimes(1);
    finish();
    expect(await screen.findByText('Left the form')).toBeTruthy();
  });
});

describe('Settings — a rule’s core values', () => {
  const field = () => screen.getByRole('combobox', { name: 'Core values (optional)' }) as HTMLInputElement;
  const pick = (...names: string[]) => {
    fireEvent.focus(field());
    for (const name of names) fireEvent.mouseDown(screen.getByRole('option', { name }));
    fireEvent.keyDown(field(), { key: 'Escape' });
  };
  const ready = () => waitFor(() => expect(field().disabled).toBe(false));
  const fill = () => { type(screen.getByRole('textbox', { name: 'Activity' }), 'Helped a colleague'); type(points(), '20'); };

  it('picks several, only from the company’s list, names them all and saves them with the rule; they are still picked when it is opened again (AC-PTS-171)', async () => {
    open('/settings/earning-rules/new');
    await ready();
    expect(described(field())).toEqual([]); // no line under it (AC-PTS-312)
    fireEvent.focus(field());
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Select all shown (3)', 'Integrity', 'Kindness', 'Love']);
    fill();
    pick('Kindness', 'Integrity');
    expect(field().value).toBe('Integrity and Kindness');
    pick('Love');
    expect(described(field())).toEqual(['Integrity\u00A0· Kindness\u00A0· Love']);
    pick('Love');
    fireEvent.click(saveButton('Add rule'));
    await screen.findByText('Left the form');
    expect((api.createRule.mock.calls[0][0] as { coreValueIds: string[] }).coreValueIds).toEqual(['cv-2', 'cv-9']);
  });

  it('opens with the rule’s values picked, and sends them only when they were changed — not for the same ones picked again', async () => {
    api.rules = [{ ...rule('r-1'), coreValues: [INTEGRITY, KINDNESS] }];
    const first = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    await ready();
    expect(field().value).toBe('Integrity and Kindness');
    pick('Integrity');
    pick('Integrity');
    type(points(), '60');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { amount: 60 }]]));
    await screen.findByText('Left the form');
    first.unmount();
    open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls[1]).toEqual(['r-1', { coreValueIds: [] }]));
  });

  it('is there but off, with the reason, when the company has none — an admin gets the link to add them, others are told who does — and the rule still saves (AC-PTS-173)', async () => {
    api.fetchSettings.mockImplementation(async () => ({}));
    for (const isAdmin of [true, false]) {
      api.isAdmin = isAdmin;
      client.clear();
      api.createRule.mockClear();
      const page = open('/settings/earning-rules/new');
      const line = await screen.findByText(isAdmin ? /No core values yet\. Add them in/ : 'No core values yet. An admin adds them in Settings → Company.');
      expect(described(field())[0]).toMatch(/^No core values yet\./);
      expect(field().disabled).toBe(true);
      expect(within(line).queryByRole('link')?.getAttribute('href')).toBe(isAdmin ? '/settings/company' : undefined);
      fill();
      fireEvent.click(saveButton('Add rule'));
      await screen.findByText('Left the form');
      expect(api.createRule.mock.calls[0][0]).toMatchObject({ coreValueIds: [] });
      page.unmount();
    }
  });

  it('says the core values couldn’t be loaded, with Retry — never that there are none — and keeps what the rule has', async () => {
    api.rules = [{ ...rule('r-1'), coreValues: [KINDNESS] }];
    api.fetchSettings.mockImplementationOnce(async () => { throw new Error('offline'); });
    open('/settings/earning-rules/r-1/edit');
    expect((await screen.findByRole('alert', {}, { timeout: 5000 })).textContent).toBe('Couldn’t load the core values.');
    expect(screen.queryByText(/No core values yet/)).toBeNull();
    expect([field().disabled, field().value]).toEqual([true, 'Kindness']);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await ready();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field().value).toBe('Kindness');
  });

  it('names the value an admin removed meanwhile when the save is refused, takes only it out, keeps everything typed, and can be saved again (AC-PTS-181)', async () => {
    api.createRule.mockImplementationOnce(async () => {
      throw new ApiError('A core value was removed', 409, 'CORE_VALUES_GONE', { code: 'CORE_VALUES_GONE', coreValueIds: ['cv-2'] });
    });
    open('/settings/earning-rules/new');
    await ready();
    fill();
    pick('Integrity', 'Kindness');
    api.fetchSettings.mockImplementation(async () => ({ company_core_values: [INTEGRITY, LOVE] }));
    fireEvent.click(saveButton('Add rule'));
    const why = '“Kindness” was removed from the core values. Choose again.';
    expect((await screen.findByRole('alert')).textContent?.trim()).toBe(why);
    expect(described(field())).toEqual([why]);
    await settle();
    expect(field().value).toBe('Integrity');
    expect([(screen.getByRole('textbox', { name: 'Activity' }) as HTMLInputElement).value, points().value]).toEqual(['Helped a colleague', '20']);
    expect(api.toast).not.toHaveBeenCalled();
    fireEvent.focus(field());
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Select all shown (2)', 'Integrity', 'Love']);
    pick('Love');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(saveButton('Add rule'));
    await screen.findByText('Left the form');
    expect(api.createRule.mock.calls[1][0]).toMatchObject({ coreValueIds: ['cv-3', 'cv-9'] });
  });

  it('asks for no Category on a rule’s form, and for no core values on a reward’s (AC-PTS-182)', async () => {
    const page = open('/settings/earning-rules/new');
    await ready();
    expect(document.body.textContent).not.toMatch(/category/i);
    page.unmount();
    open('/settings/rewards/new');
    expect(screen.queryByRole('combobox', { name: /Core values/ })).toBeNull();
  });
});

describe('Settings — a form opened from an older copy of the list', () => {
  const NAME = 'Reward name';
  const nameBox = () => screen.getByRole('textbox', { name: NAME }) as HTMLInputElement;
  const older = { id: 'w-1', icon: 'gift', label: 'Coffee voucher', sub: 'Any drink', cost: 80, rmValue: '15.00', stock: 'in', category: 'other', active: true };

  it('brings the fields nobody touched up to date, keeps the one being typed in, and sends only that one', async () => {
    client.setQueryData(['points-rewards', 'all'], [older], { updatedAt: 1 });
    api.rewards = [{ ...older, label: 'Renamed elsewhere', sub: 'Any café', cost: 120, rmValue: '18.00', stock: 'out', active: false }];
    open('/settings/rewards/w-1/edit');
    expect(nameBox().value).toBe('Coffee voucher');
    type(nameBox(), 'Coffee and cake');
    await waitFor(() => expect(points().value).toBe('120'));
    expect(nameBox().value).toBe('Coffee and cake');
    expect([
      (screen.getByRole('textbox', { name: 'Description' }) as HTMLInputElement).value, (screen.getByRole('textbox', { name: 'RM value' }) as HTMLInputElement).value,
      (screen.getByRole('combobox', { name: 'Stock' }) as HTMLSelectElement).value,
    ]).toEqual(['Any café', '18.00', 'out']);
    expect(screen.getByRole('switch', { name: 'Active' })).not.toBeChecked();
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward.mock.calls).toEqual([['w-1', { label: 'Coffee and cake' }]]));
  });

  it('sends nothing when nothing was changed, and still says “Saved” and closes', async () => {
    api.rewards = [older];
    open('/settings/rewards/w-1/edit');
    await screen.findByDisplayValue('Coffee voucher');
    type(nameBox(), 'Something else');
    type(nameBox(), 'Coffee voucher ');
    expect(saveButton('Save').disabled).toBe(false);
    fireEvent.click(saveButton('Save'));
    await screen.findByText('Left the form');
    expect(api.updateReward).not.toHaveBeenCalled();
    expect(api.toast.mock.calls).toEqual([['Saved']]);
  });
});

describe('Settings — “Staff can nominate a colleague” on a rule’s form (ADR 0045, 0055; BR-PTS-164)', () => {
  const ask = () => screen.getByRole('switch', { name: 'Staff can nominate a colleague' });

  it('puts the switch in Nominations after Active, off on a new rule, with no line under it — and says no one can nominate while the rule is inactive — and sends it switched on', async () => {
    open('/settings/earning-rules/new');
    expect(screen.getAllByRole('switch')).toEqual([
      screen.getByRole('switch', { name: 'Active' }), ask(), screen.getByRole('switch', { name: 'Staff can nominate themselves' }),
    ]);
    expect(ask()).not.toBeChecked();
    expect(described(ask())).toEqual([]);
    fireEvent.click(ask());
    expect(ask()).toBeChecked();
    expect(described(ask())).toEqual([]);
    const INACTIVE = 'No one can nominate for this rule while it’s inactive.';
    expect(screen.queryByText(INACTIVE)).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Active' }));
    expect(within(screen.getByRole('group', { name: 'Nominations' })).getByText(INACTIVE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Active' }));
    expect(screen.queryByText(INACTIVE)).toBeNull();
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Love children');
    type(points(), '20');
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls).toEqual([[
      {
        icon: 'mission', label: 'Love children', description: null, amount: 20, coreValueIds: [], active: true,
        receiveLimit: null, staffCanRequest: true, requestLimit: 1, staffCanRequestSelf: false, selfRequestLimit: 1, evidenceRequired: false,
      },
    ]]));
  });

  it('opens a rule that allows nominations with the switch on, and sends only that change when it is switched off — nothing for an older rule that never had it', async () => {
    api.rules = [{ ...rule('r-1'), staffCanRequest: true }, rule('r-2')];
    const first = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(ask()).toBeChecked();
    fireEvent.click(ask());
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { staffCanRequest: false }]]));
    await screen.findByText('Left the form');
    first.unmount();
    open('/settings/earning-rules/r-2/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(ask()).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Staff can nominate themselves' })).not.toBeChecked();
    type(points(), '60');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls[1]).toEqual(['r-2', { amount: 60 }]));
  });

  it('asks whether evidence is Optional or Required only while someone can nominate under the rule — Optional on a new rule — and sends the choice; an edit sends only that change (ADR 0081; BR-PTS-362)', async () => {
    const evidence = () => screen.queryByRole('radiogroup', { name: 'Evidence' });
    const first = open('/settings/earning-rules/new');
    expect(evidence()).toBeNull();
    fireEvent.click(ask());
    expect(screen.getByRole('radio', { name: 'Optional' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Required' }));
    // Both switches off: the choice is hidden, and kept.
    fireEvent.click(ask());
    expect(evidence()).toBeNull();
    fireEvent.click(ask());
    expect(screen.getByRole('radio', { name: 'Required' }).getAttribute('aria-checked')).toBe('true');
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Class photo day');
    type(points(), '20');
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule).toHaveBeenCalledTimes(1));
    expect(api.createRule.mock.calls[0][0]).toMatchObject({ staffCanRequest: true, evidenceRequired: true });
    first.unmount();

    api.rules = [{ ...rule('r-1'), staffCanRequest: true, evidenceRequired: true }];
    open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(screen.getByRole('radio', { name: 'Required' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Optional' }));
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { evidenceRequired: false }]]));
  });

  it('has no nomination switches, and no limit, on a reward’s form — only how it’s used, then Active', () => {
    open('/settings/rewards/new');
    expect(screen.getAllByRole('switch').map(s => s.getAttribute('aria-labelledby') && document.getElementById(s.getAttribute('aria-labelledby')!)!.textContent))
      .toEqual(['Needs HR’s OK to use', 'Ready to use at once', 'Needs a receipt', 'Active']);
    expect(screen.queryByRole('group', { name: 'Nominations' })).toBeNull();
    // Its only choice of two is “Use within” — no nomination limit.
    expect(screen.getAllByRole('radiogroup').map(g => g.getAttribute('aria-label'))).toEqual(['Use within']);
    expect(screen.queryByRole('textbox', { name: /^Times a month/ })).toBeNull();
  });
});

describe('Settings — a rule’s nomination limit, shown only while its switch is on (ADR 0049, 0055; BR-PTS-223, 244; AC-PTS-255, 277, 312)', () => {
  const ask = () => screen.getByRole('switch', { name: 'Staff can nominate a colleague' });
  const askSelf = () => screen.getByRole('switch', { name: 'Staff can nominate themselves' });
  const limitBox = () => screen.getByRole('textbox', { name: 'Times a month for each colleague' }) as HTMLInputElement;
  const selfBox = () => screen.getByRole('textbox', { name: 'Times a month for themselves' }) as HTMLInputElement;
  const COLLEAGUE = 'Limit for nominating a colleague';
  const SELF = 'Limit for nominating themselves';
  const choice = (group: string, name: 'Up to' | 'No limit') => within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name });
  const picked = (group: string) => within(screen.getByRole('radiogroup', { name: group })).getAllByRole('radio')
    .filter(r => r.getAttribute('aria-checked') === 'true').map(r => r.textContent);
  /** The words after the box: "a month per colleague" — the same for any number (no time / times). */
  const unitAfter = (box: HTMLElement) => box.nextElementSibling?.textContent;
  async function newRule() {
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Help a colleague');
    type(points(), '10');
  }

  it('shows no limit while the switch is off, and once it is switched on shows it at once under the switch: Up to 1 a month per colleague', async () => {
    await newRule();
    expect(ask()).not.toBeChecked();
    // The rule's own “Limit per person” is its own group (BR-PTS-286); no nomination limit shows.
    expect(screen.getAllByRole('radiogroup').map(g => g.getAttribute('aria-label'))).toEqual(['Limit per person']);
    expect(screen.queryByRole('textbox', { name: /^Times a month/ })).toBeNull();
    expect(ask()).not.toHaveAttribute('aria-controls');
    expect(saveButton('Add rule').disabled).toBe(false);
    fireEvent.click(ask());
    expect(within(screen.getByRole('radiogroup', { name: COLLEAGUE })).getAllByRole('radio').map(r => r.textContent)).toEqual(['Up to', 'No limit']);
    expect(picked(COLLEAGUE)).toEqual(['Up to']);
    expect(limitBox()).toHaveValue('1');
    expect(unitAfter(limitBox())).toBe('a month per colleague');
    // The switch says what it shows, and the limit comes after it.
    const row = document.getElementById(ask().getAttribute('aria-controls')!);
    expect(row).toContainElement(limitBox());
    expect(ask().compareDocumentPosition(limitBox()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    type(limitBox(), '3');
    expect(unitAfter(limitBox())).toBe('a month per colleague');
    // The other kind's limit stays out of sight while its switch is off.
    expect(screen.queryByRole('radiogroup', { name: SELF })).toBeNull();
  });

  it('once on, keeps what was typed and keeps Save off with the reason until it is a whole number from 1 to 31 — then sends it (AC-PTS-255)', async () => {
    await newRule();
    fireEvent.click(ask());
    expect(described(limitBox())).toEqual([]);
    for (const [text, why] of [['0', 'Use 1 to 31.'], ['32', 'Use 1 to 31.'], ['2.5', 'Use a whole number.'], ['ten', 'Use a whole number.']]) {
      type(limitBox(), text);
      expect(limitBox(), text).toHaveValue(text);
      expect(described(limitBox()), text).toEqual([why]);
      expect(screen.getByRole('alert'), text).toHaveTextContent(why);
      expect(limitBox(), text).toHaveAttribute('aria-invalid', 'true');
      expect(saveButton('Add rule').disabled, text).toBe(true);
    }
    // Nothing typed yet: said in grey, not as an error.
    type(limitBox(), '');
    expect(described(limitBox())).toEqual(['Enter the limit.']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(saveButton('Add rule').disabled).toBe(true);
    type(limitBox(), '10');
    expect(described(limitBox())).toEqual([]);
    expect(saveButton('Add rule').disabled).toBe(false);
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls).toEqual([[
      {
        icon: 'mission', label: 'Help a colleague', description: null, amount: 10, coreValueIds: [], active: true,
        receiveLimit: null, staffCanRequest: true, requestLimit: 10, staffCanRequestSelf: false, selfRequestLimit: 1, evidenceRequired: false,
      },
    ]]));
  });

  it('with No limit picked, takes the number box away and lets Save on; Up to brings back what was typed, still wrong; it sends no limit (AC-PTS-255)', async () => {
    await newRule();
    fireEvent.click(ask());
    type(limitBox(), '0');
    expect(saveButton('Add rule').disabled).toBe(true);
    fireEvent.click(choice(COLLEAGUE, 'No limit'));
    expect(picked(COLLEAGUE)).toEqual(['No limit']);
    expect(screen.queryByRole('textbox', { name: 'Times a month for each colleague' })).toBeNull();
    expect(screen.queryByText(/a month per colleague/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(saveButton('Add rule').disabled).toBe(false);
    fireEvent.click(choice(COLLEAGUE, 'Up to'));
    expect(limitBox()).toHaveValue('0');
    expect(saveButton('Add rule').disabled).toBe(true);
    fireEvent.click(choice(COLLEAGUE, 'No limit'));
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls[0][0]).toMatchObject({ staffCanRequest: true, requestLimit: null }));
  });

  it('switched off, hides the limit, never holds Save off with what was typed, and saves the limit as it was saved; switched on again, what was typed is back (AC-PTS-255)', async () => {
    api.rules = [{ ...rule('r-1'), staffCanRequest: true, requestLimit: 5 }];
    open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(limitBox()).toHaveValue('5');
    type(limitBox(), '0');
    expect(saveButton('Save').disabled).toBe(true);
    fireEvent.click(ask());
    expect(screen.queryByRole('textbox', { name: 'Times a month for each colleague' })).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: COLLEAGUE })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(saveButton('Save').disabled).toBe(false);
    fireEvent.click(ask());
    expect(limitBox()).toHaveValue('0');
    expect(saveButton('Save').disabled).toBe(true);
    fireEvent.click(ask());
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { staffCanRequest: false }]]));
  });

  it('opens a rule saved with no limit on No limit once its switch is on, and sends only a changed limit', async () => {
    api.rules = [{ ...rule('r-1'), staffCanRequest: false, requestLimit: null }, { ...rule('r-2'), staffCanRequest: true, requestLimit: null }];
    const first = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(screen.getAllByRole('radiogroup').map(g => g.getAttribute('aria-label'))).toEqual(['Limit per person']);
    fireEvent.click(ask());
    expect(picked(COLLEAGUE)).toEqual(['No limit']);
    first.unmount();
    open('/settings/earning-rules/r-2/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(picked(COLLEAGUE)).toEqual(['No limit']);
    expect(screen.queryByRole('textbox', { name: 'Times a month for each colleague' })).toBeNull();
    fireEvent.click(choice(COLLEAGUE, 'Up to'));
    // The number under No limit is 1.
    expect(limitBox()).toHaveValue('1');
    type(limitBox(), ' 10 ');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-2', { requestLimit: 10 }]]));
  });

  it('sends nothing about either limit when an older rule without them is saved for another change', async () => {
    api.rules = [{ ...rule('r-1'), staffCanRequest: true }];
    open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(limitBox()).toHaveValue('1');
    expect(picked(COLLEAGUE)).toEqual(['Up to']);
    type(points(), '60');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { amount: 60 }]]));
  });

  it('gives “Staff can nominate themselves” its own limit — up to 1 a month at first, checked the same way — and sends both kinds apart (AC-PTS-277)', async () => {
    await newRule();
    fireEvent.click(askSelf());
    expect(screen.queryByRole('radiogroup', { name: COLLEAGUE })).toBeNull();
    expect(picked(SELF)).toEqual(['Up to']);
    expect(selfBox()).toHaveValue('1');
    expect(unitAfter(selfBox())).toBe('a month');
    expect(document.getElementById(askSelf().getAttribute('aria-controls')!)).toContainElement(selfBox());
    type(selfBox(), '32');
    expect(described(selfBox())).toEqual(['Use 1 to 31.']);
    expect(saveButton('Add rule').disabled).toBe(true);
    type(selfBox(), '2');
    expect(unitAfter(selfBox())).toBe('a month');
    fireEvent.click(ask());
    type(limitBox(), '3');
    expect(saveButton('Add rule').disabled).toBe(false);
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls[0][0]).toMatchObject({
      staffCanRequest: true, requestLimit: 3, staffCanRequestSelf: true, selfRequestLimit: 2,
    }));
  });

  it('opens a rule that allows nominating themselves with its limit, takes No limit, and a wrong limit hidden by switching it off never holds Save off', async () => {
    api.rules = [{ ...rule('r-1'), staffCanRequestSelf: true, selfRequestLimit: 4 }, { ...rule('r-2'), staffCanRequestSelf: true, selfRequestLimit: 4 }];
    const first = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(askSelf()).toBeChecked();
    expect(selfBox()).toHaveValue('4');
    type(selfBox(), '0');
    expect(saveButton('Save').disabled).toBe(true);
    fireEvent.click(askSelf());
    expect(screen.queryByRole('textbox', { name: 'Times a month for themselves' })).toBeNull();
    expect(saveButton('Save').disabled).toBe(false);
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { staffCanRequestSelf: false }]]));
    await screen.findByText('Left the form');
    first.unmount();
    open('/settings/earning-rules/r-2/edit');
    await screen.findByDisplayValue('A saved rule');
    fireEvent.click(choice(SELF, 'No limit'));
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls[1]).toEqual(['r-2', { selfRequestLimit: null }]));
  });
});

describe('Settings — a reward’s “Use within” (1.268.0)', () => {
  const pick = (name: string) => fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Use within' })).getByRole('radio', { name }));
  const picked = () => within(screen.getByRole('radiogroup', { name: 'Use within' })).getAllByRole('radio')
    .filter(r => r.getAttribute('aria-checked') === 'true').map(r => r.textContent);
  const daysBox = () => screen.queryByRole('textbox', { name: 'Days after it’s received' }) as HTMLInputElement | null;
  const group = () => screen.getByRole('group', { name: 'Use within' });
  const newReward = () => {
    open('/settings/rewards/new');
    type(screen.getByPlaceholderText('Coffee voucher'), 'Half-day leave');
    type(points(), '300');
    type(screen.getByRole('textbox', { name: 'RM value' }), '15.5');
  };
  const reward = (useWithinDays: number | null) => ({
    id: 'r-leave', icon: 'gift', label: 'Half-day leave', sub: null, cost: 300, rmValue: '0.00', stock: 'in', category: 'other',
    active: true, useWithinDays, createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
  });

  it('starts a new reward at “No limit”, with no days box, and saves it with no limit', async () => {
    newReward();
    expect(picked()).toEqual(['No limit']);
    expect(daysBox()).toBeNull();
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(api.createReward).toHaveBeenCalledTimes(1));
    expect(api.createReward.mock.calls[0][0]).toMatchObject({ label: 'Half-day leave', useWithinDays: null });
  });

  it('on “A set number” shows the days box at 90 “days after it’s received”, says “day” for 1, and saves the number typed', async () => {
    newReward();
    pick('A set number');
    expect(picked()).toEqual(['A set number']);
    expect(daysBox()!.value).toBe('90');
    expect(group().textContent).toContain('days after it’s received');
    type(daysBox()!, '1');
    expect(group().textContent).toContain('day after it’s received');
    expect(group().textContent).not.toContain('days after');
    type(daysBox()!, '14');
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(api.createReward).toHaveBeenCalledTimes(1));
    expect(api.createReward.mock.calls[0][0]).toMatchObject({ useWithinDays: 14 });
  });

  it('keeps what was typed, says what’s wrong — grey for an empty box, red otherwise — and keeps Add reward off until it’s 1 to 3,650', async () => {
    newReward();
    pick('A set number');
    for (const [typed, words, red] of [
      ['', 'Enter the days.', false], ['0', 'Use 1 to 3,650.', true], ['3651', 'Use 1 to 3,650.', true],
      ['2.5', 'Use a whole number.', true], ['two', 'Use a whole number.', true],
    ] as const) {
      type(daysBox()!, typed);
      expect(daysBox()!.value, typed).toBe(typed);
      expect(group().textContent, typed).toContain(words);
      expect(daysBox()!.getAttribute('aria-invalid'), typed).toBe(String(red));
      expect(described(daysBox()!), typed).toEqual([words]);
      expect(saveButton('Add reward').disabled, typed).toBe(true);
    }
    fireEvent.click(saveButton('Add reward'));
    expect(api.createReward).not.toHaveBeenCalled();
    for (const ok of ['1', '3650']) {
      type(daysBox()!, ok);
      expect(saveButton('Add reward').disabled, ok).toBe(false);
    }
  });

  it('a bad number left behind “A set number” never holds Save off once “No limit” is picked again', async () => {
    newReward();
    pick('A set number');
    type(daysBox()!, '0');
    expect(saveButton('Add reward').disabled).toBe(true);
    pick('No limit');
    expect(daysBox()).toBeNull();
    expect(saveButton('Add reward').disabled).toBe(false);
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(api.createReward).toHaveBeenCalledTimes(1));
    expect(api.createReward.mock.calls[0][0]).toMatchObject({ useWithinDays: null });
  });

  it('opens a saved reward on its days, and on an edit sends only the change — switching to “No limit” sends none, a new number sends it', async () => {
    api.rewards = [reward(30)];
    const page = open('/settings/rewards/r-leave/edit');
    await screen.findByDisplayValue('Half-day leave');
    expect(picked()).toEqual(['A set number']);
    expect(daysBox()!.value).toBe('30');
    pick('No limit');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(1));
    expect(api.updateReward.mock.calls[0]).toEqual(['r-leave', { useWithinDays: null }]);
    page.unmount();
    api.updateReward.mockClear();
    api.rewards = [reward(null)];
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    open('/settings/rewards/r-leave/edit');
    await screen.findByDisplayValue('Half-day leave');
    expect(picked()).toEqual(['No limit']);
    pick('A set number');
    type(daysBox()!, '7');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(1));
    expect(api.updateReward.mock.calls[0]).toEqual(['r-leave', { useWithinDays: 7 }]);
  });
});

// How a reward is used (ADR 0073; points-rewards.md §6.21–6.23; BR-PTS-312, 331, 335; AC-PTS-338, 351, 352): under
// "Using it", Needs HR's OK to use (on for every reward), and under it Ready to use at once, Needs a receipt and Use within.
// While HR's OK is off the other two show off and can't be changed, and save as off; turned on again in the same edit, what
// was picked comes back. A receipt needs an RM value above RM 0.00. Turning HR's OK off on a saved reward asks first how
// many redeemed ones it frees, counted at Save, and sends the count confirmed.
describe('Settings — how a reward is used: HR’s OK, ready at once, a receipt (ADR 0073)', () => {
  const sw = (name: string) => screen.getByRole('switch', { name }) as HTMLInputElement;
  const hintOf = (name: string) => described(sw(name)).join(' ');
  const rm = () => screen.getByRole('textbox', { name: 'RM value' }) as HTMLInputElement;
  const newReward = (rmValue = '15.00') => {
    open('/settings/rewards/new');
    type(screen.getByPlaceholderText('Coffee voucher'), 'RM 15 treat');
    type(points(), '300');
    if (rmValue) type(rm(), rmValue);
  };
  const saved = (over: Record<string, unknown> = {}) => ({
    id: 'r-treat', icon: 'gift', label: 'RM 15 treat', sub: null, cost: 300, rmValue: '15.00', stock: 'in', category: 'other',
    active: true, useWithinDays: null, needsUseApproval: true, readyAtOnce: false, needsReceipt: false,
    createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z', ...over,
  });
  const openSaved = async (over: Record<string, unknown> = {}) => {
    api.rewards = [saved(over)];
    open('/settings/rewards/r-treat/edit');
    await screen.findByDisplayValue('RM 15 treat');
  };

  it('starts a new reward needing HR’s OK, not ready at once and with no receipt, “Use within” offering A set number then No limit — and saves those', async () => {
    newReward();
    expect(sw('Needs HR’s OK to use')).toBeChecked();
    expect(sw('Ready to use at once')).not.toBeChecked();
    expect(sw('Needs a receipt')).not.toBeChecked();
    expect(within(screen.getByRole('radiogroup', { name: 'Use within' })).getAllByRole('radio').map(r => r.textContent)).toEqual(['A set number', 'No limit']);
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(api.createReward).toHaveBeenCalledTimes(1));
    expect(api.createReward.mock.calls[0][0]).toMatchObject({ needsUseApproval: true, readyAtOnce: false, needsReceipt: false });
  });

  it('keeps Needs a receipt from being turned on, saying “Set an RM value first.”, until the RM value is above RM 0.00 — then saves it on (AC-PTS-338)', async () => {
    newReward('');
    for (const typed of ['', '0', '0.00']) {
      type(rm(), typed);
      expect(sw('Needs a receipt').getAttribute('aria-disabled'), typed).toBe('true');
      expect(hintOf('Needs a receipt'), typed).toBe('Set an RM value first.');
      fireEvent.click(sw('Needs a receipt'));
      expect(sw('Needs a receipt'), typed).not.toBeChecked();
    }
    type(rm(), '15.00');
    expect(sw('Needs a receipt').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(sw('Needs a receipt'));
    expect(sw('Needs a receipt')).toBeChecked();
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(api.createReward).toHaveBeenCalledTimes(1));
    expect(api.createReward.mock.calls[0][0]).toMatchObject({ rmValue: '15.00', needsReceipt: true, needsUseApproval: true });
  });

  it('with a receipt on and the RM value then set to 0, keeps Save off and says so under the RM value: “Set an RM value above RM 0.00 to need a receipt.” (AC-PTS-338)', () => {
    newReward();
    fireEvent.click(sw('Needs a receipt'));
    for (const typed of ['0', '0.00']) {
      type(rm(), typed);
      expect(rm().value, typed).toBe(typed);
      expect(saveButton('Add reward').disabled, typed).toBe(true);
      expect(rm().getAttribute('aria-invalid'), typed).toBe('true');
      expect(screen.getByRole('alert').textContent, typed).toBe('Set an RM value above RM 0.00 to need a receipt.');
    }
    fireEvent.click(sw('Needs a receipt'));
    expect(saveButton('Add reward').disabled).toBe(false);
  });

  it('with HR’s OK off, shows Ready to use at once and Needs a receipt off and unchangeable — “Only when it needs HR’s OK to use.” — and saves them off; turned on again, what was picked comes back', async () => {
    newReward();
    fireEvent.click(sw('Ready to use at once'));
    fireEvent.click(sw('Needs a receipt'));
    fireEvent.click(sw('Needs HR’s OK to use'));
    for (const name of ['Ready to use at once', 'Needs a receipt']) {
      expect(sw(name), name).not.toBeChecked();
      expect(sw(name).getAttribute('aria-disabled'), name).toBe('true');
      expect(hintOf(name), name).toBe('Only when it needs HR’s OK to use.');
      fireEvent.click(sw(name));
      expect(sw(name), name).not.toBeChecked();
    }
    expect(screen.getByRole('group', { name: 'Use within' }).textContent).toContain('Doesn’t apply while it needs no OK to use.');
    fireEvent.click(sw('Needs HR’s OK to use'));
    expect(sw('Ready to use at once')).toBeChecked();
    expect(sw('Needs a receipt')).toBeChecked();
    fireEvent.click(sw('Needs HR’s OK to use'));
    fireEvent.click(saveButton('Add reward'));
    await waitFor(() => expect(api.createReward).toHaveBeenCalledTimes(1));
    expect(api.createReward.mock.calls[0][0]).toMatchObject({ needsUseApproval: false, readyAtOnce: false, needsReceipt: false });
    expect(api.freed).not.toHaveBeenCalled(); // a new reward frees nothing
  });

  it('turning HR’s OK off on a saved reward asks first — “3 redeemed “RM 15 treat” will no longer need your OK to use.” — and sends the 3 confirmed; Cancel sends nothing', async () => {
    api.freed.mockImplementation(async () => ({ count: 3 }));
    await openSaved();
    fireEvent.click(sw('Needs HR’s OK to use'));
    fireEvent.click(saveButton('Save'));
    const ask = await screen.findByRole('alertdialog');
    expect(api.freed.mock.calls).toEqual([['r-treat']]);
    expect(ask.textContent).toContain('Stop needing your OK for “RM 15 treat”?');
    expect(ask.textContent).toContain('3 redeemed “RM 15 treat” will no longer need your OK to use.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.updateReward).not.toHaveBeenCalled();
    fireEvent.click(saveButton('Save'));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(1));
    expect(api.updateReward.mock.calls[0]).toEqual(['r-treat', { needsUseApproval: false, expectedFreed: 3 }]);
  });

  it('saves straight away, sending 0, when turning HR’s OK off frees none — and asks again with the new count when the server says it has changed', async () => {
    await openSaved();
    fireEvent.click(sw('Needs HR’s OK to use'));
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(1));
    expect(api.updateReward.mock.calls[0]).toEqual(['r-treat', { needsUseApproval: false, expectedFreed: 0 }]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // Meanwhile someone redeemed two more: the server refuses the 0 with the live count, and it's asked again.
    cleanup();
    api.updateReward.mockClear();
    api.updateReward.mockImplementationOnce(async () => { throw new ApiError('Changed', 409, 'FREED_COUNT_CHANGED', { code: 'FREED_COUNT_CHANGED', count: 2 }); });
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await openSaved();
    fireEvent.click(sw('Needs HR’s OK to use'));
    fireEvent.click(saveButton('Save'));
    const ask = await screen.findByRole('alertdialog');
    expect(ask.textContent).toContain('2 redeemed “RM 15 treat” will no longer need your OK to use.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(2));
    expect(api.updateReward.mock.calls[1]).toEqual(['r-treat', { needsUseApproval: false, expectedFreed: 2 }]);
  });

  it('opens a saved reward on its own switches, and an edit sends only the switch changed — never the count unless HR’s OK goes off', async () => {
    await openSaved({ readyAtOnce: true });
    expect(sw('Ready to use at once')).toBeChecked();
    fireEvent.click(sw('Ready to use at once'));
    fireEvent.click(sw('Needs a receipt'));
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward).toHaveBeenCalledTimes(1));
    expect(api.updateReward.mock.calls[0]).toEqual(['r-treat', { readyAtOnce: false, needsReceipt: true }]);
    expect(api.freed).not.toHaveBeenCalled();
  });
});

// A rule's own monthly limit per person received (ADR 0071; points-rewards.md BR-PTS-286 to 288; AC-PTS-325, 326;
// UI-CONVENTIONS §5 "Limit per person"): its own group after Active and before Nominations, with no switch over it — it holds
// whichever way the points come — starting on No limit; a set number is a whole number from 1 to 31, checked as the
// nomination limits are.
describe('Settings — a rule’s “Limit per person”: how often one person may be given it a month (ADR 0071; BR-PTS-286 to 288; AC-PTS-325, 326)', () => {
  const GROUP = 'Limit per person';
  const box = () => screen.getByRole('textbox', { name: 'Times a month for each person' }) as HTMLInputElement;
  const choice = (name: 'Up to' | 'No limit') => within(screen.getByRole('radiogroup', { name: GROUP })).getByRole('radio', { name });
  const picked = () => within(screen.getByRole('radiogroup', { name: GROUP })).getAllByRole('radio')
    .filter(r => r.getAttribute('aria-checked') === 'true').map(r => r.textContent);
  async function newRule() {
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Help a colleague');
    type(points(), '10');
  }

  it('starts a new rule on No limit, with no number box, shows it after Active and before Nominations with both nomination switches off, and sends no limit', async () => {
    await newRule();
    expect(within(screen.getByRole('radiogroup', { name: GROUP })).getAllByRole('radio').map(r => r.textContent)).toEqual(['Up to', 'No limit']);
    expect(picked()).toEqual(['No limit']);
    expect(screen.queryByRole('textbox', { name: 'Times a month for each person' })).toBeNull();
    const group = screen.getByRole('radiogroup', { name: GROUP });
    const active = screen.getByRole('switch', { name: 'Active' });
    const nominations = screen.getByRole('group', { name: 'Nominations' });
    expect(active.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(group.compareDocumentPosition(nominations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(nominations).not.toContainElement(group);
    // Still there with the rule inactive: it limits HR's grants too.
    fireEvent.click(active);
    expect(screen.getByRole('radiogroup', { name: GROUP })).toBeInTheDocument();
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls[0][0]).toMatchObject({ receiveLimit: null, active: false, staffCanRequest: false }));
  });

  it('with Up to, starts at 1 a month, keeps Save off with the reason for 0, 32, 2.5 or nothing, and sends a whole number from 1 to 31 (AC-PTS-326)', async () => {
    await newRule();
    fireEvent.click(choice('Up to'));
    expect(box()).toHaveValue('1');
    expect(box().nextElementSibling?.textContent).toBe('a month');
    for (const [text, why] of [['0', 'Use 1 to 31.'], ['32', 'Use 1 to 31.'], ['2.5', 'Use a whole number.']]) {
      type(box(), text);
      expect(box(), text).toHaveValue(text);
      expect(described(box()), text).toEqual([why]);
      expect(box(), text).toHaveAttribute('aria-invalid', 'true');
      expect(saveButton('Add rule').disabled, text).toBe(true);
    }
    type(box(), '');
    expect(described(box())).toEqual(['Enter the limit.']);
    expect(saveButton('Add rule').disabled).toBe(true);
    // No limit takes a wrong number away and lets Save on; Up to brings it back.
    type(box(), '0');
    fireEvent.click(choice('No limit'));
    expect(saveButton('Add rule').disabled).toBe(false);
    fireEvent.click(choice('Up to'));
    expect(box()).toHaveValue('0');
    type(box(), ' 3 ');
    expect(box().nextElementSibling?.textContent).toBe('a month');
    expect(saveButton('Add rule').disabled).toBe(false);
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls[0][0]).toMatchObject({ receiveLimit: 3 }));
  });

  it('opens a rule saved with a limit on it, sends null when it is changed to No limit, and nothing about it for an older rule saved for another change', async () => {
    api.rules = [{ ...rule('r-1'), receiveLimit: 4 }, rule('r-2'), { ...rule('r-3'), receiveLimit: 2 }];
    const first = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(picked()).toEqual(['Up to']);
    expect(box()).toHaveValue('4');
    fireEvent.click(choice('No limit'));
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { receiveLimit: null }]]));
    await screen.findByText('Left the form');
    first.unmount();
    const second = open('/settings/earning-rules/r-2/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(picked()).toEqual(['No limit']);
    type(points(), '60');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls[1]).toEqual(['r-2', { amount: 60 }]));
    await screen.findByText('Left the form');
    second.unmount();
    open('/settings/earning-rules/r-3/edit');
    await screen.findByDisplayValue('A saved rule');
    type(box(), '5');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls[2]).toEqual(['r-3', { receiveLimit: 5 }]));
  });
});

describe('Settings — a rule’s “Activity in Chinese” (FB-165; BR-PTS-386; ADR 0099 §1)', () => {
  const zh = () => screen.getByRole('textbox', { name: 'Activity in Chinese' }) as HTMLInputElement;

  it('puts “Activity in Chinese” under Activity, marked as Chinese with no placeholder, opens a rule on its Chinese name, and sends it trimmed — or null once cleared', async () => {
    api.rules = [{ ...rule('r-1'), labelZh: '帮助同事' }, rule('r-2')];
    const first = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(zh()).toHaveValue('帮助同事');
    expect(zh()).toHaveAttribute('lang', 'zh');
    expect(zh()).not.toHaveAttribute('placeholder');
    const activity = screen.getByRole('textbox', { name: 'Activity' });
    expect(activity.compareDocumentPosition(zh()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    type(zh(), '');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { labelZh: null }]]));
    await screen.findByText('Left the form');
    first.unmount();
    open('/settings/earning-rules/r-2/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(zh()).toHaveValue('');
    type(zh(), '  关爱孩子 ');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls[1]).toEqual(['r-2', { labelZh: '关爱孩子' }]));
  });

  it('sends a new rule’s Chinese name without the spaces around it', async () => {
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Help a colleague');
    type(points(), '10');
    type(zh(), ' 帮助同事 ');
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls[0][0]).toMatchObject({ label: 'Help a colleague', labelZh: '帮助同事' }));
  });

  it('keeps a Chinese name over 191 characters as typed, says “Use 191 characters or fewer.” in red, and keeps Save off — 191 is fine', () => {
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Help a colleague');
    type(points(), '10');
    type(zh(), '字'.repeat(192));
    expect(zh().value).toHaveLength(192);
    expect(screen.getByRole('alert').textContent).toBe('Use 191 characters or fewer.');
    expect(described(zh()).pop()).toBe('Use 191 characters or fewer.');
    expect([zh().getAttribute('aria-invalid'), saveButton('Add rule').disabled]).toEqual(['true', true]);
    type(zh(), '字'.repeat(191));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(saveButton('Add rule').disabled).toBe(false);
  });
});
