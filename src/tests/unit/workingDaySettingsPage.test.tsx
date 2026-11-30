import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → Working day: only the default lunch break. A branch's opening hours moved to Settings → Company →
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

const { default: WorkingDaySettingsPage } = await import('../../pages/settings/WorkingDaySettingsPage.js');

beforeEach(() => { api.fetchSettings.mockClear(); });

describe('Settings → Working day', () => {
  it('shows only the default lunch break — no opening hours, even when branches have them', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><WorkingDaySettingsPage /></QueryClientProvider>);
    expect(await screen.findByLabelText('Default lunch break')).toBeTruthy();
    expect(screen.queryByText(/opening hours/i)).toBeNull();
    expect(screen.queryByText('Skudai')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByLabelText('Opens')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mon' })).toBeNull();
    expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual(['Save']);
  });
});
