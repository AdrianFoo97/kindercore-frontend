import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// Settings → Earning rules / Rewards → add or edit one: the child-safety hint on a rule (BR-PTS-41, AC-PTS-35); the points
// box keeps exactly what was typed (never clamped), says what's wrong under it — tied to the box for screen readers — and
// keeps Save off until it's within the server's limits (points-rewards.md; app rule "never silently change what the user
// typed"); a reward's RM value; a rule's core values (BR-PTS-152 to 155, 162); what's sent — on an edit only what was
// changed. Getting in and out of the form is pointsItemPage.test.tsx. The points and settings requests are faked (no server
// here); the page renders for real.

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

const points = () => screen.getByRole('textbox', { name: /^(Points granted|Cost \(points\))$/ }) as HTMLInputElement;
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
});

describe('Settings — an earning rule’s or a reward’s form', () => {
  it('always shows the child-safety hint with the activity on a rule’s form — adding and editing — and not on a reward’s (AC-PTS-35, 241)', async () => {
    const HINT = 'Don’t reward having no incidents, complaints or sick days. It stops people reporting. Reward reporting and training instead.';
    api.rules = [rule('r-1')];
    for (const path of ['/settings/earning-rules/new', '/settings/earning-rules/r-1/edit']) {
      const page = open(path);
      const activity = await screen.findByRole('textbox', { name: 'Activity' });
      type(activity, 'No incidents this term');
      type(points(), '20');
      expect(described(activity), path).toEqual([HINT]);
      // Advice only: it doesn't stop a save.
      expect(saveButton(path.endsWith('new') ? 'Add rule' : 'Save').disabled, path).toBe(false);
      page.unmount();
    }
    open('/settings/rewards/new');
    expect(document.body.textContent).not.toContain('incidents');
    expect(document.body.textContent).not.toMatch(/per point/i); // no RM per point anywhere (AC-PTS-241)
  });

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

  it('sends a new rule exactly as filled in: icon, name without spaces around it, description, points, switched off, and the request limit it starts with', async () => {
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), '  Bring a friend ');
    type(points(), ' 50 ');
    type(screen.getByRole('textbox', { name: 'Description' }), 'When they join');
    const icons = within(screen.getByRole('group', { name: 'Icon' })).getAllByRole('button');
    const pressed = () => icons.map((b, i) => (b.getAttribute('aria-pressed') === 'true' ? i : -1)).filter(i => i >= 0);
    expect(pressed()).toEqual([0]);
    expect(icons[2].getAttribute('aria-label')).toBe('Star'); // named in words, not by what's stored
    fireEvent.click(icons[2]);
    expect(pressed()).toEqual([2]);
    const active = screen.getByRole('switch', { name: 'Active' });
    expect(described(active)).toEqual(['Staff can see it.']);
    fireEvent.click(active);
    expect(described(active)).toEqual(['Inactive: staff don’t see it and it can’t be picked when granting points.']);
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls).toEqual([[
      { icon: 'excellence', label: 'Bring a friend', description: 'When they join', amount: 50, coreValueIds: [], active: false, staffCanRequest: false, requestLimit: 1 },
    ]]));
  });

  it('sends only what was changed on a reward: cost, stock, an emptied description and switched off — not its name, icon or RM value', async () => {
    api.rewards = [{ id: 'w-1', icon: 'gift', label: 'Coffee voucher', sub: 'Any drink', cost: 80, rmValue: '15.00', stock: 'in', category: 'other', active: true, waiting: 2 }];
    open('/settings/rewards/w-1/edit');
    type(await screen.findByRole('textbox', { name: 'Cost (points)' }), '120');
    type(screen.getByRole('combobox', { name: 'Stock' }), 'out');
    type(screen.getByRole('textbox', { name: 'Description' }), ' ');
    const active = screen.getByRole('switch', { name: 'Active' });
    fireEvent.click(active);
    expect(described(active)).toEqual(['Inactive: staff don’t see it in the catalogue. 2 already redeemed still need delivering.']);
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
    const points = screen.getByRole('textbox', { name: 'Points granted' });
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
    const points = screen.getByRole('textbox', { name: 'Points granted' });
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
    const cost = screen.getByRole('textbox', { name: 'Cost (points)' });
    type(screen.getByRole('textbox', { name: 'RM value' }), '800');
    type(cost, '100001');
    expect((cost as HTMLInputElement).value).toBe('100001');
    expect(described(cost)).toEqual(['What staff spend.', 'Use 1 to 100,000 points.']);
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
      expect(described(points()).pop(), path).toBe('Enter the points.');
      expect([points().getAttribute('aria-invalid'), screen.queryByRole('alert'), saveButton(button).disabled], path).toEqual(['false', null, true]);
      fireEvent.submit(saveButton(button).closest('form')!);
      type(points(), '50');
      expect(saveButton(button).disabled, path).toBe(false);
      page.unmount();
    }
    expect(api.createRule).not.toHaveBeenCalled();
    expect(api.createReward).not.toHaveBeenCalled();
  });

  it('says what the others that are on give or cost, to compare with — not the one being edited, nor with fewer than two', async () => {
    api.rules = [rule('r-1', 9000), rule('r-2', 20), rule('r-3', 1500), { ...rule('r-4', 5), active: false }];
    const edit = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('9000');
    expect(described(points())).toEqual(['Other rules give 20 to 1,500 points.']);
    edit.unmount();
    client.clear();
    api.rules = [rule('r-1', 9000), rule('r-2', 20)];
    const few = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('9000');
    expect(described(points())).toEqual([]);
    few.unmount();
    api.rewards = [80, 80, 80].map((cost, i) => ({ id: `w-${i}`, icon: 'gift', label: `Voucher ${i}`, sub: null, cost, rmValue: '1.00', stock: 'in', category: 'other', active: true }));
    open('/settings/rewards/new');
    expect(await screen.findByText('Other rewards cost 80 points.')).toBeInTheDocument();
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

// A reward's RM value (points-rewards.md BR-PTS-26 a–c, AC-PTS-31, 94): HR's only ("Staff never see this."). A new reward
// needs one; once set it can't be cleared; a reward made before release saves other changes without one (amber, Save on).
// Nothing typed yet or "15." is still being typed (grey, not an error); a real mistake is red and announced.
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
    const [hint, problem] = describedBy(rmBox());
    expect(hint.textContent).toBe('Staff never see this.');
    const line = problem?.firstElementChild as HTMLElement | null | undefined;
    return {
      text: line?.textContent?.trim() ?? null, tone: line ? TONE[line.style.color] ?? line.style.color : null,
      alert: screen.queryByRole('alert')?.textContent ?? null, invalid: rmBox().getAttribute('aria-invalid'),
    };
  };

  it('puts the RM value next to the cost, says staff never see it, and no longer suggests an RM figure in the description staff read', () => {
    open('/settings/rewards/new');
    expect(screen.getByText('What staff spend.')).toBeTruthy();
    expect(screen.getByText('Staff never see this.')).toBeTruthy();
    expect(rmBox().getAttribute('inputmode')).toBe('decimal');
    expect(rmBox().getAttribute('placeholder')).toBe('0.00');
    expect(screen.getByText('Staff see this under the name, e.g. “Any drink at the café”.')).toBeTruthy();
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
    expect(described(field())[0]).toBe('Staff see these with the rule.');
    fireEvent.focus(field());
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Select all shown (3)', 'Integrity', 'Kindness', 'Love']);
    fill();
    pick('Kindness', 'Integrity');
    expect(field().value).toBe('Integrity and Kindness');
    pick('Love');
    expect(described(field())).toEqual(['Staff see these with the rule.', 'Integrity\u00A0· Kindness\u00A0· Love']);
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
      expect(described(field())[1]).toMatch(/^No core values yet\./);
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
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load the core values.');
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
    expect(described(field())[1]).toBe(why);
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

describe('Settings — “Staff can request it for a colleague” on a rule’s form (ADR 0045; BR-PTS-164)', () => {
  const ask = () => screen.getByRole('switch', { name: 'Staff can request it for a colleague' });

  it('puts the switch right after Active, off on a new rule, says what each setting means, and sends it switched on', async () => {
    open('/settings/earning-rules/new');
    expect(screen.getAllByRole('switch')).toEqual([screen.getByRole('switch', { name: 'Active' }), ask()]);
    expect(ask()).not.toBeChecked();
    expect(described(ask())).toEqual(['Only those who grant points can give it.']);
    fireEvent.click(ask());
    expect(ask()).toBeChecked();
    expect(described(ask())).toEqual(['Someone who can grant that person points approves each one.']);
    fireEvent.click(screen.getByRole('switch', { name: 'Active' }));
    expect(described(ask())).toEqual(['Can’t be requested while the rule is inactive.']);
    fireEvent.click(screen.getByRole('switch', { name: 'Active' }));
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Love children');
    type(points(), '20');
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls).toEqual([[
      { icon: 'mission', label: 'Love children', description: null, amount: 20, coreValueIds: [], active: true, staffCanRequest: true, requestLimit: 1 },
    ]]));
  });

  it('opens a rule that allows requests with the switch on, and sends only that change when it is switched off — nothing for an older rule that never had it', async () => {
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
    type(points(), '60');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls[1]).toEqual(['r-2', { amount: 60 }]));
  });

  it('has no such switch, and no request limit, on a reward’s form', () => {
    open('/settings/rewards/new');
    expect(screen.getAllByRole('switch')).toEqual([screen.getByRole('switch', { name: 'Active' })]);
    expect(screen.queryByRole('switch', { name: 'Staff can request it for a colleague' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Request limit' })).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'Request limit' })).toBeNull();
  });
});

describe('Settings — a rule’s request limit (ADR 0049; BR-PTS-223; AC-PTS-255)', () => {
  const ask = () => screen.getByRole('switch', { name: 'Staff can request it for a colleague' });
  const limitBox = () => screen.getByRole('textbox', { name: 'Request limit' }) as HTMLInputElement;
  const choice = (name: 'A set number' | 'No limit') => within(screen.getByRole('radiogroup', { name: 'Request limit' })).getByRole('radio', { name });
  const picked = () => ['A set number', 'No limit'].filter(n => choice(n as 'No limit').getAttribute('aria-checked') === 'true');
  const OFF_HINT = 'Turn on requests to set a limit.';
  const SET_HINT = 'The most times one person may ask for the same colleague under this rule, each month.';
  async function newRule() {
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Help a colleague');
    type(points(), '10');
  }

  it('sits under the request switch, off with the reason while requests are off, and shows 1 on a new rule', async () => {
    await newRule();
    expect(ask().compareDocumentPosition(limitBox()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ask()).not.toBeChecked();
    expect(limitBox()).toBeDisabled();
    expect(limitBox()).toHaveValue('1');
    expect(described(limitBox())).toEqual([OFF_HINT]);
    expect(picked()).toEqual(['A set number']);
    for (const name of ['A set number', 'No limit'] as const) expect(choice(name)).toHaveAttribute('aria-disabled', 'true');
    // Off, it can't be changed.
    fireEvent.click(choice('No limit'));
    expect(picked()).toEqual(['A set number']);
    expect(saveButton('Add rule').disabled).toBe(false);
  });

  it('once requests are on, keeps what was typed and keeps Save off with the reason until it is a whole number from 1 to 31 — then sends it (AC-PTS-255)', async () => {
    await newRule();
    fireEvent.click(ask());
    expect(limitBox()).toBeEnabled();
    expect(described(limitBox())).toEqual([SET_HINT]);
    for (const [text, why] of [['0', 'Use 1 to 31.'], ['32', 'Use 1 to 31.'], ['2.5', 'Use a whole number.'], ['ten', 'Use a whole number.']]) {
      type(limitBox(), text);
      expect(limitBox(), text).toHaveValue(text);
      expect(described(limitBox()), text).toEqual([SET_HINT, why]);
      expect(screen.getByRole('alert'), text).toHaveTextContent(why);
      expect(limitBox(), text).toHaveAttribute('aria-invalid', 'true');
      expect(saveButton('Add rule').disabled, text).toBe(true);
    }
    // Nothing typed yet: said in grey, not as an error.
    type(limitBox(), '');
    expect(described(limitBox())).toEqual([SET_HINT, 'Enter the limit.']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(saveButton('Add rule').disabled).toBe(true);
    type(limitBox(), '10');
    expect(described(limitBox())).toEqual([SET_HINT]);
    expect(saveButton('Add rule').disabled).toBe(false);
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls).toEqual([[
      { icon: 'mission', label: 'Help a colleague', description: null, amount: 10, coreValueIds: [], active: true, staffCanRequest: true, requestLimit: 10 },
    ]]));
  });

  it('with No limit picked, turns the box off saying “No limit is set.”, keeps what was typed, lets Save on, and sends no limit (AC-PTS-255)', async () => {
    await newRule();
    fireEvent.click(ask());
    type(limitBox(), '0');
    expect(saveButton('Add rule').disabled).toBe(true);
    fireEvent.click(choice('No limit'));
    expect(picked()).toEqual(['No limit']);
    expect(limitBox()).toBeDisabled();
    expect(limitBox()).toHaveValue('0');
    expect(described(limitBox())).toEqual(['No limit is set.']);
    expect(saveButton('Add rule').disabled).toBe(false);
    // Back to a number: what was typed is there, and still wrong.
    fireEvent.click(choice('A set number'));
    expect(limitBox()).toHaveValue('0');
    expect(saveButton('Add rule').disabled).toBe(true);
    fireEvent.click(choice('No limit'));
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls[0][0]).toMatchObject({ staffCanRequest: true, requestLimit: null }));
  });

  it('switching requests off shows the saved limit again, never holds Save off, and saves it as saved with requests off (AC-PTS-255)', async () => {
    api.rules = [{ ...rule('r-1'), staffCanRequest: true, requestLimit: 5 }];
    open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(limitBox()).toHaveValue('5');
    type(limitBox(), '0');
    expect(saveButton('Save').disabled).toBe(true);
    fireEvent.click(ask());
    expect(limitBox()).toHaveValue('5');
    expect(limitBox()).toBeDisabled();
    expect(described(limitBox())).toEqual([OFF_HINT]);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(saveButton('Save').disabled).toBe(false);
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { staffCanRequest: false }]]));
  });

  it('shows a rule saved with no limit as No limit — off while requests are off — and sends only a changed limit', async () => {
    api.rules = [{ ...rule('r-1'), staffCanRequest: false, requestLimit: null }, { ...rule('r-2'), staffCanRequest: true, requestLimit: null }];
    const first = open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(picked()).toEqual(['No limit']);
    expect(limitBox()).toBeDisabled();
    expect(described(limitBox())).toEqual([OFF_HINT]);
    first.unmount();
    open('/settings/earning-rules/r-2/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(picked()).toEqual(['No limit']);
    expect(described(limitBox())).toEqual(['No limit is set.']);
    fireEvent.click(choice('A set number'));
    // The box still holds 1 under No limit.
    expect(limitBox()).toHaveValue('1');
    type(limitBox(), ' 10 ');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-2', { requestLimit: 10 }]]));
  });

  it('sends nothing about the limit when an older rule without one is saved for another change', async () => {
    api.rules = [{ ...rule('r-1'), staffCanRequest: true }];
    open('/settings/earning-rules/r-1/edit');
    await screen.findByDisplayValue('A saved rule');
    expect(limitBox()).toHaveValue('1');
    expect(picked()).toEqual(['A set number']);
    type(points(), '60');
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateRule.mock.calls).toEqual([['r-1', { amount: 60 }]]));
  });
});
