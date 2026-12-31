import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → HRMS → Staff notices (staff-noticeboard.md §19, 20, 22; BR-NB-29, 109 to 114, 129, 133; AC-NB-112, 113, 124,
// 127, 129; ADR 0075): "Keep in Latest for [7] days", then a switch per system kind — saved at once — and, under New
// enrolments while it's on, "Pin for [3] days". What's typed is kept as typed, never rounded. A failed load offers Retry
// instead of defaults shown as if saved. Only the settings API is faked; the page runs for real. Who may change them and
// what the server does with them: the backend's hr.noticeKinds.test.ts.

const api = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>,
  fetchSettings: vi.fn(),
  patchSetting: vi.fn(async (key: string, value: unknown) => ({ key, value })),
}));
vi.mock('../../api/settings.js', () => ({ fetchSettings: () => api.fetchSettings(), patchSetting: api.patchSetting }));
const toasts = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { toasts.push(a); } }) }));

const { default: StaffNoticesSettingsPage } = await import('../../pages/settings/StaffNoticesSettingsPage.js');

beforeEach(() => {
  api.settings = {};
  api.fetchSettings.mockReset();
  api.fetchSettings.mockImplementation(async () => api.settings);
  api.patchSetting.mockReset();
  api.patchSetting.mockImplementation(async (key: string, value: unknown) => ({ key, value }));
  toasts.length = 0;
});

const open = async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StaffNoticesSettingsPage /></QueryClientProvider>);
  return await screen.findByLabelText('Keep in Latest for') as HTMLInputElement;
};
const pinField = () => screen.queryByLabelText('Pin for') as HTMLInputElement | null;
const switches = () => screen.getAllByRole('switch').map(s => [s.getAttribute('aria-label'), s.getAttribute('aria-checked')]);
const toggle = (name: string) => screen.getByRole('switch', { name });
const saveOf = (field: HTMLInputElement) => within(field.closest('form')!).getByRole('button', { name: /^(Save|Saving…)$/ }) as HTMLButtonElement;
const type = (field: HTMLInputElement, value: string) => fireEvent.change(field, { target: { value } });

describe('Settings → Staff notices — what goes on the board', () => {
  it('shows “Keep in Latest for” 7 days and “Pin for” 3 days when nothing was saved, and saved values as they are — 30 and 4 (AC-NB-124, 127, 129)', async () => {
    expect((await open()).value).toBe('7');
    expect(pinField()!.value).toBe('3');
    cleanup();
    api.settings = { staff_notice_show_days: 30, school_news_show_days: 4 };
    expect((await open()).value).toBe('30');
    expect(pinField()!.value).toBe('4');
  });

  it('shows the five switches — “Annual bonus published” after “Team pool published” — each on unless saved off; a school that had switched new enrolments off sees it off (AC-NB-112, 113; BR-NB-151)', async () => {
    await open();
    expect(switches()).toEqual([
      ['New enrolments', 'true'], ['Team pool published', 'true'], ['Annual bonus published', 'true'], ['Booked school visits', 'true'], ['Upcoming events', 'true'],
    ]);
    cleanup();
    api.settings = { school_news_enrolments: false };
    await open();
    expect(switches()[0]).toEqual(['New enrolments', 'false']);
    expect(switches().slice(1).every(([, on]) => on === 'true')).toBe(true);
    // How long a new post is pinned means nothing while new enrolments aren't posted.
    expect(pinField()).toBeNull();
  });

  it('saves a switch at once as off or on, shown in its new place before the answer comes, with no toast (BR-NB-112)', async () => {
    let answer!: () => void;
    api.patchSetting.mockImplementationOnce(() => new Promise(done => { answer = () => done({ key: 'notice_board_visits', value: false }); }));
    await open();
    fireEvent.click(toggle('Booked school visits'));
    await waitFor(() => expect(toggle('Booked school visits')).toHaveAttribute('aria-checked', 'false'));
    expect(api.patchSetting).toHaveBeenCalledWith('notice_board_visits', false);
    api.settings = { notice_board_visits: false };
    answer();
    await waitFor(() => expect(api.fetchSettings).toHaveBeenCalledTimes(2)); // the settings and the board are read again
    expect(toggle('Booked school visits')).toHaveAttribute('aria-checked', 'false');
    api.settings = { notice_board_visits: false, school_news_enrolments: false };
    fireEvent.click(toggle('New enrolments'));
    await waitFor(() => expect(api.patchSetting).toHaveBeenLastCalledWith('school_news_enrolments', false));
    await waitFor(() => expect(pinField()).toBeNull());
    expect(toasts).toEqual([]);
  });

  it('puts a switch back and says so when the save fails', async () => {
    api.patchSetting.mockRejectedValueOnce(new Error('Network down'));
    await open();
    fireEvent.click(toggle('Team pool published'));
    await waitFor(() => expect(toasts).toEqual([['Couldn’t switch off Team pool published.', 'error']]));
    expect(toggle('Team pool published')).toHaveAttribute('aria-checked', 'true');
  });
});

describe('Settings → Staff notices — what it doesn’t restate', () => {
  it('says nothing about first days more than 30 days past, even with New enrolments on — that rule is said by Announce to staff on the enrolment form (AC-NB-145)', async () => {
    await open();
    expect(toggle('New enrolments').getAttribute('aria-checked')).toBe('true');
    expect(pinField()).not.toBeNull(); // the New enrolments part is open
    expect(document.body.textContent).not.toMatch(/first day|days (ago|past)|isn’t announced|aren’t announced/i);
  });
});

describe('Settings → Staff notices — the days', () => {
  it('keeps a wrong value as typed, says why and keeps Save off until it’s fixed — 1 to 365 for Latest, 1 to 30 to pin (AC-NB-79)', async () => {
    const latest = await open();
    for (const [field, typed, reason] of [
      [latest, '0', 'Use 1 to 365 days.'], [latest, '366', 'Use 1 to 365 days.'], [latest, '2.5', 'Use a whole number of days.'],
      [pinField()!, '31', 'Use 1 to 30 days.'], [pinField()!, 'four', 'Use a whole number of days.'], [pinField()!, '', 'Enter a number of days.'],
    ] as const) {
      type(field, typed);
      expect(field.value, typed).toBe(typed);
      expect(within(field.closest('form')!).getByText(reason), typed).toBeTruthy();
      expect(saveOf(field).disabled, typed).toBe(true);
      fireEvent.submit(field.closest('form')!);
      expect(api.patchSetting, typed).not.toHaveBeenCalled();
    }
    expect(pinField()!.getAttribute('aria-invalid')).toBe('false'); // empty = not filled in yet, not an error
    type(latest, '365');
    expect(saveOf(latest).disabled).toBe(false);
  });

  it('keeps Save on when nothing changed — pressing it just says Saved and sends nothing', async () => {
    const latest = await open();
    fireEvent.click(saveOf(latest));
    expect(toasts).toEqual([['Saved']]);
    expect(api.patchSetting).not.toHaveBeenCalled();
  });

  it('saves a new number of days as a number, keeps it in the field and says Saved', async () => {
    await open();
    const pin = pinField()!;
    type(pin, '5');
    api.settings = { school_news_show_days: 5 };
    fireEvent.click(saveOf(pin));
    await waitFor(() => expect(toasts).toEqual([['Saved']]));
    expect(api.patchSetting).toHaveBeenCalledWith('school_news_show_days', 5);
    expect(pinField()!.value).toBe('5');
    const latest = screen.getByLabelText('Keep in Latest for') as HTMLInputElement;
    type(latest, '14');
    fireEvent.click(saveOf(latest));
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledWith('staff_notice_show_days', 14));
  });

  it('shows the server’s reason when a save is refused, keeping what was typed', async () => {
    api.patchSetting.mockRejectedValueOnce(new Error('You don’t have permission to change this setting.'));
    const latest = await open();
    type(latest, '9');
    fireEvent.click(saveOf(latest));
    expect(await screen.findByText('You don’t have permission to change this setting.')).toBeTruthy();
    expect(latest.value).toBe('9');
    expect(toasts).toEqual([]);
  });

  it('offers Retry when the settings can’t be loaded, rather than showing 7 days and every switch on as if saved', async () => {
    api.fetchSettings.mockRejectedValueOnce(new Error('Network down'));
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StaffNoticesSettingsPage /></QueryClientProvider>);
    expect(await screen.findByText('Couldn’t load these settings.')).toBeTruthy();
    expect(screen.queryByLabelText('Keep in Latest for')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    api.settings = { staff_notice_show_days: 6 };
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect((await screen.findByLabelText('Keep in Latest for') as HTMLInputElement).value).toBe('6');
  });
});
