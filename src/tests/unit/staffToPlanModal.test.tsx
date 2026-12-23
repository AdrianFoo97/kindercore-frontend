import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { StaffToPlanPerson, StaffToPlanSkipped, StaffToPlanView } from '../../api/planner.js';

// The Planner's Staff to plan pop-up (operations-planner.md BR-PLAN-64, 69, 75, 76, 107 to 110; AC-PLAN-83, 84, 93, 95, 132 to
// 136, 139; ADR 0041; FB-127): the current staff at the branch being planned (by branch id), A–Z, with one tick each — staff
// with no branch named apart below the list — a search, a "Not planned · N" pill that never hides a row as it's ticked, the
// quiet line beside Save, and "Saved. Not changed: …" for anyone skipped. Only the planner API and the toast are faked;
// the pop-up runs for real.

const BRANCH_ID: Record<string, string> = { 'Bukit Indah': 'bi', Skudai: 'sk' };
const person = (id: string, name: string, over: Partial<StaffToPlanPerson> = {}): StaffToPlanPerson => {
  const p = { id, name, positionName: 'Assistant EI', branches: ['Skudai'], planned: true, lastDay: null, ...over };
  return { ...p, branchIds: p.branches.map(b => BRANCH_ID[b]) };
};
// Skudai's four (Aina also at Bukit Indah); Gita at Bukit Indah only; Mei at no branch.
const PEOPLE = [
  person('aina', 'Aina', { branches: ['Bukit Indah', 'Skudai'] }),
  person('badrul', 'Badrul', { positionName: null }),
  person('chong', 'Chong', { positionName: 'Cook', planned: false }),
  person('farah', 'Farah', { positionName: 'Admin', lastDay: '2099-12-31' }),
  person('gita', 'Gita', { positionName: 'Teacher', branches: ['Bukit Indah'] }),
  person('mei', 'Mei', { branches: [] }),
];
const api = vi.hoisted(() => ({
  fetchStaffToPlan: vi.fn(async (): Promise<unknown> => ({})),
  saveStaffToPlan: vi.fn(async (_c: { teacherId: string; planned: boolean }[]): Promise<unknown> => ({})),
}));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), ...api }));
const toasts = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => { toasts.push(a); } }) }));
const fake = vi.hoisted(() => ({ mobile: false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: fake.mobile, width: fake.mobile ? 390 : 1280 }) }));
const { default: StaffToPlanModal } = await import('../../pages/planner/StaffToPlanModal.js');

const view = (people = PEOPLE): StaffToPlanView => ({ people });
const show = (o: { blocks?: { teacherId: string | null; assignedTeacherIds?: string[] | null }[]; showBranches?: boolean; branchId?: string | null; branchName?: string | null; onOpenStaffRecords?: () => void } = {}) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <StaffToPlanModal blocks={(o.blocks ?? []) as never} showBranches={o.showBranches ?? true}
      branchId={o.branchId === undefined ? 'sk' : o.branchId} branchName={o.branchName === undefined ? 'Skudai' : o.branchName} onClose={onClose} onSaved={onSaved} onOpenStaffRecords={o.onOpenStaffRecords} />
  </QueryClientProvider>);
  return { onClose, onSaved };
};
const loaded = () => screen.findByText(/ of \d+ planned$/);
const rows = () => screen.queryAllByRole('checkbox').map(c => [c.closest('label')!.textContent, (c as HTMLInputElement).checked]);
const names = () => screen.queryAllByRole('checkbox').map(c => c.closest('label')!.querySelector('span > span')!.textContent);
const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;
const search = () => screen.getByPlaceholderText('Search name or position') as HTMLInputElement;
const pill = () => screen.getByRole('button', { name: /^Not planned · \d+$/ }) as HTMLButtonElement;
const saveButton = () => screen.getByRole('button', { name: /^(Save|Saving…)$/ }) as HTMLButtonElement;
/** A real click moves focus to the button first (fireEvent.click alone doesn't) — and the search has focus from the start. */
const press = (name: string) => { const b = screen.getByRole('button', { name }); b.focus(); fireEvent.click(b); };
const type = (text: string) => fireEvent.change(search(), { target: { value: text } });

beforeEach(() => {
  fake.mobile = false;
  api.fetchStaffToPlan.mockReset().mockImplementation(async () => view());
  api.saveStaffToPlan.mockReset().mockImplementation(async changes => ({
    people: PEOPLE.map(p => ({ ...p, planned: changes.find(c => c.teacherId === p.id)?.planned ?? p.planned })), skipped: [] as StaffToPlanSkipped[],
  }));
  toasts.length = 0;
});

describe('Staff to plan pop-up — the list', () => {
  it('lists the branch’s staff A to Z with a tick each and their grey line — position, where a tick applies, last day — and how many are planned (AC-PLAN-95, 132, 134)', async () => {
    show();
    expect((await loaded()).textContent).toBe('3 of 4 planned');
    expect(screen.getByRole('dialog', { name: /Staff to plan/ }).textContent).toContain('Skudai');
    expect(rows()).toEqual([
      ['AinaAssistant EI · Bukit Indah, Skudai · applies at both', true],
      ['BadrulNo position', true],
      ['ChongCook', false],
      ['FarahAdmin · Last day 31 Dec 2099', true],
    ]);
    // Gita works at Bukit Indah only; Mei has no branch and is named apart.
    expect(screen.getByText('Mei has no branch, so they aren’t listed. HR sets it on their staff record.')).toBeTruthy();
    expect(pill().textContent).toBe('Not planned · 1');
    expect(screen.queryByRole('button', { name: /Select all/i })).toBeNull();
    expect(screen.getByRole('group', { name: 'Planned staff' })).toBeTruthy();
  });

  it('in a school with one branch shows no branch names, and still names staff with no branch apart (AC-PLAN-95, 139)', async () => {
    const one = PEOPLE.filter(p => p.id !== 'gita').map(p => (p.branchIds.length ? { ...p, branches: ['Skudai'], branchIds: ['sk'] } : p));
    api.fetchStaffToPlan.mockImplementation(async () => view(one));
    show({ showBranches: false });
    await loaded();
    expect(rows().map(r => r[0])).toEqual(['AinaAssistant EI', 'BadrulNo position', 'ChongCook', 'FarahAdmin · Last day 31 Dec 2099']);
    expect(screen.getByText('Mei has no branch, so they aren’t listed. HR sets it on their staff record.')).toBeTruthy();
  });

  it('from another branch’s editor lists only that branch’s staff, by branch id — a name from elsewhere finds nobody (AC-PLAN-132, 133)', async () => {
    show({ branchId: 'bi', branchName: 'Bukit Indah' });
    expect((await loaded()).textContent).toBe('2 of 2 planned');
    expect(names()).toEqual(['Aina', 'Gita']);
    expect(pill().textContent).toBe('Not planned · 0');
    type('Badrul');
    expect(screen.getByText(/No staff match “Badrul”\./)).toBeTruthy();
  });

  it('names two staff with no branch in one sentence, with “Open staff records” for someone who may open them (AC-PLAN-136)', async () => {
    api.fetchStaffToPlan.mockImplementation(async () => view([...PEOPLE, person('ali', 'Ali', { branches: [] })]));
    const open = vi.fn();
    show({ onOpenStaffRecords: open });
    await loaded();
    expect(screen.getByText(/^Mei and Ali have no branch, so they aren’t listed\. HR sets it on their staff record\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open staff records' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('while loading, shows it’s loading, with Save and the pill off — Save says to wait', () => {
    api.fetchStaffToPlan.mockImplementation(() => new Promise(() => {}));
    show();
    expect(screen.getByRole('status', { name: 'Loading staff' })).toBeTruthy();
    expect([saveButton().disabled, saveButton().title]).toEqual([true, 'Wait for the list to load']);
    expect(pill().disabled).toBe(true);
    expect(screen.queryByText(/ planned$/)).toBeNull();
  });

  it('when the list can’t load, says so with Retry — which loads it', async () => {
    api.fetchStaffToPlan.mockRejectedValueOnce(new Error('offline'));
    show();
    expect(await screen.findByText(/Couldn’t load the staff\./)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect((await loaded()).textContent).toBe('3 of 4 planned');
    expect(rows()).toHaveLength(4);
  });

  it('with no staff at the branch yet, says so — with “Open staff records” only for someone who may open them', async () => {
    api.fetchStaffToPlan.mockImplementation(async () => view([]));
    const open = vi.fn();
    show({ onOpenStaffRecords: open });
    expect(await screen.findByText(/No staff at Skudai yet\./)).toBeTruthy();
    expect(screen.queryByText(/ planned$/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open staff records' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('with no staff yet and no access to staff records, says only that', async () => {
    api.fetchStaffToPlan.mockImplementation(async () => view([]));
    show({ showBranches: false });
    expect(await screen.findByText('No staff yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open staff records' })).toBeNull();
  });
});

describe('Staff to plan pop-up — search and “Not planned”', () => {
  it('finds people by name or position only — never by branch, as the list is already one branch’s (AC-PLAN-95; FB-127)', async () => {
    show();
    await loaded();
    expect(search().placeholder).toBe('Search name or position');
    type('cook');
    expect(rows().map(r => r[0])).toEqual(['ChongCook']);
    type('assistant');
    expect(names()).toEqual(['Aina']);
    type('FARAH');
    expect(names()).toEqual(['Farah']);
    type('bukit');
    expect(names()).toEqual([]);
  });

  it('with no match, says so and “Clear search” empties it and puts focus back in the search', async () => {
    show();
    await loaded();
    type('zzz');
    expect(screen.getByText(/No staff match “zzz”\./)).toBeTruthy();
    press('Clear search');
    expect(search().value).toBe('');
    expect(rows()).toHaveLength(4);
    expect(document.activeElement).toBe(search());
  });

  it('“Not planned · N” shows only those not planned, and ticking one never makes the row vanish (AC-PLAN-95)', async () => {
    show();
    await loaded();
    expect(pill().getAttribute('aria-pressed')).toBe('false');
    expect(pill().querySelector('svg')!.getAttribute('data-icon')).toBe('user-slash');
    fireEvent.click(pill());
    expect(pill().getAttribute('aria-pressed')).toBe('true');
    expect(pill().querySelector('svg')!.getAttribute('data-icon')).toBe('check');
    expect(rows()).toEqual([['ChongCook', false]]);
    fireEvent.click(box('Chong'));
    expect(rows()).toEqual([['ChongCook', true]]); // still there, now ticked
    expect(pill().textContent).toBe('Not planned · 0');
    expect(screen.getByText('4 of 4 planned')).toBeTruthy();
    fireEvent.click(pill());
    expect(rows()).toHaveLength(4);
  });

  it('the pill is off — “Everyone is planned.” — when nobody is unticked', async () => {
    api.fetchStaffToPlan.mockImplementation(async () => view(PEOPLE.map(p => ({ ...p, planned: true }))));
    show();
    await loaded();
    expect([pill().disabled, pill().title, pill().textContent]).toEqual([true, 'Everyone is planned.', 'Not planned · 0']);
  });

  it('with only the pill on and nobody left, says “Everyone is planned.” — “Show everyone” turns the pill off and puts focus back in the search', async () => {
    show();
    await loaded();
    fireEvent.click(pill());
    fireEvent.click(box('Chong')); // ticked: still shown
    type('c');
    type(''); // a new search re-reads who's not planned: nobody now
    expect(screen.getByText(/Everyone is planned\./)).toBeTruthy();
    press('Show everyone');
    expect(pill().getAttribute('aria-pressed')).toBe('false');
    expect(rows()).toHaveLength(4);
    expect(document.activeElement).toBe(search());
  });

  it('with a search and the pill on and no match, “Clear filters” clears both and puts focus back in the search', async () => {
    show();
    await loaded();
    fireEvent.click(pill());
    type('aina'); // planned, so not under "Not planned"
    expect(screen.getByText(/No staff match “aina”\./)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    press('Clear filters');
    expect([search().value, pill().getAttribute('aria-pressed')]).toEqual(['', 'false']);
    expect(rows()).toHaveLength(4);
    expect(document.activeElement).toBe(search());
  });

  it('Return in the search never saves, and Escape clears the search first — an empty search’s Escape then asks first about the unsaved tick (AC-PLAN-157)', async () => {
    const { onClose } = show();
    await loaded();
    fireEvent.click(box('Aina'));
    type('ain');
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(api.saveStaffToPlan).not.toHaveBeenCalled();
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(search().value).toBe('');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(await screen.findByText('Unsaved changes to who’s planned.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Don’t save' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(api.saveStaffToPlan).not.toHaveBeenCalled();
  });

  it('with nothing unsaved, an empty search’s Escape closes straight away', async () => {
    const { onClose } = show();
    await loaded();
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Staff to plan pop-up — saving', () => {
  it('Save with nothing changed sends nothing, says “Saved” and stays open (AC-PLAN-160)', async () => {
    const { onClose, onSaved } = show();
    await loaded();
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(api.saveStaffToPlan).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('a tick put back as it was is no change — Save sends nothing and stays open', async () => {
    const { onClose } = show();
    await loaded();
    fireEvent.click(box('Aina'));
    fireEvent.click(box('Aina'));
    expect(screen.queryByText(/won’t be planned/)).toBeNull();
    fireEvent.click(saveButton());
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(api.saveStaffToPlan).not.toHaveBeenCalled();
  });

  it('before Save, a quiet line says how many of this timetable’s blocks will need another teacher — and goes when the tick is put back (AC-PLAN-83)', async () => {
    show({ blocks: [{ teacherId: 'aina' }, { teacherId: 'badrul', assignedTeacherIds: ['aina'] }, { teacherId: 'badrul' }] });
    await loaded();
    fireEvent.click(box('Aina'));
    expect(screen.getByText('2 blocks on Aina in this timetable will need another teacher.')).toBeTruthy();
    fireEvent.click(box('Aina'));
    expect(screen.queryByText(/will need another teacher/)).toBeNull();
    fireEvent.click(box('Chong'));
    expect(screen.getByText('Chong will be planned.')).toBeTruthy();
  });

  it('saves only what changed, says Saved, tells the Planner and stays open (AC-PLAN-83, 84, 160)', async () => {
    const { onClose, onSaved } = show();
    await loaded();
    fireEvent.click(box('Aina'));
    fireEvent.click(box('Chong'));
    expect(screen.getByText('Aina won’t be planned; Chong will.')).toBeTruthy();
    fireEvent.click(saveButton());
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(api.saveStaffToPlan).toHaveBeenCalledWith([{ teacherId: 'aina', planned: false }, { teacherId: 'chong', planned: true }]);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    // The ticks are the server's now: nothing unsaved, so Close shuts it without asking.
    expect(box('Aina').checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(toasts).toEqual([]);
  });

  it('locks the search, the pill and every tick while saving, with Save saying “Saving…”', async () => {
    let finish: (v: unknown) => void = () => {};
    api.saveStaffToPlan.mockImplementation(() => new Promise(res => { finish = res; }));
    show();
    await loaded();
    fireEvent.click(box('Aina'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(saveButton().textContent).toBe('Saving…'));
    const group = screen.getByRole('group', { name: 'Planned staff' }) as HTMLFieldSetElement;
    expect(group.disabled).toBe(true);
    expect(group.contains(search())).toBe(true);
    expect(group.contains(pill())).toBe(true);
    expect(within(group).getAllByRole('checkbox')).toHaveLength(4);
    await act(async () => finish({ people: PEOPLE, skipped: [] }));
  });

  it('when someone left or was removed meanwhile, stays open and says who wasn’t changed — the rest is saved (AC-PLAN-93)', async () => {
    api.saveStaffToPlan.mockImplementation(async () => ({
      people: PEOPLE.filter(p => p.id !== 'badrul').map(p => (p.id === 'aina' ? { ...p, planned: false } : p)),
      skipped: [{ id: 'badrul', name: 'Badrul', reason: 'left' }, { id: 'farah', name: 'Farah', reason: 'removed' }],
    }));
    const { onClose, onSaved } = show();
    await loaded();
    fireEvent.click(box('Aina'));
    fireEvent.click(box('Badrul'));
    fireEvent.click(saveButton());
    expect(await screen.findByText('Saved. Not changed: Badrul (has left), Farah (no longer available).')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(toasts).toEqual([]);
    // The list is the server's fresh one: Badrul is gone, Aina unticked.
    expect(screen.queryByRole('checkbox', { name: /^Badrul/ })).toBeNull();
    expect(box('Aina').checked).toBe(false);
    // Ticking anything clears the line.
    fireEvent.click(box('Chong'));
    expect(screen.queryByText(/Saved\. Not changed/)).toBeNull();
  });

  it('when the save is refused, shows the server’s reason and stays open with the ticks kept', async () => {
    api.saveStaffToPlan.mockRejectedValue(new ApiError('Not a staff member.', 400));
    const { onClose } = show();
    await loaded();
    fireEvent.click(box('Aina'));
    fireEvent.click(saveButton());
    expect(await screen.findByText('Not a staff member.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(box('Aina').checked).toBe(false);
  });
});
