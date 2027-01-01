import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import APP from '../../App.tsx?raw';

// Settings → Rewards → Set RM values (FB-119; points-rewards.md BR-PTS-213, 214; AC-PTS-233 to 236): one page with only the
// rewards that have no RM value, each with its own box. The filled ones are saved together; an empty box is skipped; a wrong
// one keeps Save off and what was typed. One that someone else set or deleted meanwhile is named, not overwritten. Only the
// points requests are faked; the page renders for real.

type Reward = { id: string; label: string; rmValue: string | null; [field: string]: unknown };
const server = vi.hoisted(() => ({ rewards: [] as unknown[] }));
const api = vi.hoisted(() => ({ fetchRewards: vi.fn(), setValues: vi.fn(), toast: vi.fn((_message: string, _type?: string) => {}) }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()), fetchAllRewards: api.fetchRewards, setMissingRmValues: api.setValues,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: RmValuesPage } = await import('../../pages/settings/points/RmValuesPage.js');

const PAGE = '/settings/rewards/rm-values';
const reward = (id: string, label: string, over: Partial<Reward> = {}): Reward => ({
  id, label, icon: 'gift', sub: null, cost: 100, rmValue: null, stock: 'in', category: 'other', active: true, createdAt: '', updatedAt: '', ...over,
});
/** Seven with no RM value, one of them off, and one that has one (AC-PTS-233). */
const EIGHT = [
  reward('w-tea', 'Tea', { cost: 50, sub: 'Any size' }), reward('w-off', 'Retired mug', { cost: 5, active: false }), reward('w-coffee', 'Coffee voucher'), reward('w-cake', 'Cake'),
  reward('w-book', 'Book voucher', { cost: 300 }), reward('w-spa', 'Spa voucher', { cost: 900 }), reward('w-trip', 'Weekend getaway', { cost: 4000 }),
  reward('w-set', 'Movie ticket', { rmValue: '20.00' }),
];

let client: QueryClient;
const Here = () => <p data-testid="here">{useLocation().pathname}</p>;
/** Opened after these addresses, so Back has somewhere to go. */
async function open(...before: string[]) {
  const history = [...before, PAGE];
  const page = render(
    <QueryClientProvider client={client}><MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      <Routes><Route path={PAGE} element={<RmValuesPage />} /><Route path="*" element={<p>Another screen</p>} /></Routes>
      <Here />
    </MemoryRouter></QueryClientProvider>,
  );
  await waitFor(() => expect(document.querySelector('[aria-busy]')).toBeNull());
  return page;
}
const where = () => screen.getByTestId('here').textContent;
const boxes = () => screen.queryAllByRole('textbox') as HTMLInputElement[];
const box = (label: string) => screen.getByRole('textbox', { name: `RM value for ${label}` }) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(box(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
function held<T>() {
  let finish!: (v: T) => void;
  const promise = new Promise<T>(done => { finish = done; });
  return { promise, finish: (v: T) => act(async () => { finish(v); await new Promise(r => setTimeout(r, 30)); }) };
}

const WIDTH = window.innerWidth;
beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  server.rewards = EIGHT;
  api.fetchRewards.mockImplementation(async () => server.rewards);
  api.setValues.mockImplementation(async (values: { id: string; rmValue: string }[]) => {
    server.rewards = (server.rewards as Reward[]).map(r => ({ ...r, rmValue: values.find(v => v.id === r.id)?.rmValue ?? r.rmValue }));
    return { set: values.map(v => v.id), kept: [], gone: [] };
  });
});
afterEach(() => { window.innerWidth = WIDTH; });

describe('Settings → Rewards — setting the missing RM values in one go', () => {
  it('lists exactly the 7 rewards with no RM value, the one that is off last, says past redemptions keep what was recorded, and suggests no value (AC-PTS-233, 236)', async () => {
    await open();
    expect(boxes().map(b => b.getAttribute('aria-label')!.replace('RM value for ', '')))
      .toEqual(['Tea', 'Cake', 'Coffee voucher', 'Book voucher', 'Spa voucher', 'Weekend getaway', 'Retired mug']);
    expect(boxes().map(b => b.value).join('')).toBe('');
    expect(screen.getByText('Used from now on. Past redemptions keep what was recorded. Staff never see these values.')).toBeInTheDocument();
    expect(screen.getByText('50 pts · Any size')).toBeInTheDocument();
    expect(screen.getByText('Off · 5 pts')).toBeInTheDocument();
    expect(save().disabled).toBe(true);
    expect(screen.getByText('Enter at least one value.')).toBeInTheDocument();
  });

  it('sends only the 3 filled boxes, says “Values saved” and goes back to where the person came from (AC-PTS-233)', async () => {
    await open('/settings/rewards');
    type('Tea', '4.50'); type('Retired mug', ' 12 '); type('Weekend getaway', '0'); type('Cake', '   ');
    expect(save().disabled).toBe(false);
    press('Save');
    await waitFor(() => expect(where()).toBe('/settings/rewards'));
    expect(api.setValues.mock.calls).toEqual([[[{ id: 'w-tea', rmValue: '4.50' }, { id: 'w-trip', rmValue: '0' }, { id: 'w-off', rmValue: '12' }]]]);
    expect(api.toast.mock.calls).toEqual([['Values saved']]);
    // The lists hold the new values, so the note on Rewards counts what's left.
    expect((client.getQueryData(['points-rewards', 'all']) as Reward[]).filter(r => !r.rmValue)).toHaveLength(4);
  });

  it('keeps Save off with the reason beside a wrong value, and what was typed; a half-typed “15.” is grey, not an error (AC-PTS-234)', async () => {
    await open();
    type('Tea', '5');
    for (const [text, reason] of [['1,200', 'Use numbers only, e.g. 15.00.'], ['-1', 'The RM value can’t be below 0.'], ['1.234', 'Use at most 2 decimal places.']]) {
      type('Cake', text);
      expect(box('Cake').value, text).toBe(text);
      expect(screen.getByRole('alert').textContent, text).toBe(reason);
      expect(document.getElementById(box('Cake').getAttribute('aria-describedby')!)!.textContent, text).toBe(reason);
      expect([box('Cake').getAttribute('aria-invalid'), box('Tea').getAttribute('aria-invalid')], text).toEqual(['true', 'false']);
      expect(save().disabled, text).toBe(true);
      expect(screen.getByText('Fix the values marked above.')).toBeInTheDocument();
    }
    type('Cake', '15.');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Finish the value above.')).toBeInTheDocument();
    expect(save().disabled).toBe(true);
    fireEvent.submit(save().closest('form')!);
    expect(api.setValues).not.toHaveBeenCalled();
    type('Cake', '');
    expect(save().disabled).toBe(false);
  });

  it('stays and names each reward someone else had set or deleted meanwhile, saves the rest, and keeps what was typed for the others (AC-PTS-235)', async () => {
    api.setValues.mockImplementationOnce(async () => {
      server.rewards = EIGHT.filter(r => r.id !== 'w-tea').map(r => (r.id === 'w-coffee' ? { ...r, rmValue: '15.00' } : r.id === 'w-cake' ? { ...r, rmValue: '9.00' } : r));
      return { set: ['w-cake'], kept: [{ id: 'w-coffee', label: 'Coffee voucher', rmValue: '15.00' }], gone: ['w-tea'] };
    });
    await open('/settings/rewards');
    type('Coffee voucher', '20'); type('Tea', '4'); type('Cake', '9');
    press('Save');
    const told = await screen.findByText('Coffee voucher already has RM 15.00, so yours wasn’t saved.');
    expect(told.closest('[role="status"]')!.textContent).toBe('Coffee voucher already has RM 15.00, so yours wasn’t saved.Tea was deleted.');
    expect(where()).toBe(PAGE);
    expect(api.toast.mock.calls).toEqual([['Values saved']]);
    expect(boxes().map(b => b.getAttribute('aria-label'))).toEqual(['Book voucher', 'Spa voucher', 'Weekend getaway', 'Retired mug'].map(l => `RM value for ${l}`));
    // The next save goes on from there.
    type('Book voucher', '30');
    press('Save');
    await waitFor(() => expect(where()).toBe('/settings/rewards'));
    expect(api.setValues.mock.calls[1]).toEqual([[{ id: 'w-book', rmValue: '30' }]]);
  });

  it('says a reward ticked “No money value” meanwhile has no money value now, so the value typed for it wasn’t saved — and saves the rest', async () => {
    api.setValues.mockImplementationOnce(async () => {
      server.rewards = EIGHT.map(r => (r.id === 'w-cake' ? { ...r, rmValue: '9.00' } : r));
      return { set: ['w-cake'], kept: [{ id: 'w-coffee', label: 'Coffee voucher', rmValue: null }], gone: [] };
    });
    await open('/settings/rewards');
    type('Coffee voucher', '20'); type('Cake', '9');
    press('Save');
    const told = await screen.findByText('Coffee voucher has no money value now, so yours wasn’t saved.');
    expect(told.closest('[role="status"]')!.textContent).toBe('Coffee voucher has no money value now, so yours wasn’t saved.');
    expect(screen.queryByText(/already has/)).toBeNull();
    expect(where()).toBe(PAGE);
    expect(api.toast.mock.calls).toEqual([['Values saved']]);
  });

  it('doesn’t say “Values saved” when none were, and says every reward has a value once none is left', async () => {
    server.rewards = [EIGHT[2]];
    api.setValues.mockImplementationOnce(async () => ({ set: [], kept: [{ id: 'w-coffee', label: 'Coffee voucher', rmValue: '15.00' }], gone: [] }));
    await open();
    type('Coffee voucher', '20');
    press('Save');
    expect(await screen.findByText(/Every reward has an RM value\./)).toBeInTheDocument();
    expect(screen.getByText(/Coffee voucher already has RM 15\.00/)).toBeInTheDocument();
    expect(api.toast).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Back to Rewards' }));
    expect(where()).toBe('/settings/rewards');
  });

  it('lets someone Cancel while it saves: the save finishes and says so, and they aren’t moved a second time', async () => {
    const saving = held<object>();
    api.setValues.mockImplementationOnce(() => saving.promise);
    await open('/home', '/settings/rewards');
    type('Tea', '4');
    press('Save');
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(boxes().every(b => b.disabled), 'the boxes are locked').toBe(true);
    press('Cancel');
    expect(where()).toBe('/settings/rewards');
    await saving.finish({ set: ['w-tea'], kept: [], gone: [] });
    expect(api.toast.mock.calls).toEqual([['Values saved']]);
    expect(where()).toBe('/settings/rewards');
  });

  it('keeps everything typed and says so when saving fails, and it can be tried again', async () => {
    api.setValues.mockImplementationOnce(async () => { throw new Error('offline'); });
    await open('/settings/rewards');
    type('Tea', '4'); type('Cake', '9');
    press('Save');
    await waitFor(() => expect(api.toast.mock.calls).toEqual([['Couldn’t save the values.', 'error']]));
    expect([box('Tea').value, box('Cake').value, box('Tea').disabled, where()]).toEqual(['4', '9', false, PAGE]);
    press('Save');
    await waitFor(() => expect(where()).toBe('/settings/rewards'));
  });

  it('never takes a row away while it’s being typed in: a refresh behind the page changes nothing here', async () => {
    await open();
    type('Tea', '4');
    server.rewards = EIGHT.filter(r => r.id !== 'w-tea');
    await act(async () => { await client.invalidateQueries({ queryKey: ['points-rewards'] }); });
    await settle();
    expect(box('Tea').value).toBe('4');
  });

  it('waits for an up-to-date list — an older copy may hold rewards that have a value by now — and says so, with Retry, when it can’t load', async () => {
    client.setQueryData(['points-rewards', 'all'], EIGHT, { updatedAt: 1 });
    server.rewards = [EIGHT[0], { ...EIGHT[2], rmValue: '15.00' }];
    const list = held<unknown[]>();
    api.fetchRewards.mockImplementationOnce(() => list.promise);
    const page = render(<QueryClientProvider client={client}><MemoryRouter><RmValuesPage /></MemoryRouter></QueryClientProvider>);
    expect(boxes()).toEqual([]);
    await list.finish(server.rewards);
    expect(boxes().map(b => b.getAttribute('aria-label'))).toEqual(['RM value for Tea']);
    page.unmount();

    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    api.fetchRewards.mockImplementationOnce(async () => { throw new Error('offline'); });
    await open();
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load the rewards.');
    expect(screen.queryByText(/Every reward has/)).toBeNull();
    press('Retry');
    await waitFor(() => expect(boxes()).toHaveLength(1));
  });

  it('opens at its own address in the app, before a reward’s own pages', () => {
    expect(APP).toContain('<Route path="/settings/rewards/rm-values" element={<ErrorBoundary><RmValuesPage /></ErrorBoundary>} />');
  });
});
