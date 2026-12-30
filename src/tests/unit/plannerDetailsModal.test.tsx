import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Classroom, PlannerSubject, Teacher } from '../../types/index.js';

// Planner → Details → Teachers: subjects, classes and how the lunch is split. Working days, hours and the lunch length
// are HR's (FB-124, FB-126; ADR 0053): shown read-only in a "From their staff record" list (BR-PLAN-96), with an Edit
// link only for someone who may change that record (BR-PLAN-98). Links out of the pop-up ask first while something is
// unsaved (BR-PLAN-127; AC-PLAN-163). The server call is faked (no server in frontend tests); the pop-up runs for real.

const api = vi.hoisted(() => ({ updateTeacher: vi.fn(async (_id: string, _patch: unknown) => ({})), fetchStaffToPlan: async () => ({ people: [] }) }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), ...api }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
// Who they shadow (operations-planner.md §14) answers too, with no one, so nothing reaches a real server.
vi.mock('../../api/staffTimetable.js', async orig => ({ ...(await orig<typeof import('../../api/staffTimetable.js')>()), fetchStaffShadowing: async () => [], saveStaffShadowing: async () => undefined }));
const { default: PlanningDetailsModal } = await import('../../pages/planner/PlanningDetailsModal.js');
const { ApiError } = await import('../../api/client.js');

const amy = {
  id: 'amy', name: 'Amy', isActive: true, branchIds: ['a'], workStartMinute: 480, workEndMinute: 1020, workDays: [0, 1, 2, 3, 4], lunchBreakMinutes: null,
  lunchParts: 1, allowedSubjectIds: [], allowedClassroomIds: [], canEditRecord: true,
} as unknown as Teacher;
const math = { id: 'math-a', name: 'Math', color: '#ef4444', branchId: 'a' } as unknown as PlannerSubject;
const n1 = { id: 'n1', name: 'N1', isActive: true, branchId: 'a' } as unknown as Classroom;
/** Where the app is now — a link out of the pop-up moves it. */
function Where() { const l = useLocation(); return <output data-testid="where">{l.pathname + l.search}</output>; }
const where = () => screen.getByTestId('where').textContent;
let client: QueryClient;
const show = (canEditRecord: boolean, lastDays?: Record<string, string>, over: Partial<Teacher> = {}, more: { lunchTaskMarked?: boolean; onOpenTasks?: () => void } = {}) => {
  client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/planner']}>
        <PlanningDetailsModal kind="teacher" teachers={[{ ...amy, canEditRecord, ...over } as Teacher]} subjects={[math]} classes={[n1]} allSubjects={[math]} allClasses={[n1]} lunchDefault={60}
          onClose={() => {}} lastDays={lastDays} {...more} />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
const split = () => screen.getByRole('radiogroup', { name: 'Plan lunch as' });
const choices = () => [...split().querySelectorAll('[role=radio]')].map(b => [b.textContent, b.getAttribute('aria-checked')]);
const pickSplit = (text: string) => fireEvent.click(screen.getByRole('radio', { name: text }));
/** "From their staff record": each row's name and value. */
const facts = () => [...document.querySelectorAll('dl dt')].map(dt => [dt.textContent, dt.nextElementSibling!.textContent!.trim()]);
/** The question a link out of the pop-up asks while something is unsaved. */
const question = () => screen.getByText('Unsaved changes to Amy.').parentElement!;

beforeEach(() => { api.updateTeacher.mockReset(); api.updateTeacher.mockImplementation(async () => ({})); });

describe('Planner — Details: the teacher pop-up', () => {
  it('shows “From their staff record” — Works, Lunch, To plan — before the lunch split, the subjects and the classes, and never asks for working days, hours or a lunch length (BR-PLAN-96; AC-PLAN-121)', () => {
    const { container } = show(true);
    expect(facts()).toEqual([['Works', 'Mon to Fri, 8 AM to 5 PM'], ['Lunch', '60 min (default)'], ['To plan', '8 h a day']]);
    const text = container.ownerDocument.body.textContent!;
    const at = (s: string) => text.indexOf(s);
    expect(at('From their staff record')).toBeGreaterThanOrEqual(0);
    expect(at('From their staff record')).toBeLessThan(at('Plan lunch as'));
    expect(at('Plan lunch as')).toBeLessThan(at('Subjects they can teach'));
    expect(at('Subjects they can teach')).toBeLessThan(at('Classes they can teach'));
    expect(text).not.toMatch(/Set by HR/);
    expect(screen.queryByRole('group', { name: /days/i })).toBeNull();
    expect(screen.queryByRole('combobox', { name: /start|end|from|until|lunch/i })).toBeNull();
    expect(screen.queryByRole('textbox', { name: /lunch/i })).toBeNull();
  });

  it('reads Lunch “45 min” for a length of their own, and “None” with no lunch break — and nothing to split then (AC-PLAN-121, 125)', () => {
    const { unmount } = show(true, undefined, { lunchBreakMinutes: 45 });
    expect(facts()).toEqual([['Works', 'Mon to Fri, 8 AM to 5 PM'], ['Lunch', '45 min'], ['To plan', '8 h 15 min a day']]);
    unmount();
    show(true, undefined, { lunchBreakMinutes: 0 });
    expect(facts()).toEqual([['Works', 'Mon to Fri, 8 AM to 5 PM'], ['Lunch', 'None'], ['To plan', '9 h a day']]);
    expect(screen.queryByText('Plan lunch as')).toBeNull();
  });

  it('has an Edit link to their staff record’s working hours for someone who may change the record, and with nothing unsaved it goes straight there (BR-PLAN-98; AC-PLAN-163)', () => {
    show(true);
    const edit = screen.getByRole('link', { name: 'Edit' });
    expect(edit.getAttribute('href')).toBe('/teachers/amy?focus=hours');
    fireEvent.click(edit);
    expect(where()).toBe('/teachers/amy?focus=hours');
    expect(screen.queryByText(/Unsaved changes/)).toBeNull();
  });

  it('keeps Edit while a change is unsaved, and asks first: Keep editing stays with the change on screen (BR-PLAN-127; AC-PLAN-163)', () => {
    show(true);
    pickSplit('2 × 30 min'); // an unsaved change
    fireEvent.click(screen.getByRole('link', { name: 'Edit' }));
    expect(where()).toBe('/planner');
    fireEvent.click(within(question()).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText('Unsaved changes to Amy.')).toBeNull();
    expect(where()).toBe('/planner');
    expect(screen.getByRole('radio', { name: '2 × 30 min' }).getAttribute('aria-checked')).toBe('true');
    expect(api.updateTeacher).not.toHaveBeenCalled();
  });

  it('on “Don’t save” goes to the staff record with nothing saved (AC-PLAN-163)', () => {
    show(true);
    pickSplit('2 × 30 min');
    fireEvent.click(screen.getByRole('link', { name: 'Edit' }));
    fireEvent.click(within(question()).getByRole('button', { name: 'Don’t save' }));
    expect(where()).toBe('/teachers/amy?focus=hours');
    expect(api.updateTeacher).not.toHaveBeenCalled();
  });

  it('on Save saves the change first, then goes to the staff record (AC-PLAN-163)', async () => {
    show(true);
    pickSplit('2 × 30 min');
    fireEvent.click(screen.getByRole('link', { name: 'Edit' }));
    fireEvent.click(within(question()).getByRole('button', { name: 'Save' }));
    // The save, then the move: allow for a busy machine (1 s ran out in the full run, 2026-12-26).
    await waitFor(() => expect(where()).toBe('/teachers/amy?focus=hours'), { timeout: 5000 });
    expect(api.updateTeacher).toHaveBeenCalledWith('amy', { lunchParts: 2 });
  });

  it('without the right to change the staff record it still shows their hours, with no Edit link', () => {
    show(false);
    expect(facts()[0]).toEqual(['Works', 'Mon to Fri, 8 AM to 5 PM']);
    expect(screen.queryAllByRole('link')).toEqual([]);
    expect(split()).toBeTruthy(); // the rest of the pop-up is there
  });

  it('says “No working hours yet” for a teacher without them, with no To plan row', () => {
    show(true, undefined, { workStartMinute: null, workEndMinute: null });
    expect(screen.getByText('No working hours yet')).toBeTruthy();
    expect(facts().map(([k]) => k)).toEqual(['Works', 'Lunch']);
  });

  it('saves only the split picked for that teacher — never the lunch length or working hours (AC-PLAN-125, 127)', async () => {
    show(true);
    expect(choices()).toEqual([['One break', 'true'], ['2 × 30 min', 'false'], ['3 × 20 min', 'false']]);
    pickSplit('3 × 20 min');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updateTeacher).toHaveBeenCalledWith('amy', { lunchParts: 3 }));
  });

  it('offers only one break, saying why, when the length can’t be split — 20 min (AC-PLAN-127)', () => {
    show(true, undefined, { lunchBreakMinutes: 20 });
    expect(facts()[1]).toEqual(['Lunch', '20 min']);
    expect(screen.queryByRole('radiogroup', { name: 'Plan lunch as' })).toBeNull();
    expect(screen.getByText('One break: 20 min can’t be split into parts of 15 min or more.')).toBeTruthy();
  });

  it('says a saved split fell back to one break after HR changed the length, until the planner picks (AC-PLAN-128)', () => {
    show(true, undefined, { lunchBreakMinutes: 45, lunchParts: 2 });
    expect(choices()).toEqual([['One break', 'true'], ['3 × 15 min', 'false']]);
    expect(screen.getByText('Planned as one break: HR changed the lunch break to 45 min.')).toBeTruthy();
    pickSplit('3 × 15 min');
    expect(screen.queryByText(/Planned as one break: HR changed/)).toBeNull();
  });

  it('shows the server’s refusal of a split above the footer and keeps the pop-up open — the next pick clears it', async () => {
    api.updateTeacher.mockImplementationOnce(async () => { throw new ApiError('50 min can’t be split into 2 equal parts of at least 15 min.', 400); });
    show(true);
    pickSplit('2 × 30 min');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('50 min can’t be split into 2 equal parts of at least 15 min.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    pickSplit('One break');
    expect(screen.queryByText('50 min can’t be split into 2 equal parts of at least 15 min.')).toBeNull();
  });

  it('says lunch is kept free but not placed when no task is marked as the lunch break, with a way to Tasks', () => {
    const toTasks = vi.fn();
    show(true, undefined, {}, { lunchTaskMarked: false, onOpenTasks: toTasks });
    expect(screen.getByText(/Lunch is kept free but not placed: no task is marked as the lunch break./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark one in Tasks…' }));
    expect(toTasks).toHaveBeenCalledTimes(1);
  });

  it('keeps “Mark one in Tasks…” while a change is unsaved, and asks first — Don’t save then opens Tasks (BR-PLAN-127; AC-PLAN-163)', () => {
    const toTasks = vi.fn();
    show(true, undefined, {}, { lunchTaskMarked: false, onOpenTasks: toTasks });
    pickSplit('2 × 30 min');
    fireEvent.click(screen.getByRole('button', { name: 'Mark one in Tasks…' }));
    expect(toTasks).not.toHaveBeenCalled();
    fireEvent.click(within(question()).getByRole('button', { name: 'Don’t save' }));
    expect(toTasks).toHaveBeenCalledTimes(1);
    expect(api.updateTeacher).not.toHaveBeenCalled();
  });

  it('shows the time to plan each day — their hours less HR’s lunch length, whatever the split', () => {
    show(true, undefined, { lunchBreakMinutes: 45 });
    // 8:00 AM to 5:00 PM less 45 minutes.
    expect(facts()[2]).toEqual(['To plan', '8 h 15 min a day']);
    pickSplit('3 × 15 min');
    expect(facts()[2]).toEqual(['To plan', '8 h 15 min a day']);
  });
});

// AC-PLAN-166: a refused save says the server's reason in the pop-up; no answer says "Couldn't save ⟨name⟩. Try again."
describe('Planner — Details: when a save doesn’t go through (AC-PLAN-166)', () => {
  it('shows the server’s reason for a refusal in the pop-up, keeps it open with the change on screen, and reloads the list when the teacher is gone or changed (404, 409)', async () => {
    for (const status of [404, 409]) {
      api.updateTeacher.mockImplementationOnce(async () => { throw new ApiError(`Refused with ${status}.`, status); });
      const { unmount } = show(true);
      const reload = vi.spyOn(client, 'invalidateQueries');
      pickSplit('2 × 30 min');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText(`Refused with ${status}.`)).toBeTruthy();
      expect(reload).toHaveBeenCalledWith({ queryKey: ['planner-teachers'] });
      expect(screen.getByRole('radio', { name: '2 × 30 min' }).getAttribute('aria-checked')).toBe('true');
      expect(screen.queryByText(/Couldn’t save/)).toBeNull();
      unmount();
    }
  });

  it('says “Couldn’t save Amy. Try again.” when the server errs (500) or doesn’t answer — the change stays and Save can be pressed again', async () => {
    for (const failure of [new ApiError('Internal error', 500), new TypeError('Failed to fetch')]) {
      api.updateTeacher.mockImplementationOnce(async () => { throw failure; });
      const { unmount } = show(true);
      pickSplit('2 × 30 min');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText('Couldn’t save Amy. Try again.')).toBeTruthy();
      expect(screen.queryByText('Internal error')).toBeNull();
      expect(screen.getByRole('radio', { name: '2 × 30 min' }).getAttribute('aria-checked')).toBe('true');
      const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
      expect(save.disabled).toBe(false);
      fireEvent.click(save);
      await waitFor(() => expect(api.updateTeacher).toHaveBeenLastCalledWith('amy', { lunchParts: 2 }));
      unmount();
    }
  });
});

describe('Planner — Details: who is listed (BR-PLAN-62, 71; ADR 0041)', () => {
  it('has no “Choose who’s planned” in Details → Teachers — Staff to plan opens from the Details menu (BR-PLAN-68; AC-PLAN-163)', () => {
    show(true);
    expect(screen.queryByRole('button', { name: 'Choose who’s planned' })).toBeNull();
    expect(screen.queryByText(/Only planned staff who haven’t left are listed/)).toBeNull();
  });

  it('shows a planned person’s Last Working Day at the top of their details — and nothing for someone not leaving', async () => {
    const { todayInMalaysia } = await import('../../utils/malaysiaDate.js');
    const { unmount } = show(true, { amy: todayInMalaysia() });
    expect(screen.getByText('Last day: today.')).toBeTruthy();
    unmount();
    show(true, {});
    expect(screen.queryByText(/Last day/)).toBeNull();
  });
});

// FB-123 (ADR 0051; AC-PLAN-119, 120): after HR changes a teacher's branches, the subjects and classes they were allowed
// stay allowed until a planner changes them — listed last, ticked, with the reason, so a planner can untick them.
describe('Planner — Details: subjects and classes no longer at their branches (AC-PLAN-119, 120)', () => {
  // Bea works at branch b now; she was allowed Math and N1 at branch a, and N2, which is no longer used.
  const bea = { ...amy, id: 'bea', name: 'Bea', branchIds: ['b'], allowedSubjectIds: ['math-a'], allowedClassroomIds: ['n1', 'n2'] } as unknown as Teacher;
  const art = { id: 'art-b', name: 'Art', color: '#22c55e', branchId: 'b' } as unknown as PlannerSubject;
  const k1 = { id: 'k1', name: 'K1', isActive: true, branchId: 'b' } as unknown as Classroom;
  const n2 = { id: 'n2', name: 'N2', isActive: false, branchId: 'b' } as unknown as Classroom;
  const showBea = (teacher: Teacher = bea) => render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <PlanningDetailsModal kind="teacher" teachers={[teacher]} subjects={[math, art]} classes={[n1, k1, n2]} allSubjects={[math, art]} allClasses={[n1, k1, n2]}
          lunchDefault={60} onClose={() => {}} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const boxes = () => screen.getAllByRole('checkbox').map(b => [(b.closest('label')!.textContent ?? '').trim(), (b as HTMLInputElement).checked]);

  it('lists a subject and a class she may still teach but that aren’t at her branches last, ticked, “(not at their branches)” — and a class no longer used “(no longer used)”', () => {
    showBea();
    expect(boxes()).toEqual([
      ['Art', false], ['Math(not at their branches)', true],
      ['K1', false], ['N1(not at their branches)', true], ['N2(no longer used)', true],
    ]);
  });

  it('saves what a planner leaves ticked: unticking the class at her old branch and ticking one at hers', async () => {
    showBea();
    fireEvent.click(screen.getByRole('checkbox', { name: /^N1/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^N2/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^K1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updateTeacher).toHaveBeenCalledWith('bea', { allowedClassroomIds: ['k1'] }));
  });

  it('counts only subjects and classes still in the lists towards “at least one”: allowed only ones that are gone, a change waits with the reason until one is ticked', () => {
    showBea({ ...bea, allowedSubjectIds: ['gone-subject'], allowedClassroomIds: ['gone-class'] } as unknown as Teacher);
    // Nothing of theirs to show: Only these, with none ticked.
    expect(boxes().filter(([, on]) => on)).toEqual([]);
    // Any change (here the lunch split) is held until a subject is ticked — the gone one doesn't count.
    pickSplit('2 × 30 min');
    expect(screen.getAllByText('Tick at least one subject.').length).toBeGreaterThan(0);
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
