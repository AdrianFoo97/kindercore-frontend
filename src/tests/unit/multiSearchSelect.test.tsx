import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { SearchOption } from '../../components/common/SearchSelect.js';

// The shared pick-several dropdown (components/common/MultiSearchSelect.tsx), drawn for real — a form field only (New
// appraisal → Staff, a staff notice's audience; UI-CONVENTIONS §4: "A form field only (Clear is 44 px on a phone). A row's
// hint drops whole under the name"). A filter bar uses FilterMultiPill instead (filterMultiPill.test.tsx). jsdom lays
// nothing out, so the field's size on screen is faked where the list's width is checked; the phone size is faked too.

const screenSize = vi.hoisted(() => ({ isMobile: false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: screenSize.isMobile, isTablet: false, width: screenSize.isMobile ? 390 : 1280 }) }));
const { default: MultiSearchSelect, pickedLabel } = await import('../../components/common/MultiSearchSelect.js');

const STAFF: SearchOption[] = [
  { value: 'ame', label: 'Amelia', hint: 'Junior EI' },
  { value: 'jam', label: 'James', hint: 'Assistant · not placed' },
  { value: 'sit', label: 'Siti', hint: 'Senior EI' },
  { value: 'lee', label: 'Lee' },
];

/** The dropdown as a form uses it: it keeps the picks; `seen` records every change sent. */
function Picker({ start = [], seen }: { start?: string[]; seen?: string[][] }) {
  const [values, setValues] = useState(start);
  return (
    <>
      <label htmlFor="staff">Staff</label>
      <MultiSearchSelect id="staff" placeholder="Choose staff" noMatches="No staff match." options={STAFF} values={values} onChange={v => { seen?.push(v); setValues(v); }} />
    </>
  );
}
const box = () => screen.getByRole('combobox', { name: 'Staff' });
const rows = () => within(screen.getByRole('listbox')).getAllByRole('option');
const row = (name: string) => rows().find(o => o.textContent?.startsWith(name) && !/all shown/.test(o.textContent))!;
const placeField = (left: number, width: number) =>
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left, width, top: 100, bottom: 140, right: left + width, height: 40, x: left, y: 100, toJSON: () => ({}) } as DOMRect);

beforeEach(() => { screenSize.isMobile = false; });
afterEach(() => { vi.restoreAllMocks(); });

describe('Pick-several dropdown — the form field', () => {
  it('shows who is picked as the field’s own text — “Amelia”, “Amelia and James”, “Amelia and 3 others” — and the placeholder with none', () => {
    expect([pickedLabel([]), pickedLabel(['Amelia']), pickedLabel(['Amelia', 'James']), pickedLabel(['Amelia', 'James', 'Siti', 'Lee'])])
      .toEqual(['', 'Amelia', 'Amelia and James', 'Amelia and 3 others']);
    const none = render(<Picker />);
    expect(box()).toHaveValue('');
    expect(box()).toHaveAttribute('placeholder', 'Choose staff');
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    none.unmount();
    render(<Picker start={['jam', 'ame']} />);
    expect(box()).toHaveValue('Amelia and James'); // in the list’s order
    expect(box().className).toBe('');
    expect(box()).not.toHaveAttribute('title');
  });

  it('opens a list exactly as wide as the field, fixed under it', () => {
    placeField(100, 240);
    render(<Picker />);
    fireEvent.click(box());
    const list = screen.getByRole('listbox');
    expect([list.style.position, list.style.left, list.style.width, list.style.top]).toEqual(['fixed', '100px', '240px', '144px']);
  });

  it('ticks people in and out while the list stays open, finds by typing, and says when nothing matches', () => {
    const seen: string[][] = [];
    render(<Picker seen={seen} />);
    fireEvent.focus(box());
    expect(box()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.mouseDown(row('James'));
    fireEvent.mouseDown(row('Amelia'));
    expect(row('James')).toHaveAttribute('aria-selected', 'true');
    fireEvent.mouseDown(row('James'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(seen).toEqual([['jam'], ['jam', 'ame'], ['ame']]);
    expect(box()).toHaveAttribute('placeholder', '1 picked — type to find more');
    fireEvent.change(box(), { target: { value: 'zz' } });
    expect(screen.getByText('No staff match.')).toBeInTheDocument();
    fireEvent.change(box(), { target: { value: 'siti' } });
    expect(rows().map(o => o.textContent)).toEqual(['SitiSenior EI']);
  });

  it('takes everyone shown with “Select all shown (n)”, and offers “Clear all shown” once they are all picked', () => {
    const seen: string[][] = [];
    render(<Picker seen={seen} start={['lee']} />);
    fireEvent.focus(box());
    fireEvent.mouseDown(screen.getByRole('option', { name: /Select all shown \(4\)/ }));
    expect(seen[seen.length - 1]).toEqual(['lee', 'ame', 'jam', 'sit']);
    fireEvent.mouseDown(screen.getByRole('option', { name: /Clear all shown/ }));
    expect(seen[seen.length - 1]).toEqual([]);
  });

  it('ticks with the arrow keys and Enter, and closes with Escape — keeping it to itself while open', () => {
    const seen: string[][] = [];
    const outer = vi.fn();
    render(<div onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) outer(); }}><Picker seen={seen} /></div>);
    fireEvent.focus(box());
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(seen).toEqual([['jam']]);
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(box()).toHaveAttribute('aria-expanded', 'false');
    expect(outer).not.toHaveBeenCalled();
    expect(box()).toHaveValue('James');
  });

  it('empties the picks with Clear — 28 px on a computer, 44 × 44 on a phone with room kept for it in the field', () => {
    const seen: string[][] = [];
    const desk = render(<Picker seen={seen} start={['ame']} />);
    const clear = screen.getByRole('button', { name: 'Clear' });
    expect([clear.style.width, clear.style.height]).toEqual(['28px', '28px']);
    expect(box().style.padding).toBe('8px 64px 8px 12px');
    fireEvent.click(clear);
    expect(seen).toEqual([[]]);
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    desk.unmount();
    screenSize.isMobile = true;
    const phone = render(<Picker start={['ame']} />);
    const big = screen.getByRole('button', { name: 'Clear' });
    expect([big.style.width, big.style.height]).toEqual(['44px', '44px']);
    expect(box().style.padding).toBe('8px 72px 8px 12px');
    expect(box().style.fontSize).toBe('16px'); // so iOS doesn't zoom in when it's tapped
    phone.unmount();
    render(<Picker />);
    expect(box().style.padding).toBe('8px 64px 8px 12px'); // nothing picked, no Clear to make room for
  });

  it('keeps each hint whole: the name and hint wrap as two pieces, the hint never broken in half', () => {
    render(<Picker />);
    fireEvent.click(box());
    const pair = row('James').children[1] as HTMLElement;
    expect([...pair.children].map(c => c.textContent)).toEqual(['James', 'Assistant · not placed']);
    expect(pair.style.flexWrap).toBe('wrap');
    expect((pair.children[1] as HTMLElement).style.whiteSpace).toBe('nowrap');
    expect([...(row('Lee').children[1] as HTMLElement).children].map(c => c.textContent)).toEqual(['Lee']); // no hint, nothing after the name
  });
});

describe('Pick-several dropdown — rows that can’t be picked (HR’s Grant points, FB-102 F1; AC-PTS-116)', () => {
  // Grant points lists the reader as “(you)” and a Team Lead's scope line — listed, never pickable — and staff who have
  // left only while a search finds them.
  const OPTIONS: SearchOption[] = [
    { value: 'self', label: 'Hope (you)', hint: 'You can’t grant to yourself', disabled: true },
    { value: 'ame', label: 'Amelia', hint: 'Junior EI' },
    { value: 'lee', label: 'Lee Left', hint: 'Left 27 Nov', disabled: true, searchOnly: true },
    { value: 'jam', label: 'James' },
    { value: 'siti', label: 'Siti' },
  ];
  function Grant({ seen, start = [] }: { seen: string[][]; start?: string[] }) {
    const [values, setValues] = useState(start);
    return (
      <>
        <label htmlFor="staff">Staff</label>
        <MultiSearchSelect id="staff" placeholder="Choose staff" options={OPTIONS} values={values} onChange={v => { seen.push(v); setValues(v); }} />
      </>
    );
  }
  const names = () => rows().filter(o => !/all shown/.test(o.textContent ?? '')).map(o => o.textContent);

  it('lists the rows that can’t be picked after the ones that can, greyed with their reason, and leaves out a search-only row until searched for', () => {
    render(<Grant seen={[]} />);
    fireEvent.focus(box());
    expect(names()).toEqual(['AmeliaJunior EI', 'James', 'Siti', 'Hope (you)You can’t grant to yourself']);
    expect(row('Hope (you)')).toHaveAttribute('aria-disabled', 'true');
    expect(row('Amelia')).not.toHaveAttribute('aria-disabled');
    fireEvent.change(box(), { target: { value: 'lee' } });
    expect(names()).toEqual(['Lee LeftLeft 27 Nov']);
    expect(row('Lee Left')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.change(box(), { target: { value: '   ' } });
    expect(names()).not.toContain('Lee LeftLeft 27 Nov');
  });

  it('never ticks a row that can’t be picked — by click or by keyboard', () => {
    const seen: string[][] = [];
    render(<Grant seen={seen} />);
    fireEvent.focus(box());
    fireEvent.mouseDown(row('Hope (you)'));
    fireEvent.change(box(), { target: { value: 'lee' } });
    fireEvent.mouseDown(row('Lee Left'));
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(seen).toEqual([]);
    expect(row('Lee Left')).toHaveAttribute('aria-selected', 'false');
  });

  it('counts and takes only the pickable rows with “Select all shown”, and clears only those', () => {
    const seen: string[][] = [];
    render(<Grant seen={seen} />);
    fireEvent.focus(box());
    fireEvent.mouseDown(screen.getByRole('option', { name: /Select all shown \(3\)/ }));
    expect(seen[seen.length - 1]).toEqual(['ame', 'jam', 'siti']);
    fireEvent.mouseDown(screen.getByRole('option', { name: /Clear all shown/ }));
    expect(seen[seen.length - 1]).toEqual([]);
  });

  it('offers no “Select all shown” when only one shown row can be picked, however many rows are shown', () => {
    render(<Grant seen={[]} />);
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: 'l' } }); // Amelia; Hope (you) by its hint “yourself”; Lee Left
    // The ones that can't be picked keep the order they were given in.
    expect(names()).toEqual(['AmeliaJunior EI', 'Hope (you)You can’t grant to yourself', 'Lee LeftLeft 27 Nov']);
    expect(screen.queryByRole('option', { name: /all shown/ })).toBeNull();
  });
});
