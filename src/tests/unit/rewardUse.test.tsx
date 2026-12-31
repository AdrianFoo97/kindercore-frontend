import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { HrReceipt, HrRedemption } from '../../api/points.js';
import { forgetAllDrafts } from '../../utils/formDrafts.js';

// Using a received reward, and its expiry (points-rewards.md, 1.268.0). Staff side — a received reward's page: its owner
// taps Use, picks a day (optional, today or later, by its last day) and a note (optional), and asks; while it waits the
// page says what they asked for and offers Withdraw; then it reads Used, or shows HR's reason if declined (and Use again);
// past its last day it reads Expired. Anyone else looking sees Use off, the view-only band saying why. HR side — Rewards to
// deliver → Asked to use: each ask with Approve and Decline, never one's own; Decline needs a reason; the Delivered list
// says where each one's use stands. Only the server calls are faked; the screens render for real. Today is 15 Dec 2026.

// Whole pages and dialogs render here; on a busy machine one can take a few seconds.
vi.setConfig({ testTimeout: 15_000 });

const api = vi.hoisted(() => ({
  mine: [] as unknown[],
  ask: vi.fn(async (_t: string, _id: string, _b: unknown): Promise<unknown> => ({})),
  withdraw: vi.fn(async (_t: string, _id: string): Promise<unknown> => ({})),
  decline: vi.fn(async (_id: string, _reason: string): Promise<unknown> => ({})),
  toast: vi.fn((_m: string, _t?: string) => {}),
  mobile: false,
}));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchMyRewards: async () => api.mine,
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
  askToUseReward: api.ask,
  withdrawRewardUse: api.withdraw,
  declineRewardUse: api.decline,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: api.mobile, isTablet: api.mobile, width: api.mobile ? 390 : 1280 }) }));
const { default: TeacherRedeemedRewardPage } = await import('../../pages/TeacherRedeemedRewardPage.js');
const { AskedToUseList, DeclineUseDialog, UseLine } = await import('../../pages/hr/rewards/AskedToUse.js');
const { default: RedemptionRow } = await import('../../pages/rewards/RedemptionRow.js');
const { isHeld } = await import('../../pages/rewards/rewardsUi.js');

const received = (over: Record<string, unknown> = {}) => ({
  id: 'm-1', teacherId: 't-1', rewardId: 'r-1', label: 'Half-day leave', icon: 'gift', pointsSpent: 300, status: 'delivered',
  voucherCode: null, redemptionCode: 'RC-1', instructions: null, redeemedDate: '2026-12-01', deliveredAt: '2026-12-08T02:00:00Z',
  createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-08T02:00:00Z', expiresOn: '2026-12-22', expired: false,
  useOn: null, useNote: null, useRequestedAt: null, useDeclineReason: null, usedAt: null, ...over,
});
const signedInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
const openReward = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1/rewards/my/m-1']}>
      <Routes><Route path="/teachers/:id/rewards/my/:redemptionId" element={<TeacherRedeemedRewardPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const useButton = () => screen.queryByRole('button', { name: 'Use' }) as HTMLButtonElement | null;
const dialog = () => screen.getByRole('dialog');
const askButton = () => within(dialog()).getByRole('button', { name: 'Ask to use' }) as HTMLButtonElement;
const dayBox = () => within(dialog()).getByLabelText(/^When/) as HTMLInputElement;
const noteBox = () => within(dialog()).getByLabelText(/^Note/) as HTMLTextAreaElement;
const set = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-15T04:00:00Z')); // noon in Malaysia
  signedInAs('t-1');
  api.mine = [received()];
  api.mobile = false;
  for (const f of [api.ask, api.withdraw, api.decline, api.toast]) f.mockClear();
  api.ask.mockImplementation(async () => ({}));
  api.decline.mockImplementation(async () => ({}));
});
// Half-written forms are kept until a refresh (ADR 0091): forget them so one test's typing never reaches the next.
afterEach(() => { vi.useRealTimers(); localStorage.clear(); forgetAllDrafts(); });

describe('Using a reward — its owner asks on the reward’s page', () => {
  it('offers Use with its last day under it, and asks with the day and note chosen — “Asked to use …” once sent', async () => {
    openReward();
    expect(await screen.findByRole('button', { name: 'Use' })).toBeTruthy();
    expect(screen.getByText('Use by 22 Dec')).toBeTruthy();
    fireEvent.click(useButton()!);
    expect(within(dialog()).getByText('Use Half-day leave')).toBeTruthy();
    expect([dayBox().min, dayBox().max]).toEqual(['2026-12-15', '2026-12-22']);
    set(dayBox(), '2026-12-18');
    set(noteBox(), '  Friday afternoon  ');
    fireEvent.click(askButton());
    await waitFor(() => expect(api.ask).toHaveBeenCalledTimes(1));
    expect(api.ask.mock.calls[0]).toEqual(['t-1', 'm-1', { useOn: '2026-12-18', note: 'Friday afternoon' }]);
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Asked to use Half-day leave'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('asks with no day and no note — both are optional', async () => {
    openReward();
    fireEvent.click(await screen.findByRole('button', { name: 'Use' }));
    expect(askButton().disabled).toBe(false);
    fireEvent.click(askButton());
    await waitFor(() => expect(api.ask.mock.calls[0]).toEqual(['t-1', 'm-1', { useOn: null, note: null }]));
  });

  it('keeps Ask to use off, saying why, for a day already past, a day after it expires, or a note over 500 characters — and keeps what was typed', async () => {
    openReward();
    fireEvent.click(await screen.findByRole('button', { name: 'Use' }));
    for (const [day, words] of [['2026-12-14', 'Choose today or a later day.'], ['2026-12-23', 'Choose a day by 22 Dec, when it expires.']] as const) {
      set(dayBox(), day);
      expect(dayBox().value).toBe(day);
      expect(dialog().textContent, day).toContain(words);
      expect(dayBox().getAttribute('aria-invalid'), day).toBe('true');
      expect(askButton().disabled, day).toBe(true);
    }
    set(dayBox(), '2026-12-22'); // its last day is fine
    expect(askButton().disabled).toBe(false);
    set(noteBox(), 'x'.repeat(501));
    expect(dialog().textContent).toContain('Keep the note to 500 characters.');
    expect(askButton().disabled).toBe(true);
    fireEvent.click(askButton());
    expect(api.ask).not.toHaveBeenCalled();
  });

  it('shows a refusal in the server’s words inside the sheet, and keeps the sheet open', async () => {
    api.ask.mockImplementation(async () => { throw new ApiError('This reward expired on 14 Dec 2026.', 409); });
    openReward();
    fireEvent.click(await screen.findByRole('button', { name: 'Use' }));
    fireEvent.click(askButton());
    await waitFor(() => expect(dialog().textContent).toContain('This reward expired on 14 Dec 2026.'));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('with no last day, offers Use with no “Use by” line', async () => {
    api.mine = [received({ expiresOn: null })];
    openReward();
    expect(await screen.findByRole('button', { name: 'Use' })).toBeTruthy();
    expect(screen.queryByText(/^Use by/)).toBeNull();
  });
});

describe('Using a reward — after asking', () => {
  it('while it waits: “Waiting for approval to use”, the day and note asked for, and Withdraw — no Use button', async () => {
    api.mine = [received({ status: 'use_requested', useOn: '2026-12-18', useNote: 'Friday afternoon', useRequestedAt: '2026-12-15T03:00:00Z' })];
    openReward();
    expect(await screen.findByText('Waiting for approval to use')).toBeTruthy();
    expect(screen.getByText('For 18 Dec.')).toBeTruthy();
    expect(screen.getByText('Friday afternoon')).toBeTruthy();
    expect(useButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(api.withdraw).toHaveBeenCalledWith('t-1', 'm-1'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Ask withdrawn'));
  });

  it('once approved: “Used on …”, and nothing left to tap', async () => {
    api.mine = [received({ status: 'used', usedAt: '2026-12-16T02:00:00Z' })];
    openReward();
    expect(await screen.findByText('Used on 16 Dec.')).toBeTruthy();
    expect(useButton()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull();
  });

  it('once declined: HR’s reason, and Use again', async () => {
    api.mine = [received({ useDeclineReason: 'That day is the school concert' })];
    openReward();
    expect(await screen.findByRole('button', { name: 'Use' })).toBeTruthy();
    expect(screen.getByText('Your last ask was declined.').parentElement!.textContent).toContain('That day is the school concert');
  });

  it('past its last day: “Expired” and the day — no Use', async () => {
    api.mine = [received({ expiresOn: '2026-12-14', expired: true })];
    openReward();
    expect(await screen.findByText('Expired on 14 Dec.')).toBeTruthy();
    expect(screen.getByText('Expired')).toBeTruthy();
    expect(useButton()).toBeNull();
  });
});

describe('A received reward’s page — the line under its name, and the voucher code', () => {
  /** The line under the reward’s name: “Received …” or “Redeemed …”, then the points. */
  const dayLine = async () => (await screen.findByText(/^(Received|Redeemed) .* · 300 pts$/)).textContent;

  it('says “Received” with the day it was delivered once it’s theirs — delivered, asked to use or used — and “Redeemed” with the day asked for before that or when cancelled', async () => {
    for (const [status, words] of [
      ['delivered', 'Received 8 Dec · 300 pts'], ['use_requested', 'Received 8 Dec · 300 pts'], ['used', 'Received 8 Dec · 300 pts'],
      ['redeemed', 'Redeemed 1 Dec · 300 pts'], ['pending', 'Redeemed 1 Dec · 300 pts'], ['cancelled', 'Redeemed 1 Dec · 300 pts'],
    ] as const) {
      api.mine = [received({ status, ...(status === 'redeemed' || status === 'pending' || status === 'cancelled' ? { deliveredAt: null } : {}) })];
      const { unmount } = openReward();
      expect(await dayLine(), status).toBe(words);
      unmount();
    }
  });

  it('shows the voucher code under a “Voucher code” heading on the staff scale — 20 px, bold, sentence case, never upper case — in a solid-bordered box', async () => {
    api.mine = [received({ voucherCode: 'GRAB-1234' })];
    openReward();
    const heading = await screen.findByRole('heading', { level: 2, name: 'Voucher code' });
    expect(heading.style.fontSize).toBe('20px');
    expect(heading.style.fontWeight).toBe('800');
    expect(heading.style.textTransform).toBe('');
    const box = screen.getByText('GRAB-1234').parentElement as HTMLElement;
    expect(box.style.border).toBe('1px solid rgb(221, 214, 254)');
    expect(box.style.border).not.toContain('dashed');
  });
});

describe('Using a reward — someone else looking (a manager, HR)', () => {
  it('sees Use off, tied to the view-only band that says why, and no Withdraw on one waiting', async () => {
    signedInAs('t-boss');
    const page = openReward();
    const use = await screen.findByRole('button', { name: 'Use' }) as HTMLButtonElement;
    expect(use.disabled).toBe(true);
    const band = document.getElementById(use.getAttribute('aria-describedby')!);
    expect(band).not.toBeNull();
    fireEvent.click(use);
    expect(screen.queryByRole('dialog')).toBeNull();
    page.unmount();
    api.mine = [received({ status: 'use_requested', useRequestedAt: '2026-12-15T03:00:00Z' })];
    openReward();
    expect(await screen.findByText('Waiting for approval to use')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull();
  });
});

const ask = (over: Partial<HrRedemption> = {}): HrRedemption => ({
  ...(received({ status: 'use_requested', useRequestedAt: '2026-12-13T03:00:00Z' }) as unknown as HrRedemption),
  teacherName: 'Mia Member', rmValue: '0.00', deliveredByName: 'Hope HR', cancelledAt: null, cancelledByName: null, cancelReason: null,
  usedByName: null, lastWorkingDay: null, hasLeft: false, isOwn: false, ...over,
} as HrRedemption);
const showList = (rows: HrRedemption[]) => {
  const onApprove = vi.fn();
  const onDecline = vi.fn();
  render(<AskedToUseList rows={rows} today="2026-12-15" highlight={null} highlightRef={{ current: null }} approving={null} onApprove={onApprove} onDecline={onDecline} />);
  return { onApprove, onDecline };
};

describe('Rewards to deliver → Asked to use (HR)', () => {
  it('lists each ask with when it was asked, the reward and note, who, and the day — “Any day” when none — with Approve and Decline', () => {
    const { onApprove, onDecline } = showList([
      ask({ id: 'a-1', useOn: '2026-12-18', useNote: 'Friday afternoon' }),
      ask({ id: 'a-2', teacherName: 'Lia Leaving', useOn: null }),
    ]);
    const rows = screen.getAllByRole('row').slice(1);
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Asked', 'Reward', 'Staff', 'For', '']);
    expect(within(rows[0]).getByText('“Friday afternoon”')).toBeTruthy();
    expect(within(rows[0]).getByText('Mia Member')).toBeTruthy();
    expect(within(rows[0]).getByText('18 Dec')).toBeTruthy();
    expect(within(rows[1]).getByText('Any day')).toBeTruthy();
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Approve' }));
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Decline' }));
    expect(onApprove.mock.calls.map(c => c[0].id)).toEqual(['a-1']);
    expect(onDecline.mock.calls.map(c => c[0].id)).toEqual(['a-2']);
  });

  it('never lets HR answer their own ask — both buttons off with the reason, and a tap does nothing', () => {
    const { onApprove, onDecline } = showList([ask({ id: 'a-own', teacherName: 'Hope HR', isOwn: true })]);
    expect(screen.getByText('Hope HR (you)')).toBeTruthy();
    expect(screen.getByText('You can’t approve or decline your own reward.')).toBeTruthy();
    for (const name of ['Approve', 'Decline']) {
      const b = screen.getByRole('button', { name });
      expect([b.getAttribute('aria-disabled'), b.getAttribute('title')], name).toEqual(['true', 'You can’t approve or decline your own reward.']);
      fireEvent.click(b);
    }
    expect(onApprove).not.toHaveBeenCalled();
    expect(onDecline).not.toHaveBeenCalled();
  });

  it('on a phone shows each ask as a card, and says on one’s own why it can’t be answered', () => {
    api.mobile = true;
    showList([ask({ id: 'a-own', isOwn: true, teacherName: 'Hope HR', useOn: '2026-12-18' })]);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('Hope HR (you) · For 18 Dec')).toBeTruthy();
    expect(screen.getByText('You can’t approve or decline your own reward.')).toBeTruthy();
  });

  it('says on HR’s Delivered list where each one’s use stands — asked, used and by whom, expired, its last day — and nothing for one with no limit', () => {
    const line = (r: HrRedemption) => { const { container, unmount } = render(<UseLine r={r} />); const t = container.textContent; unmount(); return t; };
    expect(line(ask({ useOn: '2026-12-18' }))).toBe('Asked to useFor 18 Dec');
    expect(line(ask({ useOn: null }))).toBe('Asked to useFor Any day');
    expect(line(ask({ status: 'used', usedAt: '2026-12-16T02:00:00Z', usedByName: 'Dina Director' }))).toBe('UsedUsed 16 Dec · by Dina Director');
    expect(line(ask({ status: 'delivered', expired: true, expiresOn: '2026-12-14' }))).toBe('ExpiredExpired 14 Dec');
    expect(line(ask({ status: 'delivered', expiresOn: '2026-12-22' }))).toBe('Use by 22 Dec');
    expect(line(ask({ status: 'delivered', expiresOn: null }))).toBe('');
  });
});

describe('Rewards to deliver → declining an ask to use (HR)', () => {
  const showDialog = () => {
    const onDone = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<DeclineUseDialog row={ask({ id: 'a-1' })} onDone={onDone} onClose={onClose} />);
    return { onDone, onClose, box: () => screen.getByRole('textbox') as HTMLTextAreaElement, decline: () => screen.getByRole('button', { name: 'Decline' }) as HTMLButtonElement };
  };

  it('keeps Decline off until a reason is typed, then sends it trimmed and closes', async () => {
    const d = showDialog();
    expect(screen.getByText(/is told your reason/)).toBeTruthy();
    expect(d.decline().disabled).toBe(true);
    set(d.box(), '   ');
    expect(d.decline().disabled).toBe(true);
    set(d.box(), '  That day is the concert  ');
    fireEvent.click(d.decline());
    await waitFor(() => expect(api.decline).toHaveBeenCalledWith('a-1', 'That day is the concert'));
    await waitFor(() => expect(d.onClose).toHaveBeenCalled());
    expect(api.toast).toHaveBeenCalledWith('Use declined');
  });

  it('is not a red, destructive question — nothing is lost — with Back to leave, and counts the reason near its limit', () => {
    const d = showDialog();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Keep waiting' })).toBeNull();
    expect(screen.queryByText(/\/ 500/)).toBeNull();
    set(d.box(), 'x'.repeat(460));
    expect(screen.getByText('460 / 500')).toBeTruthy();
    set(d.box(), 'x'.repeat(501));
    expect(screen.getByText('501 / 500')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Use 500 characters or fewer.');
    expect(d.decline().disabled).toBe(true);
  });

  it('when someone else answered first, says so and closes; with no answer from the server, stays open to try again', async () => {
    api.decline.mockImplementationOnce(async () => { throw new ApiError('This reward was already used.', 409); });
    const first = showDialog();
    set(first.box(), 'Not that day');
    fireEvent.click(first.decline());
    await waitFor(() => expect(first.onClose).toHaveBeenCalled());
    expect(api.toast).toHaveBeenCalledWith('This reward was already used.', 'info');
    document.body.innerHTML = '';
    api.decline.mockImplementationOnce(async () => { throw new Error('offline'); });
    const second = showDialog();
    set(second.box(), 'Not that day');
    fireEvent.click(second.decline());
    expect(await screen.findByText('Couldn’t decline it. Try again.')).toBeTruthy();
    expect(second.onClose).not.toHaveBeenCalled();
  });

  it('declining a receipt asks “Decline Mia’s receipt?”, says the reward stays hers to use, and says “Receipt declined”', async () => {
    const onClose = vi.fn();
    const receipt = { id: 'rc-1', status: 'SUBMITTED', spentSen: 1250, receiptDate: '2026-12-10', payableSen: null, note: null, declineReason: null,
      decidedAt: null, decidedByName: null, paidOn: null, paidReference: null, paidAt: null, paidByName: null, files: [] } satisfies HrReceipt;
    render(<DeclineUseDialog row={ask({ id: 'a-1', label: 'RM 15 treat', receipt })} onDone={async () => {}} onClose={onClose} />);
    expect(screen.getByRole('alertdialog').textContent).toContain('Decline Mia’s receipt?');
    expect(screen.getByText('RM 15 treat stays Mia’s to use, and Mia is told your reason.')).toBeTruthy();
    set(screen.getByRole('textbox'), 'This is a dinner receipt.');
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.decline).toHaveBeenCalledWith('a-1', 'This is a dinner receipt.');
    expect(api.toast).toHaveBeenCalledWith('Receipt declined');
  });
});

describe('Using a reward — in the staff lists (Ready to use, Past rewards)', () => {
  const row = (over: Record<string, unknown>) => {
    const { container, unmount } = render(<MemoryRouter><ul><RedemptionRow to="/x" r={received(over) as never} first isMobile={false} /></ul></MemoryRouter>);
    const text = (container.textContent ?? '').replace(/\s+/g, ' ').trim();
    unmount();
    return text;
  };

  it('keeps on Ready to use only what is still theirs to use — received and not expired, or asked to use — never used or expired', () => {
    expect(isHeld({ status: 'delivered', expired: false })).toBe(true);
    expect(isHeld({ status: 'use_requested', expired: false })).toBe(true);
    expect(isHeld({ status: 'delivered', expired: true })).toBe(false);
    expect(isHeld({ status: 'used', expired: false })).toBe(false);
    for (const status of ['redeemed', 'pending', 'cancelled'] as const) expect(isHeld({ status, expired: false }), status).toBe(false);
  });

  it('says on each row when it must be used by, that it’s waiting, used or expired — with the day', () => {
    expect(row({})).toBe('Half-day leave8 Dec · 300 pts · Use by 22 Dec Received');
    expect(row({ expiresOn: null })).toBe('Half-day leave8 Dec · 300 pts Received');
    expect(row({ status: 'use_requested' })).toBe('Half-day leave8 Dec · 300 pts · Use by 22 Dec Waiting for approval to use');
    expect(row({ status: 'used', usedAt: '2026-12-16T02:00:00Z' })).toBe('Half-day leaveUsed 16 Dec Used');
    expect(row({ expired: true, expiresOn: '2026-12-14' })).toBe('Half-day leaveExpired 14 Dec Expired');
  });
});

// A receipt reward (ADR 0073; points-rewards.md §6.23; BR-PTS-314 to 317; AC-PTS-340 to 345): Use asks for the receipt
// (1–3 photos or PDFs), the amount spent (kept as typed), the receipt's date (from the day it became theirs, not in the
// future, by its last day) and a note, then "Send receipt". Under a valid amount: what will be paid, up to the reward's
// value. While it waits the page says "Receipt sent", and Withdraw says "Receipt withdrawn"; HR's decline says "Receipt
// declined". The receipt reward here is RM 15.00, received 8 Dec, to use by 22 Dec; today is 15 Dec 2026.
describe('Using a receipt reward — its owner sends the receipt', () => {
  const treat = (over: Record<string, unknown> = {}) => received({
    label: 'RM 15 treat', needsUseApproval: true, readyAtOnce: false, needsReceipt: true, upToRm: '15.00', receiptState: null, receipt: null, ...over,
  });
  const pdf = () => new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' });
  const sendButton = () => within(dialog()).getByRole('button', { name: 'Send receipt' }) as HTMLButtonElement;
  const spentBox = () => within(dialog()).getByLabelText('Amount spent') as HTMLInputElement;
  const receiptDay = () => within(dialog()).getByLabelText('Receipt date') as HTMLInputElement;
  const spentLine = () => document.getElementById('use-spent-line')!.textContent;
  const addPdf = async () => {
    fireEvent.change(dialog().querySelector('input[type="file"]')!, { target: { files: [pdf()] } });
    await waitFor(() => expect(within(dialog()).getByText('receipt.pdf')).toBeTruthy());
  };
  // jsdom has no blob addresses: a picked file's tile asks for one.
  beforeEach(() => { URL.createObjectURL = () => 'blob:picked'; URL.revokeObjectURL = () => {}; });
  const openSheet = async () => {
    api.mine = [treat()];
    openReward();
    fireEvent.click(await screen.findByRole('button', { name: 'Use' }));
    expect(within(dialog()).getByText('Use RM 15 treat')).toBeTruthy();
  };

  it('asks for the receipt, the amount spent and the receipt’s date — no day to use it — and keeps Send receipt off, saying “Add a photo or PDF of the receipt.”, until a file is added', async () => {
    await openSheet();
    expect(within(dialog()).queryByLabelText(/^When/)).toBeNull();
    expect(receiptDay().value).toBe('2026-12-15');
    expect([receiptDay().min, receiptDay().max]).toEqual(['2026-12-08', '2026-12-15']);
    set(spentBox(), '12.50');
    expect(sendButton().disabled).toBe(true);
    expect(dialog().textContent).toContain('Add a photo or PDF of the receipt.');
    await addPdf();
    expect(sendButton().disabled).toBe(false);
  });

  it('says under a valid amount what will be paid — what was spent, up to RM 15.00 — and keeps the amount exactly as typed', async () => {
    await openSheet();
    set(spentBox(), '12.5');
    expect(spentLine()).toBe('You’ll be paid RM 12.50.');
    set(spentBox(), '15');
    expect(spentLine()).toBe('You’ll be paid RM 15.00.');
    set(spentBox(), '20.00');
    expect(spentLine()).toBe('You’ll be paid RM 15.00, the most this reward pays.');
    expect(spentBox().value).toBe('20.00');
  });

  it('keeps Send receipt off for a wrong amount, saying why beside it — grey while empty or half typed, red for a mistake — never changing it', async () => {
    await openSheet();
    await addPdf();
    for (const [typed, words, red] of [
      ['', 'Enter the amount spent.', false], ['12.', 'Enter the amount spent in ringgit, with at most 2 decimals.', false],
      ['abc', 'Enter the amount spent in ringgit, with at most 2 decimals.', true], ['12.345', 'Enter the amount spent in ringgit, with at most 2 decimals.', true],
      ['0.00', 'The amount spent must be more than RM 0.00.', true], ['100000', 'The amount spent can be at most RM 99,999.99.', true],
    ] as const) {
      set(spentBox(), typed);
      expect(spentBox().value, typed).toBe(typed);
      expect(spentLine(), typed).toBe(words);
      expect(spentBox().getAttribute('aria-invalid'), typed).toBe(red ? 'true' : null);
      expect(sendButton().disabled, typed).toBe(true);
    }
  });

  it('refuses a receipt dated before the reward was theirs, in the future, or after its last day — in the server’s words', async () => {
    await openSheet();
    await addPdf();
    set(spentBox(), '12.00');
    for (const [day, words] of [
      ['2026-12-07', 'The receipt must be dated from 8 Dec 2026, when this reward became yours.'],
      ['2026-12-16', 'The date on the receipt can’t be in the future.'],
      ['', 'Add the date on the receipt.'],
    ] as const) {
      set(receiptDay(), day);
      expect(sendButton().disabled, day).toBe(true);
      if (day) expect(within(dialog()).getByRole('alert').textContent, day).toBe(words);
      else expect(sendButton().title).toBe(words);
    }
    set(receiptDay(), '2026-12-08');
    expect(sendButton().disabled).toBe(false);
  });

  it('refuses a receipt dated after the reward’s last day — there is no extra time after it', async () => {
    vi.setSystemTime(new Date('2026-12-21T04:00:00Z'));
    api.mine = [treat({ expiresOn: '2026-12-20' })];
    openReward();
    fireEvent.click(await screen.findByRole('button', { name: 'Use' }));
    await addPdf();
    set(spentBox(), '12.00');
    expect(receiptDay().max).toBe('2026-12-20');
    set(receiptDay(), '2026-12-21');
    expect(within(dialog()).getByRole('alert').textContent).toBe('The receipt must be dated by 20 Dec 2026, this reward’s last day.');
    expect(sendButton().disabled).toBe(true);
  });

  it('sends the file, the amount as typed, the date and the note — “Receipt sent” — and shows a refusal in the server’s words inside the sheet', async () => {
    api.ask.mockImplementationOnce(async () => { throw new ApiError('This reward expired on 14 Dec 2026.', 409); });
    await openSheet();
    await addPdf();
    set(spentBox(), ' 12.50 ');
    set(receiptDay(), '2026-12-10');
    set(within(dialog()).getByLabelText(/^Note/), '  Lunch with the class  ');
    fireEvent.click(sendButton());
    expect(await within(dialog()).findByText('This reward expired on 14 Dec 2026.')).toBeTruthy();
    fireEvent.click(sendButton());
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Receipt sent'));
    const [teacherId, id, body, files] = api.ask.mock.calls[1] as unknown as [string, string, unknown, File[]];
    expect([teacherId, id, body]).toEqual(['t-1', 'm-1', { spent: '12.50', receiptDate: '2026-12-10', note: 'Lunch with the class' }]);
    expect(files.map(f => f.name)).toEqual(['receipt.pdf']);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('while it waits says “Receipt sent · RM 12.50 spent.” with Withdraw, which says “Receipt withdrawn”', async () => {
    api.mine = [treat({ status: 'use_requested', useRequestedAt: '2026-12-15T03:00:00Z', receiptState: 'sent',
      receipt: { id: 'rc-1', spentSen: 1250, receiptDate: '2026-12-10', payableSen: null, paidOn: null, declineReason: null, files: [] } })];
    openReward();
    expect(await screen.findByText('Receipt sent · RM 12.50 spent.')).toBeTruthy();
    expect(useButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(api.withdraw).toHaveBeenCalledWith('t-1', 'm-1'));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Receipt withdrawn'));
  });

  it('once approved says what is to be paid, once paid the amount and the day, and once declined HR’s reason with Use again', async () => {
    const rc = { id: 'rc-1', spentSen: 1250, receiptDate: '2026-12-10', payableSen: 1250, paidOn: null, declineReason: null, files: [] };
    api.mine = [treat({ status: 'used', usedAt: '2026-12-12T02:00:00Z', receiptState: 'approved', receipt: rc })];
    const page = openReward();
    expect(await screen.findByText('Approved · RM 12.50 to be paid.')).toBeTruthy();
    page.unmount();
    api.mine = [treat({ status: 'used', usedAt: '2026-12-12T02:00:00Z', receiptState: 'paid', receipt: { ...rc, paidOn: '2026-12-14' } })];
    const paid = openReward();
    expect(await screen.findByText(/^Paid · RM 12\.50 on /)).toBeTruthy();
    paid.unmount();
    api.mine = [treat({ receiptState: 'declined', receipt: { ...rc, payableSen: null, declineReason: 'This is a dinner receipt.' } })];
    openReward();
    expect(await screen.findByText('Your receipt was declined.')).toBeTruthy();
    expect(screen.getByText(/This is a dinner receipt\./)).toBeTruthy();
    expect(useButton()).toBeTruthy();
  });
});
