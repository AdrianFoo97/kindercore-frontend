import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DAYS } from '../../pages/planner/timeline.js';

// Settings → Timetable → Subjects with preferred days for each class (FB-121; operations-planner.md BR-PLAN-78, 79;
// AC-PLAN-107): the list shows each class's days on its chip, the form picks them per class, Save sends them only when
// they changed, and a class's lessons a week that can't be saved keeps Save off with the reason. The page renders for
// real; only the server's answers are faked (no branches set up, so every class shows).

const server = vi.hoisted(() => ({
  subjects: [] as unknown[],
  update: vi.fn(async (_id: string, _data: Record<string, unknown>) => ({})),
}));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [],
  fetchClassrooms: async () => [
    { id: 'n1', name: 'N1', isActive: true, branchId: null }, { id: 'n2', name: 'N2', isActive: true, branchId: null },
  ],
  fetchSubjects: async () => server.subjects,
  updateSubject: (id: string, data: Record<string, unknown>) => server.update(id, data),
}));
vi.mock('../../api/settings.js', async orig => ({
  ...(await orig<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => ({}),
}));
const { default: TimetableSettingsPage } = await import('../../pages/settings/TimetableSettingsPage.js');

const music = {
  id: 'music', name: 'Music', color: '#3b82f6', defaultDuration: 60, maxPerDay: 1, branchId: null,
  classLessons: { n1: 2, n2: 1 }, classPreferredDays: { n1: [0, 3] },
};

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/settings/timetable/subjects']}>
        <Routes><Route path="/settings/timetable/:type" element={<TimetableSettingsPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** The pen on Music's row opens its form. */
async function editMusic() {
  const pen = (await screen.findByText('Music')).closest('div[style]')!.parentElement!.parentElement!.querySelector('svg[data-icon="pen"]')!.closest('button')!;
  fireEvent.click(pen);
  await screen.findByRole('button', { name: 'Save Changes' });
}
const day = (cls: string, d: number) => within(screen.getByRole('group', { name: `${cls}: preferred days` })).getByRole('button', { name: DAYS[d] });
const save = () => screen.getByRole('button', { name: 'Save Changes' });

beforeEach(() => {
  server.subjects = [music];
  server.update.mockReset().mockResolvedValue({});
});

describe('Settings → Subjects — preferred days for each class (FB-121)', () => {
  it('shows each class’s preferred days on the subject’s chip — “N1: 2/wk · Mon, Thu” — and only the lessons for a class with none', async () => {
    open();
    expect(await screen.findByText('N1: 2/wk · Mon, Thu')).toBeInTheDocument();
    expect(screen.getByText('N2: 1/wk')).toBeInTheDocument();
  });

  it('opens with the saved days, saves Tuesday added for N2 with N1’s kept, and sends no days when none changed (AC-PLAN-107, BR-PLAN-79)', async () => {
    open();
    await editMusic();
    expect(day('N1', 0)).toHaveAttribute('aria-pressed', 'true');
    expect(day('N1', 3)).toHaveAttribute('aria-pressed', 'true');
    expect(day('N2', 1)).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(day('N2', 1));
    fireEvent.click(save());
    await waitFor(() => expect(server.update).toHaveBeenCalledTimes(1));
    expect(server.update.mock.calls[0][0]).toBe('music');
    expect(server.update.mock.calls[0][1]).toMatchObject({ classLessons: { n1: 2, n2: 1 }, classPreferredDays: { n1: [0, 3], n2: [1] } });

    await editMusic();
    fireEvent.click(save());
    await waitFor(() => expect(server.update).toHaveBeenCalledTimes(2));
    expect(server.update.mock.calls[1][1]).not.toHaveProperty('classPreferredDays');
  });

  it('saves no preference for a class whose days were all taken off', async () => {
    open();
    await editMusic();
    fireEvent.click(day('N1', 0));
    fireEvent.click(day('N1', 3));
    fireEvent.click(save());
    await waitFor(() => expect(server.update).toHaveBeenCalledTimes(1));
    expect(server.update.mock.calls[0][1]).toMatchObject({ classPreferredDays: null });
  });

  it('keeps Save off with the reason under the class while its lessons a week can’t be saved — what was typed stays', async () => {
    open();
    await editMusic();
    const n2 = screen.getByRole('textbox', { name: 'N2: lessons a week' });
    fireEvent.change(n2, { target: { value: '25' } });
    expect(n2).toHaveValue('25');
    expect(screen.getByRole('alert')).toHaveTextContent('N2: at most 20 lessons a week.');
    expect(save()).toBeDisabled();
    expect(save()).toHaveAttribute('title', 'N2: at most 20 lessons a week.');
    fireEvent.click(save());
    expect(server.update).not.toHaveBeenCalled();
    fireEvent.change(n2, { target: { value: '2' } });
    expect(save()).not.toBeDisabled();
  });
});
