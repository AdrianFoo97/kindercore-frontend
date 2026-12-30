import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, wasRefused } from '../../api/client.js';

// HR's Deduct points pop-up when it doesn't go through (pages/hr/points/DeductPointsModal.tsx; points-rewards.md BR-PTS-218;
// AC-PTS-248): the server's refusal is shown in its own words; no answer or a server failure may have been saved, so it says
// to check the history first. And the one rule both that and Redeem / Grant points use to tell the two apart (wasRefused).
// Only the server's answer is faked.

const server = vi.hoisted(() => ({ fails: null as unknown, repeated: false, sent: [] as unknown[][] }));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  deductPoints: async (...args: unknown[]) => { server.sent.push(args); if (server.fails) throw server.fails; return server.repeated ? { repeated: true } : {}; },
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: DeductPointsModal } = await import('../../pages/hr/points/DeductPointsModal.js');
const { ToastProvider } = await import('../../components/common/Toast.js');

const NO_ANSWER = new ApiError('Unable to connect to server.', 0);
const FAILED = new ApiError('Something went wrong', 500);

let client: QueryClient;
let onClose: ReturnType<typeof vi.fn>;
/** Opens it for Rosli, types 20 points and a reason, and presses Deduct points. */
function deduct() {
  client = new QueryClient();
  client.setQueryData(['points-teacher', 't-r'], { loaded: true });
  onClose = vi.fn();
  const page = render(
    <QueryClientProvider client={client}><ToastProvider>
      <DeductPointsModal teacherId="t-r" name="Rosli bin Ahmad" balance={100} onClose={onClose} />
    </ToastProvider></QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText('Happiness points'), { target: { value: '20' } });
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Granted twice' } });
  fireEvent.click(button());
  return page;
}
const button = () => screen.getByRole('button', { name: 'Deduct happiness points' });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const idsSent = () => server.sent.map(([, body]) => (body as { requestId: string }).requestId);

beforeEach(() => {
  server.fails = null; server.repeated = false; server.sent = [];
  sessionStorage.clear();
  localStorage.setItem('user', JSON.stringify({ id: 'u-hope', email: 'hope@example.test', name: 'Hope Hassan', role: 'USER', teacherId: 't-hope' }));
});

describe('Deduct points that didn’t go through (AC-PTS-248)', () => {
  it('says “We couldn’t confirm the deduction from Rosli…” when no answer comes or the server fails, keeps what was typed and fetches Rosli’s points again', async () => {
    for (const failure of [NO_ANSWER, FAILED, new TypeError('Failed to fetch')]) {
      server.fails = failure;
      const page = deduct();
      expect((await screen.findByRole('alert')).textContent, failure.message)
        .toBe('We couldn’t confirm the deduction from Rosli. Check Rosli’s history before deducting again.');
      expect(onClose).not.toHaveBeenCalled();
      expect([(screen.getByLabelText('Happiness points') as HTMLInputElement).value, (screen.getByLabelText('Reason') as HTMLInputElement).value]).toEqual(['20', 'Granted twice']);
      expect(button()).toBeEnabled();
      expect(client.getQueryState(['points-teacher', 't-r'])?.isInvalidated).toBe(true);
      page.unmount();
    }
  });

  it('shows the server’s own words when it’s refused, and stays open', async () => {
    server.fails = new ApiError('Adjustment would make the balance negative', 400);
    deduct();
    expect((await screen.findByRole('alert')).textContent).toBe('Adjustment would make the balance negative');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes with “Points deducted” when it went through', async () => {
    deduct();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Happiness points deducted')).toBeInTheDocument();
    expect(server.sent).toEqual([['t-r', { amount: 20, reason: 'Granted twice', note: null, requestId: expect.stringMatching(UUID) }]]);
  });
});

describe('Deduct points sent twice counts once (AC-PTS-249; ADR 0047)', () => {
  it('sends the same request again after a deduction nobody could confirm, so the points can’t come off twice', async () => {
    server.fails = FAILED;
    deduct();
    await screen.findByRole('alert');
    server.fails = null;
    server.repeated = true;
    fireEvent.click(button());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const [first, again] = idsSent();
    expect(again).toBe(first);
    expect(await screen.findByText('Already deducted')).toBeInTheDocument();
  });

  it('tells an earlier deduction with other points went through — as news, not an error — and the next press is a new deduction', async () => {
    server.fails = new ApiError('Already sent', 409, 'ALREADY_SENT', { amount: -30, label: 'Late twice' });
    deduct();
    expect(await screen.findByText('Your earlier deduction from Rosli went through — 30 happiness points for “Late twice” — so nothing more was taken. To take this too, press Deduct again.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    server.fails = null;
    fireEvent.click(button());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const [first, again] = idsSent();
    expect(again).not.toBe(first);
  });

  it('tells an earlier deduction that was removed since', async () => {
    server.fails = new ApiError('Already sent', 409, 'ALREADY_SENT', { removed: true });
    deduct();
    expect(await screen.findByText('What you sent Rosli earlier went through and was later removed, so nothing was taken now. To deduct this, press Deduct again.')).toBeInTheDocument();
  });

  it('says nothing was taken when the id was someone else’s, and the next press sends a new one', async () => {
    server.fails = new ApiError('That request id was already used.', 409, 'REQUEST_ID_USED');
    deduct();
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t deduct from Rosli. Nothing was taken — deduct again.');
    server.fails = null;
    fireEvent.click(button());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const [first, again] = idsSent();
    expect(again).not.toBe(first);
  });
});

describe('Telling a refusal from an answer nobody can be sure of', () => {
  it('counts only the server’s own “no” (400 to 499) as refused — never a server failure, no answer, or any other error', () => {
    for (const status of [400, 403, 404, 409, 499]) expect(wasRefused(new ApiError('No', status)), String(status)).toBe(true);
    for (const e of [NO_ANSWER, FAILED, new ApiError('Busy', 503), new TypeError('Failed to fetch'), undefined]) expect(wasRefused(e), String(e)).toBe(false);
  });
});
