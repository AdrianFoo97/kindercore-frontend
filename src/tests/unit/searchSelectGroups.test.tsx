import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { SearchOption } from '../../components/common/SearchSelect.js';

// The shared search-and-pick box with grouped options (components/common/SearchSelect.tsx `group`; user, 2026-12-30:
// "when showing colleague for nominate, show the most recent, then only sort by name"): a heading over each run of options
// with the same group — "Recent", "Everyone" — shown only while nothing is typed; a search lists the matches flat. The
// options keep the caller's order, and a grouped list keeps the order it had when it opened. Drawn for real.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: SearchSelect } = await import('../../components/common/SearchSelect.js');

const GROUPED: SearchOption[] = [
  { value: 'sit', label: 'Siti', group: 'Recent' },
  { value: 'ame', label: 'Amelia', group: 'Recent' },
  { value: 'ben', label: 'Ben', group: 'Everyone' },
  { value: 'mei', label: 'Mei', group: 'Everyone' },
  { value: 'nor', label: 'Nora', why: 'No one can approve points for them yet', disabled: true, group: 'Everyone' },
];

function Picker({ options, seen = [] as string[] }: { options: SearchOption[]; seen?: string[] }) {
  const [value, setValue] = useState('');
  return (
    <>
      <label htmlFor="who">Colleague</label>
      <SearchSelect id="who" options={options} value={value} onChange={v => { seen.push(v); setValue(v); }} placeholder="Choose a colleague" />
    </>
  );
}
const box = () => screen.getByRole('combobox', { name: 'Colleague' });
const list = () => screen.getByRole('listbox');
const names = () => within(list()).getAllByRole('option').map(o => o.textContent!.replace(/No one can.*$/, ''));
const groups = () => within(list()).queryAllByRole('group').map(g => [g.getAttribute('aria-label'), within(g).getAllByRole('option').map(o => o.textContent!.replace(/No one can.*$/, ''))]);
const key = (k: string) => fireEvent.keyDown(box(), { key: k });

describe('Search-and-pick box — options in groups', () => {
  it('shows “Recent” then “Everyone” as headings over their options, in the order given, with nothing typed', () => {
    render(<Picker options={GROUPED} />);
    fireEvent.click(box());
    expect(groups()).toEqual([['Recent', ['Siti', 'Amelia']], ['Everyone', ['Ben', 'Mei', 'Nora']]]);
    expect(within(list()).getByText('Recent').getAttribute('aria-hidden')).toBe('true');
  });

  it('drops the headings while something is typed, listing only the matches', () => {
    render(<Picker options={GROUPED} />);
    fireEvent.click(box());
    fireEvent.change(box(), { target: { value: 'e' } });
    expect(groups()).toEqual([]);
    expect(within(list()).queryByText('Recent')).toBeNull();
    expect(names()).toEqual(['Amelia', 'Ben', 'Mei']);
    fireEvent.change(box(), { target: { value: '' } });
    expect(groups().map(g => g[0])).toEqual(['Recent', 'Everyone']);
  });

  it('moves through the rows across the headings with the arrow keys, skipping one that is off, and picks with Return', () => {
    const seen: string[] = [];
    render(<Picker options={GROUPED} seen={seen} />);
    fireEvent.click(box());
    key('ArrowDown'); key('ArrowDown'); key('ArrowDown');
    expect(document.getElementById(box().getAttribute('aria-activedescendant')!)!.textContent).toBe('Mei');
    key('ArrowDown');
    expect(document.getElementById(box().getAttribute('aria-activedescendant')!)!.textContent).toBe('Mei');
    key('Enter');
    expect(seen).toEqual(['mei']);
  });

  it('keeps the order a grouped list had when it opened, even if new options arrive while it is open — and takes them once reopened', () => {
    const { rerender } = render(<Picker options={GROUPED} />);
    fireEvent.click(box());
    const moved: SearchOption[] = [{ value: 'mei', label: 'Mei', group: 'Recent' }, ...GROUPED.filter(o => o.value !== 'mei').map(o => ({ ...o, group: 'Everyone' }))];
    rerender(<Picker options={moved} />);
    expect(names()).toEqual(['Siti', 'Amelia', 'Ben', 'Mei', 'Nora']);
    key('Escape');
    fireEvent.click(box());
    expect(groups()).toEqual([['Recent', ['Mei']], ['Everyone', ['Siti', 'Amelia', 'Ben', 'Nora']]]);
  });

  it('numbers the rows straight through, across the headings, so the arrow-key row and its id stay flat', () => {
    render(<Picker options={GROUPED} />);
    fireEvent.click(box());
    expect(within(list()).getAllByRole('option').map(o => o.id)).toEqual(['who-list-0', 'who-list-1', 'who-list-2', 'who-list-3', 'who-list-4']);
    key('ArrowDown'); key('ArrowDown');
    expect(box().getAttribute('aria-activedescendant')).toBe('who-list-2');
  });

  it('holds an open list still when its options change — rows keep their places, a new one joins at the end, the arrow-key row stays on the same person, and what is off stays live', () => {
    const plain: SearchOption[] = [{ value: 'ame', label: 'Amelia' }, { value: 'ben', label: 'Ben' }, { value: 'mei', label: 'Mei' }];
    const seen: string[] = [];
    const { rerender } = render(<Picker options={plain} seen={seen} />);
    fireEvent.click(box());
    key('ArrowDown');
    expect(document.getElementById(box().getAttribute('aria-activedescendant')!)!.textContent).toBe('Ben');
    // Their nominations arrive while it's open: Mei is now Recent, Zara is new, and Amelia can no longer be picked.
    rerender(<Picker seen={seen} options={[
      { value: 'mei', label: 'Mei', group: 'Recent' }, { value: 'zara', label: 'Zara', group: 'Everyone' },
      { value: 'ame', label: 'Amelia', group: 'Everyone', disabled: true, why: 'No one can approve points for them yet' },
      { value: 'ben', label: 'Ben', group: 'Everyone' },
    ]} />);
    expect(names()).toEqual(['Amelia', 'Ben', 'Mei', 'Zara']);
    expect(groups()).toEqual([]); // no headings appear mid-open
    expect(within(list()).getAllByRole('option')[0].getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(box().getAttribute('aria-activedescendant')!)!.textContent).toBe('Ben');
    key('Enter');
    expect(seen).toEqual(['ben']);
    // Opened again, it takes the new order and its headings.
    fireEvent.click(box());
    expect(groups()).toEqual([['Recent', ['Mei']], ['Everyone', ['Zara', 'Amelia', 'Ben']]]);
  });

  it('shows no headings at all when no option has a group', () => {
    render(<Picker options={GROUPED.map(({ group: _g, ...o }) => o)} />);
    fireEvent.click(box());
    expect(groups()).toEqual([]);
    expect(names()).toEqual(['Siti', 'Amelia', 'Ben', 'Mei', 'Nora']);
  });
});
