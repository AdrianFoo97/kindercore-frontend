import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PurchaseRequest } from '../../api/purchaseRequests.js';

// Someone else's staff app (a manager on Amirah's /teachers/:id page, or an admin's View Staff App window; user,
// 2026-12-28): her incident reports, facility reports and item requests, as she sees them — but nothing that files or
// changes something as the viewer: no "+" / Report / Request, no Edit, Withdraw or Mark as bought. The pages run for real;
// only the server's answers, the toast and the screen width are faked.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-amy', name: 'Amirah', color: '#7c3aed' }],
}));
const request = (id: string, over: Partial<PurchaseRequest>): PurchaseRequest => ({
  id, item: `Item ${id}`, quantity: '2', purpose: 'Class 2', note: null, link: null, status: 'REQUESTED', buyer: 'SUPERVISOR', photos: null,
  declineReason: null, supervisorNote: null, supervisorNoteByName: null, history: [], requestedByUserId: 'u-amy', requestedByName: 'Amirah',
  handledByName: null, handledAt: null, createdAt: '2026-12-20T02:00:00Z', updatedAt: '2026-12-20T02:00:00Z', ...over,
});
vi.mock('../../api/purchaseRequests.js', async orig => ({
  ...(await orig<typeof import('../../api/purchaseRequests.js')>()),
  fetchMyPurchaseRequests: async () => [request('r1', {}), request('r2', { status: 'APPROVED', buyer: 'SELF' })],
}));
vi.mock('../../api/incidents.js', async orig => ({ ...(await orig<typeof import('../../api/incidents.js')>()), fetchMyIncidents: async () => [] }));
vi.mock('../../api/facilityIssues.js', async orig => ({ ...(await orig<typeof import('../../api/facilityIssues.js')>()), fetchMyFacilityIssues: async () => [] }));
const { default: TeacherPurchasesPage } = await import('../../pages/purchases/TeacherPurchasesPage.js');
const { default: TeacherIncidentsPage } = await import('../../pages/TeacherIncidentsPage.js');
const { default: TeacherFacilitiesPage } = await import('../../pages/facilities/TeacherFacilitiesPage.js');

const signInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
const openAt = (address: string, path: string, page: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[address]}><Routes><Route path={path} element={page} /></Routes></MemoryRouter>
  </QueryClientProvider>,
);
const buttonNames = () => screen.queryAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent?.trim());
/** Opens a request's ⋯, reads its items, and closes it again. */
const menuItemsOf = (item: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${item}` }));
  const items = within(screen.getByRole('menu')).getAllByRole('menuitem').map(i => i.textContent?.trim());
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  return items;
};

afterEach(() => { cleanup(); localStorage.clear(); window.name = ''; });

describe('Someone else’s staff app — their lists, read-only', () => {
  it('shows Amirah’s item requests on her page without Request an item, Edit, Withdraw or Mark as bought — its ⋯ offers only Show record — and says who may change them', async () => {
    signInAs('t-me');
    openAt('/teachers/t-amy/purchases', '/teachers/:id/purchases', <TeacherPurchasesPage />);
    expect(await screen.findByText('Item r1')).toBeTruthy();
    expect(await screen.findByText('Viewing Amirah’s requests. Only Amirah can request or change items.')).toBeTruthy();
    for (const name of buttonNames()) expect(name ?? '').not.toMatch(/Request an item|Edit|Withdraw|bought/i);
    // Edit and Withdraw live in the row's ⋯ since the redesign (2026-12-31): in her app it holds the record only.
    expect(menuItemsOf('Item r1')).toEqual(['Show record']);
    // An approved one she buys herself: no Mark as bought either.
    fireEvent.click(screen.getByRole('tab', { name: /Approved/ }));
    expect(await screen.findByText('Item r2')).toBeTruthy();
    for (const name of buttonNames()) expect(name ?? '').not.toMatch(/bought/i);
  });

  it('still gives the person themselves Request an item, Edit and Withdraw on their own requests', async () => {
    signInAs('t-amy');
    openAt('/teachers/t-amy/purchases', '/teachers/:id/purchases', <TeacherPurchasesPage />);
    expect(await screen.findByText('Item r1')).toBeTruthy();
    await waitFor(() => expect(buttonNames().join(' | ')).toMatch(/Request an item/));
    expect(menuItemsOf('Item r1')).toEqual(['Show record', 'Edit', 'Withdraw']);
    expect(screen.queryByText(/Only Amirah can/)).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /Approved/ }));
    expect(await screen.findByText('Item r2')).toBeTruthy();
    expect(buttonNames().join(' | ')).toMatch(/bought/i);
  });

  it('shows Amirah’s incident and facility reports without a way to report one as the viewer', async () => {
    signInAs('t-me');
    openAt('/teachers/t-amy/incidents', '/teachers/:id/incidents', <TeacherIncidentsPage />);
    expect(await screen.findByText('Viewing Amirah’s incident reports. Only Amirah can report an incident.')).toBeTruthy();
    expect(buttonNames().join(' | ')).not.toMatch(/Report an incident/i);
    cleanup();
    openAt('/teachers/t-amy/facilities', '/teachers/:id/facilities', <TeacherFacilitiesPage />);
    expect(await screen.findByText('Viewing Amirah’s facility reports. Only Amirah can report a facility issue.')).toBeTruthy();
    expect(buttonNames().join(' | ')).not.toMatch(/Report a facility issue/i);
  });

  it('in an admin’s View Staff App window shows the lists with no report buttons and no note on the page (the floating pill says it)', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-ada', email: 'ada@kindertech.test', name: 'Ada', role: 'ADMIN', teacherId: null }));
    window.name = 'kc-staff-app-t-amy';
    openAt('/teachers/t-amy/incidents', '/teachers/:id/incidents', <TeacherIncidentsPage />);
    await new Promise(r => setTimeout(r, 50));
    expect(buttonNames().join(' | ')).not.toMatch(/Report an incident/i);
    expect(screen.queryByText(/Only Amirah can/)).toBeNull();
  });
});
