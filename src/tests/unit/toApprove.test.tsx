import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ApiError } from '../../api/client.js';
import type { WaitingPointsRequest } from '../../api/points.js';

// Staff points → To approve and its Review pop-up (ADR 0045 piece 6; points-rewards.md BR-PTS-171, 172, 175 to 177, 179,
// 181, 205, 226; UI-CONVENTIONS §5 "Staff points gets two views", "Review"): the waiting requests this reader may decide,
// oldest first, then those others decide (view only); Approve sends the points shown; Decline needs a reason; a rule
// changed, switched off, or a request decided first by someone else is said plainly. The screen runs for real; only the
// server's answers are faked. Today is 21 December 2026 in Malaysia.

const server = vi.hoisted(() => ({
  rows: [] as unknown[],
  approve: vi.fn(async (_id: string, _amount: number) => ({ ok: true, transactionId: 'tx-1' })),
  decline: vi.fn(async (_id: string, _reason: string) => ({ ok: true })),
  fail: null as unknown,
  /** Where each limited rule stands this month for the person, and whose counts were read. */
  received: [] as { ruleId: string; count: number; limit: number }[],
  receivedAsked: [] as string[],
}));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchWaitingRequests: async () => { if (server.fail) throw server.fail; return server.rows; },
  approvePointsRequest: (id: string, amount: number) => server.approve(id, amount),
  declinePointsRequest: (id: string, reason: string) => server.decline(id, reason),
  fetchReceivedThisMonth: async (teacherId: string) => { server.receivedAsked.push(teacherId); return server.received; },
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: ToApproveView, decidableCount } = await import('../../pages/hr/points/ToApproveView.js');
const { ToastProvider } = await import('../../components/common/Toast.js');

const WAIT = { timeout: 5000 };
const req = (id: string, over: Partial<WaitingPointsRequest> = {}): WaitingPointsRequest => ({
  id, colleague: { teacherId: 't-ai', name: 'Nurul Aisyah', position: 'Teacher' }, requesterName: 'Mei Ling',
  ruleId: 'rule-love', ruleLabel: 'Love children', note: 'Stayed with a crying child until the parent came.', createdAt: '2026-12-18T02:00:00.000Z',
  rule: { amount: 20, active: true, coreValues: [{ id: 'cv-1', name: 'Kindness' }] },
  othersWaiting: 1, approvedThisYear: { toThem: 2, fromThem: 0 }, ordinal: 4, sentMonth: '2026-12', canDecide: true, why: null, ...over,
});

let path = '';
let qc: QueryClient;
function Where() { path = useLocation().pathname + useLocation().search; return null; }
function open(url = '/hr/points/requests') {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}><ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes><Route path="/hr/points/requests" element={<><ToApproveView mobile={false} /><Where /></>} /></Routes>
      </MemoryRouter>
    </ToastProvider></QueryClientProvider>,
  );
}
const dialog = () => screen.getByRole('dialog');
const review = async (name = 'Review', i = 0) => fireEvent.click((await screen.findAllByRole('button', { name }, WAIT))[i]);
const refusal = (code: string, body: Record<string, unknown> = {}) => new ApiError('server words', 409, code, { code, ...body });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T04:00:00.000Z'));
  server.rows = [req('r-1'), req('r-2', { colleague: { teacherId: 't-tan', name: 'Tan Li', position: null }, requesterName: 'Ravi Kumar', createdAt: '2026-12-20T02:00:00.000Z' })];
  server.fail = null;
  server.received = []; server.receivedAsked = [];
  server.approve.mockReset().mockResolvedValue({ ok: true, transactionId: 'tx-1' });
  server.decline.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => vi.useRealTimers());

describe('To approve — the list', () => {
  it('lists the nominations this reader may decide, oldest first, with the colleague, the rule, its points and who nominated them', async () => {
    open();
    const rows = (await screen.findAllByRole('row', {}, WAIT)).slice(1);
    expect(rows.map(r => within(r).getAllByRole('cell')[1].textContent)).toEqual(['Nurul AisyahTeacher', 'Tan Li']);
    expect(rows[0]).toHaveTextContent('18 Dec');
    expect(rows[0]).toHaveTextContent('3 days ago');
    expect(rows[0]).toHaveTextContent('Love children');
    expect(rows[0]).toHaveTextContent('20');
    expect(rows[0]).toHaveTextContent('Mei Ling');
    expect(screen.queryByText(/Others decide/)).toBeNull();
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Sent', 'Staff', 'For', 'Points', 'Nominated by', 'Actions']);
  });

  it('says “Self-nominated” for someone who nominated themselves, and how many files are still there — gone ones not counted', async () => {
    server.rows = [
      req('r-1', { self: true, requesterName: 'Nurul Aisyah', approvedThisYear: null, givenThisMonth: 1,
        files: [{ id: 'f-1', kind: 'image', size: 10, name: 'a.jpg' }, { id: 'f-2', kind: 'pdf', size: 10, name: 'b.pdf' }, { id: 'f-3', kind: 'video', gone: true }] }),
    ];
    open();
    const [row] = (await screen.findAllByRole('row', {}, WAIT)).slice(1);
    expect(row).toHaveTextContent('Self-nominated');
    expect(row).toHaveTextContent('1 photo, 1 document');
  });

  it('puts the ones others decide under “Others decide”, view only — and counts only those the reader may decide on the segment (BR-PTS-205)', async () => {
    server.rows = [req('r-1'), req('r-x', { canDecide: false, why: 'Only someone above Siti in Reports-to can change her points.' })];
    open();
    expect(await screen.findByText('Others decide · 1', {}, WAIT)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Review' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'View' })).toHaveLength(1);
    expect(decidableCount(server.rows as WaitingPointsRequest[])).toBe(1);
    expect(decidableCount(undefined)).toBeUndefined();
  });

  it('says “Nothing to approve.” when nothing waits', async () => {
    server.rows = [];
    open();
    expect(await screen.findByText('Nothing to approve.', {}, WAIT)).toBeInTheDocument();
  });

  it('offers Retry when the list can’t be loaded, and shows it once it loads', async () => {
    server.fail = new ApiError('down', 500);
    open();
    expect(await screen.findByText('Couldn’t load the nominations.', {}, WAIT)).toBeInTheDocument();
    server.fail = null;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Tan Li', {}, WAIT)).toBeInTheDocument();
  });

  it('marks a rule switched off or deleted in the list: only Decline is possible (BR-PTS-177)', async () => {
    server.rows = [req('r-1', { rule: { amount: 20, active: false, coreValues: [] } }), req('r-2', { rule: null })];
    open();
    expect(await screen.findByText('Rule inactive. Only Decline is possible.', {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText('Rule deleted. Only Decline is possible.')).toBeInTheDocument();
  });

  it('opens on the bell’s request with its Review focused — not the pop-up — and the address loses ?r', async () => {
    open('/hr/points/requests?r=r-2');
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-review', 'r-2'), WAIT);
    await waitFor(() => expect(path).toBe('/hr/points/requests'), WAIT);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says the bell’s nomination is no longer waiting when it isn’t listed', async () => {
    open('/hr/points/requests?r=r-gone');
    expect(await screen.findByText('That nomination is no longer waiting.', {}, WAIT)).toBeInTheDocument();
  });
});

describe('To approve — Review', () => {
  it('shows the facts: points with core values, what they saw, who nominated them when, also waiting, approved this year and how often (BR-PTS-175, 176, 226)', async () => {
    open();
    await review();
    const d = dialog();
    for (const text of ['Review nomination', '20 points', 'Kindness', 'Stayed with a crying child until the parent came.', 'Nominated byMei · 18 Dec', '1 other nominated the same.',
      'Mei for Nurul: 2 · Nurul for Mei: 0', 'Mei’s 4th nomination of Nurul under this rule in December.',
      'If this describes an incident, check that it’s in the Incident Log.', 'and is told Mei nominated them.']) {
      expect(d, text).toHaveTextContent(text);
    }
    // Names only in HR's pop-up: no core value icon, not even the heart (BR-PTS-277; AC-PTS-309).
    expect(d.querySelector('svg[data-icon="heart"]')).toBeNull();
  });

  it('shows a self-nomination’s own facts: what they did, self-nominated, how often they were given points under the rule that month — no “between them” counts (BR-PTS-251)', async () => {
    server.rows = [req('r-1', { self: true, requesterName: 'Nurul Aisyah', approvedThisYear: null, givenThisMonth: 2, othersWaiting: 0, ordinal: 2 })];
    open();
    await review();
    const d = dialog();
    for (const text of ['What Nurul did', 'Nominated bySelf-nominated · 18 Dec', 'Given this month', 'Happiness points under this rule 2 times in December.',
      'Nurul’s 2nd self-nomination under this rule in December.', 'Nurul gets 20 happiness points.']) {
      expect(d, text).toHaveTextContent(text);
    }
    expect(d).not.toHaveTextContent('Approved this year');
    expect(d).not.toHaveTextContent('between them');
  });

  it('shows the files in Review, names them in the incident reminder, and tells the approver the person can see them once approved under a rule with a core value (BR-PTS-235, 241)', async () => {
    server.rows = [req('r-1', { files: [{ id: 'f-1', kind: 'image', size: 10, name: 'a.jpg' }, { id: 'f-2', kind: 'image', gone: true }] })];
    open();
    await review();
    const d = dialog();
    expect(d).toHaveTextContent('Photos');
    expect(d).toHaveTextContent('If the words or photo show an incident, check that it’s in the Incident Log.');
    expect(d).toHaveTextContent(', is told Mei nominated them, and can see the photo.');
    expect(within(d).getByRole('button', { name: 'Open image a.jpg' })).toBeInTheDocument();
  });

  it('approves with the points shown, says “Points granted” and moves focus to the next request', async () => {
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(server.approve).toHaveBeenCalledWith('r-1', 20), WAIT);
    expect(await screen.findByText('Happiness points granted', {}, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-review', 'r-2'), WAIT);
  });

  it('refreshes the colleague’s balance and history, and HR’s staff list, once points are granted — not for a decline', async () => {
    open();
    await review();
    const refreshed = vi.spyOn(qc, 'invalidateQueries');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(refreshed).toHaveBeenCalledWith({ queryKey: ['points-teacher', 't-ai'] }), WAIT);
    expect(refreshed).toHaveBeenCalledWith({ queryKey: ['points-tx', 't-ai'] });
    expect(refreshed).toHaveBeenCalledWith({ queryKey: ['points-hr', 'staff'] });
    expect(refreshed).toHaveBeenCalledWith({ queryKey: ['points-hr', 'requests'] });
    refreshed.mockClear();
    await review('Review', 0);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Decline…' }));
    fireEvent.change(within(dialog()).getByLabelText('Reason'), { target: { value: 'Not this time' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(server.decline).toHaveBeenCalled(), WAIT);
    await waitFor(() => expect(refreshed).toHaveBeenCalledWith({ queryKey: ['points-hr', 'requests'] }), WAIT);
    expect(refreshed).not.toHaveBeenCalledWith({ queryKey: ['points-teacher', 't-tan'] });
    expect(refreshed).not.toHaveBeenCalledWith({ queryKey: ['points-hr', 'staff'] });
  });

  it('declines only with a reason, which the requester sees — Decline stays off until one is written (BR-PTS-172)', async () => {
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Decline…' }));
    const decline = within(dialog()).getByRole('button', { name: 'Decline' });
    expect(decline).toBeDisabled();
    expect(dialog()).toHaveTextContent('Mei sees this, not who declined. Nurul isn’t told.');
    fireEvent.change(within(dialog()).getByLabelText('Reason'), { target: { value: '   ' } });
    expect(decline).toBeDisabled();
    fireEvent.change(within(dialog()).getByLabelText('Reason'), { target: { value: '  Please describe what she did.  ' } });
    fireEvent.click(decline);
    await waitFor(() => expect(server.decline).toHaveBeenCalledWith('r-1', 'Please describe what she did.'), WAIT);
    expect(await screen.findByText('Nomination declined', {}, WAIT)).toBeInTheDocument();
  });

  it('tells the approver of a self-nomination that only the person sees a decline’s reason', async () => {
    server.rows = [req('r-1', { self: true, requesterName: 'Nurul Aisyah', approvedThisYear: null, givenThisMonth: 0 })];
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Decline…' }));
    expect(dialog()).toHaveTextContent('Nurul sees this, not who declined.');
    expect(dialog()).not.toHaveTextContent('isn’t told');
  });

  it('shows new points when the rule changed meanwhile, and Approve then sends those (RULE_CHANGED)', async () => {
    server.approve.mockRejectedValueOnce(refusal('RULE_CHANGED', { rule: { amount: 30 } }));
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    expect(await within(dialog()).findByRole('alert', {}, WAIT)).toHaveTextContent('The happiness points changed to 30. Check before you approve.');
    expect(dialog()).toHaveTextContent('30 points');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(server.approve).toHaveBeenLastCalledWith('r-1', 30), WAIT);
  });

  it('turns Approve off with the reason when the rule was switched off meanwhile, and leaves Decline (RULE_OFF)', async () => {
    server.approve.mockRejectedValueOnce(refusal('RULE_OFF'));
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(within(dialog()).getByRole('button', { name: 'Approve' })).toBeDisabled(), WAIT);
    expect(dialog()).toHaveTextContent('This earning rule is inactive, so it can’t be approved.');
    expect(within(dialog()).getByRole('button', { name: 'Decline…' })).toBeEnabled();
    expect(document.activeElement).toHaveTextContent('Decline…');
  });

  it('keeps Approve off for a deleted rule, and both off with the reason for a request someone else decides (BR-PTS-177, 205)', async () => {
    server.rows = [req('r-1', { rule: null }), req('r-x', { canDecide: false, why: 'Only someone above Nurul can change her points.' })];
    open();
    await review();
    expect(within(dialog()).getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(dialog()).toHaveTextContent('This earning rule was deleted, so it can’t be approved.');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await review('View');
    expect(within(dialog()).getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(within(dialog()).getByRole('button', { name: 'Decline…' })).toBeDisabled();
    expect(dialog()).toHaveTextContent('Only someone above Nurul can change her points.');
  });

  it('says who decided first when someone else did — never granting twice (ALREADY_DECIDED, BR-PTS-179)', async () => {
    server.approve.mockRejectedValueOnce(refusal('ALREADY_DECIDED', { status: 'APPROVED', decidedByName: 'Siti Rahman', endedAt: '2026-12-21T01:00:00.000Z', byYou: false }));
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    expect(await within(dialog()).findByText('Siti already approved this on 21 Dec.', {}, WAIT)).toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(server.approve).toHaveBeenCalledTimes(1);
  });

  it('counts their own earlier answer as done, by what the server holds: an Approve that finds their own decline says “Nomination declined” (byYou)', async () => {
    server.approve.mockRejectedValueOnce(refusal('ALREADY_DECIDED', { status: 'DECLINED', decidedByName: 'Ada', byYou: true }));
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Nomination declined', {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText('Happiness points granted')).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
  });

  it('says it couldn’t confirm when the answer is lost, and that trying again won’t grant twice', async () => {
    server.approve.mockRejectedValueOnce(new ApiError('Failed to fetch', 0));
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    expect(await within(dialog()).findByText('We couldn’t confirm this. Try again. It won’t be granted twice.', {}, WAIT)).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Happiness points granted', {}, WAIT)).toBeInTheDocument();
  });

  it('says plainly when it can’t be decided now for another reason — never the server’s words', async () => {
    server.approve.mockRejectedValueOnce(new ApiError('Only someone above Nurul in Reports-to can change her points.', 403));
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    expect(await within(dialog()).findByText('You can’t decide this nomination now.', {}, WAIT)).toBeInTheDocument();
    expect(dialog()).not.toHaveTextContent('Reports-to');
  });
});

// A rule's monthly limit per person received (ADR 0071; points-rewards.md BR-PTS-291, 294; AC-PTS-330, 332): counted on
// what the person has been given this month. Under it, where they stand, grey, under "How often" while Approve is on; at it,
// Approve waits — it can be approved from next month, or declined now.
describe('To approve — Review and the rule’s limit per person (ADR 0071; BR-PTS-291, 294)', () => {
  const howOften = () => within(dialog()).getByText('How often').parentElement as HTMLElement;
  const SO_FAR = 'Nurul has received this 3 of 4 times in December.';

  it('says under “How often”, in grey, where Nurul stands under the limit — “3 of 4 times in December” — and leaves Approve on', async () => {
    server.received = [{ ruleId: 'rule-love', count: 3, limit: 4 }];
    open();
    await review();
    expect(await within(dialog()).findByText(SO_FAR, {}, WAIT)).toBeInTheDocument();
    expect(howOften()).toHaveTextContent(SO_FAR);
    expect(within(dialog()).getAllByText(SO_FAR)).toHaveLength(1);
    expect(within(dialog()).getByRole('button', { name: 'Approve' })).toBeEnabled();
    expect(server.receivedAsked).toEqual(['t-ai']);
  });

  it('turns Approve off at the limit with the reason and when it can be approved — the grey line gone — and leaves Decline', async () => {
    server.received = [{ ruleId: 'rule-love', count: 4, limit: 4 }];
    open();
    await review();
    const why = 'Nurul has received “Love children” 4 times in December, the most this rule allows. You can approve it from 1 January.';
    await waitFor(() => expect(dialog()).toHaveTextContent(why), WAIT);
    expect(within(dialog()).getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(within(dialog()).getByRole('button', { name: 'Decline…' })).toBeEnabled();
    expect(dialog()).not.toHaveTextContent('has received this');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    expect(server.approve).not.toHaveBeenCalled();
  });

  it('says what a lowered rule now allows, and says nothing for a rule with no limit — only other rules have one', async () => {
    server.received = [{ ruleId: 'rule-love', count: 5, limit: 3 }];
    open();
    await review();
    await waitFor(() => expect(dialog()).toHaveTextContent('Nurul has received “Love children” 5 times in December; this rule now allows 3. You can approve it from 1 January.'), WAIT);
    expect(within(dialog()).getByRole('button', { name: 'Approve' })).toBeDisabled();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    server.received = [{ ruleId: 'rule-other', count: 9, limit: 9 }];
    await qc.invalidateQueries({ queryKey: ['points-received'] });
    await review();
    await waitFor(() => expect(server.receivedAsked.length).toBeGreaterThan(1), WAIT);
    expect(dialog()).not.toHaveTextContent('has received');
    expect(within(dialog()).getByRole('button', { name: 'Approve' })).toBeEnabled();
  });

  it('when the limit is reached meanwhile, says “Couldn’t approve: Nurul has reached this rule’s limit for December.” and reads the count again — then Approve is off with the reason', async () => {
    server.received = [{ ruleId: 'rule-love', count: 3, limit: 4 }];
    server.approve.mockRejectedValueOnce(refusal('RECEIVE_LIMIT', { month: '2026-12' }));
    open();
    await review();
    await within(dialog()).findByText(SO_FAR, {}, WAIT);
    server.received = [{ ruleId: 'rule-love', count: 4, limit: 4 }];
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Couldn’t approve: Nurul has reached this rule’s limit for December.', {}, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(within(dialog()).getByRole('button', { name: 'Approve' })).toBeDisabled(), WAIT);
    expect(dialog()).toHaveTextContent('You can approve it from 1 January.');
    expect(dialog()).not.toHaveTextContent('server words');
    expect(server.receivedAsked).toEqual(['t-ai', 't-ai']);
  });

  it('reads no count for a nomination the reader can only view, or one whose rule was deleted', async () => {
    server.rows = [req('r-1', { rule: null }), req('r-x', { canDecide: false, why: 'Only someone above Nurul can change her points.' })];
    open();
    await review();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await review('View');
    expect(dialog()).toHaveTextContent('Only someone above Nurul can change her points.');
    expect(server.receivedAsked).toEqual([]);
  });
});
