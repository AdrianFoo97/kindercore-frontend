import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ShortBlockButton from '../../pages/timetable/ShortBlockButton';
import EditDurationDialog from '../../pages/planner/EditDurationDialog';
import type { CheckCtx } from '../../pages/planner/dropCheck';
import type { Classroom, PlannerTask, ScheduleBlock, Teacher } from '../../types/index';

// Short blocks (operations-planner.md BR-PLAN-113, 116; UI-CONVENTIONS "15-minute steps"): on the staff day grid a block
// under 30 minutes is a button whose tap shows a small card with the full name, time and class — closed by Escape, a tap
// elsewhere or a scroll; and the block menu's Edit duration… says under the select why a length can't be used, with Save
// off — on with the length unchanged.

describe('Staff timetable — a short block opens a card with its full details', () => {
  const button = () => render(
    <ShortBlockButton spoken="Snack duty, 9:15 AM to 9:30 AM" name="Snack duty for the whole school" time="9:15 AM – 9:30 AM" where="Task" padding="2px 4px">
      <span>Snack duty</span>
    </ShortBlockButton>,
  );

  it('opens the card on a tap — full name, time and “Task” — and closes it on Escape, back on the block', () => {
    button();
    const b = screen.getByRole('button', { name: 'Snack duty, 9:15 AM to 9:30 AM' });
    expect(b.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(b);
    expect(b.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Snack duty for the whole school')).toBeTruthy();
    expect(screen.getByText('9:15 AM – 9:30 AM')).toBeTruthy();
    expect(screen.getByText('Task')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('Snack duty for the whole school')).toBeNull();
    expect(document.activeElement).toBe(b);
  });

  it('closes the card on a tap anywhere else, or a second tap on the block', () => {
    vi.useFakeTimers();
    try {
      button();
      const b = screen.getByRole('button', { name: /Snack duty/ });
      fireEvent.click(b);
      vi.advanceTimersByTime(1);
      fireEvent.pointerDown(document.body);
      expect(screen.queryByText('Snack duty for the whole school')).toBeNull();
      fireEvent.click(b);
      expect(screen.getByText('Snack duty for the whole school')).toBeTruthy();
      fireEvent.click(b);
      expect(screen.queryByText('Snack duty for the whole school')).toBeNull();
    } finally { vi.useRealTimers(); }
  });
});

describe('Planner — Edit duration… says why a length can’t be used (BR-PLAN-114; AC-PLAN-145)', () => {
  const A = 'branch-a';
  const amy = { id: 'amy', name: 'Amy', isActive: true, branchIds: [A], allowedSubjectIds: [], allowedClassroomIds: [], workStartMinute: 480, workEndMinute: 1020, workDays: null, lunchBreakMinutes: 0 } as unknown as Teacher;
  const n1 = { id: 'n1', name: 'N1', startMinute: 480, endMinute: 720, daysOfWeek: null, isActive: true, branchId: A } as Classroom;
  const duty = { id: 'duty', name: 'Duty', defaultDuration: 30, usesWorkTime: true, timeWindows: null, maxAtOnce: null, daysOfWeek: null } as unknown as PlannerTask;
  const block = (id: string, over: Partial<ScheduleBlock>): ScheduleBlock => ({
    id, weekDate: '2000-01-03', dayOfWeek: 0, startMinute: 480, durationMinutes: 30, teacherId: 'amy', subjectId: null, taskId: 'duty', classroomId: null,
    assignedTeacherIds: null, notes: null, branchId: A, teacher: null, subject: null, task: null, classroom: null, ...over,
  });
  // A 30-minute duty at 8 AM, then another of Amy's at 9 AM.
  const week = [block('d', {}), block('next', { startMinute: 540 })];
  const check: CheckCtx = { every: week, teachers: [amy], classes: [n1], subjects: [], tasks: [duty], branchId: A, dayStart: 420, dayEnd: 1080 };

  function Dialog({ onSave }: { onSave: () => void }) {
    const [minutes, setMinutes] = useState(30);
    return <EditDurationDialog blocks={[week[0]]} minutes={minutes} onMinutes={setMinutes} onSave={onSave} onCancel={() => {}} check={check} />;
  }

  it('keeps Save on with the length unchanged, turns it off with the reason under the select for a length that runs into the next block, and back on for one that fits', () => {
    const onSave = vi.fn();
    render(<Dialog onSave={onSave} />);
    const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    const select = screen.getByLabelText('Duration') as HTMLSelectElement;
    expect(save().disabled).toBe(false);
    expect([...select.options].map(o => o.textContent).slice(0, 5)).toEqual(['15 min', '30 min', '45 min', '1 h', '1 h 15 min']);
    fireEvent.change(select, { target: { value: '90' } });
    expect(save().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toBe('Amy is already booked then.');
    expect(select.getAttribute('aria-describedby')).toBe('block-length-problem');
    fireEvent.change(select, { target: { value: '45' } });
    expect(save().disabled).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
