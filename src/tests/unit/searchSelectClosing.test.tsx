import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import SearchSelect, { type SearchOption } from '../../components/common/SearchSelect.js';
import MultiSearchSelect from '../../components/common/MultiSearchSelect.js';

// Closing the shared dropdowns (components/common/SearchSelect.tsx, MultiSearchSelect.tsx): a press anywhere outside
// closes the list — on pointerdown, as iOS sends no mouse events for a tap on a plain area — and a second tap on the
// one-choice box closes it, but only while nothing is typed (the user, 2026-12-23: "i cannot close the dropdown"). A tap
// is pointerdown, then focus, then click, as a browser sends them.

const STAFF: SearchOption[] = [{ value: 'ame', label: 'Amelia' }, { value: 'jam', label: 'James' }, { value: 'sit', label: 'Siti' }];

function One() {
  const [value, setValue] = useState('');
  return (
    <>
      <p>Outside</p>
      <SearchSelect ariaLabel="Colleague" options={STAFF} value={value} onChange={setValue} placeholder="Choose a colleague" />
    </>
  );
}
function Several() {
  const [values, setValues] = useState<string[]>([]);
  return (
    <>
      <p>Outside</p>
      <label htmlFor="staff">Staff</label>
      <MultiSearchSelect id="staff" options={STAFF} values={values} onChange={setValues} placeholder="Choose staff" />
    </>
  );
}
const tap = (el: HTMLElement) => { fireEvent.pointerDown(el); fireEvent.focus(el); fireEvent.click(el); };
const isOpen = (box: HTMLElement) => box.getAttribute('aria-expanded') === 'true';

describe('Dropdowns — closing the list', () => {
  it('opens a one-choice box on a tap and closes it on a second tap', () => {
    render(<One />);
    const box = screen.getByRole('combobox', { name: 'Colleague' });
    tap(box);
    expect(isOpen(box)).toBe(true);
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Amelia', 'James', 'Siti']);
    tap(box);
    expect(isOpen(box)).toBe(false);
    expect(screen.queryByRole('listbox')).toBeNull();
    tap(box);
    expect(isOpen(box)).toBe(true);
  });

  it('keeps the list and the search open on a second tap once something is typed — the tap only moves the caret', () => {
    render(<One />);
    const box = screen.getByRole('combobox', { name: 'Colleague' }) as HTMLInputElement;
    tap(box);
    fireEvent.change(box, { target: { value: 'Si' } });
    tap(box);
    expect(isOpen(box)).toBe(true);
    expect(box.value).toBe('Si');
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Siti']);
  });

  it('closes a one-choice box’s list on a press outside it, and forgets the search', () => {
    render(<One />);
    const box = screen.getByRole('combobox', { name: 'Colleague' }) as HTMLInputElement;
    tap(box);
    fireEvent.change(box, { target: { value: 'Ja' } });
    // A press inside the list leaves it open.
    fireEvent.pointerDown(screen.getByRole('option', { name: 'James' }));
    expect(isOpen(box)).toBe(true);
    fireEvent.pointerDown(screen.getByText('Outside'));
    expect(isOpen(box)).toBe(false);
    tap(box);
    expect(box.value).toBe('');
  });

  it('closes a pick-several box’s list on a press outside it — a press on a row keeps it open', () => {
    render(<Several />);
    const box = screen.getByRole('combobox', { name: 'Staff' });
    fireEvent.focus(box);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole('option', { name: 'Siti' }));
    fireEvent.mouseDown(screen.getByRole('option', { name: 'Siti' }));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText('Outside'));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect((box as HTMLInputElement).value).toBe('Siti');
  });
});
