import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import WeekTimeline from '../../pages/planner/WeekTimeline.js';
import type { Lane, ViewMode } from '../../pages/planner/timeline.js';
import type { PlannerSubject, PlannerTask, ScheduleBlock, Teacher } from '../../types/index.js';

// Planner → the week: how each block is filled (task-categories.md BR-TCAT-18, AC-TCAT-17; item-colours.md
// AC-COLOUR-13). In the Class and Teacher views a task block is striped with its icon and a lesson of the same colour is
// plain; in the Task view the row already is the task, so its blocks are plain.

// jsdom has no ResizeObserver and no canvas (the week measures itself and its name column).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;

const GREEN = '#22c55e';
const amy = { id: 'amy', name: 'Amy', color: '#7c3aed', isActive: true, branchIds: ['a'], allowedSubjectIds: [], allowedClassroomIds: [], workStartMinute: 420, workEndMinute: 1080, workDays: null, lunchBreakMinutes: 0 } as unknown as Teacher;
const malay = { id: 'malay', name: 'Malay', color: GREEN, defaultDuration: 60 } as unknown as PlannerSubject;
const lunch = { id: 'lunch', name: 'Lunch', color: GREEN, icon: 'utensils', categoryId: 'break', defaultDuration: 30 } as unknown as PlannerTask;
const base = { weekDate: '2000-01-03', dayOfWeek: 0, durationMinutes: 60, assignedTeacherIds: null, notes: null, branchId: 'a', teacherId: 'amy', teacher: { id: 'amy', name: 'Amy', color: amy.color } } as const;
const lesson = { ...base, id: 'b-malay', startMinute: 540, subjectId: 'malay', taskId: null, classroomId: 'n1', subject: { id: 'malay', name: 'Malay', color: GREEN }, task: null, classroom: { id: 'n1', name: 'N1' } } as unknown as ScheduleBlock;
const lunchBlock = { ...base, id: 'b-lunch', startMinute: 720, durationMinutes: 30, subjectId: null, taskId: 'lunch', classroomId: 'n1', subject: null, task: { id: 'lunch', name: 'Lunch', color: GREEN, icon: 'utensils' }, classroom: { id: 'n1', name: 'N1' } } as unknown as ScheduleBlock;

const week = (view: ViewMode, lanes: Lane[]) => render(
  <WeekTimeline view={view} lanes={lanes} blocks={[lesson, lunchBlock]} everyBlock={[lesson, lunchBlock]} branchId="a" teachers={[amy]} subjects={[malay]} tasks={[lunch]} classrooms={[]}
    dragging={null} selectedIds={[]} onDrop={() => {}} onRefused={() => {}} onBlockDragStart={() => {}} onDragEnd={() => {}}
    onSelectBlock={() => {}} onSelectMany={() => {}} onBlockMenu={() => {}} />,
);
const blockEl = (c: HTMLElement, id: string) => c.querySelector(`[data-block-id="${id}"]`) as HTMLElement;

describe('Planner — the week: a task never looks like a lesson', () => {
  it('in the Class and Teacher views a green task is striped with its icon, and a green lesson is plain (AC-TCAT-17)', () => {
    for (const [view, lanes] of [['classroom', [{ id: 'n1', label: 'N1', kind: 'class' }]], ['teacher', [{ id: 'amy', label: 'Amy', kind: 'teacher' }]]] as [ViewMode, Lane[]][]) {
      const { container, unmount } = week(view, lanes);
      const task = blockEl(container, 'b-lunch'), plain = blockEl(container, 'b-malay');
      expect(task.style.background, view).toContain('repeating-linear-gradient');
      expect(task.querySelector('svg[aria-label="Task"]'), view).not.toBeNull();
      expect(plain.style.background, view).not.toContain('repeating-linear-gradient');
      expect(plain.style.background, view).not.toBe('');
      expect(plain.querySelector('svg[aria-label="Task"]'), view).toBeNull();
      unmount();
    }
  });

  it('in the Task view the row is the task, so its blocks are plain, with no task icon', () => {
    const { container } = week('task', [{ id: 'lunch', label: 'Lunch', kind: 'task', color: GREEN, icon: 'utensils' }]);
    const task = blockEl(container, 'b-lunch');
    expect(task).not.toBeNull();
    expect(task.style.background).not.toContain('repeating-linear-gradient');
    expect(task.querySelector('svg[aria-label="Task"]')).toBeNull();
  });
});

describe('Planner — the week: moving a task block while the task list is loading', () => {
  /** Drop the lunch block at about the middle of its row (jsdom has no layout, so the row is given a size). */
  const dropLunch = (tasks: PlannerTask[], tasksLoaded: boolean | undefined) => {
    const onDrop = vi.fn(), onRefused = vi.fn();
    const { container } = render(
      <WeekTimeline view="classroom" lanes={[{ id: 'n1', label: 'N1', kind: 'class' }]} blocks={[lesson, lunchBlock]} everyBlock={[lesson, lunchBlock]} branchId="a"
        teachers={[amy]} subjects={[malay]} tasks={tasks} tasksLoaded={tasksLoaded} classrooms={[]}
        dragging={null} selectedIds={[]} onDrop={onDrop} onRefused={onRefused} onBlockDragStart={() => {}} onDragEnd={() => {}}
        onSelectBlock={() => {}} onSelectMany={() => {}} onBlockMenu={() => {}} />,
    );
    const row = blockEl(container, 'b-lunch').parentElement!;
    row.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 40, right: 1000, bottom: 40, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    fireEvent.drop(row, { clientX: 600, dataTransfer: { getData: () => JSON.stringify({ type: 'block', id: 'b-lunch', grabOffset: 0 }) } });
    return { onDrop, onRefused };
  };

  it('doesn’t call a task block deleted while the task list hasn’t arrived (or failed) — the move goes ahead', () => {
    const { onDrop, onRefused } = dropLunch([], false);
    expect(onRefused).not.toHaveBeenCalled();
    expect(onDrop).toHaveBeenCalledTimes(1);
  });

  it('once the list is in, a block whose task isn’t on it is refused — “That task no longer exists.”', () => {
    const { onDrop, onRefused } = dropLunch([], true);
    expect(onRefused).toHaveBeenCalledWith('That task no longer exists.');
    expect(onDrop).not.toHaveBeenCalled();
    // …and a task that is on it moves as usual.
    const live = dropLunch([lunch], true);
    expect(live.onRefused).not.toHaveBeenCalled();
    expect(live.onDrop).toHaveBeenCalledTimes(1);
  });
});
