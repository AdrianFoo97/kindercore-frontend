import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Placeholder, PlaceholderInput } from '../../api/planner.js';

// A placeholder's lunch (pages/planner/PlaceholderModal.tsx; FB-126; ADR 0053; operations-planner.md BR-PLAN-99, 103): a
// placeholder isn't HR's, so the planner sets both its lunch length and how it's split. The split follows the length typed;
// it's sent when picked, for a new placeholder, or when the length changes — a save that keeps the length never rewrites a
// saved split that has fallen back. The pop-up runs for real; the save is a spy.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: PlaceholderModal } = await import('../../pages/planner/PlaceholderModal.js');

const SAVED: Placeholder = {
  id: 'ph-1', name: 'Teacher A', color: '#94a3b8', branchIds: ['a'], allowedSubjectIds: [], allowedClassroomIds: [],
  workStartMinute: 480, workEndMinute: 1020, workDays: [0, 1, 2, 3, 4], lunchBreakMinutes: 60, lunchParts: 2,
};
function open(placeholder: Placeholder | null, lunchDefault = 60) {
  const onSave = vi.fn<(d: PlaceholderInput) => void>();
  render(<PlaceholderModal placeholder={placeholder} branchId="a" subjects={[]} classrooms={[]} realTeachers={[]} takenColors={[]}
    onClose={() => {}} onSave={onSave} lunchDefault={lunchDefault} />);
  return onSave;
}
const minutes = () => screen.getByRole('textbox', { name: 'Lunch break in minutes' }) as HTMLInputElement;
const choices = () => screen.queryAllByRole('radio').map(r => [r.textContent, r.getAttribute('aria-checked')]);
const saveButton = () => screen.getByRole('button', { name: /^(Save|Add)$/ }) as HTMLButtonElement;
const sent = (onSave: ReturnType<typeof open>) => onSave.mock.calls[0][0];

describe('Planner — a placeholder’s lunch length and split (FB-126)', () => {
  it('offers the splits that fit the length typed, and sends the length with the split when the length changes', () => {
    const onSave = open(SAVED);
    expect(choices()).toEqual([['One break', 'false'], ['2 × 30 min', 'true'], ['3 × 20 min', 'false']]);
    fireEvent.change(minutes(), { target: { value: '45' } });
    // 2 parts don't fit 45: one break, until a pick.
    expect(choices()).toEqual([['One break', 'true'], ['3 × 15 min', 'false']]);
    fireEvent.click(saveButton());
    expect(sent(onSave)).toMatchObject({ lunchBreakMinutes: 45, lunchParts: 1 });
  });

  it('sends the split picked', () => {
    const onSave = open(SAVED);
    fireEvent.click(screen.getByRole('radio', { name: '3 × 20 min' }));
    fireEvent.click(saveButton());
    expect(sent(onSave)).toMatchObject({ lunchBreakMinutes: 60, lunchParts: 3 });
  });

  it('a save that changes only the name sends no split — a saved split is never rewritten', () => {
    const onSave = open({ ...SAVED, lunchBreakMinutes: 45, lunchParts: 2 });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Teacher B' } });
    fireEvent.click(saveButton());
    expect(sent(onSave)).toMatchObject({ name: 'Teacher B', lunchBreakMinutes: 45 });
    expect('lunchParts' in sent(onSave)).toBe(false);
  });

  it('a new placeholder on the school’s default sends the split shown with no length of its own', () => {
    const onSave = open(null, 60);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Teacher C' } });
    fireEvent.click(screen.getByRole('radio', { name: '2 × 30 min' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(sent(onSave)).toMatchObject({ name: 'Teacher C', lunchBreakMinutes: null, lunchParts: 2 });
  });

  it('keeps a wrong length as typed, says why under it, turns the split off and keeps Save off', () => {
    open(SAVED);
    fireEvent.change(minutes(), { target: { value: '9x' } });
    expect(minutes().value).toBe('9x');
    expect(screen.getByRole('alert').textContent).toBe('Use a whole number of minutes.');
    expect(screen.getByRole('radio', { name: 'One break' }).getAttribute('aria-disabled')).toBe('true');
    expect(saveButton().disabled).toBe(true);
  });

  it('says why there’s only one break for a length that can’t be split — 20 min', () => {
    open(SAVED);
    fireEvent.change(minutes(), { target: { value: '20' } });
    expect(screen.queryAllByRole('radio')).toEqual([]);
    expect(screen.getByText('Planned as one break — 20 min can’t be split into parts of 15 min or more.')).toBeTruthy();
  });
});
