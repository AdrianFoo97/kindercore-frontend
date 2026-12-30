import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { CategoryPosition, SopCategory } from '../../api/sop-categories';

// Settings → How-to guides → Categories → New category / Edit category (SopCategoryModal; how-to-guides.md §6, ADR 0076;
// BR-GUIDE-2): a name, a colour, and who can see it — all positions, or some (none picked = hidden from staff). Edit
// says how many guides use it and offers Delete. Save stays on whenever the name is fine; unchanged just closes.

// A first render of the pop-up can pass vitest's 5 s default when the machine is busy (TESTING.md).
vi.setConfig({ testTimeout: 30_000 });
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: SopCategoryModal } = await import('../../pages/settings/SopCategoryModal.js');

const POSITIONS: CategoryPosition[] = [
  { positionId: 'p-jr', name: 'Junior EI', departmentId: 'ACA', departmentName: 'Academic' },
  { positionId: 'p-off', name: 'Office', departmentId: 'ADM', departmentName: 'Admin' },
];
const cat = (over: Partial<SopCategory> = {}): SopCategory => ({
  id: 'c-safety', name: 'Safety', color: '#dc2626', displayOrder: 0, allPositions: false, positionIds: ['p-jr'],
  deletedAt: null, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', ...over,
});
const OTHERS = [cat(), cat({ id: 'c-office', name: 'Office work', color: '#0369a1', positionIds: ['p-off'] })];

function show(over: Partial<Parameters<typeof SopCategoryModal>[0]> = {}) {
  const calls = { onSave: vi.fn(), onDelete: vi.fn(), onClose: vi.fn(), onRetryPositions: vi.fn() };
  render(<SopCategoryModal category={null} categories={OTHERS} positions={POSITIONS} positionsFailed={false} guideCount={0} busy={false}
    {...calls} {...over} />);
  return calls;
}
const nameField = () => screen.getByLabelText('Name') as HTMLInputElement;
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

afterEach(cleanup);

describe('A new guide category', () => {
  it('opens on Some positions with none picked, saying it is hidden from staff until a position is chosen (BR-GUIDE-2)', () => {
    show();
    expect(screen.getByRole('radio', { name: 'Some positions' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Hidden from staff until you choose a position.')).toBeTruthy();
    expect(screen.queryByText('Used by')).toBeNull(); // only when editing
  });

  it('keeps Add category off until it has a name, and saves the name trimmed with no positions (hidden) if none are picked', () => {
    const { onSave } = show();
    expect(button('Add category').disabled).toBe(true);
    fireEvent.change(nameField(), { target: { value: '  Hygiene ' } });
    expect(button('Add category').disabled).toBe(false);
    fireEvent.click(button('Add category'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Hygiene', allPositions: false, positionIds: [] }));
  });

  it('says in red that a category with that name already exists, and keeps Add category off', () => {
    const { onSave } = show();
    fireEvent.change(nameField(), { target: { value: 'safety' } });
    expect(screen.getByRole('alert').textContent).toBe('There’s already a category called “Safety”.');
    expect(nameField().getAttribute('aria-invalid')).toBe('true');
    expect(button('Add category').disabled).toBe(true);
    fireEvent.click(button('Add category'));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('says “Couldn’t load the positions.” with Retry, and “No positions yet.” when the school has none — the picker then off', () => {
    const { onRetryPositions } = show({ positions: undefined, positionsFailed: true });
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load the positions.');
    fireEvent.click(button('Retry'));
    expect(onRetryPositions).toHaveBeenCalled();
    cleanup();
    show({ positions: [] });
    expect(screen.getByText('No positions yet.')).toBeTruthy();
    expect((screen.getByRole('combobox') as HTMLInputElement).disabled).toBe(true);
  });
});

describe('Editing a guide category', () => {
  it('says how many guides use it, and just closes when Save is pressed with nothing changed', () => {
    const { onSave, onClose } = show({ category: cat(), guideCount: 4 });
    expect(screen.getByText('4 guides')).toBeTruthy();
    expect(nameField().value).toBe('Safety');
    fireEvent.click(button('Save'));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves All positions keeping the picked positions, so switching back gives them again', () => {
    const { onSave } = show({ category: cat() });
    fireEvent.click(screen.getByRole('radio', { name: 'All positions' }));
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.click(button('Save'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Safety', allPositions: true, positionIds: ['p-jr'] }));
  });

  it('offers Delete category, leaving the confirming to the page', () => {
    const { onDelete, onSave } = show({ category: cat(), guideCount: 1 });
    expect(screen.getByText('1 guide')).toBeTruthy();
    fireEvent.click(button('Delete category'));
    expect(onDelete).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});
