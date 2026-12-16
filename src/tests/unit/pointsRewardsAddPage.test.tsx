import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → Points & rewards → Add / edit an earning rule or a reward: the points box keeps exactly what was typed
// (never clamped), says what's wrong under it — tied to the box for screen readers — and keeps Save off until it's
// within the server's limits (points-rewards.md; app rule "never silently change what the user typed"). The points
// requests are faked (no server here); the page renders for real.

const api = vi.hoisted(() => ({
  rules: [] as unknown[],
  rewards: [] as unknown[],
  createRule: vi.fn(async (_d: unknown) => ({ id: 'new' })),
  createReward: vi.fn(async (_d: unknown) => ({ id: 'new' })),
  updateRule: vi.fn(async (_id: string, _d: unknown) => ({ id: 'x' })),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchEarningRules: async () => api.rules,
  fetchRewardCatalog: async () => api.rewards,
  createRule: api.createRule,
  createReward: api.createReward,
  updateRule: api.updateRule,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PointsRewardsAddPage } = await import('../../pages/settings/PointsRewardsAddPage.js');

function open(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/settings/points-rewards/add/:kind" element={<PointsRewardsAddPage />} />
          <Route path="/settings/points-rewards/edit/:kind/:id" element={<PointsRewardsAddPage />} />
          <Route path="*" element={<p>Left the form</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const saveButton = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
/** The reason shown for the points box, read the way a screen reader finds it: through aria-describedby. */
const describedReason = (box: HTMLElement) => {
  const id = box.getAttribute('aria-describedby');
  return id ? document.getElementById(id)?.textContent ?? null : null;
};

beforeEach(() => {
  api.rules = []; api.rewards = [];
  api.createRule.mockClear(); api.createReward.mockClear(); api.updateRule.mockClear();
});

describe('Settings — the points box on an earning rule or a reward', () => {
  it('keeps what was typed in a rule’s points, shows why it can’t be saved, and keeps Save off', async () => {
    open('/settings/points-rewards/add/rule');
    type(screen.getByPlaceholderText('Complete a mission'), 'Complete a mission');
    const points = screen.getByRole('textbox', { name: 'Points granted' });
    expect(saveButton('Save rule').disabled).toBe(false); // starts at 50 — fine

    for (const [text, reason] of [
      ['10001', 'Use 1 to 10,000 points.'], ['0', 'Use 1 to 10,000 points.'], ['1.5', 'Use a whole number.'],
      ['abc', 'Use a whole number.'], ['', 'Enter the points.'],
    ] as const) {
      type(points, text);
      expect((points as HTMLInputElement).value, text).toBe(text);
      expect(screen.getByRole('alert').textContent, text).toBe(reason);
      expect(describedReason(points), text).toBe(reason);
      expect(points.getAttribute('aria-invalid'), text).toBe('true');
      expect(saveButton('Save rule').disabled, text).toBe(true);
    }
    fireEvent.click(saveButton('Save rule'));
    expect(api.createRule).not.toHaveBeenCalled();
  });

  it('takes a rule worth exactly 10,000 points: the reason goes and Save sends that number', async () => {
    open('/settings/points-rewards/add/rule');
    type(screen.getByPlaceholderText('Complete a mission'), 'Run the open day');
    const points = screen.getByRole('textbox', { name: 'Points granted' });
    type(points, '10001');
    type(points, '10000');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(points.getAttribute('aria-describedby')).toBeNull();
    expect(points.getAttribute('aria-invalid')).toBe('false');
    fireEvent.click(saveButton('Save rule'));
    await waitFor(() => expect(api.createRule).toHaveBeenCalledTimes(1));
    expect(api.createRule.mock.calls[0][0]).toMatchObject({ label: 'Run the open day', amount: 10_000 });
  });

  it('refuses a reward costing more than 100,000 points, keeping the number as typed', async () => {
    open('/settings/points-rewards/add/reward');
    type(screen.getByPlaceholderText('Coffee voucher'), 'Weekend away');
    const cost = screen.getByRole('textbox', { name: 'Cost (points)' });
    type(cost, '100001');
    expect((cost as HTMLInputElement).value).toBe('100001');
    expect(describedReason(cost)).toBe('Use 1 to 100,000 points.');
    expect(saveButton('Save reward').disabled).toBe(true);
    type(cost, '100000');
    expect(saveButton('Save reward').disabled).toBe(false);
  });

  it('opens a saved rule worth more than 10,000 points as it was saved — not cut down — with the reason and Save off', async () => {
    api.rules = [{
      id: 'r-big', icon: 'star', label: 'Old big rule', description: null, amount: 20_000, category: 'mission',
      active: true, createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-01T02:00:00Z',
    }];
    open('/settings/points-rewards/edit/rule/r-big');
    const points = await screen.findByDisplayValue('20000');
    expect(describedReason(points)).toBe('Use 1 to 10,000 points.');
    expect(saveButton('Save changes').disabled).toBe(true);
  });
});
