import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/common/Toast.js';
import { ApiError } from '../../api/client.js';

// Staff app → My Profile: people on the Leaderboard are told, by their photo, that all staff see it there (points-rewards.md
// BR-PTS-59, AC-PTS-54) — with or without a photo, as information only. Changing or removing the photo refreshes the
// Leaderboard. The real page runs; only the server's answers (and shrinking a photo, which needs a real browser) are faked.

const server = vi.hoisted(() => ({
  board: (() => Promise.resolve({ onBoard: true, rows: [], me: null })) as () => Promise<unknown>,
  photo: null as Blob | null,
  boardAsked: 0,
  teachers: [] as unknown[],
}));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchStandings: () => { server.boardAsked += 1; return server.board(); },
}));
vi.mock('../../api/profilePhoto.js', async orig => ({
  ...(await orig<typeof import('../../api/profilePhoto.js')>()),
  fetchMyPhoto: async () => server.photo,
  removeMyPhoto: async () => { server.photo = null; return { ok: true }; },
  uploadMyPhoto: async (b: Blob) => { server.photo = b; },
}));
vi.mock('../../utils/shrinkPhoto.js', async orig => ({ ...(await orig<typeof import('../../utils/shrinkPhoto.js')>()), shrinkPhoto: async (f: File) => f }));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => ({ currentPosition: { name: 'Class Teacher' } }),
}));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), fetchTeachers: async () => server.teachers }));
const { default: TeacherMySettingsPage } = await import('../../pages/TeacherMySettingsPage.js');

const NOTICE = 'All staff see your photo on the Leaderboard.';
const real = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
beforeEach(() => {
  server.board = async () => ({ onBoard: true, rows: [], me: null });
  server.photo = null;
  server.boardAsked = 0;
  server.teachers = [];
  URL.createObjectURL = () => 'blob:mine'; // jsdom has none
  URL.revokeObjectURL = () => {};
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'tina@kindertech.test', name: 'Tina Tan', role: 'USER', teacherId: 't-1' }));
});
// Off the screen first: leaving it lets go of the blob address, which needs the stand-in.
afterEach(() => { cleanup(); URL.createObjectURL = real.create; URL.revokeObjectURL = real.revoke; localStorage.clear(); });

const openProfile = (client = new QueryClient({ defaultOptions: { queries: { retry: false } } }), at = '/teachers/t-1/settings') => render(
  <QueryClientProvider client={client}>
    <ToastProvider>
      <MemoryRouter initialEntries={[at]}>
        <Routes><Route path="/teachers/:id/settings" element={<TeacherMySettingsPage />} /></Routes>
      </MemoryRouter>
    </ToastProvider>
  </QueryClientProvider>,
);
/** The page has drawn everything the server sent. */
const loaded = async () => { await screen.findAllByText('Class Teacher'); await waitFor(() => expect(server.boardAsked).toBeGreaterThan(0)); };

describe('My Profile — “All staff see your photo on the Leaderboard.”', () => {
  it('tells someone on the Leaderboard, with a photo or without one yet, with no switch to turn it off (AC-PTS-54)', async () => {
    const without = openProfile();
    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Add a photo' })).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    without.unmount();

    server.photo = new Blob(['jpeg'], { type: 'image/jpeg' });
    openProfile();
    expect(await screen.findByRole('button', { name: 'Change your photo' })).toBeTruthy();
    expect(await screen.findByText(NOTICE)).toBeTruthy();
  });

  it('doesn’t tell someone who isn’t on the Leaderboard — and does the next time they open My Profile after HR puts them on (AC-PTS-54)', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    server.board = async () => ({ onBoard: false, rows: [], me: null });
    const before = openProfile(client);
    await loaded();
    await waitFor(() => expect(client.getQueryState(['points-standings', 't-1', 'current'])?.status).toBe('success'));
    expect(screen.queryByText(NOTICE)).toBeNull();
    before.unmount();

    server.board = async () => ({ onBoard: true, rows: [], me: null });
    openProfile(client);
    expect(await screen.findByText(NOTICE)).toBeTruthy();
  });

  it('says nothing until it knows, or if it can’t find out, and the rest of the page still shows', async () => {
    server.board = () => new Promise(() => {});
    const waiting = openProfile();
    await loaded();
    expect(screen.queryByText(NOTICE)).toBeNull();
    waiting.unmount();

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    server.board = async () => { throw new ApiError('Unable to connect to server.', 0, 'NETWORK_ERROR'); };
    openProfile(client);
    await waitFor(() => expect(client.getQueryState(['points-standings', 't-1', 'current'])?.status).toBe('error'));
    await loaded();
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(screen.getByRole('button', { name: 'Logout' })).toBeTruthy();
  });
});

describe('My Profile — changing your photo', () => {
  it('asks for the Leaderboard again after a photo is added or removed, so your own row there shows the new one', async () => {
    openProfile();
    await screen.findByText(NOTICE);
    expect(server.boardAsked).toBe(1);
    const picker = document.querySelector('input[type="file"]')!;
    fireEvent.change(picker, { target: { files: [new File(['jpeg'], 'me.jpg', { type: 'image/jpeg' })] } });
    expect(await screen.findByRole('button', { name: 'Change your photo' })).toBeTruthy();
    await waitFor(() => expect(server.boardAsked).toBe(2));

    const remove = screen.getByRole('button', { name: 'Remove' });
    await waitFor(() => expect(remove).toHaveProperty('disabled', false));
    fireEvent.click(remove);
    expect(await screen.findByRole('button', { name: 'Add a photo' })).toBeTruthy();
    await waitFor(() => expect(server.boardAsked).toBe(3));
  });
});

describe('My Profile — someone else’s, read-only (View Staff App, or a manager looking)', () => {
  const AMY_ROW = { teacherId: 't-amy', displayName: 'Amy', realName: 'Amirah Binti Ali', color: '#16a34a', photo: null };
  const openAmy = () => openProfile(undefined, '/teachers/t-amy/settings');

  it('shows the person’s own name — the one they chose, and their full name from the staff record — never the viewer’s name or email', async () => {
    server.teachers = [{ id: 't-amy', name: 'Amirah Binti Ali', color: '#16a34a' }];
    server.board = async () => ({ onBoard: true, rows: [AMY_ROW], me: null });
    openAmy();
    expect(await screen.findByText('Amirah Binti Ali')).toBeTruthy();
    expect(await screen.findByText('Amy')).toBeTruthy();
    expect(screen.getByText('All staff see their photo on the Leaderboard.')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Tina Tan');
    expect(document.body.textContent).not.toContain('tina@kindertech.test');
  });

  it('offers none of the viewer’s own settings there: no photo change, no name change, no Notifications and no Logout', async () => {
    server.teachers = [{ id: 't-amy', name: 'Amirah Binti Ali', color: '#16a34a' }];
    server.board = async () => ({ onBoard: true, rows: [AMY_ROW], me: null });
    openAmy();
    await screen.findByText('Amirah Binti Ali');
    for (const name of [/photo/i, /Notifications/, /Logout/, /name/i]) expect(screen.queryByRole('button', { name }), String(name)).toBeNull();
    // Their own profile still has them.
    cleanup();
    openProfile();
    expect(await screen.findByRole('button', { name: 'Add a photo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Logout/ })).toBeTruthy();
  });
});
