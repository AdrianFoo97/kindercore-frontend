import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Classroom, PlannerSubject, Teacher } from '../../types/index.js';

// Planner → Details → Teachers: subjects, classes and how the lunch is split. Working days, hours and the lunch length
// are HR's (FB-124, FB-126; ADR 0053): shown read-only with "Set by HR on their staff record.", and "Edit teacher" only for
// someone who may change that record. The server call is faked (no server in frontend tests); the pop-up runs for real.

const api = vi.hoisted(() => ({ updateTeacher: vi.fn(async (_id: string, _patch: unknown) => ({})) }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), ...api }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PlanningDetailsModal } = await import('../../pages/planner/PlanningDetailsModal.js');
const { ApiError } = await import('../../api/client.js');

const amy = {
  id: 'amy', name: 'Amy', isActive: true, branchIds: ['a'], workStartMinute: 480, workEndMinute: 1020, workDays: [0, 1, 2, 3, 4], lunchBreakMinutes: null,
  lunchParts: 1, allowedSubjectIds: [], allowedClassroomIds: [], canEditRecord: true,
} as unknown as Teacher;
const math = { id: 'math-a', name: 'Math', color: '#ef4444', branchId: 'a' } as unknown as PlannerSubject;
const n1 = { id: 'n1', name: 'N1', isActive: true, branchId: 'a' } as unknown as Classroom;
const show = (canEditRecord: boolean, lastDays?: Record<string, string>, onOpenStaffToPlan: () => void = () => {}, over: Partial<Teacher> = {}, more: { lunchTaskMarked?: boolean; onOpenTasks?: () => void } = {}) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <PlanningDetailsModal kind="teacher" teachers={[{ ...amy, canEditRecord, ...over } as Teacher]} subjects={[math]} classes={[n1]} allSubjects={[math]} allClasses={[n1]} lunchDefault={60}
        onClose={() => {}} onOpenStaffToPlan={onOpenStaffToPlan} lastDays={lastDays} {...more} />
    </MemoryRouter>
  </QueryClientProvider>,
);
const split = () => screen.getByRole('radiogroup', { name: 'Plan lunch as' });
const choices = () => [...split().querySelectorAll('[role=radio]')].map(b => [b.textContent, b.getAttribute('aria-checked')]);
const pickSplit = (text: string) => fireEvent.click(screen.getByRole('radio', { name: text }));

beforeEach(() => { api.updateTeacher.mockReset(); api.updateTeacher.mockImplementation(async () => ({})); });

describe('Planner — Details: the teacher pop-up', () => {
  it('asks for subjects, then classes, then shows their hours and lunch length before the split — and never asks for working days, hours or a lunch length', () => {
    const { container } = show(true);
    const text = container.ownerDocument.body.textContent!;
    const at = (s: string) => text.indexOf(s);
    expect(at('Subjects they can teach')).toBeGreaterThanOrEqual(0);
    expect(at('Subjects they can teach')).toBeLessThan(at('Classes they can teach'));
    expect(at('Classes they can teach')).toBeLessThan(at('Works Mon to Fri, 8 AM to 5 PM'));
    expect(at('Works Mon to Fri')).toBeLessThan(at('Lunch break: 60 min (the school’s default)'));
    expect(at('Lunch break: 60 min')).toBeLessThan(at('Set by HR on their staff record.'));
    expect(at('Set by HR on their staff record.')).toBeLessThan(at('Plan lunch as'));
    expect(screen.queryByRole('group', { name: /days/i })).toBeNull();
    expect(screen.queryByRole('combobox', { name: /start|end|from|until|lunch/i })).toBeNull();
    expect(screen.queryByRole('textbox', { name: /lunch/i })).toBeNull();
  });

  it('links to Edit teacher only for someone who may change the staff record, and only while nothing is unsaved', () => {
    show(true);
    expect(screen.getByRole('link', { name: 'Edit teacher' }).getAttribute('href')).toBe('/teachers/amy?tab=operations'); // the tab with working days and hours
    pickSplit('2 × 30 min'); // an unsaved change
    expect(screen.queryByRole('link', { name: 'Edit teacher' })).toBeNull(); // leaving now would lose it
  });

  it('without the right to change the staff record it still shows the hours, set by HR, with no link to it', () => {
    show(false);
    expect(screen.getByText('Works Mon to Fri, 8 AM to 5 PM')).toBeTruthy();
    expect(screen.getByText('Set by HR on their staff record.')).toBeTruthy();
    // No link at all: nothing leads to the staff record (Staff to plan is a button in the Planner — every planner may open it).
    expect(screen.queryAllByRole('link')).toEqual([]);
    expect(screen.getByRole('button', { name: 'Choose who’s planned' })).toBeTruthy();
    expect(split()).toBeTruthy(); // the rest of the pop-up is there
  });

  it('says “No working hours yet” for a teacher without them, with no time to plan', () => {
    show(true, undefined, undefined, { workStartMinute: null, workEndMinute: null });
    expect(screen.getByText('No working hours yet')).toBeTruthy();
    expect(screen.queryByText(/Time to plan each day/)).toBeNull();
  });

  it('saves only the split picked for that teacher — never the lunch length or working hours (AC-PLAN-125, 127)', async () => {
    show(true);
    expect(choices()).toEqual([['One break', 'true'], ['2 × 30 min', 'false'], ['3 × 20 min', 'false']]);
    pickSplit('3 × 20 min');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updateTeacher).toHaveBeenCalledWith('amy', { lunchParts: 3 }));
  });

  it('offers only one break, saying why, when the length can’t be split — 20 min (AC-PLAN-127)', () => {
    show(true, undefined, undefined, { lunchBreakMinutes: 20 });
    expect(screen.getByText('Lunch break: 20 min')).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Plan lunch as' })).toBeNull();
    expect(screen.getByText('Planned as one break — 20 min can’t be split into parts of 15 min or more.')).toBeTruthy();
  });

  it('says a saved split fell back to one break after HR changed the length, until the planner picks (AC-PLAN-128)', () => {
    show(true, undefined, undefined, { lunchBreakMinutes: 45, lunchParts: 2 });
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
    show(true, undefined, undefined, {}, { lunchTaskMarked: false, onOpenTasks: toTasks });
    expect(screen.getByText(/Lunch is kept free but not placed: no task is marked as the lunch break./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark one in Tasks…' }));
    expect(toTasks).toHaveBeenCalledTimes(1);
  });

  it('shows the time to plan each day — their hours less HR’s lunch length, whatever the split', () => {
    show(true, undefined, undefined, { lunchBreakMinutes: 45 });
    // 8:00 AM to 5:00 PM less 45 minutes.
    expect(screen.getByText('Time to plan each day: 8 h 15 min')).toBeTruthy();
    pickSplit('3 × 15 min');
    expect(screen.getByText('Time to plan each day: 8 h 15 min')).toBeTruthy();
  });
});

describe('Planner — Details: who is listed (BR-PLAN-62, 71; ADR 0041)', () => {
  it('says only planned staff who haven’t left are listed, and “Choose who’s planned” opens Staff to plan in the Planner (AC-PLAN-84)', () => {
    const open = vi.fn();
    show(true, undefined, open);
    expect(screen.getByText(/Only planned staff who haven’t left are listed\./)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Staff to plan/ })).toBeNull(); // no new tab any more
    fireEvent.click(screen.getByRole('button', { name: 'Choose who’s planned' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('hides “Choose who’s planned” while a change is unsaved — opening Staff to plan closes this pop-up, which would lose it', () => {
    show(true);
    expect(screen.getByRole('button', { name: 'Choose who’s planned' })).toBeTruthy();
    pickSplit('2 × 30 min'); // an unsaved change
    expect(screen.queryByRole('button', { name: 'Choose who’s planned' })).toBeNull();
    expect(screen.getByText(/Only planned staff who haven’t left are listed\./)).toBeTruthy();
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
          lunchDefault={60} onClose={() => {}} onOpenStaffToPlan={() => {}} />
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
