import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → Lunch break (was Working day; FB-126, ADR 0053): only the school's default lunch length, whole-school HR's. A
// branch's opening hours moved to Settings → Company →
// Branches (requirement docs/requirements/branches.md, AC-BRANCH-1) — so a planner who isn't an admin is never shown
// an opening-hours form they can't save. Only the settings API is faked; the page runs for real.

const api = vi.hoisted(() => ({
  fetchSettings: vi.fn(async () => ({
    planner_lunch_minutes: 45,
    company_branches: [{ id: 'b1', name: 'Skudai', address: '1 Jalan Skudai', openDays: [0, 1, 2, 3], openMinute: 540, closeMinute: 720 }],
  })),
  patchSetting: vi.fn(async (key: string, value: unknown) => ({ key, value })),
}));
vi.mock('../../api/settings.js', () => api);
const toasts = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { toasts.push(a); } }) }));

const { default: WorkingDaySettingsPage } = await import('../../pages/settings/WorkingDaySettingsPage.js');

beforeEach(() => { api.fetchSettings.mockClear(); api.patchSetting.mockClear(); toasts.length = 0; });

describe('Settings → Lunch break', () => {
  it('is titled Lunch break and shows only the default lunch length, for anyone without their own — no opening hours, even when branches have them', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><WorkingDaySettingsPage /></QueryClientProvider>);
    expect(await screen.findByLabelText('Default lunch break')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lunch break');
    expect(screen.getByText('Used for anyone whose staff record doesn’t set their own.')).toBeTruthy();
    expect(screen.queryByText(/Planner: Details → Teachers/)).toBeNull();
    expect(screen.queryByText(/opening hours/i)).toBeNull();
    expect(screen.queryByText('Skudai')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByLabelText('Opens')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mon' })).toBeNull();
    expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual(['Save']);
  });

  // Settings → Lunch break follows the house rules:
  // Save on whenever the value is valid, an unchanged Save sends nothing, and what they typed is never overwritten.
  const open = async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><WorkingDaySettingsPage /></QueryClientProvider>);
    const input = await screen.findByLabelText('Default lunch break') as HTMLInputElement;
    return { client, input, save: () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement };
  };

  it('opens with the saved value — never blank — and keeps Save on while nothing changed; Save then sends nothing and says Saved', async () => {
    const { input, save } = await open();
    expect(input.value).toBe('45');
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    expect(api.patchSetting).not.toHaveBeenCalled();
    expect(toasts).toEqual([['Saved']]);
  });

  it('turns Save off with the reason while the value isn’t valid, keeping exactly what was typed', async () => {
    const { input, save } = await open();
    for (const [typed, reason] of [['', 'Enter the lunch break in minutes.'], ['4.5', 'Use a whole number of minutes.'], ['300', 'At most 240 minutes.']]) {
      fireEvent.change(input, { target: { value: typed } });
      expect(input.value, typed).toBe(typed);
      expect(save().disabled, typed).toBe(true);
      expect(screen.getByRole('alert').textContent, typed).toBe(reason);
    }
    fireEvent.submit(input.form!);
    expect(api.patchSetting).not.toHaveBeenCalled();
  });

  it('saves a changed value, and settings coming back from the server never overwrite what is being typed', async () => {
    const { client, input, save } = await open();
    fireEvent.change(input, { target: { value: '30' } });
    fireEvent.click(save());
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledWith('planner_lunch_minutes', 30));
    await waitFor(() => expect(toasts).toEqual([['Saved']]));
    // They type again while the settings come back from the server — changed meanwhile by someone else (60).
    fireEvent.change(input, { target: { value: '50' } });
    api.fetchSettings.mockResolvedValueOnce({ planner_lunch_minutes: 60, company_branches: [] } as never);
    await act(async () => { await client.refetchQueries({ queryKey: ['settings'] }); await new Promise(r => setTimeout(r, 0)); });
    expect(input.value).toBe('50');
  });
});
