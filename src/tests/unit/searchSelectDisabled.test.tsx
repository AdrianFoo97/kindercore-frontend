import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { SearchOption } from '../../components/common/SearchSelect.js';

// The shared search-and-pick box (components/common/SearchSelect.tsx), drawn for real, with options that can't be picked
// and why (ADR 0045 piece 5: the Request points form's colleagues; UI-CONVENTIONS §4): the reason is in the list only — not
// in the closed box and not searched — and an option that is off is skipped by the arrow keys and taken by neither Return
// nor a tap. Also the line tied to the box and its "wrong" state.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: SearchSelect } = await import('../../components/common/SearchSelect.js');

const STAFF: SearchOption[] = [
  { value: 'ame', label: 'Amelia', hint: 'Bangsar' },
  { value: 'sit', label: 'Siti', why: 'You can grant them points yourself' },
  { value: 'nor', label: 'Nora', why: 'No one can approve points for them yet', disabled: true },
  { value: 'ben', label: 'Ben', why: 'No one can approve points for them yet', disabled: true },
];

function Picker({ options = STAFF, seen = [] as string[], describedBy, invalid }: { options?: SearchOption[]; seen?: string[]; describedBy?: string; invalid?: boolean }) {
  const [value, setValue] = useState('');
  return (
    <>
      <label htmlFor="who">Colleague</label>
      <SearchSelect id="who" options={options} value={value} onChange={v => { seen.push(v); setValue(v); }} placeholder="Choose a colleague"
        describedBy={describedBy} invalid={invalid} />
      <span id="who-line">Nora has left.</span>
    </>
  );
}
const box = () => screen.getByRole('combobox', { name: 'Colleague' });
const rows = () => within(screen.getByRole('listbox')).getAllByRole('option');
const row = (name: string) => rows().find(o => o.textContent!.startsWith(name))!;
const key = (k: string) => fireEvent.keyDown(box(), { key: k });
/** The row the arrow keys are on, by its name. */
const activeName = () => {
  const id = box().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)!.textContent : null;
};

describe('Search-and-pick box — options that can’t be picked', () => {
  it('shows why one can’t, or needn’t, be picked after its hint in the list, marks it off, and never in the closed box', () => {
    render(<Picker />);
    fireEvent.click(box());
    expect(rows().map(o => [o.textContent, o.getAttribute('aria-disabled')])).toEqual([
      ['AmeliaBangsar', null], ['SitiYou can grant them points yourself', null],
      ['NoraNo one can approve points for them yet', 'true'], ['BenNo one can approve points for them yet', 'true'],
    ]);
    fireEvent.mouseDown(row('Siti'));
    expect(box()).toHaveValue('Siti');
  });

  it('doesn’t search the reason: typing words from it finds nobody', () => {
    render(<Picker />);
    fireEvent.click(box());
    fireEvent.change(box(), { target: { value: 'approve' } });
    expect(within(screen.getByRole('listbox')).queryAllByRole('option')).toEqual([]);
    fireEvent.change(box(), { target: { value: 'bangsar' } });
    expect(rows().map(o => o.textContent)).toEqual(['AmeliaBangsar']);
  });

  it('skips the ones that are off with the arrow keys, both ways, and stays on the last one that can be picked', () => {
    const options: SearchOption[] = [
      { value: 'a', label: 'Aisyah' }, { value: 'x', label: 'Xavier', disabled: true }, { value: 'b', label: 'Ben' },
      { value: 'y', label: 'Yusuf', disabled: true },
    ];
    render(<Picker options={options} />);
    fireEvent.click(box());
    expect(activeName()).toBe('Aisyah');
    key('ArrowDown');
    expect(activeName()).toBe('Ben');
    key('ArrowDown');
    expect(activeName()).toBe('Ben');
    key('ArrowUp');
    expect(activeName()).toBe('Aisyah');
    key('ArrowUp');
    expect(activeName()).toBe('Aisyah');
  });

  it('starts on the first one that can be picked when a search leaves an off one first', () => {
    const options: SearchOption[] = [{ value: 'n', label: 'Nora Tan', disabled: true }, { value: 'm', label: 'Mei Tan' }];
    const seen: string[] = [];
    render(<Picker options={options} seen={seen} />);
    fireEvent.click(box());
    fireEvent.change(box(), { target: { value: 'tan' } });
    expect(activeName()).toBe('Mei Tan');
    key('Enter');
    expect(seen).toEqual(['m']);
  });

  it('takes nothing on Return or a tap on one that is off, and the list stays open', () => {
    const seen: string[] = [];
    render(<Picker options={[{ value: 'n', label: 'Nora', disabled: true }]} seen={seen} />);
    fireEvent.click(box());
    expect(box()).not.toHaveAttribute('aria-activedescendant');
    key('Enter');
    fireEvent.mouseDown(row('Nora'));
    expect(seen).toEqual([]);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(box()).toHaveValue('');
  });

  it('ties the line under it to the box, and marks the box wrong only when told', () => {
    const plain = render(<Picker />);
    expect(box()).not.toHaveAttribute('aria-describedby');
    expect(box()).not.toHaveAttribute('aria-invalid');
    plain.unmount();
    render(<Picker describedBy="who-line" invalid />);
    expect(box()).toHaveAccessibleDescription('Nora has left.');
    expect(box()).toHaveAttribute('aria-invalid', 'true');
    expect(box().style.border).toBe('1px solid rgb(185, 28, 28)');
  });
});
