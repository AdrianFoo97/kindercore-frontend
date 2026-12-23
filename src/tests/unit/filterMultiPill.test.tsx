import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { SearchOption } from '../../components/common/SearchSelect.js';

// The filter-bar pill you tick several in (components/common/FilterMultiPill.tsx; UI-CONVENTIONS §4 "A filter bar", the
// FilterMultiPill row; appraisal-analysis.md BR-AA-45, 57, 61): the Talent matrix's Staff ("Staff  All", an "All staff" row,
// a ✕) and Forms ("Form  None", a "Select all" row, no ✕). Drawn for real; jsdom lays nothing out and has no
// scrollIntoView, so the pill's place on screen and the scrolling are played by hand.

const screenSize = vi.hoisted(() => ({ isMobile: false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: screenSize.isMobile, isTablet: false, width: screenSize.isMobile ? 390 : 1280 }) }));
const { default: FilterMultiPill } = await import('../../components/common/FilterMultiPill.js');

const STAFF: SearchOption[] = [
  { value: 'ame', label: 'Amelia', hint: 'Junior EI' },
  { value: 'jam', label: 'James', hint: 'Assistant · not placed' },
  { value: 'sit', label: 'Siti', hint: 'Senior EI' },
  { value: 'lee', label: 'Lee' },
];
/** Nine people — enough for the search box (8 or more). */
const NINE: SearchOption[] = ['Aisyah', 'Ben', 'Chen', 'Dina', 'Ezra', 'Farah', 'Gopal', 'Hana', 'Ivan'].map(n => ({ value: n.toLowerCase(), label: n }));
const FORMS: SearchOption[] = [{ value: 'fa', label: 'Assistant appraisal' }, { value: 'ft', label: 'Teacher appraisal' }, { value: 'fo', label: 'Old form (retired)' }];

type Extra = Partial<React.ComponentProps<typeof FilterMultiPill>>;
/** The Staff filter as the Talent matrix uses it; it keeps its picks; `seen` records every change sent. */
function Staff({ start = [], seen, options = STAFF, ...extra }: { start?: string[]; seen?: string[][]; options?: SearchOption[] } & Extra) {
  const [values, setValues] = useState(start);
  return (
    <>
      <FilterMultiPill prefix="Staff" allLabel="All staff" emptyText="All" clearable searchPlaceholder="Search staff" noMatches="No staff match."
        options={options} values={values} onChange={v => { seen?.push(v); setValues(v); }} {...extra} />
      <button type="button">Somewhere else</button>
    </>
  );
}
/** The Forms choice: "Select all", no "All" row, no ✕. */
function Forms({ start = [], seen, options = FORMS }: { start?: string[]; seen?: string[][]; options?: SearchOption[] }) {
  const [values, setValues] = useState(start);
  return <FilterMultiPill prefix="Form" selectAll emptyText="None" searchPlaceholder="Search forms" noMatches="No forms match."
    options={options} values={values} onChange={v => { seen?.push(v); setValues(v); }} />;
}

const pill = (prefix = 'Staff') => screen.getByRole('button', { name: new RegExp(`^${prefix}: `) });
const list = () => screen.getByRole('listbox');
const rows = () => within(list()).getAllByRole('option');
/** A row's words: the "All staff" / "Select all" rows' text, or an option's [name, hint] joined by " | ". */
const words = () => rows().map(r => {
  const pair = r.children[1] as HTMLElement | undefined;
  return pair && pair.tagName === 'SPAN' && pair.children.length ? [...pair.children].map(c => c.textContent).join(' | ') : r.textContent;
});
const row = (text: string) => rows().find(r => r.textContent?.startsWith(text))!;
/** The value text on the closed pill (after the prefix). */
const valueText = (b = pill()) => (b.children[1] as HTMLElement);
/** Fakes where the pill sits on screen. */
const placePill = (r: { left: number; width: number; top: number; bottom: number }) =>
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ ...r, right: r.left + r.width, height: r.bottom - r.top, x: r.left, y: r.top, toJSON: () => ({}) } as DOMRect);

const scrolled: Element[] = [];
const realScroll = Element.prototype.scrollIntoView;
const size = { w: window.innerWidth, h: window.innerHeight };
beforeEach(() => {
  screenSize.isMobile = false;
  scrolled.length = 0;
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this); };
  Object.assign(window, { innerWidth: 1024, innerHeight: 768 });
});
afterEach(() => {
  vi.restoreAllMocks();
  Element.prototype.scrollIntoView = realScroll;
  Object.assign(window, { innerWidth: size.w, innerHeight: size.h });
});

describe('Filter pill, pick several — closed', () => {
  it('reads “Staff  All” with nothing picked, the name with one, “3 selected” with more — every name as its tooltip, in the list’s order (BR-AA-45)', () => {
    const first = render(<Staff />);
    expect(pill()).toHaveAccessibleName('Staff: All');
    expect([pill().children[0].textContent, valueText().textContent]).toEqual(['Staff', 'All']);
    expect(pill()).not.toHaveAttribute('title');
    expect(pill()).toHaveAttribute('aria-haspopup', 'listbox');
    expect(pill()).toHaveAttribute('aria-expanded', 'false');
    first.unmount();
    const second = render(<Staff start={['sit']} />);
    expect(pill()).toHaveAccessibleName('Staff: Siti');
    expect(pill()).toHaveAttribute('title', 'Siti');
    second.unmount();
    render(<Staff start={['lee', 'ame', 'sit']} />);
    expect(pill()).toHaveAccessibleName('Staff: 3 selected');
    expect(valueText().textContent).toBe('3 selected');
    expect(pill()).toHaveAttribute('title', 'Amelia, Siti, Lee');
  });

  it('cuts a long value with “…” past 220 px, in 13 px text on a computer and 15 px on a phone, 36 or 44 high', () => {
    const desk = render(<Staff start={['ame']} />);
    const v = valueText();
    expect([v.style.maxWidth, v.style.overflow, v.style.textOverflow, v.style.whiteSpace, v.style.fontSize]).toEqual(['220px', 'hidden', 'ellipsis', 'nowrap', '13px']);
    expect(pill().parentElement!.style.height).toBe('36px');
    desk.unmount();
    screenSize.isMobile = true;
    render(<Staff start={['ame']} />);
    expect(valueText().style.fontSize).toBe('15px');
    expect(pill().parentElement!.style.height).toBe('44px');
  });

  it('shows a set filter in the accent at weight 600 with a ✕ “Clear staff filter” that clears every pick and puts focus back on the pill (AC-AA-39, AC-AA-57)', () => {
    const seen: string[][] = [];
    render(<Staff start={['ame', 'jam']} seen={seen} />);
    expect([valueText().style.color, valueText().style.fontWeight]).toEqual(['rgb(67, 56, 202)', '600']);
    const clear = screen.getByRole('button', { name: 'Clear staff filter' });
    expect(clear).toHaveAttribute('title', 'Clear');
    expect([clear.style.width, clear.style.height]).toEqual(['28px', '28px']);
    fireEvent.click(clear);
    expect(seen).toEqual([[]]);
    expect(document.activeElement).toBe(pill());
    expect(pill()).toHaveAccessibleName('Staff: All');
    expect(screen.queryByRole('button', { name: 'Clear staff filter' })).toBeNull();
    expect([valueText().style.color, valueText().style.fontWeight]).toEqual(['rgb(30, 41, 59)', '500']);
  });

  it('makes the ✕ 44 × 44 on a phone', () => {
    screenSize.isMobile = true;
    render(<Staff start={['ame']} />);
    const clear = screen.getByRole('button', { name: 'Clear staff filter' });
    expect([clear.style.width, clear.style.height]).toEqual(['44px', '44px']);
  });

  it('never shows a ✕ or the applied look on a choice like Forms — it reads “Form  None” with nothing ticked (BR-AA-57)', () => {
    const first = render(<Forms start={['fa', 'ft']} />);
    expect(pill('Form')).toHaveAccessibleName('Form: 2 selected');
    expect(pill('Form')).toHaveAttribute('title', 'Assistant appraisal, Teacher appraisal');
    expect(screen.queryByRole('button', { name: /Clear/ })).toBeNull();
    expect(valueText(pill('Form')).style.color).toBe('rgb(30, 41, 59)');
    first.unmount();
    render(<Forms />);
    expect(pill('Form')).toHaveAccessibleName('Form: None');
  });
});

describe('Filter pill, pick several — the open list', () => {
  it('opens on a click under the pill, says so to a screen reader, and closes with Escape — focus back on the pill', () => {
    render(<Staff />);
    fireEvent.click(pill());
    expect(pill()).toHaveAttribute('aria-expanded', 'true');
    expect(pill()).toHaveAttribute('aria-controls', list().id);
    expect(list()).toHaveAttribute('aria-multiselectable', 'true');
    expect(list()).toHaveAccessibleName('Staff');
    fireEvent.keyDown(list(), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(pill()).toHaveAttribute('aria-expanded', 'false');
    expect(pill()).not.toHaveAttribute('aria-controls');
    expect(document.activeElement).toBe(pill());
  });

  it('closes on a second click on the pill, and on a click anywhere else', () => {
    render(<Staff />);
    fireEvent.click(pill());
    fireEvent.click(pill());
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(pill());
    fireEvent.pointerDown(within(list()).getAllByRole('option')[1]); // inside: stays open
    expect(list()).toBeInTheDocument();
    // A press anywhere else, a tap on a phone too (pointerdown: iOS sends no mouse events for a tap on a plain area).
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Somewhere else' }));
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('starts with “All staff”, ticked while nothing is picked; picking someone unticks it, and clicking it clears every pick (AC-AA-39, BR-AA-45)', () => {
    const seen: string[][] = [];
    render(<Staff seen={seen} />);
    fireEvent.click(pill());
    expect(words()).toEqual(['All staff', 'Amelia | Junior EI', 'James | Assistant · not placed', 'Siti | Senior EI', 'Lee']);
    expect(row('All staff')).toHaveAttribute('aria-selected', 'true');
    fireEvent.mouseDown(row('James'));
    fireEvent.mouseDown(row('Amelia'));
    expect(row('All staff')).toHaveAttribute('aria-selected', 'false');
    expect(row('James')).toHaveAttribute('aria-selected', 'true');
    expect(list()).toBeInTheDocument(); // stays open while picking
    fireEvent.mouseDown(row('James'));
    expect(seen).toEqual([['jam'], ['jam', 'ame'], ['ame']]);
    fireEvent.mouseDown(row('All staff'));
    expect(seen[seen.length - 1]).toEqual([]);
    expect(row('All staff')).toHaveAttribute('aria-selected', 'true');
    expect(pill()).toHaveAccessibleName('Staff: All');
  });

  it('starts Forms with “Select all”: it ticks every form in the list’s order, is ticked when all are, and then unticks them all (AC-AA-53, BR-AA-57)', () => {
    const seen: string[][] = [];
    render(<Forms start={['ft']} seen={seen} />);
    fireEvent.click(pill('Form'));
    expect(words()).toEqual(['Select all', 'Assistant appraisal', 'Teacher appraisal', 'Old form (retired)']);
    expect(row('Select all')).toHaveAttribute('aria-selected', 'false');
    fireEvent.mouseDown(row('Select all'));
    expect(seen).toEqual([['fa', 'ft', 'fo']]);
    expect(row('Select all')).toHaveAttribute('aria-selected', 'true');
    fireEvent.mouseDown(row('Select all'));
    expect(seen[seen.length - 1]).toEqual([]);
    expect(rows().filter(r => r.getAttribute('aria-selected') === 'true')).toEqual([]);
    // Every form can come off — nothing is kept ticked by itself.
    fireEvent.mouseDown(row('Teacher appraisal'));
    fireEvent.mouseDown(row('Teacher appraisal'));
    expect(seen.slice(-2)).toEqual([['ft'], []]);
    expect(pill('Form')).toHaveAccessibleName('Form: None');
  });

  it('has no “Select all” row with only one form, and no “All” row on Forms', () => {
    render(<Forms options={FORMS.slice(0, 1)} start={['fa']} />);
    fireEvent.click(pill('Form'));
    expect(words()).toEqual(['Assistant appraisal']);
  });

  it('keeps each hint whole beside the name — when it doesn’t fit it drops under the name, never broken in half', () => {
    render(<Staff />);
    fireEvent.click(pill());
    const pair = row('James').children[1] as HTMLElement;
    expect([...pair.children].map(c => c.textContent)).toEqual(['James', 'Assistant · not placed']);
    expect(pair.style.flexWrap).toBe('wrap');
    expect((pair.children[1] as HTMLElement).style.whiteSpace).toBe('nowrap');
    expect((pair.children[1] as HTMLElement).style.fontSize).toBe('12px'); // 1 px smaller than the 13 px row
    expect([...(row('Lee').children[1] as HTMLElement).children].map(c => c.textContent)).toEqual(['Lee']);
  });
});

describe('Filter pill, pick several — searching', () => {
  it('has a search box only from 8 options', () => {
    const few = render(<Staff options={NINE.slice(0, 7)} />);
    fireEvent.click(pill());
    expect(screen.queryByRole('combobox')).toBeNull();
    few.unmount();
    render(<Staff options={NINE.slice(0, 8)} />);
    fireEvent.click(pill());
    expect(screen.getByRole('combobox', { name: 'Search staff' })).toHaveAttribute('placeholder', 'Search staff');
  });

  it('finds by typing, offers “Select all shown (n)” only while searching — hiding “All staff” then — and says when nothing matches', () => {
    const seen: string[][] = [];
    render(<Staff options={NINE} start={['ben']} seen={seen} />);
    fireEvent.click(pill());
    expect(words().some(w => /all shown/.test(w ?? ''))).toBe(false);
    const search = screen.getByRole('combobox', { name: 'Search staff' });
    fireEvent.change(search, { target: { value: 'a' } });
    expect(words()[0]).toBe('Select all shown (7)'); // Aisyah, Chen, Dina, Ezra, Farah, Gopal, Hana, Ivan — all but Ben have an "a"
    expect(rows().some(r => r.textContent === 'All staff')).toBe(false);
    fireEvent.change(search, { target: { value: 'han' } });
    expect(words()).toEqual(['Hana']); // one shown: no "Select all shown"
    fireEvent.change(search, { target: { value: 'ah' } });
    expect(words()).toEqual(['Select all shown (2)', 'Aisyah', 'Farah']);
    fireEvent.mouseDown(row('Select all shown'));
    expect(seen[seen.length - 1]).toEqual(['ben', 'aisyah', 'farah']);
    expect(row('Select all shown')).toHaveAttribute('aria-selected', 'true');
    fireEvent.mouseDown(row('Select all shown')); // all shown are picked: it takes them off again, keeping Ben
    expect(seen[seen.length - 1]).toEqual(['ben']);
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByRole('status')).toHaveTextContent('No staff match.');
    fireEvent.change(search, { target: { value: '' } });
    expect(words()[0]).toBe('All staff');
  });

  it('forgets what was typed when it closes', () => {
    render(<Staff options={NINE} />);
    fireEvent.click(pill());
    fireEvent.change(screen.getByRole('combobox', { name: 'Search staff' }), { target: { value: 'hana' } });
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search staff' }), { key: 'Escape' });
    fireEvent.click(pill());
    expect(screen.getByRole('combobox', { name: 'Search staff' })).toHaveValue('');
    expect(rows()).toHaveLength(10);
  });
});

describe('Filter pill, pick several — keyboard and focus', () => {
  it('opens from the pill with Arrow Down, Enter or Space', () => {
    render(<Staff />);
    for (const key of ['ArrowDown', 'Enter', ' ']) {
      fireEvent.keyDown(pill(), { key });
      expect(pill()).toHaveAttribute('aria-expanded', 'true');
      fireEvent.keyDown(list(), { key: 'Escape' });
    }
    fireEvent.keyDown(pill(), { key: 'a' });
    expect(pill()).toHaveAttribute('aria-expanded', 'false');
  });

  it('moves through the rows with the arrow keys — never past either end — and ticks with Enter or Space; Tab closes it', () => {
    const seen: string[][] = [];
    render(<Staff seen={seen} />);
    fireEvent.click(pill());
    const active = () => document.getElementById(list().getAttribute('aria-activedescendant')!)!.textContent;
    expect(active()).toBe('All staff');
    fireEvent.keyDown(list(), { key: 'ArrowUp' });
    expect(active()).toBe('All staff');
    fireEvent.keyDown(list(), { key: 'ArrowDown' });
    fireEvent.keyDown(list(), { key: 'ArrowDown' });
    expect(active()).toMatch(/^James/);
    fireEvent.keyDown(list(), { key: 'Enter' });
    fireEvent.keyDown(list(), { key: 'ArrowDown' });
    fireEvent.keyDown(list(), { key: ' ' });
    for (let i = 0; i < 5; i++) fireEvent.keyDown(list(), { key: 'ArrowDown' });
    expect(active()).toBe('Lee');
    expect(seen).toEqual([['jam'], ['jam', 'sit']]);
    fireEvent.keyDown(list(), { key: 'Tab' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('keeps Escape to itself, so a pop-up it sits in stays open', () => {
    const outer = vi.fn();
    render(<div onKeyDown={e => { if (e.key === 'Escape') outer(); }}><Staff /></div>);
    fireEvent.click(pill());
    fireEvent.keyDown(list(), { key: 'Escape' });
    expect(outer).not.toHaveBeenCalled();
  });

  it('types a space in the search box rather than ticking the row', () => {
    const seen: string[][] = [];
    render(<Staff options={NINE} seen={seen} />);
    fireEvent.click(pill());
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search staff' }), { key: ' ' });
    expect(seen).toEqual([]);
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search staff' }), { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search staff' }), { key: 'Enter' });
    expect(seen).toEqual([['aisyah']]);
  });

  it('puts focus in the search box on a computer, and on the list on a phone (its keyboard would cover the list)', () => {
    const desk = render(<Staff options={NINE} />);
    fireEvent.click(pill());
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Search staff' }));
    desk.unmount();
    screenSize.isMobile = true;
    const phone = render(<Staff options={NINE} />);
    fireEvent.click(pill());
    expect(document.activeElement).toBe(list());
    phone.unmount();
    screenSize.isMobile = false;
    render(<Staff />); // no search box: the list
    fireEvent.click(pill());
    expect(document.activeElement).toBe(list());
  });

  it('scrolls the row the keyboard is on into view', () => {
    render(<Staff options={NINE} />);
    fireEvent.click(pill());
    const search = screen.getByRole('combobox', { name: 'Search staff' });
    for (let i = 0; i < 4; i++) fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(search).toHaveAttribute('aria-activedescendant', scrolled[scrolled.length - 1].id);
    expect(scrolled[scrolled.length - 1].textContent).toBe('Dina');
  });
});

describe('Filter pill, pick several — where the list opens', () => {
  const pop = () => list().parentElement as HTMLElement;

  it('sits fixed 4 px under the pill, as wide as the pill but at least 280 and at most 360, and never off the screen', () => {
    placePill({ left: 100, width: 120, top: 100, bottom: 136 });
    const narrow = render(<Staff />);
    fireEvent.click(pill());
    expect([pop().style.position, pop().style.left, pop().style.width, pop().style.top]).toEqual(['fixed', '100px', '280px', '140px']);
    narrow.unmount();
    placePill({ left: 100, width: 320, top: 100, bottom: 136 });
    const mid = render(<Staff />);
    fireEvent.click(pill());
    expect(pop().style.width).toBe('320px');
    mid.unmount();
    placePill({ left: 100, width: 500, top: 100, bottom: 136 });
    const wide = render(<Staff />);
    fireEvent.click(pill());
    expect(pop().style.width).toBe('360px');
    wide.unmount();
    placePill({ left: 900, width: 120, top: 100, bottom: 136 }); // 1024 − 16 − 280 = 728
    render(<Staff />);
    fireEvent.click(pill());
    expect([pop().style.left, pop().style.width]).toEqual(['728px', '280px']);
  });

  it('opens upwards when there isn’t room below', () => {
    placePill({ left: 100, width: 120, top: 700, bottom: 736 }); // 32 px below, 700 above
    render(<Staff />);
    fireEvent.click(pill());
    expect([pop().style.top, pop().style.bottom]).toEqual(['', '72px']); // 768 − 700 + 4
  });

  it('is the full screen width less 16 a side on a phone', () => {
    screenSize.isMobile = true;
    Object.assign(window, { innerWidth: 390 });
    placePill({ left: 200, width: 120, top: 100, bottom: 144 });
    render(<Staff />);
    fireEvent.click(pill());
    expect([pop().style.left, pop().style.width]).toEqual(['16px', '358px']);
  });
});

describe('Filter pill, pick several — off, with nothing to pick (BR-AA-61)', () => {
  it('won’t open, has no ✕, reads its value greyed but readable, and gives its reason as a tooltip and read out with it', () => {
    render(<>
      <FilterMultiPill prefix="Staff" allLabel="All staff" emptyText="All" clearable searchPlaceholder="Search staff" noMatches="No staff match." disabled
        title="No one is on this form yet." describedBy="why" options={[]} values={[]} onChange={() => { throw new Error('sent a change while off'); }} />
      <p id="why">No one is on this form yet.</p>
    </>);
    expect(pill()).toBeDisabled();
    expect(pill()).toHaveAccessibleName('Staff: All');
    expect(pill()).toHaveAccessibleDescription('No one is on this form yet.');
    expect(pill().parentElement).toHaveAttribute('title', 'No one is on this form yet.');
    expect(pill().parentElement).toHaveClass('pill-select', 'pill-select--disabled');
    expect(pill()).not.toHaveAttribute('title'); // the names would cover the reason
    expect(pill().style.cursor).toBe('default');
    expect(valueText().style.color).toBe('rgb(100, 116, 139)');
    expect(screen.queryByRole('button', { name: /Clear/ })).toBeNull();
    fireEvent.click(pill());
    fireEvent.keyDown(pill(), { key: 'Enter' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('closes an open list when turned off, forgetting the search — and doesn’t spring open again when turned back on', () => {
    const props = { prefix: 'Staff', emptyText: 'All', searchPlaceholder: 'Search staff', noMatches: 'No staff match.', options: NINE, values: [] as string[], onChange: () => {} };
    const page = render(<FilterMultiPill {...props} />);
    fireEvent.click(pill());
    fireEvent.change(screen.getByRole('combobox', { name: 'Search staff' }), { target: { value: 'hana' } });
    page.rerender(<FilterMultiPill {...props} disabled title="Only Hana is on this form." />);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(pill()).toHaveAttribute('aria-expanded', 'false');
    page.rerender(<FilterMultiPill {...props} />);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(pill());
    expect(screen.getByRole('combobox', { name: 'Search staff' })).toHaveValue('');
  });

  it('when on, ignores a reason passed by mistake', () => {
    render(<Staff title="Nope" describedBy="why" start={['ame']} />);
    expect(pill()).toBeEnabled();
    expect(pill().parentElement).not.toHaveAttribute('title');
    expect(pill()).not.toHaveAttribute('aria-describedby');
    expect(pill()).toHaveAttribute('title', 'Amelia');
  });
});
