import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { MyPointsRequest } from '../../api/points.js';

// Staff app → How to earn → My requests (ADR 0045 piece 5; points-rewards.md BR-PTS-172, 173; AC-PTS-187, 191 — the
// requester's half; UI-CONVENTIONS §5 "Points requests for a colleague"): the points the person asked for colleagues,
// newest first as the server sends them, where each stands and never who decided; "Show more" only when the words are
// really cut off; withdrawing one that waits. The page renders for real; only the points requests are faked. jsdom lays
// nothing out, so a cut-off is faked with the box's heights, and ResizeObserver is faked — or left out, as on an old browser.

const api = vi.hoisted(() => ({
  mine: [] as MyPointsRequest[],
  mineCalls: 0,
  mineFail: false,
  rules: [] as unknown[],
  withdraw: vi.fn(async (_teacherId: string, _id: string) => ({ ok: true })),
  toast: vi.fn((_message: string, _type?: string) => {}),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchMyPointsRequests: async () => { api.mineCalls += 1; if (api.mineFail) throw new Error('offline'); return structuredClone(api.mine); },
  fetchEarningRules: async () => api.rules,
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
  withdrawPointsRequest: api.withdraw,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: MyRequestsPage, outcomeLine, rowFiles, rowName } = await import('../../pages/rewards/MyRequestsPage.js');

const request = (over: Partial<MyPointsRequest> = {}): MyPointsRequest => ({
  id: 'req-1', teacherId: 't-ai', colleagueName: 'Nurul Aisyah', ruleId: 'rule-love', ruleLabel: 'Love children',
  note: 'Stayed with a crying child.', status: 'WAITING', reason: null, amount: null,
  createdAt: '2025-11-02T02:00:00Z', endedAt: null, ...over,
});
const RULE_ON = { id: 'rule-love', icon: 'heart', label: 'Love children', description: null, amount: 20, coreValues: [], active: true, staffCanRequest: true, createdAt: '', updatedAt: '' };

function open(path = '/teachers/t-mei/rewards/requests', state?: unknown) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? `?${path.split('?')[1]}` : '', state }]}>
        <Routes><Route path="/teachers/:id/rewards/requests" element={<MyRequestsPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const rows = async () => within((await screen.findAllByRole('list'))[0]).getAllByRole('listitem');
const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();
const dialog = () => screen.getByRole('alertdialog');

/** Makes every paragraph look `scroll` tall inside `client` — cut off when scroll > client. */
function heights(scroll: number, client: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'P' ? scroll : 0; });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'P' ? client : 0; });
}
const observers: { observed: Element[]; disconnected: boolean; fire: () => void }[] = [];
class FakeResizeObserver {
  private o: (typeof observers)[number];
  constructor(cb: ResizeObserverCallback) { this.o = { observed: [], disconnected: false, fire: () => cb([], this as never) }; observers.push(this.o); }
  observe(el: Element) { this.o.observed.push(el); }
  unobserve() {}
  disconnect() { this.o.disconnected = true; }
}
const sentinels: IntersectionObserverCallback[] = [];
class FakeIntersectionObserver { constructor(cb: IntersectionObserverCallback) { sentinels.push(cb); } observe() {} unobserve() {} disconnect() {} }

beforeEach(() => {
  api.mine = [];
  api.mineCalls = 0;
  api.mineFail = false;
  api.rules = [RULE_ON];
  api.withdraw.mockReset();
  api.withdraw.mockImplementation(async () => ({ ok: true }));
  api.toast.mockClear();
  observers.length = 0;
  sentinels.length = 0;
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  localStorage.setItem('user', JSON.stringify({ id: 'u-mei', email: 'mei@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-mei' }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('My nominations — where each one stands', () => {
  it('says what became of each: the points given and the day, a decline’s reason, a colleague who left — and nothing more for the rest (BR-PTS-172)', () => {
    expect(outcomeLine(request({ status: 'APPROVED', amount: 1500, endedAt: '2025-11-03T17:00:00Z' }))).toBe('Nurul Aisyah got 1,500 happiness points on 4 Nov 2025.');
    expect(outcomeLine(request({ status: 'APPROVED', amount: 20 }))).toBe('Nurul Aisyah got 20 happiness points.');
    expect(outcomeLine(request({ status: 'DECLINED', reason: 'Please add what you saw.' }))).toBe('Why: Please add what you saw.');
    expect(outcomeLine(request({ status: 'DECLINED', reason: null }))).toBeNull();
    expect(outcomeLine(request({ status: 'CLOSED' }))).toBe('Nurul Aisyah has left.');
    expect(outcomeLine(request({ status: 'WAITING' }))).toBeNull();
    expect(outcomeLine(request({ status: 'WITHDRAWN' }))).toBeNull();
  });

  it('names a nomination of yourself “Myself”, and says “You got …” once approved (ADR 0055)', () => {
    expect(rowName(request({ self: true, colleagueName: 'Mei' }))).toBe('Myself');
    expect(rowName(request())).toBe('Nurul Aisyah');
    expect(outcomeLine(request({ self: true, status: 'APPROVED', amount: 5 }))).toBe('You got 5 happiness points.');
  });

  it('shows a row’s files only while the nomination holds them — waiting, declined or closed — the same for yourself and a colleague (ADR 0054 E; BR-PTS-258)', () => {
    const files = [{ id: 'f-1', kind: 'image' as const, size: 10, name: 'a.jpg' }, { id: 'f-2', kind: 'pdf' as const, gone: true as const }];
    for (const self of [false, true]) {
      for (const status of ['WAITING', 'DECLINED', 'CLOSED'] as const) expect(rowFiles({ status, files }), `${status} ${self}`).toEqual(files);
      for (const status of ['APPROVED', 'WITHDRAWN'] as const) expect(rowFiles({ status, files }), status).toEqual([]);
    }
    expect(rowFiles({ status: 'WAITING' })).toEqual([]);
  });

  it('shows a waiting nomination’s photo as a tile to open, and its Withdraw question says the files go too', async () => {
    api.mine = [request({ files: [{ id: 'f-1', kind: 'image', size: 10, name: 'a.jpg' }] })];
    open();
    await rows();
    expect(screen.getByRole('button', { name: 'Open image a.jpg' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    expect(dialog().textContent).toContain('It won’t be decided, and its photo is deleted. You can send it again.');
  });

  it('lists each nomination as the server sends it: colleague, status, rule and day, the words and the outcome — never who decided — with Withdraw only on one that waits (AC-PTS-187)', async () => {
    api.mine = [
      request({ id: 'r-wait' }),
      request({ id: 'r-ok', status: 'APPROVED', amount: 20, endedAt: '2025-11-05T02:00:00Z', colleagueName: 'Ravi', note: 'Covered a class.' }),
      request({ id: 'r-no', status: 'DECLINED', reason: 'Not enough detail.', colleagueName: 'Siti', note: 'Helped.' }),
      request({ id: 'r-back', status: 'WITHDRAWN', colleagueName: 'Ben', note: 'Tidy room.' }),
      request({ id: 'r-gone', status: 'CLOSED', colleagueName: 'Lee', note: 'Kind words.' }),
    ];
    open();
    expect((await rows()).map(text)).toEqual([
      'Nurul Aisyah WaitingLove children · 2 Nov 2025Stayed with a crying child.Withdraw',
      'Ravi ApprovedLove children · 2 Nov 2025Covered a class.Ravi got 20 happiness points on 5 Nov 2025.',
      'Siti DeclinedLove children · 2 Nov 2025Helped.Why: Not enough detail.',
      'Ben WithdrawnLove children · 2 Nov 2025Tidy room.',
      'Lee ClosedLove children · 2 Nov 2025Kind words.Lee has left.',
    ]);
    expect(screen.getAllByRole('button', { name: 'Withdraw' })).toHaveLength(1);
  });

  it('shows the first 20 and the rest as the list is scrolled', async () => {
    api.mine = Array.from({ length: 21 }, (_, i) => request({ id: `r-${i}`, status: 'APPROVED', amount: 5 }));
    open();
    expect(await rows()).toHaveLength(20);
    act(() => { sentinels[sentinels.length - 1]([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver); });
    expect(await rows()).toHaveLength(21);
  });

  it('says there are none yet, with a link to nominate — or the link off with why when no rule allows nominations', async () => {
    const page = open();
    expect(await screen.findByText('No nominations yet.')).toBeInTheDocument();
    expect(screen.getByText(/Nominations you send show here\./)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Nominate ›' })).toHaveAttribute('href', '/teachers/t-mei/rewards/requests/new');
    page.unmount();
    api.rules = [{ ...RULE_ON, staffCanRequest: false }, { ...RULE_ON, id: 'r-off', active: false }];
    open();
    const off = await screen.findByText('Nominate');
    await waitFor(() => expect(off).toHaveAccessibleDescription('No earning rule allows nominations yet.'));
    expect(off).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('link', { name: 'Nominate ›' })).toBeNull();
  });

  it('tells anyone but the owner only she can see it, and asks the server for no list', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-hr', email: 'hr@kindertech.test', name: 'HR', role: 'USER', teacherId: 't-hr' }));
    open();
    expect(await screen.findByText('Only Amelia can see this.')).toBeInTheDocument();
    expect(api.mineCalls).toBe(0);
  });

  it('says it couldn’t load the nominations, with Retry', async () => {
    api.mineFail = true;
    open();
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t load your nominations.');
    api.mineFail = false;
    api.mine = [request()];
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await rows()).toHaveLength(1);
  });

  it('puts the focus on the title just after a nomination was sent', async () => {
    api.mine = [request()];
    open('/teachers/t-mei/rewards/requests', { sent: true });
    await rows();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'My nominations' }));
  });
});

describe('My nominations — “Show more”', () => {
  it('offers it only when the words are really cut off, opens and closes them, and watches for the size changing', async () => {
    heights(120, 60);
    api.mine = [request()];
    const page = open();
    const more = await screen.findByRole('button', { name: 'Show more' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(observers[observers.length - 1].observed.map(e => e.tagName)).toEqual(['P']);
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
    // Open, it stops measuring.
    expect(observers.every(o => o.disconnected)).toBe(true);
    page.unmount();
    vi.restoreAllMocks();
    heights(60, 60);
    open();
    await rows();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('shows it when the words get cut off later, as the screen narrows', async () => {
    heights(60, 60);
    api.mine = [request()];
    open();
    await rows();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    vi.restoreAllMocks();
    heights(120, 60);
    act(() => { observers[observers.length - 1].fire(); });
    expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
  });

  it('still measures once on a browser without ResizeObserver', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    heights(120, 60);
    api.mine = [request()];
    open();
    expect(await screen.findByRole('button', { name: 'Show more' })).toBeInTheDocument();
    expect(observers).toEqual([]);
  });
});

describe('My nominations — withdrawing', () => {
  async function askToWithdraw() {
    api.mine = [request()];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    return dialog();
  }
  const confirm = () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Withdraw' }));

  it('asks first, withdraws it, says so, reads the list again and puts the focus on the title (BR-PTS-173)', async () => {
    const d = await askToWithdraw();
    expect(within(d).getByText('Withdraw this nomination?')).toBeInTheDocument();
    expect(d.textContent).toContain('It won’t be decided. You can send it again.');
    const calls = api.mineCalls;
    api.mine = [request({ status: 'WITHDRAWN' })];
    confirm();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(api.withdraw.mock.calls).toEqual([['t-mei', 'req-1']]);
    expect(api.toast.mock.calls).toEqual([['Nomination withdrawn']]);
    await waitFor(() => expect(api.mineCalls).toBe(calls + 1));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'My nominations' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull());
  });

  it('sends nothing on “Keep nomination”', async () => {
    await askToWithdraw();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Keep nomination' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.withdraw).not.toHaveBeenCalled();
  });

  it('counts one already withdrawn as done, and says one decided meanwhile is “Already decided”, or one gone is “Nomination not found”', async () => {
    const cases: [ApiError, unknown[]][] = [
      [new ApiError('This nomination has already been decided.', 409, 'ALREADY_DECIDED', { status: 'WITHDRAWN' }), ['Nomination withdrawn', 'success']],
      [new ApiError('This nomination has already been decided.', 409, 'ALREADY_DECIDED', { status: 'APPROVED' }), ['Already decided', 'info']],
      [new ApiError('Request not found', 404), ['Nomination not found', 'info']],
      [new ApiError('Only the person themselves can change this.', 403), ['Only the person themselves can change this.', 'error']],
    ];
    for (const [refusal, toast] of cases) {
      api.withdraw.mockRejectedValueOnce(refusal);
      api.toast.mockClear();
      api.mine = [request()];
      const page = open();
      fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
      confirm();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(api.toast.mock.calls, refusal.message).toEqual([toast]);
      page.unmount();
    }
  });

  it('keeps the question open, says so and can try again when no answer came', async () => {
    api.withdraw.mockRejectedValueOnce(new Error('offline'));
    await askToWithdraw();
    confirm();
    expect((await within(dialog()).findByRole('alert')).textContent).toBe('Couldn’t withdraw the nomination. Try again.');
    expect(api.toast).not.toHaveBeenCalled();
    confirm();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(api.withdraw).toHaveBeenCalledTimes(2);
    expect(api.toast.mock.calls).toEqual([['Nomination withdrawn']]);
  });

  it('says “Withdrawing…” and takes no second press while it waits', async () => {
    let answer: (v: { ok: true }) => void = () => {};
    api.withdraw.mockImplementation(() => new Promise(r => { answer = r; }));
    await askToWithdraw();
    confirm();
    const busy = within(dialog()).getByRole('button', { name: 'Withdrawing…' }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    fireEvent.click(busy);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Keep nomination' }));
    expect(api.withdraw).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeInTheDocument();
    await act(async () => { answer({ ok: true }); });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
});
