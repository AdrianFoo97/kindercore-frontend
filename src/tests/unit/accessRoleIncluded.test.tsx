import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';
import type { AuthRoleRecord } from '../../api/auth-roles.js';

// Settings → Access roles when one function brings another with it (ADR 0026: "Plan school events" includes "Track
// upcoming school events"). The role editor shows the included one ticked and fixed, with an "Included" badge and
// "Comes with Plan school events.", and saves only what was ticked (the server adds the rest); the roles list and the
// access summary list it as "Track upcoming school events · with Plan school events", the suffix muted. The server calls
// are faked; the pages run for real.

const CATALOG = {
  modules: ['OPERATION', 'HR'],
  functions: [
    { key: 'OPERATION_EVENTS_MANAGE', module: 'OPERATION', label: 'Plan school events', description: 'Plan the year’s school events.' },
    { key: 'OPERATION_EVENTS_TRACK', module: 'OPERATION', label: 'Track upcoming school events', description: 'See the confirmed school events.' },
    { key: 'OPERATION_SOP_APPROVE', module: 'OPERATION', label: 'Approve guides', description: 'Approve guide changes.' },
  ],
  moduleIncludes: {},
  functionIncludes: { OPERATION_EVENTS_MANAGE: ['OPERATION_EVENTS_TRACK'] } as Record<string, string[]> | undefined,
};
const role = (over: Partial<AuthRoleRecord> = {}): AuthRoleRecord => ({
  id: 'r1', name: 'Events lead', description: null, sortOrder: 0, modules: ['OPERATION'], views: ['OPERATION_EVENTS_MANAGE'] as AuthRoleRecord['views'],
  builtIn: false, area: null, peopleCount: 0, positionCount: 0, ...over,
});
const fake = vi.hoisted(() => ({ roles: [] as unknown[], catalog: null as unknown }));
const api = vi.hoisted(() => ({
  updateAuthRole: vi.fn(async (id: string) => ({ id })),
  createAuthRole: vi.fn(async () => ({ id: 'new' })),
  setAuthRoleModules: vi.fn(async () => ({})),
  setAuthRoleViews: vi.fn(async (_id: string, _views: string[]) => ({})),
  deleteAuthRole: vi.fn(async () => ({})),
}));
vi.mock('../../api/auth-roles.js', async orig => ({
  ...(await orig<typeof import('../../api/auth-roles.js')>()),
  fetchAuthRoles: async () => fake.roles, fetchAuthRoleCatalog: async () => fake.catalog,
  updateAuthRole: (id: string) => api.updateAuthRole(id), createAuthRole: () => api.createAuthRole(),
  setAuthRoleModules: () => api.setAuthRoleModules(), setAuthRoleViews: (id: string, v: string[]) => api.setAuthRoleViews(id, v),
  deleteAuthRole: () => api.deleteAuthRole(),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: AuthRoleEditPage } = await import('../../pages/settings/AuthRoleEditPage.js');
const { default: AuthRolesPage } = await import('../../pages/settings/AuthRolesPage.js');
const { default: AccessSummary } = await import('../../pages/settings/AccessSummary.js');

function at(address: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[address]}>
        <DeleteDialogProvider>
          <Routes>
            <Route path="/settings/auth-roles" element={<AuthRolesPage />} />
            <Route path="/settings/auth-roles/:id/edit" element={<AuthRoleEditPage />} />
          </Routes>
        </DeleteDialogProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;

beforeEach(() => {
  fake.roles = [role()];
  fake.catalog = { ...CATALOG };
  for (const f of Object.values(api)) f.mockClear();
});

describe('Access role editor — a function included by another', () => {
  it('shows Track ticked and fixed under a ticked Plan, with an “Included” badge and “Comes with Plan school events.” (ADR 0026)', async () => {
    at('/settings/auth-roles/r1/edit');
    await screen.findByRole('heading', { name: 'Edit Events lead' });
    expect([box('Plan school events').checked, box('Plan school events').disabled]).toEqual([true, false]);
    const track = box('Track upcoming school events');
    expect([track.checked, track.disabled]).toEqual([true, true]);
    const row = track.closest('label')!;
    expect(within(row).getByText('Included')).toBeTruthy();
    expect(document.getElementById(track.getAttribute('aria-describedby')!)!.textContent).toBe('Comes with Plan school events.');
    // Anything else stays as it was.
    expect([box('Approve guides').checked, box('Approve guides').disabled]).toEqual([false, false]);
    expect(screen.getAllByText('Included')).toHaveLength(1);
  });

  it('frees Track once Plan is unticked — no badge, unticked, tickable on its own', async () => {
    at('/settings/auth-roles/r1/edit');
    await screen.findByRole('heading', { name: 'Edit Events lead' });
    fireEvent.click(box('Plan school events'));
    const track = box('Track upcoming school events');
    expect([track.checked, track.disabled]).toEqual([false, false]);
    expect(screen.queryByText('Included')).toBeNull();
    fireEvent.click(track);
    expect(box('Track upcoming school events').checked).toBe(true);
  });

  it('saves only the functions ticked — never the included one — so the server keeps adding it', async () => {
    at('/settings/auth-roles/r1/edit');
    await screen.findByRole('heading', { name: 'Edit Events lead' });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.setAuthRoleViews).toHaveBeenCalledWith('r1', ['OPERATION_EVENTS_MANAGE']));
  });

  it('shows nothing as included when the catalog says nothing includes anything', async () => {
    fake.catalog = { ...CATALOG, functionIncludes: undefined };
    at('/settings/auth-roles/r1/edit');
    await screen.findByRole('heading', { name: 'Edit Events lead' });
    expect([box('Track upcoming school events').checked, box('Track upcoming school events').disabled]).toEqual([false, false]);
    expect(screen.queryByText('Included')).toBeNull();
  });
});

describe('Access roles list and summary — “… · with …”', () => {
  it('lists Track on a role’s card right after Plan as “Track upcoming school events · with Plan school events”, the suffix muted', async () => {
    fake.roles = [role({ views: ['OPERATION_EVENTS_MANAGE', 'OPERATION_SOP_APPROVE'] as AuthRoleRecord['views'] })];
    at('/settings/auth-roles');
    const plan = await screen.findByText('Plan school events');
    const items = [...plan.closest('ul')!.querySelectorAll('li')].map(li => li.textContent);
    expect(items).toEqual(['Plan school events', 'Track upcoming school events · with Plan school events', 'Approve guides']);
    const suffix = screen.getByText('· with Plan school events', { exact: false });
    expect(suffix.style.color).toBe('rgb(100, 116, 139)');
  });

  it('lists the extra functions in the access summary the same way', () => {
    render(<AccessSummary roleNames={['Events lead']} modules={['OPERATION']} includes={{}} isAdmin={false}
      functions={[{ label: 'Plan school events' }, { label: 'Track upcoming school events', withLabel: 'Plan school events' }]} />);
    const items = [...screen.getByText('Plan school events').closest('ul')!.querySelectorAll('li')];
    expect(items.map(li => li.textContent)).toEqual(['Plan school events', 'Track upcoming school events · with Plan school events']);
    expect((items[1].querySelector('span') as HTMLElement).style.color).toBe('rgb(100, 116, 139)');
  });
});
