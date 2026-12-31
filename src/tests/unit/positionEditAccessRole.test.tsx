import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → Positions → a position's form: its access role is app access for everyone on the position, and only an
// Admin may give, change or remove it (invariant I6 — the server refuses anyone else with 403). So for HR the Access
// role is shown locked, with the reason; with no role set it's a must-know caveat, not an error they can fix; and their
// Save leaves the access role out ("no change") — on an edit and on a new position — so it isn't refused.

const api = vi.hoisted(() => ({ saves: [] as { positionId: string; data: Record<string, unknown> }[], isAdmin: false }));
vi.mock('../../api/salary.js', () => ({
  fetchPositions: async () => [
    { positionId: 'ACC', departmentId: 'SUP', name: 'Accounts', titleWeight: 2, basicSalary: 3000, payRangeMin: null, payRangeMax: null, maxLevel: 5, sortOrder: 0, inCareerProgression: false, badgeUrl: null, starColor: null, roleFocus: null, description: null, authRoleId: 'role-fin', reportsToPositionId: null },
    { positionId: 'HLP', departmentId: 'SUP', name: 'Helper', titleWeight: 0, basicSalary: 1800, payRangeMin: null, payRangeMax: null, maxLevel: 5, sortOrder: 1, inCareerProgression: false, badgeUrl: null, starColor: null, roleFocus: null, description: null, authRoleId: null, reportsToPositionId: null },
  ],
  fetchDepartments: async () => [{ departmentId: 'SUP', name: 'Support Team', sortOrder: 0, headPositionId: null, isManagement: false, hasCareerPath: false }],
  upsertPosition: async (positionId: string, data: Record<string, unknown>) => { api.saves.push({ positionId, data }); return { positionId, ...data }; },
}));
vi.mock('../../api/auth-roles.js', () => ({
  fetchAuthRoles: async () => [
    { id: 'role-fin', name: 'Finance desk', description: null, sortOrder: 0, modules: ['FINANCE'], views: [], builtIn: false },
    { id: 'role-ops', name: 'Operations desk', description: null, sortOrder: 1, modules: ['OPERATION'], views: [], builtIn: false },
  ],
}));
vi.mock('../../api/planner.js', () => ({ fetchTeachers: async () => [] }));
vi.mock('../../api/upload.js', () => ({ uploadBadge: async () => ({ url: '' }), uploadUrl: (u: string) => u }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ isAdmin: api.isAdmin, hasAnyModule: () => true, hasModule: () => true, hasView: () => true, loading: false }),
}));
const { default: PositionEditPage } = await import('../../pages/settings/PositionEditPage.js');

const LOCKED = 'Only an admin can change the access role.';
const CAVEAT = 'Staff in this position can sign in but open nothing until an admin sets an access role.';
const RED_LINE = 'No access role: staff in this position can sign in but open nothing until one is set.';

function signInAs(role: 'USER' | 'ADMIN') {
  api.isAdmin = role === 'ADMIN';
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'me@kindertech.test', name: 'Me', role }));
}

function open(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/settings/employee-salary/positions/new" element={<PositionEditPage />} />
          <Route path="/settings/employee-salary/positions/:id/edit" element={<PositionEditPage />} />
          <Route path="*" element={<p>Left the form</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const roleSelect = () => screen.getByRole('combobox', { name: 'Access role' });
/** Waits for the form to fill in from the position, then for the roles list. */
async function loaded(name: string) {
  await screen.findByDisplayValue(name);
  await screen.findByRole('option', { name: 'Finance desk' });
}
async function save(button: RegExp) {
  const b = screen.getByRole('button', { name: button });
  await waitFor(() => expect(b).toBeEnabled());
  fireEvent.click(b);
  await waitFor(() => expect(api.saves).toHaveLength(1));
  return api.saves[0];
}

beforeEach(() => { api.saves = []; });
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Position form — the access role, for someone who isn’t an admin', () => {
  it('shows the access role locked, described by “Only an admin can change the access role.”', async () => {
    signInAs('USER');
    open('/settings/employee-salary/positions/ACC/edit');
    await loaded('Accounts');
    expect(roleSelect()).toBeDisabled();
    expect(roleSelect()).toHaveValue('role-fin');
    const reason = document.getElementById(roleSelect().getAttribute('aria-describedby') ?? '');
    expect(reason?.textContent?.trim()).toBe(LOCKED);
  });

  it('with no access role set, says “an admin” must set one as a caveat — not the red line they can’t act on', async () => {
    signInAs('USER');
    open('/settings/employee-salary/positions/HLP/edit');
    await loaded('Helper');
    expect(screen.getByText(CAVEAT)).toBeInTheDocument();
    expect(screen.queryByText(RED_LINE)).toBeNull();
    // Screen readers hear both: why it's locked, and what that means for staff on the position.
    const ids = (roleSelect().getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    expect(ids.map(id => document.getElementById(id)?.textContent?.trim())).toEqual([LOCKED, CAVEAT]);
  });

  it('saves an edited position without any access role in what it sends, so the role stays as it is', async () => {
    signInAs('USER');
    open('/settings/employee-salary/positions/ACC/edit');
    await loaded('Accounts');
    fireEvent.change(screen.getByDisplayValue('Accounts'), { target: { value: 'Accounts Officer' } });
    const sent = await save(/^Save changes$/);
    expect(sent.positionId).toBe('ACC');
    expect(sent.data.name).toBe('Accounts Officer');
    expect(sent.data).not.toHaveProperty('authRoleId');
  });

  it('adds a new position without any access role in what it sends', async () => {
    signInAs('USER');
    open('/settings/employee-salary/positions/new');
    await screen.findByRole('option', { name: 'Finance desk' });
    expect(roleSelect()).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('e.g. Assistant EI'), { target: { value: 'Cook' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. AEI'), { target: { value: 'ck' } });
    const sent = await save(/^Add position$/);
    expect(sent.positionId).toBe('CK');
    expect(sent.data.name).toBe('Cook');
    expect(sent.data).not.toHaveProperty('authRoleId');
  });
});

describe('Position form — the access role, for an admin', () => {
  it('lets an admin pick the access role, with no lock, and saves the one picked', async () => {
    signInAs('ADMIN');
    open('/settings/employee-salary/positions/ACC/edit');
    await loaded('Accounts');
    expect(roleSelect()).toBeEnabled();
    expect(roleSelect()).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(LOCKED)).toBeNull();
    fireEvent.change(roleSelect(), { target: { value: 'role-ops' } });
    const sent = await save(/^Save changes$/);
    expect(sent.data.authRoleId).toBe('role-ops');
  });

  it('saves “no access role” as an empty role, with the red line saying staff can open nothing', async () => {
    signInAs('ADMIN');
    open('/settings/employee-salary/positions/ACC/edit');
    await loaded('Accounts');
    fireEvent.change(roleSelect(), { target: { value: '' } });
    expect(screen.getByText(RED_LINE)).toBeInTheDocument();
    expect(screen.queryByText(CAVEAT)).toBeNull();
    const sent = await save(/^Save changes$/);
    expect(sent.data).toHaveProperty('authRoleId', null);
  });
});
