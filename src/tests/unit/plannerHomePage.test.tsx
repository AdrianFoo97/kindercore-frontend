import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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
const fake = vi.hoisted(() => ({ showToast: (..._a: unknown[]) => {}, blocks: [] as unknown[], saved: [] as unknown[], deleteSaved: (_id: string) => {}, branches: [{ id: 'a', name: 'Bukit Indah' }] as { id: string; name: string }[], branchesLoaded: true, isAdmin: true, mobile: false,
  notPlanned: { byBlock: new Map(), summary: null } as { byBlock: Map<string, unknown>; summary: { count: number; people: unknown[] } | null }, staffError: false,
  publish: (async () => true) as (id: string, at?: Date | null) => Promise<unknown> }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), ...api }));
vi.mock('../../pages/planner/usePlannerData.js', async orig => ({
  ...(await orig<typeof import('../../pages/planner/usePlannerData.js')>()),
  usePlannerData: () => ({ loading: false, blocks: fake.blocks, everyBlock: fake.blocks, allTeachers: [], classrooms: [], subjects: [], savedTimetables: fake.saved, deleteSaved: (id: string) => fake.deleteSaved(id),
    publish: (id: string, at?: Date | null) => fake.publish(id, at), notPlanned: fake.notPlanned, staffError: fake.staffError }),
}));
vi.mock('../../pages/branches/useBranch.js', () => ({ useBranch: () => ({ branches: fake.branches, branchId: fake.branches[0]?.id ?? null, branchName: fake.branches[0]?.name ?? null, pick: () => {}, loaded: fake.branchesLoaded }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: fake.isAdmin }) }));
vi.mock('../../pages/branches/BranchPicker.js', () => ({ default: () => null }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: fake.mobile, width: fake.mobile ? 390 : 1400 }) }));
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
  sessionStorage.clear();
  fake.mobile = false;
  Object.values(api).forEach(f => f.mockClear());
  fake.blocks = [block('b1'), block('b2'), block('b3')];
  fake.saved = [draft('d1', 'Term 1'), draft('d2', 'Term 2')];
  fake.deleteSaved = () => {};
  fake.branches = [{ id: 'a', name: 'Bukit Indah' }];
  fake.branchesLoaded = true;
  fake.isAdmin = true;
  fake.showToast = () => {};
  fake.notPlanned = { byBlock: new Map(), summary: null };
  fake.staffError = false;
  fake.publish = async () => true;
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
    expect(toasts).toEqual([['Left out: Lunch duty (2), deleted.', 'info']]); // a heads-up, not a success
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

describe('Planner home — who changed each timetable’s status, and the phone (BR-PLAN-59; UI-CONVENTIONS §5)', () => {
  const by = (kind: string, at: string, byName = 'Aisyah') => ({ lastAction: { kind, byName, at } });
  const tt = (id: string, name: string, status: string, over: Record<string, unknown> = {}) =>
    ({ id, name, status, publishedAt: null, publishAt: null, blockCount: 3, updatedAt: '2026-12-20T03:00:00Z', lastAction: null, ...over } as unknown as SavedTimetable);
  /** The meta line under a row's name. */
  const lineOf = (name: string) => screen.getAllByText(name).map(el => el.closest('div')!.parentElement!.textContent ?? '');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T04:00:00Z')); // noon, 20 December 2026 in Malaysia
  });
  afterEach(() => vi.useRealTimers());

  it('starts each line with who published, scheduled, unpublished or cancelled it — in Malaysia’s days (AC-PLAN-70, 71)', () => {
    fake.saved = [
      tt('p1', 'Term 1', 'published', { publishedAt: '2026-12-13T16:30:00Z', blockCount: 12, ...by('PUBLISHED', '2026-12-13T16:30:00Z') }),
      tt('s1', 'Next year', 'scheduled', { publishAt: '2026-12-31T16:00:00Z', ...by('SCHEDULED', '2026-12-14T02:00:00Z') }),
      tt('d1', 'Old term', 'draft', by('UNPUBLISHED', '2026-12-20T01:00:00Z', 'Ben')),
      tt('d2', 'Plan B', 'draft', by('UNSCHEDULED', '2026-12-20T01:00:00Z', 'Ben')),
      tt('x1', 'Term 0', 'past', { publishedAt: '2025-11-30T02:00:00Z', blockCount: 1, ...by('PUBLISHED', '2025-11-30T02:00:00Z') }),
    ];
    show();
    expect(screen.getByText(/^Published by Aisyah on 14 Dec/).textContent).toBe('Published by Aisyah on 14 Dec · 12 blocks');
    expect(screen.getByText(/^Scheduled by Aisyah/).textContent).toBe('Scheduled by Aisyah · “Term 1” stays live until then · 3 blocks');
    expect(screen.getByText('Publishes on 1 Jan 2027')).toBeTruthy(); // the pill keeps the date
    expect(screen.getByText(/^Unpublished by Ben on 20 Dec/).textContent).toMatch(/^Unpublished by Ben on 20 Dec · 3 blocks · saved /);
    expect(screen.getByText(/^Schedule cancelled by Ben on 20 Dec/).textContent).toMatch(/^Schedule cancelled by Ben on 20 Dec · 3 blocks · saved /);
    fireEvent.click(screen.getByRole('button', { name: /Past · 1/ }));
    expect(screen.getByText(/^Was published by Aisyah/).textContent).toBe('Was published by Aisyah on 30 Nov 2025 · 1 block');
  });

  it('shows the line as before — no name — when nothing was recorded or it doesn’t fit the status (AC-PLAN-71, 72)', () => {
    fake.saved = [
      tt('p1', 'Term 1', 'published', { publishedAt: '2026-12-20T03:00:00Z' }),
      tt('d1', 'Draft A', 'draft', by('PUBLISHED', '2026-12-19T01:00:00Z')), // doesn't fit a draft
      tt('x1', 'Term 0', 'past', { publishedAt: '2026-12-18T04:00:00Z' }),
    ];
    show();
    expect(screen.getByText(/^Published /).textContent).toMatch(/^Published [^·]+ago · 3 blocks$/);
    expect(screen.queryByText(/ by /)).toBeNull();
    expect(lineOf('Draft A').join()).not.toMatch(/by Aisyah/);
    fireEvent.click(screen.getByRole('button', { name: /Past · 1/ }));
    expect(screen.getByText(/^Was published /).textContent).toMatch(/^Was published .+ · 3 blocks$/);
    expect(screen.queryByText(/ by /)).toBeNull();
  });

  it('makes the buttons 44 px on a phone — 32 / 36 at desktop width — and ← goes back to the page they came from', () => {
    fake.saved = [tt('p1', 'Term 1', 'published', { publishedAt: '2026-12-20T03:00:00Z' }), tt('d1', 'Draft A', 'draft')];
    sessionStorage.setItem('kc-before-planner', '/teachers/t-1?view=manager');
    fake.mobile = true;
    const r = show();
    const back = screen.getByRole('link', { name: 'Back' });
    expect(back.getAttribute('href')).toBe('/teachers/t-1?view=manager');
    expect([back.style.width, back.style.height]).toEqual(['44px', '44px']);
    expect((screen.getByRole('button', { name: /New timetable/ }) as HTMLElement).style.minHeight).toBe('44px');
    const rowButtons = [...screen.getAllByRole('button', { name: /Open|Publish|Unpublish/ }), screen.getByRole('button', { name: 'Delete Draft A' })];
    for (const b of rowButtons) expect(b.style.minHeight, b.textContent ?? '').toBe('44px');
    expect(screen.getByRole('button', { name: 'Delete Draft A' }).style.width).toBe('44px');
    r.unmount();
    fake.mobile = false;
    show();
    expect(screen.getByRole('link', { name: 'Back' }).style.width).toBe('32px');
    expect((screen.getByRole('button', { name: /New timetable/ }) as HTMLElement).style.minHeight).toBe('36px');
    expect(screen.getByRole('button', { name: 'Delete Draft A' }).style.minHeight).toBe('32px');
  });
});

describe('Planner home — staff who aren’t planned (BR-PLAN-63; AC-PLAN-75, 76)', () => {
  const ALL_CLEAR = /Every lesson is complete, nothing double-booked/;
  const lea = { id: 'lea', name: 'Lea', reason: 'left', count: 3 };
  const kim = { id: 'kim', name: 'Kim', reason: 'position', count: 2 };
  /** A week with nothing else wrong (tasks with a teacher), so only the not-planned count can stop the all-clear. */
  const complete = () => [540, 600, 660].map((start, i) => ({ ...block(`t${i}`, start), taskId: 'gate', teacherId: 'amy' }));

  it('opening a timetable that still has them says who and how many as a heads-up — together with any deleted tasks left out', async () => {
    term1SavedAs(fake.blocks);
    const toasts: unknown[][] = [];
    fake.showToast = (...a) => { toasts.push(a); };
    api.loadSavedTimetable.mockResolvedValueOnce({ message: 'Timetable loaded', blockCount: 6, leftOut: [{ name: 'Lunch duty', count: 2 }], notPlanned: { count: 5, people: [lea, kim] } });
    show();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    fireEvent.click(openOn('Term 2'));
    expect(await screen.findByText('Editor ?t=d2')).toBeTruthy(); // it still opens
    expect(toasts).toEqual([['5 blocks are on staff who aren’t planned: Lea and Kim. Left out: Lunch duty (2), deleted.', 'info']]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['planner-staff'] }); // so the editor marks the loaded blocks
  });

  it('the working copy says how many blocks are on staff who aren’t planned — and gives no all-clear then', () => {
    fake.blocks = complete();
    fake.notPlanned = { byBlock: new Map(), summary: { count: 2, people: [kim] } };
    show();
    expect(screen.getByText(/2 blocks on staff who aren’t planned/)).toBeTruthy();
    expect(screen.queryByText(ALL_CLEAR)).toBeNull();
  });

  it('says “1 block”, and gives the all-clear only once none are left', () => {
    fake.blocks = complete();
    fake.notPlanned = { byBlock: new Map(), summary: { count: 1, people: [{ ...kim, count: 1 }] } };
    const { unmount } = show();
    expect(screen.getByText(/1 block on staff who aren’t planned/)).toBeTruthy();
    unmount();
    fake.notPlanned = { byBlock: new Map(), summary: null };
    show();
    expect(screen.queryByText(/on staff who aren’t planned/)).toBeNull();
    expect(screen.getByText(ALL_CLEAR)).toBeTruthy();
  });

  it('when it couldn’t check who is planned, says so instead of the all-clear', () => {
    fake.blocks = complete();
    fake.staffError = true;
    show();
    expect(screen.getByText(/Couldn’t check who’s planned/)).toBeTruthy();
    expect(screen.queryByText(ALL_CLEAR)).toBeNull();
  });

  it('a Publish the server refuses for them says who, and offers to open it in the editor — which opens it', async () => {
    term1SavedAs(fake.blocks);
    const toasts: unknown[][] = [];
    fake.showToast = (...a) => { toasts.push(a); };
    fake.publish = async () => ({ notPlanned: { count: 5, people: [lea, kim] } });
    show();
    fireEvent.click(rowOf('Term 2').getByRole('button', { name: /Publish/ }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Publish' }));
    const refused = await screen.findByRole('alertdialog', { name: /Can’t publish “Term 2” yet/ });
    expect(refused.textContent).toContain('5 blocks are on staff who aren’t planned: Lea (3, has left) and Kim (2, position not planned). Open it in the editor to move them.');
    expect(toasts).toEqual([]); // no “Published”
    fireEvent.click(within(refused).getByRole('button', { name: 'Open in the editor' }));
    expect(await screen.findByText('Editor ?t=d2')).toBeTruthy();
    expect(api.loadSavedTimetable).toHaveBeenCalledWith('d2', expect.anything());
  });
});
