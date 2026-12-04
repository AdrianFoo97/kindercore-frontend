import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';
import type { EventStageOption } from '../../api/schoolEvents.js';

// Settings → Operations → Event stages (school-events.md BR-EV-39 to 41, AC-EV-35, 37; UI-CONVENTIONS §5): the ordered list
// with each stage's colour bars and live-event count, the New / Edit stage pop-up (Save on while the name is valid; with
// nothing changed it just closes), reordering, deleting — moving the events on it to the stage picked, the one before by
// default — and the switch "The person in charge may move the stage", saved at once. The server calls are faked (no
// server in frontend tests); the page, the pop-up and the delete dialog run for real.

const stage = (id: string, name: string, sortOrder: number, eventCount = 0): EventStageOption => ({ id, name, sortOrder, eventCount });
const FOUR = [
  stage('initial', 'Initial planning', 0, 2), stage('program', 'Program design', 1, 3),
  stage('students', 'Student preparation & material readiness', 2, 1), stage('venue', 'Venue preparation', 3),
];
const SETTING = 'school_events_in_charge_moves_stage';
const fake = vi.hoisted(() => ({
  stages: [] as EventStageOption[], settings: {} as Record<string, unknown>, settingsFail: false,
  views: new Set<string>(['OPERATION_EVENTS_MANAGE']), mobile: false, toasts: [] as [string, string | undefined][],
}));
const api = vi.hoisted(() => ({
  fetchEventStages: vi.fn(async () => ({ stages: fake.stages })),
  createEventStage: vi.fn(async (_name: string) => ({ id: 'new' })),
  renameEventStage: vi.fn(async (_id: string, _name: string) => ({ ok: true as const })),
  // Like the server: the new order is kept, so the list read back after saving shows it.
  reorderEventStages: vi.fn(async (ids: string[]) => { fake.stages = ids.map(id => fake.stages.find(s => s.id === id)!); return { ok: true as const }; }),
  deleteEventStage: vi.fn(async (_id: string, _moveTo?: string) => ({ moved: 0 })),
  patchSetting: vi.fn(async (_key: string, _value: unknown) => ({})),
  fetchSettings: vi.fn(async () => { if (fake.settingsFail) throw new Error('down'); return fake.settings; }),
}));
vi.mock('../../api/schoolEvents.js', async orig => ({
  ...(await orig<typeof import('../../api/schoolEvents.js')>()),
  fetchEventStages: () => api.fetchEventStages(), createEventStage: (n: string) => api.createEventStage(n),
  renameEventStage: (id: string, n: string) => api.renameEventStage(id, n), reorderEventStages: (ids: string[]) => api.reorderEventStages(ids),
  deleteEventStage: (id: string, to?: string) => api.deleteEventStage(id, to), invalidateSchoolEvents: async () => undefined,
}));
vi.mock('../../api/settings.js', async orig => ({
  ...(await orig<typeof import('../../api/settings.js')>()),
  fetchSettings: () => api.fetchSettings(), patchSetting: (k: string, v: unknown) => api.patchSetting(k, v),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string, t?: string) => { fake.toasts.push([m, t]); } }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: (m: string) => m === 'OPERATION', hasView: (v: string) => fake.views.has(v), loading: false }),
}));
const { default: EventStagesPage } = await import('../../pages/settings/EventStagesPage.js');
const { default: EventStageModal } = await import('../../pages/settings/EventStageModal.js');

function page() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/settings/event-stages']}>
        <DeleteDialogProvider><EventStagesPage /></DeleteDialogProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const dialog = () => document.querySelector('[aria-labelledby="delete-dialog-title"]') as HTMLElement | null;
const popup = (name: string) => screen.getByRole('dialog', { name });
const primary = (d: HTMLElement, name: string) => within(d).getByRole('button', { name }) as HTMLButtonElement;
const openEdit = async (name: string) => { fireEvent.click(await screen.findByRole('button', { name: `Edit ${name}` })); return popup('Edit stage'); };
const askDelete = async (name: string) => { const d = await openEdit(name); fireEvent.click(within(d).getByRole('button', { name: 'Delete stage' })); };
const switchEl = () => screen.getByRole('switch', { name: /The person in charge may move the stage/ }) as HTMLInputElement;

beforeEach(() => {
  fake.stages = FOUR.map(s => ({ ...s }));
  fake.settings = {};
  fake.settingsFail = false;
  fake.views = new Set(['OPERATION_EVENTS_MANAGE']);
  fake.mobile = false;
  fake.toasts = [];
  for (const f of Object.values(api)) f.mockClear();
});

describe('Settings → Event stages — the list', () => {
  it('lists the stages in order, each with its colour bars filled to its place and how many events are on it — and says Completed comes on its own (AC-EV-35)', async () => {
    page();
    const rows = await screen.findAllByRole('listitem');
    expect(rows.map(r => r.textContent)).toEqual([
      'Initial planning2 events', 'Program design3 events', 'Student preparation & material readiness1 event', 'Venue preparationNo events',
    ]);
    // Four bars on every row, filled up to its own place.
    const filled = rows.map(r => [...r.querySelectorAll('span[aria-hidden] > span')].filter(b => (b as HTMLElement).style.background !== 'rgb(226, 232, 240)').length);
    expect(filled).toEqual([1, 2, 3, 4]);
    expect(rows.every(r => r.querySelectorAll('span[aria-hidden] > span').length === 4)).toBe(true);
    expect(screen.getByText('4 stages')).toBeTruthy();
    expect(screen.getByText('After the last stage, an event shows Completed on its own once it has ended.')).toBeTruthy();
    expect(rows.some(r => r.textContent?.startsWith('Completed'))).toBe(false);
  });

  it('shows the list read-only — no Add stage and no Edit — to someone who can’t plan events', async () => {
    fake.views = new Set(['OPERATION_EVENTS_TRACK']);
    page();
    await screen.findAllByRole('listitem');
    expect(screen.queryByRole('button', { name: /Add stage/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
  });

  it('says it couldn’t load the stages, with Retry that asks again', async () => {
    api.fetchEventStages.mockRejectedValueOnce(new Error('down'));
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Initial planning')).toBeTruthy();
    expect(api.fetchEventStages).toHaveBeenCalledTimes(2);
  });

  it('moves a stage with the arrow keys on its handle — saved at once, its bars recoloured by its new place', async () => {
    page();
    fireEvent.keyDown(await screen.findByRole('button', { name: /^Move Venue preparation/ }), { key: 'ArrowUp' });
    await waitFor(() => expect(api.reorderEventStages).toHaveBeenCalledWith(['initial', 'program', 'venue', 'students']));
    expect(screen.getAllByRole('listitem').map(r => r.textContent?.slice(0, 7))).toEqual(['Initial', 'Program', 'Venue p', 'Student']);
  });

  it('on a phone reorders with Reorder → the up and down arrows, then Done', async () => {
    fake.mobile = true;
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Reorder' }));
    expect(screen.queryByRole('button', { name: /Add stage/ })).toBeNull();
    expect((screen.getByRole('button', { name: 'Move Initial planning up' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Move Initial planning down' }));
    await waitFor(() => expect(api.reorderEventStages).toHaveBeenCalledWith(['program', 'initial', 'students', 'venue']));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: /Add stage/ })).toBeTruthy();
  });
});

describe('Settings → Event stages — the New / Edit stage pop-up', () => {
  it('keeps Add stage off with the server’s reason for a blank name, “Completed”, a name over 60 and one already there — then adds the stage as typed (AC-EV-35)', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: /Add stage/ }));
    const d = popup('New stage');
    const add = primary(d, 'Add stage');
    expect(add.disabled).toBe(true);
    const name = within(d).getByLabelText('Name');
    for (const [typed, reason] of [
      ['Completed', '“Completed” is shown on its own once an event has ended — pick another name.'],
      ['x'.repeat(61), 'Keep the name to 60 characters (now 61).'],
      [' venue preparation ', "There's already a stage called “venue preparation”."],
    ]) {
      fireEvent.change(name, { target: { value: typed } });
      expect(add.disabled, typed).toBe(true);
      expect(within(d).getByRole('alert').textContent, typed).toBe(reason);
    }
    fireEvent.change(name, { target: { value: 'Rehearsals' } });
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    await waitFor(() => expect(api.createEventStage).toHaveBeenCalledWith('Rehearsals'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New stage' })).toBeNull());
    expect(fake.toasts).toContainEqual(['Stage added', undefined]);
  });

  it('keeps Save on while the name is valid — unchanged it just closes, sending nothing; a new name is saved (user’s rule, 2026-12-03)', async () => {
    page();
    let d = await openEdit('Program design');
    expect(within(d).getByText('3 events')).toBeTruthy();
    expect(primary(d, 'Save').disabled).toBe(false);
    fireEvent.click(primary(d, 'Save'));
    expect(screen.queryByRole('dialog', { name: 'Edit stage' })).toBeNull();
    expect(api.renameEventStage).not.toHaveBeenCalled();
    expect(fake.toasts).toEqual([]);
    d = await openEdit('Program design');
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'Programme design' } });
    fireEvent.click(primary(d, 'Save'));
    await waitFor(() => expect(api.renameEventStage).toHaveBeenCalledWith('program', 'Programme design'));
    expect(fake.toasts).toContainEqual(['Saved', undefined]);
  });

  it('when a save is refused because the list changed, says why and refreshes the list — and closes when the stage itself is gone (404)', async () => {
    api.renameEventStage.mockRejectedValueOnce(new ApiError("There's already a stage called “Rehearsals”.", 409));
    page();
    let d = await openEdit('Program design');
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'Rehearsals' } });
    fireEvent.click(primary(d, 'Save'));
    await waitFor(() => expect(api.fetchEventStages).toHaveBeenCalledTimes(2));
    expect(fake.toasts).toContainEqual(["There's already a stage called “Rehearsals”.", 'error']);
    expect(popup('Edit stage')).toBeTruthy();
    fireEvent.click(within(popup('Edit stage')).getByRole('button', { name: /Cancel|Close/ }));

    api.renameEventStage.mockRejectedValueOnce(new ApiError('This stage was deleted meanwhile.', 404));
    d = await openEdit('Program design');
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'Design' } });
    fireEvent.click(primary(d, 'Save'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit stage' })).toBeNull());
    expect(api.fetchEventStages).toHaveBeenCalledTimes(3);
  });

  it('on its own: a new stage’s Add stage is off until a name, and Delete is offered only when editing with a way to delete', () => {
    const onSave = vi.fn();
    const r = render(<EventStageModal stage={null} stages={FOUR} busy={false} onSave={onSave} onClose={() => {}} />);
    expect(primary(popup('New stage'), 'Add stage').disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Delete stage' })).toBeNull();
    r.unmount();
    render(<EventStageModal stage={FOUR[3]} stages={FOUR} busy={false} onSave={onSave} onClose={() => {}} onDelete={() => {}} />);
    expect(within(popup('Edit stage')).getByText('No events')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete stage' })).toBeTruthy();
  });
});

describe('Settings → Event stages — deleting a stage', () => {
  it('deletes a stage no event is on after a plain confirmation — sending no stage to move to', async () => {
    page();
    await askDelete('Venue preparation');
    expect(screen.getByText('Delete “Venue preparation”?')).toBeTruthy();
    expect(screen.getByText('No event is on it now.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.deleteEventStage).toHaveBeenCalledWith('venue', undefined));
    expect(fake.toasts).toContainEqual(['Stage deleted', undefined]);
  });

  it('asks where 3 events go — the stage before by default, any other on the list — and “Move and delete” moves them there (AC-EV-35)', async () => {
    page();
    await askDelete('Program design');
    expect(screen.getByText('3 events are on it.')).toBeTruthy();
    const moveTo = screen.getByRole('combobox', { name: 'Move them to' }) as HTMLSelectElement;
    expect(moveTo.value).toBe('initial');
    expect([...moveTo.options].map(o => o.textContent)).toEqual(['Initial planning', 'Student preparation & material readiness', 'Venue preparation']);
    // The select hugs the chosen name (the native one is invisible on top of it).
    expect(moveTo.parentElement!.textContent).toContain('Initial planning');
    fireEvent.change(moveTo, { target: { value: 'venue' } });
    expect(moveTo.parentElement!.textContent).toContain('Venue preparation');
    expect(screen.getByText('Each event’s history records the move. Staff aren’t told.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Move and delete' }));
    await waitFor(() => expect(api.deleteEventStage).toHaveBeenCalledWith('program', 'venue'));
  });

  it('moves the first stage’s events to the next one by default, and says “Move it to” for one event', async () => {
    fake.stages = [stage('initial', 'Initial planning', 0, 1), stage('program', 'Program design', 1)];
    page();
    await askDelete('Initial planning');
    expect(screen.getByText('1 event is on it.')).toBeTruthy();
    expect((screen.getByRole('combobox', { name: 'Move it to' }) as HTMLSelectElement).value).toBe('program');
    fireEvent.click(screen.getByRole('button', { name: 'Move and delete' }));
    await waitFor(() => expect(api.deleteEventStage).toHaveBeenCalledWith('initial', 'program'));
  });

  it('refuses to delete the only stage, with the reason — nothing is sent', async () => {
    fake.stages = [stage('only', 'Only stage', 0, 2)];
    page();
    await askDelete('Only stage');
    expect(screen.getByText('Can’t delete “Only stage”')).toBeTruthy();
    expect(screen.getByText('It’s the only stage, and every event is on one. Add another stage first.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^(Delete|Move and delete)$/ })).toBeNull();
    expect(api.deleteEventStage).not.toHaveBeenCalled();
  });

  it('a refusal because the page was out of date says why, refreshes and closes; any other failure keeps the dialog open to try again', async () => {
    api.deleteEventStage.mockRejectedValueOnce(new ApiError('2 events are on it — pick a stage to move them to.', 409));
    page();
    await askDelete('Venue preparation');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(fake.toasts).toContainEqual(['2 events are on it — pick a stage to move them to.', 'error']);
    await waitFor(() => expect(api.fetchEventStages).toHaveBeenCalledTimes(2));

    api.deleteEventStage.mockRejectedValueOnce(new ApiError('Server error', 500));
    await askDelete('Venue preparation');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.fetchEventStages).toHaveBeenCalledTimes(3));
    expect(dialog()).not.toBeNull();
  });
});

describe('Settings → Event stages — “The person in charge may move the stage”', () => {
  it('is on when nothing is stored and off when stored false — and saves a change at once', async () => {
    page();
    await waitFor(() => expect(switchEl().checked).toBe(true));
    fireEvent.click(switchEl());
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledWith(SETTING, false));
    expect(fake.toasts).toContainEqual(['Saved', undefined]);
  });

  it('shows the value being saved while it saves, and on a failure goes back with “Couldn’t save the setting. Try again.”', async () => {
    fake.settings = { [SETTING]: false };
    let fail!: (e: Error) => void;
    api.patchSetting.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    page();
    await waitFor(() => expect(switchEl().checked).toBe(false));
    fireEvent.click(switchEl());
    await waitFor(() => expect(switchEl().checked).toBe(true));
    fail(new Error('down'));
    expect(await screen.findByText('Couldn’t save the setting. Try again.')).toBeTruthy();
    await waitFor(() => expect(switchEl().checked).toBe(false));
  });

  it('says it couldn’t load the setting, with Retry — never showing the default as if it were saved', async () => {
    fake.settingsFail = true;
    page();
    expect(await screen.findByText('Couldn’t load this setting.')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    fake.settingsFail = false;
    const retries = screen.getAllByRole('button', { name: 'Retry' });
    fireEvent.click(retries[retries.length - 1]);
    await waitFor(() => expect(switchEl()).toBeTruthy());
  });

  it('can’t be turned by someone who can’t plan events', async () => {
    fake.views = new Set(['OPERATION_EVENTS_TRACK']);
    page();
    await waitFor(() => expect(switchEl()).toBeTruthy());
    fireEvent.click(switchEl());
    expect(api.patchSetting).not.toHaveBeenCalled();
  });
});
