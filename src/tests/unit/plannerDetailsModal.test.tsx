import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Classroom, PlannerSubject, Teacher } from '../../types/index.js';

// Planner → Details → Teachers: subjects, classes and lunch — working days and hours
// stay on the staff record (Edit teacher); only those who may open it are told so, with a link.
// The server call is faked (no server in frontend tests); the pop-up runs for real.

const api = vi.hoisted(() => ({ updateTeacher: vi.fn(async (_id: string, _patch: unknown) => ({})) }));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), ...api }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { default: PlanningDetailsModal } = await import('../../pages/planner/PlanningDetailsModal.js');

const amy = { id: 'amy', name: 'Amy', isActive: true, branchIds: ['a'], workStartMinute: 480, workEndMinute: 1020, workDays: [0, 1, 2, 3, 4], lunchBreakMinutes: null, allowedSubjectIds: [], allowedClassroomIds: [] } as unknown as Teacher;
const math = { id: 'math-a', name: 'Math', color: '#ef4444', branchId: 'a' } as unknown as PlannerSubject;
const n1 = { id: 'n1', name: 'N1', isActive: true, branchId: 'a' } as unknown as Classroom;
const show = (canOpenStaffRecord: boolean, lastDays?: Record<string, string>, onOpenStaffToPlan: () => void = () => {}) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <PlanningDetailsModal kind="teacher" teachers={[amy]} subjects={[math]} classes={[n1]} allSubjects={[math]} allClasses={[n1]} lunchDefault={60}
        canOpenStaffRecord={canOpenStaffRecord} onClose={() => {}} onOpenStaffToPlan={onOpenStaffToPlan} lastDays={lastDays} />
    </MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => api.updateTeacher.mockClear());

describe('Planner — Details: the teacher pop-up', () => {
  it('asks for subjects, then classes, then lunch — and never for working days or hours', () => {
    const { container } = show(true);
    const text = container.ownerDocument.body.textContent!;
    const at = (s: string) => text.indexOf(s);
    expect(at('Subjects they can teach')).toBeGreaterThanOrEqual(0);
    expect(at('Subjects they can teach')).toBeLessThan(at('Classes they can teach'));
    expect(at('Classes they can teach')).toBeLessThan(at('Lunch break'));
    expect(at('Lunch break')).toBeLessThan(at('Working days and hours are on their staff record'));
    expect(screen.queryByRole('group', { name: /days/i })).toBeNull();
    expect(screen.queryByRole('combobox', { name: /start|end|from|until/i })).toBeNull();
  });

  it('links to Edit teacher only for someone who may open the staff record, and only while nothing is unsaved', () => {
    show(true);
    expect(screen.getByRole('link', { name: 'Edit teacher' }).getAttribute('href')).toBe('/teachers/amy');
    fireEvent.change(screen.getByRole('combobox', { name: 'Lunch break' }), { target: { value: 'own' } }); // an unsaved change
    expect(screen.queryByRole('link', { name: 'Edit teacher' })).toBeNull(); // leaving now would lose it
  });

  it('without access to staff records it says nothing about the staff record — no note they can’t act on, no link to it', () => {
    show(false);
    expect(screen.queryByText(/staff record/)).toBeNull();
    // No link at all: nothing leads to the staff record (Staff to plan is a button in the Planner — every planner may open it).
    expect(screen.queryAllByRole('link')).toEqual([]);
    expect(screen.getByRole('button', { name: 'Choose who’s planned' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Lunch break' })).toBeTruthy(); // the rest of the pop-up is there
  });

  it('saves only the lunch change for that teacher — nothing about working hours', async () => {
    show(true);
    fireEvent.change(screen.getByRole('combobox', { name: 'Lunch break' }), { target: { value: 'own' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Lunch minutes' }), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updateTeacher).toHaveBeenCalledWith('amy', { lunchBreakMinutes: 45 }));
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
    fireEvent.change(screen.getByRole('combobox', { name: 'Lunch break' }), { target: { value: 'own' } }); // an unsaved change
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
