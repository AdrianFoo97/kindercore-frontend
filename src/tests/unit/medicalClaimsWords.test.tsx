import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ClaimStaffOption, HistoryLine, MedicalClaimList } from '../../api/medicalClaims.js';
import {
  amountProblem, approvalText, claimFormProblem, dayText, historyText, hrStatusText, leftSummary, onlyOwnerSees, onlyOwnerSeesClaims, senOf,
  staffStatusText, visitDateProblem, willApproveText,
} from '../../pages/medicalClaims/claimWords.js';
import { receiptProblemOf, receiptRules } from '../../pages/medicalClaims/receiptFiles.js';

// Medical claims in the browser (medical-claims.md BR-MED-8 to 33; UI-CONVENTIONS §5 "Medical claims"): the words HR and
// staff read, why the form's Save is off, the receipt rules, the addresses the screens call (no file extension, so the
// Hostinger CDN never caches a private receipt), and the HR list's Staff filter. The server's own rules are proved by
// the backend's medicalClaims tests.

const api = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  fetchPrivateFile: vi.fn(),
}));
vi.mock('../../api/client.js', async orig => ({
  ...(await orig<typeof import('../../api/client.js')>()), apiFetch: api.apiFetch, fetchPrivateFile: api.fetchPrivateFile,
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.mock('../../utils/signedInUser.js', async orig => ({
  ...(await orig<typeof import('../../utils/signedInUser.js')>()), useSignedInUser: () => ({ teacherId: 't-hr', name: 'Hana HR' }),
}));

const TODAY = '2026-12-24';
afterEach(() => { vi.useRealTimers(); });
beforeEach(() => { api.apiFetch.mockReset(); api.fetchPrivateFile.mockReset(); });

describe('Medical claims — the words on the screens', () => {
  it('writes a day without the year in this year, and with it otherwise', () => {
    expect(dayText('2026-12-12', TODAY)).toBe('12 Dec');
    expect(dayText('2025-12-12', TODAY)).toBe('12 Dec 2025');
  });

  it('says how much a claim approves: all of it, part of it “limit reached”, or nothing to pay (BR-MED-12)', () => {
    expect(willApproveText(8000, 12000)).toBe('RM 80.00 will be approved.');
    expect(willApproveText(12000, 8000)).toBe('RM 80.00 of RM 120.00 will be approved: limit reached.');
    expect(willApproveText(5000, 0)).toBe('RM 0.00 of RM 50.00 will be approved: limit reached. Nothing to pay.');
    expect(approvalText({ amountSen: 12000, approvedSen: 8000, approval: 'LIMIT_REACHED' })).toBe('RM 80.00 of RM 120.00 approved: limit reached.');
    expect(approvalText({ amountSen: 8000, approvedSen: 8000, approval: 'FULL' })).toBeNull();
  });

  it('gives HR “To pay” and the staff member “To be paid” — both “Paid 20 Dec” once paid', () => {
    expect(hrStatusText({ status: 'TO_PAY', paidOn: null }, TODAY)).toBe('To pay');
    expect(staffStatusText({ status: 'TO_PAY', paidOn: null }, TODAY)).toBe('To be paid');
    expect(hrStatusText({ status: 'PAID', paidOn: '2026-12-20' }, TODAY)).toBe('Paid 20 Dec');
    expect(staffStatusText({ status: 'PAID', paidOn: '2026-12-20' }, TODAY)).toBe('Paid 20 Dec');
    expect(staffStatusText({ status: 'NOTHING_TO_PAY', paidOn: null }, TODAY)).toBe('Nothing to pay');
  });

  it('sums up what’s left: “RM 80.00 left this quarter”, “None left this month”, “Not covered”, “Not set up yet”', () => {
    expect(leftSummary({ period: 'QUARTER', limitSen: 20000, leftSen: 8000 })).toBe('RM 80.00 left this quarter');
    expect(leftSummary({ period: 'MONTH', limitSen: 20000, leftSen: 0 })).toBe('None left this month');
    expect(leftSummary({ period: 'YEAR', limitSen: 0, leftSen: 0 })).toBe('Not covered');
    expect(leftSummary(null)).toBe('Not set up yet');
  });

  it('tells a manager only the staff member sees their own claims — by first name, never a guessed pronoun', () => {
    expect(onlyOwnerSees('Aisyah Rahman')).toBe('Only Aisyah sees these');
    expect(onlyOwnerSees(null)).toBe('Only the staff member sees these');
    expect(onlyOwnerSeesClaims('  Mei Ling Tan ')).toBe('Only Mei sees these medical claims here.');
    expect(onlyOwnerSeesClaims('')).toBe('Only the staff member sees these medical claims here.');
  });

  it('writes each history step with its Malaysian time — with the year only when it isn’t this year', () => {
    const line = (over: Partial<HistoryLine>): HistoryLine => ({ kind: 'RECORDED', at: '2026-12-12T02:42:00Z', byName: 'Hana', before: null, after: null, reason: null, ...over });
    expect(historyText(line({}), TODAY)).toEqual({ text: 'Recorded by Hana', when: '12 Dec, 10:42 AM' });
    // 16:30 UTC is 12:30 AM the next Malaysian day — and a day last year carries the year.
    expect(historyText(line({ at: '2025-12-11T16:30:00Z' }), TODAY).when).toBe('12 Dec 2025, 12:30 AM');
    expect(historyText(line({ kind: 'PAID', after: { paidOn: '2026-12-20', reference: 'TRX-9' } }), TODAY).text).toBe('Marked paid by Hana · paid 20 Dec · ref TRX-9');
    expect(historyText(line({ kind: 'NOT_PAID', reason: 'Wrong account' }), TODAY).text).toBe('Marked not paid by Hana: Wrong account');
    expect(historyText(line({
      kind: 'EDITED',
      before: { amountSen: 12000, visitDate: '2026-12-01', clinic: 'Klinik A', note: '', approvedSen: 8000 },
      after: { amountSen: 9000, visitDate: '2026-12-02', clinic: 'Klinik B', note: 'x', approvedSen: 8000 },
    }), TODAY).text).toBe('Changed by Hana: Amount RM 120.00 → RM 90.00 · Date of visit 1 Dec → 2 Dec · Clinic Klinik A → Klinik B · Note changed');
  });
});

describe('Medical claims — why the claim form’s Save is off', () => {
  const who = { name: 'Aisyah Rahman', joinDate: '2025-03-01', lastWorkingDay: '2026-11-30' };
  const ok = { teacherId: 't-a', visitDate: '2026-11-20', clinic: 'Klinik Mesra', amount: '80.00', note: '' };

  it('takes typed ringgit as whole sen and never rounds', () => {
    expect(senOf('120')).toBe(12000);
    expect(senOf('120.5')).toBe(12050);
    expect(senOf(' 0.05 ')).toBe(5);
    expect(senOf('120.505')).toBeNull();
    expect(senOf('RM 5')).toBeNull();
  });

  it('says what’s wrong with an amount, word for word', () => {
    expect(amountProblem('', 1, 'Enter the amount.')).toBe('Enter the amount.');
    expect(amountProblem('15.', 1, 'x')).toBe('Add the sen, e.g. 15.50.');
    expect(amountProblem('15.505', 1, 'x')).toBe('Use at most 2 decimal places.');
    expect(amountProblem('abc', 1, 'x')).toBe('Use numbers only, e.g. 15.00.');
    expect(amountProblem('0', 1, 'x')).toBe('Use more than RM 0.00.');
    expect(amountProblem('0', 0, 'x')).toBeNull();
    expect(amountProblem('100000.00', 1, 'x')).toBe('Use RM 99,999.99 or less.');
    expect(amountProblem('99999.99', 1, 'x')).toBeNull();
  });

  it('refuses a visit in the future, before the join date or after the last working day (BR-MED-9)', () => {
    expect(visitDateProblem('2026-12-25', who, TODAY)).toBe('The date of visit can’t be in the future.');
    expect(visitDateProblem('2025-02-28', who, TODAY)).toBe('The visit is before Aisyah’s join date, 1 Mar 2025.');
    expect(visitDateProblem('2026-12-01', who, TODAY)).toBe('The visit is after Aisyah’s last working day, 30 Nov 2026.');
    expect(visitDateProblem('2026-11-30', who, TODAY)).toBeNull();
    expect(visitDateProblem(TODAY, null, TODAY)).toBeNull();
  });

  it('gives the first reason in the form’s order — grey while still to fill in, red when wrong', () => {
    expect(claimFormProblem(ok, who, TODAY)).toBeNull();
    expect(claimFormProblem({ ...ok, teacherId: '' }, who, TODAY)).toEqual({ text: 'Choose who it’s for.', tone: 'missing' });
    expect(claimFormProblem({ ...ok, visitDate: '' }, who, TODAY)).toEqual({ text: 'Add the date of visit.', tone: 'missing' });
    expect(claimFormProblem({ ...ok, visitDate: '2026-02-30' }, who, TODAY)).toEqual({ text: 'Add the date of visit.', tone: 'wrong' });
    expect(claimFormProblem({ ...ok, clinic: '  ' }, who, TODAY)).toEqual({ text: 'Add the clinic.', tone: 'missing' });
    expect(claimFormProblem({ ...ok, clinic: 'x'.repeat(121) }, who, TODAY)).toEqual({ text: 'Use 120 characters or fewer for the clinic.', tone: 'wrong' });
    expect(claimFormProblem({ ...ok, amount: '' }, who, TODAY)).toEqual({ text: 'Enter the amount.', tone: 'missing' });
    expect(claimFormProblem({ ...ok, amount: '15.' }, who, TODAY)).toEqual({ text: 'Add the sen, e.g. 15.50.', tone: 'missing' });
    expect(claimFormProblem({ ...ok, amount: '0' }, who, TODAY)).toEqual({ text: 'Use more than RM 0.00.', tone: 'wrong' });
    expect(claimFormProblem({ ...ok, note: 'x'.repeat(501) }, who, TODAY)).toEqual({ text: 'Use 500 characters or fewer for the note.', tone: 'wrong' });
  });
});

describe('Medical claims — receipts', () => {
  const MB = 1024 * 1024;
  const f = (name: string, type: string, size = MB) => ({ name, type, size });

  it('takes up to 3 photos or PDFs, a PDF up to 10 MB — counting the ones an edit keeps (BR-MED-8)', () => {
    expect(receiptProblemOf(f('r.jpg', 'image/jpeg'), [])).toBeNull();
    expect(receiptProblemOf(f('r.pdf', 'application/pdf', 10 * MB), [])).toBeNull();
    expect(receiptProblemOf(f('IMG_1.HEIC', ''), [])).toBeNull();
    expect(receiptProblemOf(f('r.docx', 'application/msword'), [])).toBe('“r.docx” isn’t a photo or PDF. Use JPG, PNG, WebP or PDF.');
    expect(receiptProblemOf(f('big.pdf', 'application/pdf', 10 * MB + 1), [])).toBe('“big.pdf” is 11 MB. Use one under 10 MB.');
    const two = [f('a.jpg', 'image/jpeg'), f('b.jpg', 'image/jpeg')];
    expect(receiptProblemOf(f('c.jpg', 'image/jpeg'), two)).toBeNull();
    expect(receiptProblemOf(f('c.jpg', 'image/jpeg'), two, 1)).toBe('A claim takes up to 3 files. “c.jpg” wasn’t added.');
    expect(receiptRules(2).max).toBe(1);
    expect(receiptRules(3).max).toBe(0);
  });
});

describe('Medical claims — the addresses the screens call', () => {
  it('opens a receipt by claim and file id with no file extension, for HR and for the staff member', async () => {
    const { fetchHrReceipt, fetchMyReceipt } = await import('../../api/medicalClaims.js');
    api.fetchPrivateFile.mockResolvedValue(new Blob());
    await fetchHrReceipt('t-a', 'claim-1', 'file-9.jpg');
    await fetchMyReceipt('t-a', 'claim-1', 'file-9.pdf');
    const urls = api.fetchPrivateFile.mock.calls.map(c => String(c[0]));
    expect(urls[0]).toMatch(/\/api\/medical-claims\/staff\/t-a\/claims\/claim-1\/files\/file-9$/);
    expect(urls[1]).toMatch(/\/api\/teachers\/t-a\/medical-claims\/claim-1\/files\/file-9$/);
  });

  it('sends each chosen person as its own teacherId, and a delete with the version on screen', async () => {
    const { deleteClaim, fetchMedicalClaims } = await import('../../api/medicalClaims.js');
    api.apiFetch.mockResolvedValue({});
    await fetchMedicalClaims({ status: 'ALL', period: '2026-Q4', branchId: 'b1', teacherIds: ['t-a', 't-b'] });
    expect(api.apiFetch.mock.calls[0][0]).toBe('/api/medical-claims?status=ALL&period=2026-Q4&branchId=b1&teacherId=t-a&teacherId=t-b');
    await deleteClaim('t-a', 'claim-1', 3);
    expect(api.apiFetch.mock.calls[1]).toEqual(['/api/medical-claims/staff/t-a/claims/claim-1?version=3', { method: 'DELETE' }]);
  });
});

describe('Medical claims — HR’s Staff filter', () => {
  const person = (id: string, name: string, over: Partial<ClaimStaffOption> = {}): ClaimStaffOption => ({
    id, name, branchIds: [], current: true, joinDate: '2024-01-01', lastWorkingDay: null, hasClaims: false, ...over,
  });
  const LIST: MedicalClaimList = {
    limitSet: true, applied: { status: 'TO_PAY', period: null, branchId: null, teacherIds: [] }, periods: [],
    totals: { claimedSen: 0, approvedSen: 0, toPaySen: 0 }, claims: [],
  } as unknown as MedicalClaimList;

  it('offers current staff in the server’s A–Z order, then only the leavers with a claim, each “Left 30 Nov”', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-24T02:00:00Z'));
    api.apiFetch.mockImplementation(async (url: string) => {
      if (url.startsWith('/api/medical-claims/staff')) {
        return [
          person('t-a', 'Aisyah Rahman'), person('t-m', 'Mei Ling'),
          person('t-l1', 'Leaver With Claim', { current: false, hasClaims: true, lastWorkingDay: '2026-11-30' }),
          person('t-l2', 'Leaver Without Claim', { current: false, hasClaims: false, lastWorkingDay: '2026-10-31' }),
          person('t-l3', 'Leaver Last Year', { current: false, hasClaims: true, lastWorkingDay: '2025-06-30' }),
        ];
      }
      if (url.startsWith('/api/medical-claims')) return LIST;
      return {};
    });
    const { default: MedicalClaimsPage } = await import('../../pages/medicalClaims/MedicalClaimsPage.js');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><MemoryRouter><MedicalClaimsPage /></MemoryRouter></QueryClientProvider>);
    const pill = await vi.waitFor(() => { const b = document.querySelector('button[aria-label^="Staff:"]'); if (!b) throw new Error('no Staff pill'); return b; });
    await vi.waitFor(() => expect((pill as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(pill);
    // Read straight from the list: the page's pill styles use :has(:focus-visible), which jsdom's role look-up can't parse.
    const options = [...document.querySelectorAll('[role=listbox] [role=option]')].map(o => (o.textContent ?? '').trim());
    expect(options.slice(1)).toEqual(['Aisyah Rahman', 'Mei Ling', 'Leaver With ClaimLeft 30 Nov', 'Leaver Last YearLeft 30 Jun 2025']);
  });
});
