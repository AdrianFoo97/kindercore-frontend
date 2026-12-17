import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StaffToPlanView } from '../../api/planner.js';

// Settings → Operations → Staff to plan (operations-planner.md BR-PLAN-64 to 67; AC-PLAN-79, 81, 82; ADR 0039): one tick
// per position, grouped by department, with "Staff with no position" last; counts only. Save is always on (unchanged just
// says Saved); what's ticked is never lost to a refetch. Only the planner API is faked; the page runs for real.

const view = (over: Partial<StaffToPlanView> = {}): StaffToPlanView => ({
  departments: [{ id: 'ACADEMIC', name: 'Academic' }, { id: 'KITCHEN', name: 'Kitchen' }],
  positions: [
    { id: 'P-TCH', name: 'Teacher', departmentId: 'ACADEMIC', planned: true, staffCount: 3 },
    { id: 'P-PRIN', name: 'Principal', departmentId: 'ACADEMIC', planned: true, staffCount: 1 },
    { id: 'P-COOK', name: 'Cook', departmentId: 'KITCHEN', planned: false, staffCount: 0 },
  ],
  noPosition: { planned: true, staffCount: 2 },
  lastChanged: { byName: 'Aisyah', at: '2026-12-17T02:42:00Z' },
  ...over,
});
const api = vi.hoisted(() => ({
  fetchStaffToPlan: vi.fn(async (): Promise<unknown> => ({})),
  saveStaffToPlan: vi.fn(async (_d: { unplannedPositionIds: string[]; noPositionPlanned: boolean }): Promise<unknown> => ({})),
}));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), ...api }));
const toasts = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { toasts.push(a); } }) }));
const access = vi.hoisted(() => ({ positions: true }));
vi.mock('../../pages/settings/useSettingsAccess.js', () => ({ useCanOpenSettingsPath: () => ({ allowed: access.positions }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1400 }) }));
const { default: StaffToPlanPage } = await import('../../pages/settings/StaffToPlanPage.js');

const show = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}><StaffToPlanPage /></QueryClientProvider>) };
};
const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(name) }) as HTMLInputElement;
const saveButton = () => screen.getByRole('button', { name: /^(Save|Saving…)$/ });

beforeEach(() => {
  api.fetchStaffToPlan.mockReset().mockImplementation(async () => view());
  api.saveStaffToPlan.mockReset().mockImplementation(async d => view({
    positions: view().positions.map(p => ({ ...p, planned: !d.unplannedPositionIds.includes(p.id) })), noPosition: { planned: d.noPositionPlanned, staffCount: 2 },
  }));
  toasts.length = 0;
  access.positions = true;
});

describe('Settings → Staff to plan — the list', () => {
  it('shows each position ticked or not with its head count, by department, “Staff with no position” last, and how many are planned', async () => {
    show();
    expect(await screen.findByText('3 of 4 planned')).toBeTruthy();
    expect(screen.getAllByRole('checkbox').map(c => [c.closest('label')!.textContent, (c as HTMLInputElement).checked])).toEqual([
      ['Teacher3 people', true], ['Principal1 person', true], ['CookNo one', false], ['Staff with no position2 people', true],
    ]);
    expect(screen.getByRole('heading', { name: 'Academic' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Kitchen' })).toBeTruthy();
    expect(screen.getByText(/Last changed by Aisyah on 17 Dec, 10:42 AM/)).toBeTruthy(); // Malaysia time
  });

  it('says it’s loading, then — if the positions couldn’t load — says so with Retry, which tries again', async () => {
    api.fetchStaffToPlan.mockRejectedValueOnce(new Error('offline'));
    show();
    expect(screen.getByRole('status', { name: 'Loading positions' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('3 of 4 planned')).toBeTruthy();
    expect(api.fetchStaffToPlan).toHaveBeenCalledTimes(2);
  });

  it('with no positions yet, still offers “Staff with no position”, and links to adding positions only for someone who may', async () => {
    api.fetchStaffToPlan.mockImplementation(async () => view({ positions: [], lastChanged: null }));
    const { unmount } = show();
    expect(await screen.findByText(/No positions yet\./)).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    const link = screen.getByRole('link', { name: /Add positions/ });
    expect([link.getAttribute('href'), link.getAttribute('target')]).toEqual(['/settings/positions', '_blank']);
    unmount();
    access.positions = false;
    show();
    expect(await screen.findByText(/No positions yet\./)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Add positions/ })).toBeNull();
  });
});

describe('Settings → Staff to plan — saving', () => {
  it('sends only the unticked positions and the No-position tick, then says Saved', async () => {
    show();
    await screen.findByText('3 of 4 planned');
    fireEvent.click(box('Principal'));
    fireEvent.click(box('Cook'));
    fireEvent.click(box('Staff with no position'));
    expect(screen.getByText('2 of 4 planned')).toBeTruthy();
    fireEvent.click(saveButton());
    await waitFor(() => expect(api.saveStaffToPlan).toHaveBeenCalledWith({ unplannedPositionIds: ['P-PRIN'], noPositionPlanned: false }));
    await waitFor(() => expect(toasts).toEqual([['Saved']]));
  });

  it('Save is always on — unchanged, it just says Saved and sends nothing', async () => {
    show();
    await screen.findByText('3 of 4 planned');
    expect((saveButton() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(saveButton());
    expect(toasts).toEqual([['Saved']]);
    expect(api.saveStaffToPlan).not.toHaveBeenCalled();
  });

  it('warns that nobody will be planned when every tick is off — and still lets it be saved', async () => {
    show();
    await screen.findByText('3 of 4 planned');
    expect(screen.queryByText(/Nobody will be planned/)).toBeNull();
    for (const name of ['Teacher', 'Principal', 'Staff with no position']) fireEvent.click(box(name));
    expect(screen.getByText('0 of 4 planned')).toBeTruthy();
    expect(screen.getByText(/Nobody will be planned\./)).toBeTruthy();
    fireEvent.click(saveButton());
    await waitFor(() => expect(api.saveStaffToPlan).toHaveBeenCalledTimes(1));
    const sent = api.saveStaffToPlan.mock.calls[0][0];
    expect([[...sent.unplannedPositionIds].sort(), sent.noPositionPlanned]).toEqual([['P-COOK', 'P-PRIN', 'P-TCH'], false]);
  });

  it('Discard puts the saved ticks back', async () => {
    show();
    await screen.findByText('3 of 4 planned');
    fireEvent.click(box('Teacher'));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(box('Teacher').checked).toBe(true);
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
  });

  it('locks the list while saving', async () => {
    let finish: (v: unknown) => void = () => {};
    api.saveStaffToPlan.mockImplementationOnce(() => new Promise(res => { finish = res; }));
    show();
    await screen.findByText('3 of 4 planned');
    fireEvent.click(box('Teacher'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('group', { name: 'Planned positions' }).hasAttribute('disabled')).toBe(true));
    expect(saveButton().textContent).toBe('Saving…');
    finish(view());
    await waitFor(() => expect(screen.getByRole('group', { name: 'Planned positions' }).hasAttribute('disabled')).toBe(false));
  });

  it('when a position was deleted meanwhile, shows the server’s reason, refreshes the list and keeps the other ticks — so Save works again', async () => {
    api.saveStaffToPlan.mockRejectedValueOnce(new Error('A position was deleted meanwhile — the list is updated, so save again.'));
    show();
    await screen.findByText('3 of 4 planned');
    fireEvent.click(box('Teacher')); // unticked now: Teacher and Cook
    // Meanwhile Cook was deleted.
    api.fetchStaffToPlan.mockImplementation(async () => view({ positions: view().positions.filter(p => p.id !== 'P-COOK') }));
    fireEvent.click(saveButton());
    expect((await screen.findByRole('alert')).textContent).toBe('A position was deleted meanwhile — the list is updated, so save again.');
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /Cook/ })).toBeNull());
    expect(box('Teacher').checked).toBe(false); // their own change is kept
    fireEvent.click(saveButton());
    await waitFor(() => expect(api.saveStaffToPlan).toHaveBeenLastCalledWith({ unplannedPositionIds: ['P-TCH'], noPositionPlanned: true }));
  });

  it('asks before leaving with unsaved ticks — not when nothing changed', async () => {
    show();
    await screen.findByText('3 of 4 planned');
    const leave = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    expect(leave()).toBe(false);
    fireEvent.click(box('Teacher'));
    expect(leave()).toBe(true);
    fireEvent.click(within(document.body).getByRole('button', { name: 'Discard' }));
    expect(leave()).toBe(false);
  });
});

describe('Settings → Staff to plan — a colleague saving meanwhile', () => {
  const leave = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
  /** A colleague's save, seen when the page refetches (coming back to the tab): Principal unticked, Cook ticked again. */
  const colleagueSaved = () => view({
    positions: view().positions.map(p => ({ ...p, planned: p.id !== 'P-PRIN' })), lastChanged: { byName: 'Kamal', at: '2026-12-17T03:00:00Z' },
  });
  const refetch = async (client: QueryClient) => {
    await act(async () => { await client.refetchQueries({ queryKey: ['planner-staff-to-plan'] }); });
    await act(async () => { await new Promise(r => setTimeout(r, 20)); }); // the page has re-rendered with the answer
  };

  it('shows a colleague’s save on rows this person hasn’t touched — not as their own unsaved change', async () => {
    const { client } = show();
    await screen.findByText('3 of 4 planned');
    api.fetchStaffToPlan.mockImplementation(async () => colleagueSaved());
    await refetch(client);
    await waitFor(() => expect(box('Principal').checked).toBe(false));
    expect(box('Cook').checked).toBe(true);
    expect(screen.getByText(/Last changed by Kamal/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
    expect(leave()).toBe(false);
    fireEvent.click(saveButton());
    expect(toasts).toEqual([['Saved']]);
    expect(api.saveStaffToPlan).not.toHaveBeenCalled();
  });

  it('keeps this person’s own change over a colleague’s save, and their Save doesn’t undo the colleague’s untick', async () => {
    const { client } = show();
    await screen.findByText('3 of 4 planned');
    fireEvent.click(box('Teacher')); // their own change
    api.fetchStaffToPlan.mockImplementation(async () => colleagueSaved());
    await refetch(client);
    await waitFor(() => expect(box('Principal').checked).toBe(false));
    expect([box('Teacher').checked, box('Cook').checked]).toEqual([false, true]);
    expect(screen.getByText('2 of 4 planned')).toBeTruthy();
    fireEvent.click(saveButton());
    await waitFor(() => expect(api.saveStaffToPlan).toHaveBeenCalledTimes(1));
    const sent = api.saveStaffToPlan.mock.calls[0][0];
    expect([[...sent.unplannedPositionIds].sort(), sent.noPositionPlanned]).toEqual([['P-PRIN', 'P-TCH'], true]);
  });

  it('a tick put back the way it was saved no longer counts as a change — so a colleague’s later save shows on it', async () => {
    const { client } = show();
    await screen.findByText('3 of 4 planned');
    fireEvent.click(box('Teacher'));
    fireEvent.click(box('Cook'));
    expect(leave()).toBe(true);
    fireEvent.click(box('Teacher'));
    fireEvent.click(box('Cook'));
    expect(screen.getByText('3 of 4 planned')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
    expect(leave()).toBe(false);
    fireEvent.click(saveButton());
    expect(toasts).toEqual([['Saved']]);
    expect(api.saveStaffToPlan).not.toHaveBeenCalled();
    // Kamal ticks Cook again meanwhile: the row this person only put back shows Kamal's tick.
    api.fetchStaffToPlan.mockImplementation(async () => colleagueSaved());
    await refetch(client);
    await waitFor(() => expect(box('Cook').checked).toBe(true));
  });

  it('a change a colleague has already saved the same way is no longer this person’s unsaved change', async () => {
    const { client } = show();
    await screen.findByText('3 of 4 planned');
    fireEvent.click(box('Principal')); // Kamal unticks Principal too, and saves first
    expect(leave()).toBe(true);
    api.fetchStaffToPlan.mockImplementation(async () => colleagueSaved());
    await refetch(client);
    expect(box('Principal').checked).toBe(false);
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
    expect(leave()).toBe(false);
  });

  it('keeps the list — and what was ticked — when a refetch fails while it’s on screen', async () => {
    const { client } = show();
    await screen.findByText('3 of 4 planned');
    fireEvent.click(box('Teacher'));
    api.fetchStaffToPlan.mockRejectedValueOnce(new Error('offline'));
    await refetch(client);
    expect(client.getQueryState(['planner-staff-to-plan'])?.status).toBe('error');
    expect(screen.queryByText(/Couldn’t load the positions/)).toBeNull();
    expect(screen.getByText('2 of 4 planned')).toBeTruthy();
    expect(box('Teacher').checked).toBe(false);
  });
});
