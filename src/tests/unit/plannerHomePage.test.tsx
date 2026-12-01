import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SavedTimetable } from '../../api/planner.js';
import type { ScheduleBlock } from '../../types/index.js';
import { snapshotKey, snapshotOf } from '../../pages/planner/undoHistory.js';

// Planner home → Open / New replace the working copy in the editor (AC-PLAN-16).
// The working copy is on the server and shared (another browser may load something
// else into it), so the page goes ahead without asking only when the working copy is
// exactly what was last saved into / loaded from the open timetable (the sync record).
// The branch's data and the server calls are faked (no server in frontend tests);
// the page and its rule run for real.

// Like the server: Load says what it loaded, and which deleted tasks it left out (none here unless a test says so).
const api = vi.hoisted(() => ({ loadSavedTimetable: vi.fn(async (): Promise<unknown> => ({ message: 'Timetable loaded', blockCount: 3, leftOut: [] })), replaceBlocks: vi.fn(async () => {}), unpublishTimetable: vi.fn(async () => {}) }));
const fake = vi.hoisted(() => ({ showToast: (..._a: unknown[]) => {}, blocks: [] as unknown[], saved: [] as unknown[], deleteSaved: (_id: string) => {}, branches: [{ id: 'a', name: 'Bukit Indah' }] as { id: string; name: string }[], branchesLoaded: true, isAdmin: true }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), ...api }));
vi.mock('../../pages/planner/usePlannerData.js', async orig => ({
  ...(await orig<typeof import('../../pages/planner/usePlannerData.js')>()),
  usePlannerData: () => ({ loading: false, blocks: fake.blocks, everyBlock: fake.blocks, allTeachers: [], classrooms: [], subjects: [], savedTimetables: fake.saved, deleteSaved: (id: string) => fake.deleteSaved(id), publish: vi.fn() }),
}));
vi.mock('../../pages/branches/useBranch.js', () => ({ useBranch: () => ({ branches: fake.branches, branchId: fake.branches[0]?.id ?? null, branchName: fake.branches[0]?.name ?? null, pick: () => {}, loaded: fake.branchesLoaded }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: fake.isAdmin }) }));
vi.mock('../../pages/branches/BranchPicker.js', () => ({ default: () => null }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (...a: unknown[]) => fake.showToast(...a) }) }));
vi.mock('../../utils/landingPath.js', () => ({ resolveLandingPath: async () => '/tools/operations-planner', storedTeacherId: () => null }));
const { default: PlannerHomePage } = await import('../../pages/planner/home/PlannerHomePage.js');
const { peekLoaded, readOpenTimetable, readSynced, writeOpenTimetable, writeSynced } = await import('../../pages/planner/openTimetable.js');

const draft = (id: string, name: string): SavedTimetable => ({ id, name, status: 'draft', publishedAt: null, blockCount: 3, updatedAt: '2026-11-30T01:00:00Z' } as SavedTimetable);
const block = (id: string, startMinute = 540) => ({ id, dayOfWeek: 0, startMinute, durationMinutes: 60, teacherId: null, subjectId: null, classroomId: null, taskId: null } as unknown as ScheduleBlock);
const keyOf = (blocks: unknown[]) => snapshotKey(snapshotOf(blocks as ScheduleBlock[]));
/** The editor has Term 1 open in this browser, and last saved / loaded `blocks` into it. */
const term1SavedAs = (blocks: unknown[]) => { writeOpenTimetable('a', { id: 'd1', name: 'Term 1' }); writeSynced('a', { id: 'd1', key: keyOf(blocks) }); };

let client: QueryClient;
function Editor() { return <div>Editor {useLocation().search}</div>; }
const show = () => render(
  <QueryClientProvider client={client = new QueryClient()}>
    <MemoryRouter initialEntries={['/tools/operations-planner']}>
      <Routes>
        <Route path="/tools/operations-planner" element={<PlannerHomePage />} />
        <Route path="/tools/operations-planner/edit" element={<Editor />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
/** A button on a draft's row. */
const rowOf = (name: string) => within(screen.getByText(name).parentElement!.parentElement!.parentElement!);
const openOn = (name: string) => rowOf(name).getByRole('button', { name: /Open/ });

beforeEach(() => {
  localStorage.clear();
  Object.values(api).forEach(f => f.mockClear());
  fake.blocks = [block('b1'), block('b2'), block('b3')];
  fake.saved = [draft('d1', 'Term 1'), draft('d2', 'Term 2')];
  fake.deleteSaved = () => {};
  fake.branches = [{ id: 'a', name: 'Bukit Indah' }];
  fake.branchesLoaded = true;
  fake.isAdmin = true;
  fake.showToast = () => {};
});

describe('Planner home — opening a timetable that held a deleted task', () => {
  it('opens it and says what was left out — “Left out: Lunch duty (2), deleted.” (AC-PLAN-39)', async () => {
    term1SavedAs(fake.blocks);
    const toasts: unknown[][] = [];
    fake.showToast = (...a) => { toasts.push(a); };
    api.loadSavedTimetable.mockResolvedValueOnce({ message: 'Timetable loaded', blockCount: 1, leftOut: [{ name: 'Lunch duty', count: 2 }] });
    show();
    fireEvent.click(openOn('Term 2'));
    expect(await screen.findByText('Editor ?t=d2')).toBeTruthy();
    expect(toasts).toEqual([['Left out: Lunch duty (2), deleted.']]);
  });

  it('says nothing extra when nothing was left out', async () => {
    term1SavedAs(fake.blocks);
    const toasts: unknown[][] = [];
    fake.showToast = (...a) => { toasts.push(a); };
    show();
    fireEvent.click(openOn('Term 2'));
    expect(await screen.findByText('Editor ?t=d2')).toBeTruthy();
    expect(toasts).toEqual([]);
  });

  it('a timetable the server can’t read isn’t opened — it gives the server’s reason and stays on the Planner home', async () => {
    term1SavedAs(fake.blocks);
    const toasts: unknown[][] = [];
    fake.showToast = (...a) => { toasts.push(a); };
    api.loadSavedTimetable.mockRejectedValueOnce(new Error('This timetable can’t be read — nothing was changed.'));
    show();
    fireEvent.click(openOn('Term 2'));
    await waitFor(() => expect(toasts).toEqual([['This timetable can’t be read — nothing was changed.', 'error']]));
    expect(screen.queryByText(/^Editor/)).toBeNull();
    expect(readOpenTimetable('a')).toEqual({ id: 'd1', name: 'Term 1' });
  });

  it('without a reason from the server, says “Couldn’t open that timetable.”', async () => {
    term1SavedAs(fake.blocks);
    const toasts: unknown[][] = [];
    fake.showToast = (...a) => { toasts.push(a); };
    api.loadSavedTimetable.mockRejectedValueOnce(new Error(''));
    show();
    fireEvent.click(openOn('Term 2'));
    await waitFor(() => expect(toasts).toEqual([['Couldn’t open that timetable.', 'error']]));
    expect(screen.queryByText(/^Editor/)).toBeNull();
  });
});

describe('Planner home — opening a timetable over the working copy', () => {
  it('opens another timetable straight away when the working copy is exactly what was saved to the open draft', async () => {
    term1SavedAs(fake.blocks);
    show();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    fireEvent.click(openOn('Term 2'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByText('Editor ?t=d2')).toBeTruthy();
    expect(api.loadSavedTimetable).toHaveBeenCalledWith('d2', expect.anything());
    expect(readOpenTimetable('a')).toEqual({ id: 'd2', name: 'Term 2' });
    // Marked as just loaded (the editor records its sync once the week arrives), and the editor's cached week refreshed
    expect(peekLoaded('a')).toBe('d2'); // a fresh mark, so the editor accepts d2
    expect(readSynced('a')).toBeNull();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['planner-blocks'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['saved-timetables', 'a'] }); // so the editor learns it's now that timetable
  });

  it('starts a new timetable without asking when in sync — and forgets the sync record', async () => {
    term1SavedAs(fake.blocks);
    show();
    fireEvent.click(screen.getByRole('button', { name: /New timetable/ }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByText('Editor')).toBeTruthy();
    expect(api.replaceBlocks).toHaveBeenCalledWith(expect.anything(), 'a', []);
    expect([readOpenTimetable('a'), readSynced('a')]).toEqual([null, null]);
  });

  it('asks first when the working copy has blocks but isn’t saved as any timetable — Cancel changes nothing', async () => {
    show();
    expect(screen.getByText('Not saved yet')).toBeTruthy();
    fireEvent.click(openOn('Term 2'));
    const ask = screen.getByRole('alertdialog');
    expect(ask.textContent).toContain('The working copy in the editor (3 blocks) isn’t saved as a timetable — it will be replaced.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.loadSavedTimetable).not.toHaveBeenCalled();
    // Going ahead opens it
    fireEvent.click(openOn('Term 2'));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(api.loadSavedTimetable).toHaveBeenCalledWith('d2', expect.anything()));
  });

  it('a draft open in this browser isn’t enough — when the working copy differs from it (another browser loaded something else), it asks', () => {
    term1SavedAs([block('x1', 600)]); // Term 1 was saved as a different week than the working copy now holds
    show();
    fireEvent.click(openOn('Term 2'));
    expect(screen.getByRole('alertdialog').textContent).toContain('The working copy in the editor (3 blocks) has changes that aren’t saved to “Term 1” — they will be replaced.');
    expect(api.loadSavedTimetable).not.toHaveBeenCalled();
  });

  it('opening the timetable already in the editor just goes back to it when it’s exactly as saved — nothing is reloaded', async () => {
    term1SavedAs(fake.blocks);
    show();
    expect(screen.getByText('In the editor')).toBeTruthy();
    fireEvent.click(openOn('Term 1'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByText('Editor ?t=d1')).toBeTruthy();
    expect(api.loadSavedTimetable).not.toHaveBeenCalled();
  });

  it('opening the timetable already in the editor when the working copy differs from it asks, then reloads it', async () => {
    term1SavedAs([block('x1', 600)]);
    show();
    fireEvent.click(openOn('Term 1'));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('Editor ?t=d1')).toBeTruthy();
    expect(api.loadSavedTimetable).toHaveBeenCalledWith('d1', expect.anything());
  });

  it('says the working copy is “From Term 1” and continues into it only when it’s exactly as saved', async () => {
    term1SavedAs(fake.blocks);
    show();
    expect(screen.getByText('From “Term 1”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Continue editing/ }));
    expect(await screen.findByText('Editor ?t=d1')).toBeTruthy();
  });

  it('when the working copy differs from the open draft it says “Not saved yet”, and Continue editing opens the plain editor — not that draft', async () => {
    term1SavedAs([block('x1', 600)]);
    show();
    expect(screen.getByText('Not saved yet')).toBeTruthy();
    expect(screen.queryByText('From “Term 1”')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Continue editing/ }));
    expect(await screen.findByText('Editor')).toBeTruthy();
    expect(screen.queryByText(/\?t=/)).toBeNull();
  });

  describe('when the server says the working copy is exactly a saved timetable (nothing remembered in this browser)', () => {
    const live = (): SavedTimetable => ({ ...draft('p1', 'Live'), status: 'published', publishedAt: '2026-11-01T00:00:00Z', matchesWorkingCopy: true });

    it('opens the published timetable it matches without asking — just goes back to it', async () => {
      fake.saved = [live(), draft('d1', 'Term 1'), draft('d2', 'Term 2')];
      show();
      expect([readOpenTimetable('a'), readSynced('a')]).toEqual([null, null]); // nothing remembered here
      fireEvent.click(openOn('Live'));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(await screen.findByText('Editor ?t=p1')).toBeTruthy();
      expect(api.loadSavedTimetable).not.toHaveBeenCalled(); // it's already exactly that — nothing to reload
    });

    it('opens or starts another without asking — nothing would be lost — and the working copy reads “From” the match', async () => {
      fake.saved = [live(), draft('d2', 'Term 2')];
      show();
      expect(screen.getByText('From “Live”')).toBeTruthy();
      fireEvent.click(openOn('Term 2'));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(await screen.findByText('Editor ?t=d2')).toBeTruthy();
      expect(api.loadSavedTimetable).toHaveBeenCalledWith('d2', expect.anything());
    });

    it('Continue editing opens the timetable it matches', async () => {
      fake.saved = [live(), draft('d2', 'Term 2')];
      show();
      fireEvent.click(screen.getByRole('button', { name: /Continue editing/ }));
      expect(await screen.findByText('Editor ?t=p1')).toBeTruthy();
    });

    it('with no match anywhere (and nothing remembered) it still asks', () => {
      fake.saved = [{ ...live(), matchesWorkingCopy: false }, draft('d2', 'Term 2')];
      show();
      fireEvent.click(openOn('Term 2'));
      expect(screen.getByRole('alertdialog')).toBeTruthy();
    });
  });

  it('an empty editor never asks', async () => {
    fake.blocks = [];
    show();
    fireEvent.click(openOn('Term 2'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByText('Editor ?t=d2')).toBeTruthy();
  });

  it('deleting the timetable open in the editor forgets it and its sync record — the working copy stays', () => {
    term1SavedAs(fake.blocks);
    const deleted: string[] = [];
    fake.deleteSaved = id => { deleted.push(id); };
    show();
    fireEvent.click(rowOf('Term 1').getByRole('button', { name: 'Delete Term 1' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(deleted).toEqual(['d1']);
    expect([readOpenTimetable('a'), readSynced('a')]).toEqual([null, null]);
  });
});

describe('Planner home — before any branch is set up', () => {
  it('says no branch is set up yet, links to adding one, and New timetable says why it’s off', () => {
    fake.branches = [];
    fake.blocks = [];
    fake.saved = [];
    show();
    expect(screen.getByRole('status').textContent).toContain('No branch set up yet.');
    expect(screen.getByRole('link', { name: 'Add a branch' }).getAttribute('href')).toBe('/settings/company#branches');
    const newBtn = screen.getByRole('button', { name: /New timetable/ }) as HTMLButtonElement;
    expect(newBtn.disabled).toBe(true);
    expect(newBtn.title).toBe('Add a branch first — Settings → Company → Branches');
    expect(screen.queryByText(/Working copy/i)).toBeNull(); // nothing else to show yet
  });

  it('tells someone who can’t add branches to ask an admin — with no link to a page they can’t use', () => {
    fake.branches = [];
    fake.isAdmin = false;
    show();
    expect(screen.getByRole('status').textContent).toContain('Ask an admin to add one (Settings → Company → Branches).');
    expect(screen.queryByRole('link', { name: 'Add a branch' })).toBeNull();
    const newBtn = screen.getByRole('button', { name: /New timetable/ }) as HTMLButtonElement;
    expect(newBtn.disabled).toBe(true);
    expect(newBtn.title).toBe('Ask an admin to add a branch'); // not "Settings → Company", which they can't save
  });

  it('doesn’t claim there’s no branch while the branch list is still loading', () => {
    fake.branches = [];
    fake.branchesLoaded = false;
    show();
    expect(screen.queryByText('No branch set up yet.')).toBeNull();
  });
});
