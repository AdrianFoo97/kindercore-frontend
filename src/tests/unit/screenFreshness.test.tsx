import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';

// How fresh a screen keeps itself (ARCHITECTURE §8; api/refresh.ts). The app's own query defaults (main.tsx) keep data for
// 30 seconds and never reload when the app comes back to the front — so a screen only does either because of its tier.
// Two real screens, with only the server faked:
//  - Staff app → My incidents (ON_RETURN): no timer, but fresh every time it's opened and every time the app comes back,
//    however recently it loaded — a supervisor changes these reports from another device;
//  - Incidents (FRESH, for the people who manage them): reloads when the app comes back once its 30 seconds are up, and every
//    minute while open. (A return within 30 seconds of the last load reloads nothing — FRESH's “on return” is React Query's
//    `true`, which waits for the data to go stale; ON_RETURN's is `'always'`.)
// "The app comes back" is React Query's focus signal, played by hand (jsdom has no real window focus).

/** The app's query defaults, as main.tsx sets them (retry off here, so a test never waits on one). */
const appClient = () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: false } } });

const fake = vi.hoisted(() => ({ fetchMyIncidents: vi.fn(), fetchIncidents: vi.fn() }));
vi.mock('../../api/incidents.js', async orig => ({
  ...(await orig<typeof import('../../api/incidents.js')>()),
  fetchMyIncidents: () => fake.fetchMyIncidents(),
  fetchIncidents: () => fake.fetchIncidents(),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => true, hasView: () => true, loading: false }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: TeacherIncidentsPage } = await import('../../pages/TeacherIncidentsPage.js');
const { default: IncidentsPage } = await import('../../pages/IncidentsPage.js');

function show(qc: QueryClient, page: React.ReactNode, address: string, path: string) {
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[address]}><Routes><Route path={path} element={page} /></Routes></MemoryRouter>
    </QueryClientProvider>,
  );
}
const myIncidents = (qc: QueryClient) => show(qc, <TeacherIncidentsPage />, '/teachers/t-me/incidents', '/teachers/:id/incidents');
/** The phone is put down and picked up again — the app goes to the back, then comes to the front. */
const appComesBack = () => act(() => { focusManager.setFocused(false); focusManager.setFocused(true); });

beforeEach(() => {
  fake.fetchMyIncidents.mockReset().mockResolvedValue([]);
  fake.fetchIncidents.mockReset().mockResolvedValue([]);
});
afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

describe('How fresh a screen keeps itself — your own reports (on return)', () => {
  it('My incidents loads again when the app comes back to the front — even seconds after it loaded', async () => {
    myIncidents(appClient());
    expect(await screen.findByText('No incidents reported.')).toBeTruthy();
    expect(fake.fetchMyIncidents).toHaveBeenCalledTimes(1);
    appComesBack();
    await waitFor(() => expect(fake.fetchMyIncidents).toHaveBeenCalledTimes(2));
  });

  it('My incidents loads again each time it’s opened — even seconds after the last time', async () => {
    const qc = appClient();
    const first = myIncidents(qc);
    expect(await screen.findByText('No incidents reported.')).toBeTruthy();
    first.unmount();
    myIncidents(qc);
    await waitFor(() => expect(fake.fetchMyIncidents).toHaveBeenCalledTimes(2));
  });
});

describe('How fresh a screen keeps itself — lists others act on through the day (fresh)', () => {
  it('Incidents loads again when the app comes back to the front after half a minute, and every minute while it stays open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    show(appClient(), <IncidentsPage />, '/incidents', '/incidents');
    await waitFor(() => expect(fake.fetchIncidents).toHaveBeenCalledTimes(1));
    // The app's defaults never reload on coming back; FRESH does, once the 30 seconds are up.
    await act(async () => { await vi.advanceTimersByTimeAsync(31_000); });
    expect(fake.fetchIncidents).toHaveBeenCalledTimes(1);
    appComesBack();
    await waitFor(() => expect(fake.fetchIncidents).toHaveBeenCalledTimes(2));
    // A minute after that load, the timer reloads it while it's still on screen (each load starts the minute again).
    await act(async () => { await vi.advanceTimersByTimeAsync(59_000); });
    expect(fake.fetchIncidents).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    await waitFor(() => expect(fake.fetchIncidents).toHaveBeenCalledTimes(3));
  });
});
