import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, wasRefused } from '../../api/client.js';

// HR's Deduct points pop-up when it doesn't go through (pages/hr/points/DeductPointsModal.tsx; points-rewards.md BR-PTS-218;
// AC-PTS-248): the server's refusal is shown in its own words; no answer or a server failure may have been saved, so it says
// to check the history first. And the one rule both that and Redeem / Grant points use to tell the two apart (wasRefused).
// Only the server's answer is faked.

const server = vi.hoisted(() => ({ fails: null as unknown, sent: [] as unknown[][] }));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  deductPoints: async (...args: unknown[]) => { server.sent.push(args); if (server.fails) throw server.fails; return {}; },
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
  fireEvent.change(screen.getByLabelText('Points'), { target: { value: '20' } });
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Granted twice' } });
  fireEvent.click(button());
  return page;
}
const button = () => screen.getByRole('button', { name: 'Deduct points' });

beforeEach(() => { server.fails = null; server.sent = []; });

describe('Deduct points that didn’t go through (AC-PTS-248)', () => {
  it('says “We couldn’t confirm the deduction from Rosli…” when no answer comes or the server fails, keeps what was typed and fetches Rosli’s points again', async () => {
    for (const failure of [NO_ANSWER, FAILED, new TypeError('Failed to fetch')]) {
      server.fails = failure;
      const page = deduct();
      expect((await screen.findByRole('alert')).textContent, failure.message)
        .toBe('We couldn’t confirm the deduction from Rosli. Check Rosli’s history before deducting again.');
      expect(onClose).not.toHaveBeenCalled();
      expect([(screen.getByLabelText('Points') as HTMLInputElement).value, (screen.getByLabelText('Reason') as HTMLInputElement).value]).toEqual(['20', 'Granted twice']);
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
    expect(await screen.findByText('Points deducted')).toBeInTheDocument();
    expect(server.sent).toEqual([['t-r', { amount: 20, reason: 'Granted twice', note: null }]]);
  });
});

describe('Telling a refusal from an answer nobody can be sure of', () => {
  it('counts only the server’s own “no” (400 to 499) as refused — never a server failure, no answer, or any other error', () => {
    for (const status of [400, 403, 404, 409, 499]) expect(wasRefused(new ApiError('No', status)), String(status)).toBe(true);
    for (const e of [NO_ANSWER, FAILED, new ApiError('Busy', 503), new TypeError('Failed to fetch'), undefined]) expect(wasRefused(e), String(e)).toBe(false);
  });
});
