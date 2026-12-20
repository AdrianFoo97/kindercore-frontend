import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// Settings → Earning rules / Rewards → add or edit one: the child-safety hint on a rule (BR-PTS-41, AC-PTS-35); the points
// box keeps exactly what was typed (never clamped), says what's wrong under it — tied to the box for screen readers — and
// keeps Save off until it's within the server's limits (points-rewards.md; app rule "never silently change what the user
// typed"); a reward's RM value; what's sent. Getting in and out of the form is pointsItemPage.test.tsx. The points requests
// are faked (no server here); the page renders for real.

const api = vi.hoisted(() => ({
  rules: [] as unknown[],
  rewards: [] as unknown[],
  createRule: vi.fn(async (_d: unknown) => ({ id: 'new' })),
  createReward: vi.fn(async (_d: unknown) => ({ id: 'new' })),
  updateRule: vi.fn(async (_id: string, _d: unknown) => ({ id: 'x' })),
  updateReward: vi.fn(async (_id: string, _d: unknown) => ({ id: 'x' })),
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
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: PointsItemPage } = await import('../../pages/settings/points/PointsItemPage.js');

function open(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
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
  id, icon: 'star', label: 'A saved rule', description: null, amount, category: 'mission', active: true,
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
});
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const saveButton = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
/** What a screen reader reads after a box's name, through aria-describedby: its hint, then what's wrong with it. */
const describedBy = (box: HTMLElement) => (box.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
  .map(id => document.getElementById(id) as HTMLElement);
const described = (box: HTMLElement) => describedBy(box).map(el => el.textContent?.trim());

beforeEach(() => {
  api.rules = []; api.rewards = [];
  api.createRule.mockClear(); api.createReward.mockClear(); api.updateRule.mockClear();
  api.createReward.mockImplementation(async () => ({ id: 'new' }));
  api.updateReward.mockClear(); api.toast.mockClear();
});

describe('Settings — an earning rule’s or a reward’s form', () => {
  it('always shows the child-safety hint with the activity on a rule’s form — adding and editing — and not on a reward’s (AC-PTS-35)', async () => {
    const HINT = 'Don’t reward having no incidents, complaints or sick days. It stops people reporting. Reward reporting and training instead.';
    api.rules = [rule('r-1')];
    for (const path of ['/settings/earning-rules/new', '/settings/earning-rules/r-1/edit']) {
      const page = open(path);
      const activity = await screen.findByRole('textbox', { name: 'Activity' });
      type(activity, 'No incidents this term');
      expect(described(activity), path).toEqual([HINT]);
      // Advice only: it doesn't stop a save.
      expect(saveButton(path.endsWith('new') ? 'Add rule' : 'Save').disabled, path).toBe(false);
      page.unmount();
    }
    open('/settings/rewards/new');
    expect(document.body.textContent).not.toContain('incidents');
  });

  it('keeps the button off without a name — nothing, or only spaces — saying why in grey, not as an error', () => {
    for (const [path, label, why, button] of [
      ['/settings/earning-rules/new', 'Activity', 'Enter the activity.', 'Add rule'], ['/settings/rewards/new', 'Reward name', 'Enter the reward’s name.', 'Add reward'],
    ]) {
      const page = open(path);
      const name = screen.getByRole('textbox', { name: label });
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

  it('sends a new rule exactly as filled in: icon, name without spaces around it, category, description and switched off', async () => {
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), '  Bring a friend ');
    type(screen.getByRole('combobox', { name: 'Category' }), 'referral');
    type(screen.getByRole('textbox', { name: 'Description' }), 'When they join');
    const icons = within(screen.getByRole('group', { name: 'Icon' })).getAllByRole('button');
    const pressed = () => icons.map((b, i) => (b.getAttribute('aria-pressed') === 'true' ? i : -1)).filter(i => i >= 0);
    expect(pressed()).toEqual([0]);
    fireEvent.click(icons[2]);
    expect(pressed()).toEqual([2]);
    const active = screen.getByRole('switch', { name: 'Active' });
    expect(described(active)).toEqual(['Staff can see it.']);
    fireEvent.click(active);
    expect(described(active)).toEqual(['Inactive: staff don’t see it and it can’t be picked when granting points.']);
    fireEvent.click(saveButton('Add rule'));
    await waitFor(() => expect(api.createRule.mock.calls).toEqual([[
      { icon: icons[2].title, label: 'Bring a friend', category: 'referral', description: 'When they join', amount: 50, active: false },
    ]]));
  });

  it('sends a reward’s changes exactly as filled in: cost, stock, an emptied description and switched off', async () => {
    api.rewards = [{ id: 'w-1', icon: 'gift', label: 'Coffee voucher', sub: 'Any drink', cost: 80, rmValue: '15.00', stock: 'in', category: 'other', active: true }];
    open('/settings/rewards/w-1/edit');
    type(await screen.findByRole('textbox', { name: 'Cost (points)' }), '120');
    type(screen.getByRole('combobox', { name: 'Stock' }), 'out');
    type(screen.getByRole('textbox', { name: 'Description' }), ' ');
    const active = screen.getByRole('switch', { name: 'Active' });
    fireEvent.click(active);
    expect(described(active)).toEqual(['Inactive: staff don’t see it in the catalogue.']);
    fireEvent.click(saveButton('Save'));
    await waitFor(() => expect(api.updateReward.mock.calls).toEqual([
      ['w-1', { icon: 'gift', label: 'Coffee voucher', sub: null, cost: 120, stock: 'out', active: false, rmValue: '15.00' }],
    ]));
  });

  it('keeps the form and what was typed when saving a rule fails, says so, and it can be tried again', async () => {
    api.createRule.mockImplementationOnce(async () => { throw new ApiError('Something went wrong', 500); });
    open('/settings/earning-rules/new');
    type(screen.getByRole('textbox', { name: 'Activity' }), 'Bring a friend');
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
    expect(saveButton('Add rule').disabled).toBe(false); // starts at 50 — fine

    for (const [text, reason] of [
      ['10001', 'Use 1 to 10,000 points.'], ['0', 'Use 1 to 10,000 points.'], ['1.5', 'Use a whole number.'],
      ['abc', 'Use a whole number.'], ['', 'Enter the points.'],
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
