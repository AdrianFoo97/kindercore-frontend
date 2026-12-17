import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DeleteDialog, { type DeletePlace } from '../../components/common/DeleteDialog.js';

// The shared delete dialog (UI-CONVENTIONS §4 DeleteDialog): a normal "Delete …?" confirmation, or — when the thing
// can't be deleted — the blocked state, which can list WHERE it's used (grouped, first 5 then "Show all N"), carry one
// action to go and fix it, or just give the reason (operations-planner.md BR-PLAN-34; task-categories.md "only
// category").

const desktopWidth = window.innerWidth;
afterEach(() => { window.innerWidth = desktopWidth; });

type Props = React.ComponentProps<typeof DeleteDialog>;
const dialog = (over: Partial<Props> = {}) => {
  const props: Props = { entityType: 'Task', entityName: 'Lunch duty', onConfirm: vi.fn(), onCancel: vi.fn(), ...over };
  render(<DeleteDialog {...props} />);
  return props;
};
const place = (group: string, label: string, count: number): DeletePlace => ({ group, label, count });
const rows = () => [...document.querySelectorAll('[role="dialog"] span')].filter(s => /\d+ times?$/.test(s.textContent ?? '')).map(s => `${s.previousElementSibling?.textContent} — ${s.textContent}`);

describe('Delete dialog — blocked, saying where it’s used', () => {
  it('lists each place with how many times, under its branch when there’s more than one — no Delete button, Close closes', () => {
    const p = dialog({
      title: 'Can’t delete “Lunch duty”', intro: 'It’s planned on these timetables:', blockedHint: 'Take its blocks off each of these first.',
      places: [place('Bukit Indah', 'Published “Term 1”', 3), place('Bukit Indah', 'Working copy', 2), place('Skudai', 'Draft “Term 2”', 1)],
    });
    expect(screen.getByRole('heading', { name: 'Can’t delete “Lunch duty”' })).toBeTruthy();
    expect(screen.getByText('It’s planned on these timetables:')).toBeTruthy();
    expect(rows()).toEqual(['Published “Term 1” — 3 times', 'Working copy — 2 times', 'Draft “Term 2” — 1 time']);
    expect(screen.getByText('Bukit Indah')).toBeTruthy();
    expect(screen.getByText('Skudai')).toBeTruthy();
    expect(screen.getByText('Take its blocks off each of these first.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByText(/currently used by/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(p.onCancel).toHaveBeenCalledTimes(1);
    expect(p.onConfirm).not.toHaveBeenCalled();
  });

  it('doesn’t repeat the branch name above each row when every place is in one branch', () => {
    dialog({ places: [place('Bukit Indah', 'Working copy', 2), place('Bukit Indah', 'Draft “Term 2”', 1)] });
    expect(screen.queryByText('Bukit Indah')).toBeNull();
    expect(rows()).toEqual(['Working copy — 2 times', 'Draft “Term 2” — 1 time']);
  });

  it('shows the first 5 places, then “Show all 7” shows every one — with each branch named above its first row', () => {
    const seven = [
      ...['Published “Term 1”', 'Working copy', 'Draft “A”', 'Draft “B”'].map(l => place('Bukit Indah', l, 1)),
      ...['Working copy', 'Draft “C”', 'Draft “D”'].map(l => place('Skudai', l, 2)),
    ];
    dialog({ places: seven });
    expect(rows()).toHaveLength(5);
    expect(screen.getAllByText('Skudai')).toHaveLength(1); // its heading, above its first shown row
    fireEvent.click(screen.getByRole('button', { name: 'Show all 7' }));
    expect(rows()).toHaveLength(7);
    expect(rows().slice(-2)).toEqual(['Draft “C” — 2 times', 'Draft “D” — 2 times']);
    expect(screen.getAllByText('Skudai')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  it('with exactly 5 places there’s no “Show all”', () => {
    dialog({ places: [1, 2, 3, 4, 5].map(i => place('Bukit Indah', `Draft “${i}”`, 1)) });
    expect(rows()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  it('offers one way to go and fix it (“Show in this week”) as the main button beside Close — pressing it does that and closes', () => {
    const go = vi.fn();
    const p = dialog({ places: [place('Bukit Indah', 'Working copy', 2)], blockedAction: { label: 'Show in this week', onClick: go } });
    const footer = screen.getByRole('button', { name: 'Show in this week' }).parentElement!;
    expect([...footer.querySelectorAll('button')].map(b => b.textContent)).toEqual(['Close', 'Show in this week']);
    fireEvent.click(screen.getByRole('button', { name: 'Show in this week' }));
    expect(go).toHaveBeenCalledTimes(1);
    expect(p.onCancel).toHaveBeenCalledTimes(1);
    expect(p.onConfirm).not.toHaveBeenCalled();
  });

  it('can be blocked with just a reason and no list (“the only category”) — no “used by” line, only Close', () => {
    dialog({ entityType: 'Category', entityName: 'Only one', title: 'Can’t delete “Only one”', blocked: true, blockedHint: 'It’s the only category, and every task needs one. Add another category first.' });
    expect(screen.getByText('It’s the only category, and every task needs one. Add another category first.')).toBeTruthy();
    expect(screen.queryByText(/currently used by/)).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it('still lists counted dependencies the old way (“currently used by: 2 packages”)', () => {
    dialog({ entityType: 'Programme', entityName: 'Half Day', dependencies: [{ label: 'package', count: 2 }, { label: 'student', count: 0 }] });
    expect(screen.getByText('This programme is currently used by:')).toBeTruthy();
    expect(screen.getByRole('list').textContent).toBe('2packages');
    expect(screen.getByText('Please remove these dependencies before you can delete this programme.')).toBeTruthy();
  });
});

describe('Delete dialog — a normal confirmation', () => {
  it('says what happens and deletes only on Delete; Cancel leaves it', () => {
    const p = dialog({ title: 'Delete “Lunch duty”?', consequence: 'It’s deleted for good. Past timetables keep its name.' });
    expect(screen.getByRole('heading', { name: 'Delete “Lunch duty”?' })).toBeTruthy();
    expect(screen.getByText('It’s deleted for good. Past timetables keep its name.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(p.onCancel).toHaveBeenCalledTimes(1);
    expect(p.onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(p.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('on a phone its buttons are at least 44 px tall to tap — blocked or not; on a computer they keep their usual size', () => {
    window.innerWidth = 375;
    const { unmount } = render(<DeleteDialog entityType="Task" entityName="Lunch duty" onConfirm={() => {}} onCancel={() => {}} />);
    expect((screen.getByRole('button', { name: 'Delete' }) as HTMLElement).style.minHeight).toBe('44px');
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLElement).style.minHeight).toBe('44px');
    unmount();
    const r = render(<DeleteDialog entityType="Task" entityName="Lunch duty" places={[1, 2, 3, 4, 5, 6].map(i => place('A', `P${i}`, 1))} blockedAction={{ label: 'Show in this week', onClick: () => {} }} onConfirm={() => {}} onCancel={() => {}} />);
    for (const name of ['Close', 'Show in this week', 'Show all 6']) expect((screen.getByRole('button', { name }) as HTMLElement).style.minHeight, name).toBe('44px');
    r.unmount();
    window.innerWidth = 1280;
    render(<DeleteDialog entityType="Task" entityName="Lunch duty" onConfirm={() => {}} onCancel={() => {}} />);
    expect((screen.getByRole('button', { name: 'Delete' }) as HTMLElement).style.minHeight).toBe('');
  });
});

describe('Delete dialog — waiting on something the caller asks for (FB-102 F1: Remove… needs a reason)', () => {
  it('keeps Delete off while the caller says so — clicking it does nothing — and turns it on once they don’t', () => {
    const props: Props = {
      entityType: 'Grant', entityName: 'Helped at sports day', title: 'Remove this grant?', confirmDisabled: true,
      extra: <><label htmlFor="why">Reason</label><textarea id="why" /></>, onConfirm: vi.fn(), onCancel: vi.fn(),
    };
    const { rerender } = render(<DeleteDialog {...props} />);
    expect(screen.getByLabelText('Reason')).toBeInTheDocument();
    const del = () => screen.getByRole('button', { name: 'Delete' });
    expect(del()).toBeDisabled();
    fireEvent.click(del());
    expect(props.onConfirm).not.toHaveBeenCalled();
    rerender(<DeleteDialog {...props} confirmDisabled={false} />);
    expect(del()).toBeEnabled();
    fireEvent.click(del());
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('stays off with the caller’s say-so even when the typed name is right', () => {
    render(<DeleteDialog entityType="Grant" entityName="Late" requireTypedConfirmation confirmDisabled onConfirm={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/to confirm/), { target: { value: 'Late' } });
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });
});
