import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { HrReceipt, HrRedemption } from '../../api/points.js';

// Receipt rewards paid back outside payroll (ADR 0073 §7; points-rewards.md §6.24; BR-PTS-316, 318 to 324; AC-PTS-354 to
// 361): HR's Rewards to deliver → To pay. Unpaid lists each approved receipt reward with what to pay — what was spent, up to
// the reward's RM value — and the total; Mark as paid takes the date paid (not in the future, not before it was approved)
// and an optional reference. Paid offers the payment record and Mark as not paid, which needs a reason. Nobody marks their
// own. Plus the browser's own money and date helpers (api/rewardReceipts.ts; the server's words are checked against the
// server's in the backend's rewardReceipts.parity.test.ts). Only the server calls are faked. Today is 15 Jan 2027.

vi.setConfig({ testTimeout: 15_000 });

const api = vi.hoisted(() => ({
  pages: {} as Record<string, { rows: unknown[]; nextOffset: number | null; totalSen?: number }>,
  fail: false,
  paid: vi.fn(async (_id: string, _b: unknown): Promise<unknown> => ({})),
  notPaid: vi.fn(async (_id: string, _reason: string): Promise<unknown> => ({})),
  payments: vi.fn(async (_id: string): Promise<unknown[]> => []),
  toast: vi.fn((_m: string, _t?: string) => {}),
}));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchRedemptions: async (view: string, _offset: number, paid?: boolean) => {
    if (api.fail) throw new Error('offline');
    return api.pages[`${view}:${paid ? 1 : 0}`] ?? { rows: [], nextOffset: null };
  },
}));
vi.mock('../../api/rewardReceipts.js', async orig => ({
  ...(await orig<typeof import('../../api/rewardReceipts.js')>()),
  markRewardPaid: api.paid,
  markRewardNotPaid: api.notPaid,
  fetchRewardPayments: api.payments,
  fetchReceiptFile: async () => new Blob(['x'], { type: 'image/png' }),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const R = await import('../../api/rewardReceipts.js');
const { toPaySen, approvedDayOf } = await import('../../pages/hr/rewards/rewardsHrUi.js');
const { default: ToPay } = await import('../../pages/hr/rewards/ToPay.js');
const { MarkPaidModal, NotPaidDialog, PaymentRecordModal } = await import('../../pages/hr/rewards/PayDialogs.js');

const TODAY = '2027-01-15';
const receipt = (over: Partial<HrReceipt> = {}): HrReceipt => ({
  id: 'rc-1', status: 'APPROVED', spentSen: 1250, receiptDate: '2027-01-08', payableSen: 1250, note: null, declineReason: null,
  decidedAt: '2027-01-10T02:00:00Z', decidedByName: 'Hope HR', paidOn: null, paidReference: null, paidAt: null, paidByName: null,
  files: [], ...over,
});
const row = (over: Partial<HrRedemption> = {}): HrRedemption => ({
  id: 'rd-1', teacherId: 't-mia', rewardId: 'r-treat', label: 'RM 15 treat', icon: 'gift', pointsSpent: 300, status: 'used',
  voucherCode: null, redemptionCode: 'RC-1', instructions: null, redeemedDate: '2027-01-02', deliveredAt: '2027-01-03T02:00:00Z',
  createdAt: '2027-01-02T02:00:00Z', updatedAt: '2027-01-10T02:00:00Z', expiresOn: null, expired: false, useOn: null, useNote: null,
  useRequestedAt: '2027-01-09T02:00:00Z', useDeclineReason: null, usedAt: '2027-01-10T02:00:00Z',
  needsUseApproval: true, readyAtOnce: false, needsReceipt: true, receiptState: 'approved', receipt: receipt(),
  teacherName: 'Mia Member', rmValue: '15.00', deliveredByName: 'Hope HR', cancelledAt: null, cancelledByName: null, cancelReason: null,
  usedByName: 'Hope HR', lastWorkingDay: null, hasLeft: false, isOwn: false, ...over,
} as unknown as HrRedemption);
const withClient = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const set = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-15T04:00:00Z'));
  api.pages = {}; api.fail = false;
  for (const f of [api.paid, api.notPaid, api.payments, api.toast]) f.mockReset();
  api.paid.mockImplementation(async () => ({}));
  api.notPaid.mockImplementation(async () => ({}));
  api.payments.mockImplementation(async () => []);
});
afterEach(() => { vi.useRealTimers(); });

describe('A receipt reward’s money, worked out in the browser', () => {
  it('reads an RM value digit by digit into whole sen, and writes sen back as ringgit', () => {
    expect(['15.00', '15', '15.5', '0.01', '99999.99'].map(R.rmToSen)).toEqual([1500, 1500, 1550, 1, 9_999_999]);
    expect([R.senText(1250), R.senText(1500), R.senText(123456)]).toEqual(['RM 12.50', 'RM 15.00', 'RM 1,234.56']);
  });

  it('pays what was spent, up to the reward’s RM value — never more (BR-PTS-316)', () => {
    expect([R.payableSen(1200, '15.00'), R.payableSen(1500, '15.00'), R.payableSen(2000, '15.00')]).toEqual([1200, 1500, 1500]);
    expect(R.paidBackText(1250, '15.00')).toBe('You’ll be paid RM 12.50.');
    expect(R.paidBackText(2000, '15.00')).toBe('You’ll be paid RM 15.00, the most this reward pays.');
  });

  it('shows “Up to RM 15.00” only on a receipt reward with an RM value', () => {
    expect(R.upToText({ needsReceipt: true, upToRm: '15.00' })).toBe('Up to RM 15.00');
    expect(R.upToText({ needsReceipt: false, upToRm: '15.00' })).toBeNull();
    expect(R.upToText({ needsReceipt: true, upToRm: null })).toBeNull();
    expect(R.upToText({})).toBeNull();
  });

  it('treats an empty or half-typed amount as not finished yet, and anything else as said', () => {
    expect(['', '  ', '12.', '0.'].map(R.spentUnfinished)).toEqual([true, true, true, true]);
    expect(['12', '12.5', 'abc', '.5'].map(R.spentUnfinished)).toEqual([false, false, false, false]);
  });

  it('pays the amount fixed when HR approved it, and works it out only for an older row without one', () => {
    expect(toPaySen(row())).toBe(1250);
    expect(toPaySen(row({ receipt: receipt({ payableSen: 1500, spentSen: 1800 }), rmValue: '20.00' }))).toBe(1500);
    expect(toPaySen(row({ receipt: receipt({ payableSen: null, spentSen: 1800 }) }))).toBe(1500);
    expect(toPaySen(row({ receipt: null }))).toBeNull();
  });

  it('takes the day it was approved as the Malaysian day of HR’s decision', () => {
    expect(approvedDayOf(row({ receipt: receipt({ decidedAt: '2027-01-10T17:00:00Z' }) }))).toBe('2027-01-11');
    expect(approvedDayOf(row({ receipt: null, usedAt: '2027-01-09T02:00:00Z' }))).toBe('2027-01-09');
    expect(approvedDayOf(row({ receipt: null, usedAt: null }))).toBeNull();
  });
});

describe('Rewards to deliver → To pay (HR)', () => {
  const openToPay = (paid = false) => {
    const onPaidChange = vi.fn();
    withClient(<ToPay paid={paid} onPaidChange={onPaidChange} today={TODAY} isMobile={false} refresh={async () => {}} />);
    return { onPaidChange };
  };
  const cells = (tr: HTMLElement) => [...tr.querySelectorAll('td')].map(td => td.textContent);

  it('lists Unpaid with who, the reward, what was spent, what to pay and the day approved — and the count and total to pay', async () => {
    api.pages['pay:0'] = { rows: [row(), row({ id: 'rd-2', teacherName: 'Cara Colleague', redemptionCode: 'RC-2', receipt: receipt({ id: 'rc-2', spentSen: 2000, payableSen: 1500 }) })], nextOffset: null, totalSen: 2750 };
    openToPay();
    expect(await screen.findByText('2 to pay · RM 27.50')).toBeTruthy();
    const [first, second] = screen.getAllByRole('row').slice(1);
    expect(cells(first).slice(0, 6)).toEqual(['Mia Member', 'RM 15 treatRC-1', '—', 'RM 12.50', 'RM 12.50', '10 Jan']);
    expect(cells(second).slice(3, 5)).toEqual(['RM 20.00', 'RM 15.00']);
    expect(within(first).getByRole('button', { name: 'Mark as paid' })).toBeTruthy();
  });

  it('never lets HR mark their own reward paid — the button says why, to a screen reader too, and a tap does nothing', async () => {
    api.pages['pay:0'] = { rows: [row({ isOwn: true, teacherName: 'Hope HR' })], nextOffset: null, totalSen: 1250 };
    openToPay();
    const own = await screen.findByRole('button', { name: 'Mark as paid. You can’t mark your own reward paid or not paid.' });
    expect(own.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Hope HR (you)')).toBeTruthy();
    fireEvent.click(own);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says “Nothing to pay.” with nothing approved, and “Couldn’t load payments.” with Retry when the list fails', async () => {
    openToPay();
    expect(await screen.findByText('Nothing to pay.')).toBeTruthy();
    expect(screen.queryByText(/to pay ·/)).toBeNull();
    document.body.innerHTML = '';
    api.fail = true;
    openToPay();
    expect(await screen.findByText('Couldn’t load payments.')).toBeTruthy();
    api.fail = false;
    api.pages['pay:0'] = { rows: [row()], nextOffset: null, totalSen: 1250 };
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('1 to pay · RM 12.50')).toBeTruthy();
  });

  it('on Paid shows the day paid and the reference, with the payment record and Mark as not paid in the row’s menu — off on one’s own', async () => {
    const paidRc = receipt({ paidOn: '2027-01-12', paidReference: 'TRX-889', paidByName: 'Dina Director' });
    api.pages['pay:1'] = { rows: [row({ receiptState: 'paid', receipt: paidRc }), row({ id: 'rd-9', isOwn: true, receiptState: 'paid', receipt: paidRc })], nextOffset: null };
    openToPay(true);
    const [first, own] = (await screen.findAllByRole('row')).slice(1);
    expect(cells(first)[5]).toBe('12 JanTRX-889');
    expect(within(first).queryByRole('button', { name: /^Mark as paid/ })).toBeNull();
    fireEvent.click(within(first).getByRole('button', { name: /^Actions for RM 15 treat/ }));
    expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toEqual(['Payment record…', 'View receipt…', 'Mark as not paid…']);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(within(own).getByRole('button', { name: /^Actions for RM 15 treat/ }));
    const notPaid = screen.getAllByRole('menuitem').find(m => m.textContent === 'Mark as not paid…')!;
    expect(notPaid.getAttribute('aria-disabled')).toBe('true');
    expect(notPaid.title).toBe('You can’t mark your own reward paid or not paid.');
  });
});

describe('To pay → Mark as paid (HR)', () => {
  const showModal = (r = row()) => {
    const onClose = vi.fn();
    const onDone = vi.fn(async () => {});
    render(<MarkPaidModal row={r} today={TODAY} onDone={onDone} onClose={onClose} />);
    const d = screen.getByRole('dialog');
    return {
      d, onClose, onDone,
      day: () => d.querySelector('input[type="date"]') as HTMLInputElement,
      ref: () => within(d).getByPlaceholderText('e.g. bank reference') as HTMLInputElement,
      save: () => within(d).getByRole('button', { name: 'Mark as paid' }) as HTMLButtonElement,
    };
  };

  it('is titled “Mark as paid”, says “RM 12.50 · Mia Member · RM 15 treat” under it, starts on today, and sends the day and a trimmed reference', async () => {
    const m = showModal();
    expect(m.d.getAttribute('aria-label')).toBe('Mark as paid');
    expect(m.d.textContent).toContain('RM 12.50 · Mia Member · RM 15 treat');
    expect(m.day().value).toBe(TODAY);
    expect([m.day().min, m.day().max]).toEqual(['2027-01-10', TODAY]);
    set(m.day(), '2027-01-12');
    set(m.ref(), '  TRX-889  ');
    fireEvent.click(m.save());
    await waitFor(() => expect(m.onClose).toHaveBeenCalled());
    expect(api.paid.mock.calls).toEqual([['rd-1', { paidOn: '2027-01-12', reference: 'TRX-889' }]]);
    expect(api.toast).toHaveBeenCalledWith('Marked as paid');
    expect(m.onDone).toHaveBeenCalled();
  });

  it('sends no reference when none is typed', async () => {
    const m = showModal();
    fireEvent.click(m.save());
    await waitFor(() => expect(api.paid).toHaveBeenCalledTimes(1));
    expect(api.paid.mock.calls[0]).toEqual(['rd-1', { paidOn: TODAY, reference: null }]);
  });

  it('keeps Mark as paid off for no date, a date in the future or before it was approved, or a reference over 60 characters — saying why', () => {
    const m = showModal();
    for (const [day, words] of [
      ['', 'Add the date paid.'],
      ['2027-01-16', 'The date paid can’t be in the future.'],
      ['2027-01-09', 'The date paid can’t be before 10 Jan 2027, when it was approved.'],
    ] as const) {
      set(m.day(), day);
      expect(m.save().disabled, day).toBe(true);
      expect(m.save().title, day).toBe(words);
    }
    set(m.day(), '2027-01-10');
    expect(m.save().disabled).toBe(false);
    set(m.ref(), 'x'.repeat(61));
    expect(m.save().disabled).toBe(true);
    expect(m.d.textContent).toContain('Use 60 characters or fewer for the reference.');
    set(m.ref(), 'x'.repeat(60));
    expect(m.save().disabled).toBe(false);
  });

  it('when someone else marked it first, says the server’s words as info and closes; another refusal stays open in the server’s words; no answer says “Couldn’t mark it as paid. Try again.”', async () => {
    api.paid.mockImplementationOnce(async () => { throw new ApiError('This reward is already marked paid.', 409); });
    const first = showModal();
    fireEvent.click(first.save());
    await waitFor(() => expect(first.onClose).toHaveBeenCalled());
    expect(api.toast).toHaveBeenCalledWith('This reward is already marked paid.', 'info');
    document.body.innerHTML = '';
    api.paid.mockImplementationOnce(async () => { throw new ApiError('The date paid can’t be in the future.', 400); });
    const second = showModal();
    fireEvent.click(second.save());
    expect(await within(second.d).findByText('The date paid can’t be in the future.')).toBeTruthy();
    expect(second.onClose).not.toHaveBeenCalled();
    document.body.innerHTML = '';
    api.paid.mockImplementationOnce(async () => { throw new Error('offline'); });
    const third = showModal();
    fireEvent.click(third.save());
    expect(await within(third.d).findByText('Couldn’t mark it as paid. Try again.')).toBeTruthy();
    expect(third.onClose).not.toHaveBeenCalled();
  });
});

describe('To pay → Mark as not paid (HR)', () => {
  it('asks “Mark RM 12.50 as not paid?”, says it goes back to Unpaid and Mia is told the reason, and needs one — sent trimmed', async () => {
    const onClose = vi.fn();
    render(<NotPaidDialog row={row({ receiptState: 'paid', receipt: receipt({ paidOn: '2027-01-12' }) })} onDone={async () => {}} onClose={onClose} />);
    const d = screen.getByRole('alertdialog');
    expect(d.textContent).toContain('Mark RM 12.50 as not paid?');
    expect(d.textContent).toContain('It goes back to Unpaid, and Mia is told your reason.');
    const go = within(d).getByRole('button', { name: 'Mark as not paid' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    set(within(d).getByRole('textbox'), '   ');
    expect(go.disabled).toBe(true);
    set(within(d).getByRole('textbox'), '  The transfer bounced  ');
    fireEvent.click(go);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.notPaid.mock.calls).toEqual([['rd-1', 'The transfer bounced']]);
    expect(api.toast).toHaveBeenCalledWith('Marked as not paid');
  });

  it('keeps it off for a reason over 500 characters, and on no answer stays open: “Couldn’t mark it as not paid. Try again.”', async () => {
    api.notPaid.mockImplementationOnce(async () => { throw new Error('offline'); });
    const onClose = vi.fn();
    render(<NotPaidDialog row={row()} onDone={async () => {}} onClose={onClose} />);
    const d = screen.getByRole('alertdialog');
    const go = within(d).getByRole('button', { name: 'Mark as not paid' }) as HTMLButtonElement;
    set(within(d).getByRole('textbox'), 'x'.repeat(501));
    expect(go.disabled).toBe(true);
    expect(d.textContent).toContain('Use 500 characters or fewer.');
    set(within(d).getByRole('textbox'), 'Wrong person');
    fireEvent.click(go);
    expect(await within(d).findByText('Couldn’t mark it as not paid. Try again.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('To pay → the payment record (HR)', () => {
  const paidRow = row({ receiptState: 'paid', receipt: receipt({ paidOn: '2027-01-12', paidReference: 'TRX-889', paidByName: 'Dina Director' }) });

  it('shows what was spent and paid, the day, reference and who, and each step of the record oldest first', async () => {
    api.payments.mockImplementation(async () => [
      { id: 'p-1', kind: 'PAID', amountSen: 1250, paidOn: '2027-01-11', reference: 'TRX-100', reason: null, byName: 'Hope HR', at: '2027-01-11T02:00:00Z' },
      { id: 'p-2', kind: 'NOT_PAID', amountSen: 1250, paidOn: '2027-01-11', reference: null, reason: 'The transfer bounced', byName: 'Hope HR', at: '2027-01-11T06:00:00Z' },
      { id: 'p-3', kind: 'PAID', amountSen: 1250, paidOn: '2027-01-12', reference: 'TRX-889', reason: null, byName: 'Dina Director', at: '2027-01-12T02:00:00Z' },
    ]);
    withClient(<PaymentRecordModal row={paidRow} onClose={() => {}} />);
    const d = screen.getByRole('dialog');
    expect(d.getAttribute('aria-label')).toBe('Payment record');
    expect(d.textContent).toContain('RM 15 treat · Mia Member');
    const steps = await within(d).findAllByRole('listitem');
    expect(steps.map(s => s.textContent)).toEqual([
      'Paid RM 12.50 · 11 Jan · Hope HRTRX-100',
      'Marked as not paid · 11 Jan · Hope HRThe transfer bounced',
      'Paid RM 12.50 · 12 Jan · Dina DirectorTRX-889',
    ]);
    for (const fact of ['RM 12.50', '12 Jan', 'TRX-889', 'Dina Director', '8 Jan']) expect(d.textContent).toContain(fact);
    expect(api.payments).toHaveBeenCalledWith('rd-1');
  });

  it('says “Loading…” only after 250 ms, then the record', async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-15T04:00:00Z'));
    let answer: (v: unknown[]) => void = () => {};
    api.payments.mockImplementation(() => new Promise<unknown[]>(ok => { answer = ok; }));
    withClient(<PaymentRecordModal row={paidRow} onClose={() => {}} />);
    const d = screen.getByRole('dialog');
    await act(async () => { vi.advanceTimersByTime(240); });
    expect(d.textContent).not.toContain('Loading…');
    await act(async () => { vi.advanceTimersByTime(20); });
    expect(d.textContent).toContain('Loading…');
    await act(async () => { answer([{ id: 'p-1', kind: 'PAID', amountSen: 1250, paidOn: '2027-01-12', reference: null, reason: null, byName: 'Dina Director', at: '2027-01-12T02:00:00Z' }]); });
    // The answer reaches the screen on the query library's next tick.
    await act(async () => { vi.advanceTimersByTime(10); });
    expect(d.textContent).not.toContain('Loading…');
    expect(within(d).getByRole('listitem').textContent).toBe('Paid RM 12.50 · 12 Jan · Dina Director');
  });

  it('says “Couldn’t load the record.” with Retry when it fails, and the record once Retry works', async () => {
    api.payments.mockImplementationOnce(async () => { throw new Error('offline'); });
    withClient(<PaymentRecordModal row={paidRow} onClose={() => {}} />);
    const d = screen.getByRole('dialog');
    expect(await within(d).findByText('Couldn’t load the record.')).toBeTruthy();
    api.payments.mockImplementation(async () => [{ id: 'p-1', kind: 'PAID', amountSen: 1250, paidOn: '2027-01-12', reference: null, reason: null, byName: 'Dina Director', at: '2027-01-12T02:00:00Z' }]);
    fireEvent.click(within(d).getByRole('button', { name: 'Retry' }));
    expect((await within(d).findByRole('listitem')).textContent).toBe('Paid RM 12.50 · 12 Jan · Dina Director');
  });
});
