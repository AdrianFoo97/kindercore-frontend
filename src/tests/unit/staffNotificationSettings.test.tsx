import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { NotificationEventSetting } from '../../api/notifications.js';

// Notification settings, saved on each tap (code review 2026-12-31) — the staff app's My profile → Notifications and the
// admin desktop's My Notifications share the choices. The staff page: a heading over one white card per area, each
// notice one row that is a switch, named by the notice and described by what it's for. Both pages: no Save button — a
// tap sends the ones now off; a save that fails flips the choice back and says so in an alert line; the last tap wins.
// The pages run for real; only the server is faked.

const server = vi.hoisted(() => ({ events: [] as NotificationEventSetting[], save: vi.fn() }));
vi.mock('../../api/notifications.js', async orig => ({
  ...(await orig<typeof import('../../api/notifications.js')>()),
  fetchNotificationSettings: async () => ({ events: server.events }),
  saveNotificationSettings: (muted: string[]) => server.save(muted),
}));
const { default: TeacherNotificationSettingsPage } = await import('../../pages/TeacherNotificationSettingsPage.js');
const { default: NotificationSettingsPage } = await import('../../pages/settings/NotificationSettingsPage.js');

const FAILED = 'Couldn’t save that change. Check your connection and try again.';
const ev = (kind: string, category: string, label: string, enabled: boolean): NotificationEventSetting => ({
  kind, category, label, description: `About ${label.toLowerCase()}`, from: ['Your own work'], enabled,
});
const open = (page: JSX.Element = <TeacherNotificationSettingsPage />) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter>{page}</MemoryRouter>
  </QueryClientProvider>,
);
/** Each switch as [its name, on?]. */
const switches = (inside: HTMLElement = document.body) =>
  within(inside).getAllByRole('switch').map(s => [s.textContent?.replace(/About .*/, ''), s.getAttribute('aria-checked')]);
const answer = (muted: string[]) => ({ events: server.events.map(e => ({ ...e, enabled: !muted.includes(e.kind) })) });

beforeEach(() => {
  server.events = [ev('leave.approved', 'Leave', 'Leave approved', true), ev('leave.declined', 'Leave', 'Leave declined', false), ev('points.got', 'Points', 'Points received', true)];
  server.save.mockReset();
  server.save.mockImplementation(async (muted: string[]) => answer(muted));
});
afterEach(cleanup);

describe('Staff Notifications settings', () => {
  it('shows each area under its heading, every notice a switch that says whether it is on, named by the notice and described by what it is for', async () => {
    open();
    const leave = (await screen.findByRole('heading', { level: 2, name: 'Leave' })).closest('section')!;
    expect(switches(leave)).toEqual([['Leave approved', 'true'], ['Leave declined', 'false']]);
    expect(switches(screen.getByRole('heading', { level: 2, name: 'Points' }).closest('section')!)).toEqual([['Points received', 'true']]);
    const approved = screen.getByRole('switch', { name: 'Leave approved' });
    expect(document.getElementById(approved.getAttribute('aria-describedby')!)?.textContent).toBe('About leave approved');
  });

  it('saves a tap at once — the ones now off are sent — with no Save button', async () => {
    open();
    fireEvent.click(await screen.findByRole('switch', { name: 'Leave approved' }));
    expect(screen.getByRole('switch', { name: 'Leave approved' }).getAttribute('aria-checked')).toBe('false');
    await waitFor(() => expect(server.save).toHaveBeenCalledWith(['leave.approved', 'leave.declined']));
    expect(server.save).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Save/ })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('flips the switch back and says “Couldn’t save that change…” in an alert when the save fails', async () => {
    server.save.mockImplementation(async () => { throw new Error('offline'); });
    open();
    fireEvent.click(await screen.findByRole('switch', { name: 'Points received' }));
    expect((await screen.findByRole('alert')).textContent).toBe(FAILED);
    expect(screen.getByRole('switch', { name: 'Points received' }).getAttribute('aria-checked')).toBe('true');
  });

  it('sends the last choice when taps come while a save is on its way — the last tap wins', async () => {
    let release: () => void = () => {};
    server.save.mockImplementationOnce((muted: string[]) => new Promise(res => { release = () => res(answer(muted)); }));
    open();
    fireEvent.click(await screen.findByRole('switch', { name: 'Points received' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Leave declined' }));
    expect(server.save).toHaveBeenCalledTimes(1);
    await act(async () => release());
    await waitFor(() => expect(server.save).toHaveBeenCalledTimes(2));
    expect(server.save).toHaveBeenLastCalledWith(['points.got']);
    expect(switches()).toEqual([['Leave approved', 'true'], ['Leave declined', 'true'], ['Points received', 'false']]);
  });
});

describe('Admin desktop — My Notifications', () => {
  it('saves a tick at once with no Save button, and on a failed save puts the tick back and says so in an alert', async () => {
    open(<NotificationSettingsPage />);
    const box = await screen.findByRole('checkbox', { name: /Leave approved/ }) as HTMLInputElement;
    fireEvent.click(box);
    await waitFor(() => expect(server.save).toHaveBeenCalledWith(['leave.approved', 'leave.declined']));
    expect(screen.queryByRole('button', { name: /Save/ })).toBeNull();

    server.save.mockImplementation(async () => { throw new Error('offline'); });
    const points = screen.getByRole('checkbox', { name: /Points received/ }) as HTMLInputElement;
    fireEvent.click(points);
    expect((await screen.findByRole('alert')).textContent).toBe(FAILED);
    expect(points.checked).toBe(true);
  });
});
