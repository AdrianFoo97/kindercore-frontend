import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { MyPermissions } from '../../api/me.js';

// Checking someone's access (usePermissions, components/common/AccessCard.tsx, utils/landingPath.ts): a permissions read
// that fails is "unknown", never "no access" — every gate (RequireModule, RequireView, /no-access) says "Couldn’t check
// your access" in place, so the address stays and Retry opens the page asked for. /no-access says "nothing's assigned"
// only once the read really grants nothing, and sends anyone who has access to their own first page — the same rule
// login uses (landingPathFor). Only the server's answer to /api/me/permissions is faked.

const api = vi.hoisted(() => ({ fetchMyPermissions: vi.fn() }));
vi.mock('../../api/me.js', () => api);
const { RequireGuides, RequireModule } = await import('../../components/common/RequireModule.js');
const { RequireView } = await import('../../components/common/RequireView.js');
const { default: NoAccessPage } = await import('../../pages/NoAccessPage.js');
const { landingPathFor, resolveLandingPath, NO_ACCESS_PATH } = await import('../../utils/landingPath.js');

const perms = (over: Partial<MyPermissions> = {}): MyPermissions => ({ isAdmin: false, modules: [], views: [], ...over });
/** A read that answers only when the test says so. */
function deferred<T>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function Where() { return <p data-testid="where">{useLocation().pathname}</p>; }
function open(path: string, element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={path} element={element} />
          <Route path="/no-access" element={<p>No access page</p>} />
          <Route path="/teachers" element={<p>HR home</p>} />
          <Route path="/leads" element={<p>Leads</p>} />
          <Route path="/teachers/:id/home" element={<p>Staff home</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.fetchMyPermissions.mockReset();
  localStorage.clear();
});
afterEach(() => { vi.useRealTimers(); });

describe('Access check — where an account lands (landingPathFor)', () => {
  it('sends a staff-linked account to their own Home, whatever they hold', () => {
    expect(landingPathFor(perms({ isAdmin: true, modules: ['HR'] }), 't-1')).toBe('/teachers/t-1/home');
    expect(landingPathFor(perms(), 't-1')).toBe('/teachers/t-1/home');
  });

  it('sends an admin to Leads, and anyone else to their first module’s page in the menu’s order', () => {
    expect(landingPathFor(perms({ isAdmin: true }), null)).toBe('/leads');
    expect(landingPathFor(perms({ modules: ['FINANCE', 'HR'] }), null)).toBe('/teachers');
    expect(landingPathFor(perms({ modules: ['TOOLS'] }), undefined)).toBe('/tools/bug-reports');
  });

  it('sends an account with no module at all to “no access”', () => {
    expect(landingPathFor(perms({ views: ['HR_SEE_PAY'] }), null)).toBe(NO_ACCESS_PATH);
    expect(NO_ACCESS_PATH).toBe('/no-access');
  });

  it('at login, reads the access only for an account with no staff record — and falls back to Leads if that read fails', async () => {
    expect(await resolveLandingPath('t-1')).toBe('/teachers/t-1/home');
    expect(api.fetchMyPermissions).not.toHaveBeenCalled();
    api.fetchMyPermissions.mockResolvedValueOnce(perms({ modules: ['OPERATION'] }));
    expect(await resolveLandingPath(null)).toBe('/operations/sops');
    api.fetchMyPermissions.mockRejectedValueOnce(new Error('offline'));
    expect(await resolveLandingPath(null)).toBe('/leads');
  });
});

describe('Access check — a page’s gate when the read fails', () => {
  it('shows “Couldn’t check your access” in place of a module’s page — no trip to “no access” — and Retry opens the page', async () => {
    const retry = deferred<MyPermissions>();
    api.fetchMyPermissions.mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(retry.promise);
    open('/teachers/list', <RequireModule module="HR"><p>Staff list</p></RequireModule>);
    expect(await screen.findByText('Couldn’t check your access')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/teachers/list');
    expect(screen.queryByText('No access page')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    // While it reads again: “Trying again…”, and it can't be pressed twice.
    const trying = await screen.findByRole('button', { name: 'Trying again…' });
    expect(trying).toBeDisabled();
    await act(async () => { retry.resolve(perms({ modules: ['HR'] })); });
    expect(await screen.findByText('Staff list')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/teachers/list');
    expect(api.fetchMyPermissions).toHaveBeenCalledTimes(2);
  });

  it('does the same for a function’s page — and a Retry that finds no such function goes to “no access”', async () => {
    api.fetchMyPermissions.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(perms({ modules: ['HR'] }));
    open('/hr/points', <RequireView view="HR_POINTS_GRANT"><p>Staff points</p></RequireView>);
    expect(await screen.findByText('Couldn’t check your access')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/hr/points');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No access page')).toBeInTheDocument();
    expect(screen.queryByText('Staff points')).toBeNull();
  });

  it('opens a function’s page straight away when the read answers', async () => {
    api.fetchMyPermissions.mockResolvedValueOnce(perms({ views: ['HR_POINTS_GRANT'] }));
    open('/hr/points', <RequireView view="HR_POINTS_GRANT"><p>Staff points</p></RequireView>);
    expect(await screen.findByText('Staff points')).toBeInTheDocument();
    expect(screen.queryByText('Couldn’t check your access')).toBeNull();
  });
});

describe('Access check — the guide pages (RequireGuides; ADR 0068)', () => {
  afterEach(() => { window.name = ''; });
  const guides = () => open('/operations/sops', <RequireGuides><p>Guides</p></RequireGuides>);

  it('opens the guides to any staff member at once — no Operation module, and no wait for the access read', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-1', teacherId: 't-1' }));
    api.fetchMyPermissions.mockReturnValue(new Promise(() => {}));
    guides();
    expect(screen.getByText('Guides')).toBeInTheDocument();
  });

  it('opens them in an admin’s View Staff App window too, for the person shown', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-admin', teacherId: null }));
    window.name = 'kc-staff-app-t-1';
    api.fetchMyPermissions.mockReturnValue(new Promise(() => {}));
    guides();
    expect(screen.getByText('Guides')).toBeInTheDocument();
  });

  it('opens them to an office login with no staff record only with the Operation module — else “no access”', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-ops', teacherId: null }));
    api.fetchMyPermissions.mockResolvedValueOnce(perms({ modules: ['OPERATION'] }));
    const withModule = guides();
    expect(await screen.findByText('Guides')).toBeInTheDocument();
    withModule.unmount();
    api.fetchMyPermissions.mockResolvedValueOnce(perms({ modules: ['HR'] }));
    guides();
    expect(await screen.findByText('No access page')).toBeInTheDocument();
    expect(screen.queryByText('Guides')).toBeNull();
  });

  it('says “Couldn’t check your access” in place to an office login when the read fails — not “no access”', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-ops', teacherId: null }));
    api.fetchMyPermissions.mockRejectedValueOnce(new Error('offline'));
    guides();
    expect(await screen.findByText('Couldn’t check your access')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/operations/sops');
  });
});

describe('Access check — the “no access” page', () => {
  it('shows nothing for the first 250 ms of the read, then “Checking your access” — never “nothing’s assigned” before it knows', async () => {
    vi.useFakeTimers();
    api.fetchMyPermissions.mockReturnValue(new Promise(() => {}));
    open('/no-access-page', <NoAccessPage />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText(/nothing’s assigned/)).toBeNull();
    await act(async () => { vi.advanceTimersByTime(300); });
    expect(screen.getByRole('status', { name: 'Checking your access' })).toBeInTheDocument();
    expect(screen.queryByText(/nothing’s assigned/)).toBeNull();
  });

  it('says “Couldn’t check your access” with Retry when the read fails — not “nothing’s assigned”', async () => {
    api.fetchMyPermissions.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(perms());
    open('/no-access-page', <NoAccessPage />);
    expect(await screen.findByText('Couldn’t check your access')).toBeInTheDocument();
    expect(screen.queryByText(/nothing’s assigned/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('You’re logged in, but nothing’s assigned yet')).toBeInTheDocument();
  });

  it('says “nothing’s assigned yet” once the read grants nothing', async () => {
    api.fetchMyPermissions.mockResolvedValueOnce(perms());
    open('/no-access-page', <NoAccessPage />);
    expect(await screen.findByText('You’re logged in, but nothing’s assigned yet')).toBeInTheDocument();
    expect(screen.getByText(/Ask an admin to link your account/)).toBeInTheDocument();
  });

  it('sends someone who does have access to their own first page: HR to the staff list, a staff member to their Home', async () => {
    api.fetchMyPermissions.mockResolvedValueOnce(perms({ modules: ['HR'] }));
    const { unmount } = open('/no-access-page', <NoAccessPage />);
    expect(await screen.findByText('HR home')).toBeInTheDocument();
    unmount();
    localStorage.setItem('user', JSON.stringify({ id: 'u-ann', teacherId: 't-ann' }));
    api.fetchMyPermissions.mockResolvedValueOnce(perms());
    open('/no-access-page', <NoAccessPage />);
    expect(await screen.findByText('Staff home')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/teachers/t-ann/home');
  });
});
