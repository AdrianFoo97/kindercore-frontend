import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The Manager view tiles page (pages/manage/ManagerHomePage.tsx; staff-app-views.md BR-VIEW-22; ADR 0094 §5a): when the
// person's access can't be read it says “Couldn’t check your access” with Retry — never “Nothing to manage.”, which
// would tell a manager they manage nothing. Retry reads again and shows their tiles. The page, the permissions hook and
// the tiles run for real; only the permissions read is faked (Settings pages: none).

const api = vi.hoisted(() => ({ fetchMyPermissions: vi.fn() }));
vi.mock('../../api/me.js', () => api);
vi.mock('../../pages/settings/useSettingsAccess.js', async orig => ({
  ...(await orig<typeof import('../../pages/settings/useSettingsAccess.js')>()),
  useSettingsGroups: () => ({ groups: [], loading: false }),
}));
const { default: ManagerHomePage } = await import('../../pages/manage/ManagerHomePage.js');

const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/manage']}><ManagerHomePage /></MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => {
  api.fetchMyPermissions.mockReset();
  localStorage.setItem('user', JSON.stringify({ id: 'u-lee', email: 'lee@kindertech.test', name: 'Lee', role: 'USER', teacherId: 't-lee' }));
});

describe('Manager view — when access can’t be read (BR-VIEW-22)', () => {
  it('says “Couldn’t check your access” with Retry — never “Nothing to manage.” — and shows their tiles once Retry reads it', async () => {
    api.fetchMyPermissions.mockImplementation(async () => { throw new Error('Failed to fetch'); });
    open();
    expect(await screen.findByText('Couldn’t check your access')).toBeTruthy();
    expect(screen.queryByText('Nothing to manage.')).toBeNull();
    api.fetchMyPermissions.mockImplementation(async () => ({ isAdmin: false, modules: ['HR'], views: [] }));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('link', { name: /Staff/ })).toBeTruthy();
    expect(screen.queryByText('Couldn’t check your access')).toBeNull();
  });

  it('still says “Nothing to manage.” once access is read and really grants nothing to manage', async () => {
    api.fetchMyPermissions.mockImplementation(async () => ({ isAdmin: false, modules: ['OPERATION'], views: [] }));
    open();
    expect(await screen.findByText('Nothing to manage.')).toBeTruthy();
    expect(screen.queryByText('Couldn’t check your access')).toBeNull();
  });
});
