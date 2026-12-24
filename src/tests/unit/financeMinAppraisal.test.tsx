import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → Finance Targets — the two minimum average appraisals staff see as needed on the pool pages (ADR 0066;
// display only). A whole number from 1 to 100; Save is on whenever the value is valid, and anything else is flagged in
// red with Save off — never silently changed. Only the settings read and save are faked.

const api = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>,
  saved: [] as [string, unknown][],
}));
vi.mock('../../api/settings.js', async orig => ({
  ...(await orig<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => api.settings,
  patchSetting: async (key: string, value: unknown) => { api.saved.push([key, value]); return { key, value }; },
}));
const { default: FinanceSettingsPage } = await import('../../pages/FinanceSettingsPage.js');

const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <FinanceSettingsPage />
  </QueryClientProvider>,
);
const card = (title: string) => screen.getByRole('heading', { level: 2, name: title }).parentElement!;
const field = (title: string) => card(title).querySelector('input')!;
/** The settings arrive, so the field holds its value (the page's first render can be slow on a busy machine). */
const loaded = (title: string, value: string) => waitFor(() => expect(field(title).value).toBe(value), { timeout: 5000 });
const saveOn = (title: string) => !card(title).querySelector('button')!.disabled;

beforeEach(() => { api.settings = { profit_share_min_appraisal: 75 }; api.saved = []; });

describe('Finance Targets — the minimum average appraisal for each pool (ADR 0066)', () => {
  it('shows the saved minimum for profit sharing (75) and 60 for the annual bonus when none is saved', async () => {
    open();
    await loaded('Profit Share Minimum Appraisal', '75');
    expect(field('Annual Bonus Minimum Appraisal').value).toBe('60');
    expect(saveOn('Profit Share Minimum Appraisal')).toBe(true);
  });

  it('flags 0, 101, 60.5, “sixty” and an emptied box in red with “Use a whole number from 1 to 100.” and Save off — keeping what was typed', async () => {
    open();
    const title = 'Profit Share Minimum Appraisal';
    await loaded(title, '75');
    for (const bad of ['0', '101', '60.5', 'sixty', '']) {
      fireEvent.change(field(title), { target: { value: bad } });
      expect(field(title).value, bad).toBe(bad);
      expect(card(title).querySelector('[role=alert]')?.textContent, bad).toBe('Use a whole number from 1 to 100.');
      expect(field(title).getAttribute('aria-invalid'), bad).toBe('true');
      expect(saveOn(title), bad).toBe(false);
    }
    expect(api.saved).toEqual([]);
  });

  it('saves a valid minimum as a number under its own setting — 80 for the annual bonus — and says “Saved”', async () => {
    open();
    const title = 'Annual Bonus Minimum Appraisal';
    await loaded(title, '60');
    fireEvent.change(field(title), { target: { value: '80' } });
    expect(card(title).querySelector('[role=alert]')).toBeNull();
    fireEvent.click(card(title).querySelector('button')!);
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(api.saved).toEqual([['annual_bonus_min_appraisal', 80]]);
  });
});
