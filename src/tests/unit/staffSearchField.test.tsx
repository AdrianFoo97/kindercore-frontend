import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import StaffSearchField from '../../components/common/StaffSearchField.js';

// The staff app's one search field (UI-CONVENTIONS §5 "Fields and pickers"; staff-desktop AUDIT S1, 2026-12-31): a
// screen reader hears it as a search box named by its placeholder; while it has text a × "Clear search" clears it, and
// Escape clears the text first — so a pop-up around it only closes on the next Escape, once the box is empty.
// Rendered for real; around it only a plain wrapper that keeps the typed text and watches Escape reaching it.

function Field({ onOuterEscape, onClear }: { onOuterEscape: () => void; onClear?: () => void }) {
  const [value, setValue] = useState('');
  return (
    <div onKeyDown={e => { if (e.key === 'Escape') onOuterEscape(); }}>
      <StaffSearchField value={value} onChange={setValue} placeholder="Search guides" onClear={onClear} />
    </div>
  );
}
const box = () => screen.getByRole('searchbox', { name: 'Search guides' }) as HTMLInputElement;

describe('Staff search field', () => {
  it('is a search box named by what it searches, with no × until something is typed', () => {
    render(<Field onOuterEscape={() => {}} />);
    expect(box().placeholder).toBe('Search guides');
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    fireEvent.change(box(), { target: { value: 'fire' } });
    expect(screen.getByRole('button', { name: 'Clear search' })).toBeTruthy();
  });

  it('clears the text with the × “Clear search”, and the × goes away again', () => {
    render(<Field onOuterEscape={() => {}} />);
    fireEvent.change(box(), { target: { value: 'fire' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(box().value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('clears the text on Escape first, without the Escape reaching the pop-up around it — the next Escape, on an empty box, does', () => {
    const outer = vi.fn();
    render(<Field onOuterEscape={outer} />);
    fireEvent.change(box(), { target: { value: 'fire' } });
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(box().value).toBe('');
    expect(outer).not.toHaveBeenCalled();
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(outer).toHaveBeenCalledTimes(1);
  });

  it('runs its own clear on Escape when it has one (a search the × closes), even with nothing typed', () => {
    const outer = vi.fn();
    const onClear = vi.fn();
    render(<Field onOuterEscape={outer} onClear={onClear} />);
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });
});
