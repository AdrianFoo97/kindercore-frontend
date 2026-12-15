import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → Students → School news: "Show school news for [4] days [Save]" (staff-noticeboard.md §16, BR-NB-77, AC-NB-78
// and 79). What's typed is kept as typed, never rounded: a wrong value shows its reason and Save stays off; a valid value
// keeps Save on even unchanged (which just says Saved and sends nothing); a saved value stays in the field. A failed load
// offers Retry instead of showing defaults as if saved. Only the settings API is faked; the page runs for real.
// The server's own checks: the backend's hr.staffNoticesSchoolNews.test.ts.

const api = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>,
  fetchSettings: vi.fn(),
  patchSetting: vi.fn(async (key: string, value: unknown) => ({ key, value })),
}));
vi.mock('../../api/settings.js', () => ({ fetchSettings: () => api.fetchSettings(), patchSetting: api.patchSetting }));
const toasts = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { toasts.push(a); } }) }));

const { default: SchoolNewsSettingsPage } = await import('../../pages/settings/SchoolNewsSettingsPage.js');

beforeEach(() => {
  api.settings = {};
  api.fetchSettings.mockReset();
  api.fetchSettings.mockImplementation(async () => api.settings);
  api.patchSetting.mockClear();
  toasts.length = 0;
});

const open = async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SchoolNewsSettingsPage /></QueryClientProvider>);
  return await screen.findByLabelText('Show school news for') as HTMLInputElement;
};
const saveButton = () => screen.getByRole('button', { name: /^(Save|Saving…)$/ }) as HTMLButtonElement;
const type = (field: HTMLInputElement, value: string) => fireEvent.change(field, { target: { value } });

describe('Settings → School news — how long posts show', () => {
  it('shows 4 days when the school has never saved a period (AC-NB-78)', async () => {
    expect((await open()).value).toBe('4');
    expect(saveButton().disabled).toBe(false);
  });

  it('shows the saved period', async () => {
    api.settings = { school_news_show_days: 12 };
    expect((await open()).value).toBe('12');
  });

  it('keeps a wrong value as typed, says why and keeps Save off until it’s fixed (AC-NB-79)', async () => {
    const field = await open();
    for (const [typed, reason] of [
      ['0', 'Use 1 to 30 days.'], ['31', 'Use 1 to 30 days.'], ['2.5', 'Use a whole number of days.'], ['four', 'Use a whole number of days.'],
      ['0x5', 'Use a whole number of days.'], ['', 'Enter a number of days.'],
    ] as const) {
      type(field, typed);
      expect(field.value, typed).toBe(typed);
      expect(screen.getByText(reason), typed).toBeTruthy();
      expect(saveButton().disabled, typed).toBe(true);
      fireEvent.submit(field.closest('form')!);
      expect(api.patchSetting, typed).not.toHaveBeenCalled();
    }
    expect(field.getAttribute('aria-invalid')).toBe('false'); // empty = not filled in yet, not an error
    type(field, '31');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    type(field, '30');
    expect(saveButton().disabled).toBe(false);
    expect(screen.queryByText('Use 1 to 30 days.')).toBeNull();
  });

  it('keeps Save on when nothing changed — pressing it just says Saved and sends nothing (AC-NB-79)', async () => {
    api.settings = { school_news_show_days: 7 };
    await open();
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());
    expect(toasts).toEqual([['Saved']]);
    expect(api.patchSetting).not.toHaveBeenCalled();
  });

  it('saves a new period as a number and keeps it in the field', async () => {
    const field = await open();
    type(field, '1');
    api.settings = { school_news_show_days: 1 }; // what the server has once saved
    fireEvent.click(saveButton());
    await waitFor(() => expect(toasts).toEqual([['Saved']]));
    expect(api.patchSetting).toHaveBeenCalledWith('school_news_show_days', 1);
    expect(field.value).toBe('1');
    await waitFor(() => expect(api.fetchSettings).toHaveBeenCalledTimes(2)); // reloaded
    expect((screen.getByLabelText('Show school news for') as HTMLInputElement).value).toBe('1');
  });

  it('shows the server’s reason when a save is refused, keeping what was typed', async () => {
    api.patchSetting.mockRejectedValueOnce(new Error('Use 1 to 30 days.'));
    const field = await open();
    type(field, '9');
    fireEvent.click(saveButton());
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Use 1 to 30 days.');
    expect(field.value).toBe('9');
    expect(toasts).toEqual([]);
  });

  it('offers Retry when the settings can’t be loaded, rather than showing 4 days as if it were saved', async () => {
    api.fetchSettings.mockRejectedValueOnce(new Error('Network down'));
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SchoolNewsSettingsPage /></QueryClientProvider>);
    expect(await screen.findByText('Couldn’t load these settings.')).toBeTruthy();
    expect(screen.queryByLabelText('Show school news for')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    api.settings = { school_news_show_days: 6 };
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect((await screen.findByLabelText('Show school news for') as HTMLInputElement).value).toBe('6');
  });
});
