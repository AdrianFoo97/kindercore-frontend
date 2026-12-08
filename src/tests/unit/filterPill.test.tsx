import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { faFilter } from '@fortawesome/free-solid-svg-icons';

// The shared filter pill (components/common/FilterPill.tsx; UI-CONVENTIONS §4). The School events toolbar gave PillSelect
// a height, a "grow" and an accessible name; every page that already used it (Operating costs, the Analysis pages, Pay
// pages) must look exactly as before when it passes none of them. Hover tints only — never a growing shadow (house rule).
// The Talent matrix's filter bar (§4 "A filter bar") added `prefix` ("Branch  All"), `clearValue` (the applied look and
// its ✕) and `PillOption.short`; the phone size is faked.

const screenSize = vi.hoisted(() => ({ isMobile: false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: screenSize.isMobile, isTablet: false, width: screenSize.isMobile ? 390 : 1280 }) }));
const { FilterPillStyles, PILL_HEIGHT, PillSelect, PillToggle } = await import('../../components/common/FilterPill.js');
beforeEach(() => { screenSize.isMobile = false; });

const OPTIONS = [{ value: 'all', label: 'All months' }, { value: '03', label: 'March' }];
const pillOf = (select: HTMLElement) => select.parentElement as HTMLElement;

describe('Filter pill — the shared select', () => {
  it('looks as before when given no new options: 36 px high, 128 px at least (104 with an icon), no name of its own and no stretching', () => {
    const plain = render(<PillSelect value="all" onChange={() => {}} options={OPTIONS} />);
    let pill = pillOf(screen.getByRole('combobox'));
    expect(PILL_HEIGHT).toBe(36);
    expect([pill.style.height, pill.style.minWidth, pill.style.flex]).toEqual(['36px', '128px', '']);
    expect(screen.getByRole('combobox').getAttribute('aria-label')).toBeNull();
    plain.unmount();
    render(<PillSelect icon={faFilter} value="all" onChange={() => {}} options={OPTIONS} />);
    pill = pillOf(screen.getByRole('combobox'));
    expect([pill.style.height, pill.style.minWidth]).toEqual(['36px', '104px']);
  });

  it('takes a height, a name and “grow” — filling the toolbar’s room with no minimum width — and still sends the chosen value', () => {
    let picked = '';
    render(<PillSelect label="Months" height={44} grow value="all" onChange={v => { picked = v; }} options={OPTIONS} />);
    const select = screen.getByRole('combobox', { name: 'Months' });
    const pill = pillOf(select);
    expect([pill.style.height, pill.style.flex, pill.style.minWidth]).toEqual(['44px', '1 1 0%', '0']);
    expect(pill.textContent).toContain('All months');
    fireEvent.change(select, { target: { value: '03' } });
    expect(picked).toBe('03');
  });

  it('puts options in a row with the same group under one heading — the others stay loose — and still sends and shows a grouped choice', () => {
    let picked = '';
    const page = render(<PillSelect label="Period" value="latest" onChange={v => { picked = v; }} options={[
      { value: 'latest', label: 'Latest appraisal' }, { value: 'year', label: '12-month average' },
      { value: '2026-11', label: 'Nov 2026', group: 'One month' }, { value: '2026-10', label: 'Oct 2026', group: 'One month' },
    ]} />);
    const select = screen.getByRole('combobox', { name: 'Period' });
    expect([...select.children].map(c => `${c.tagName} ${c.getAttribute('label') ?? c.textContent}`)).toEqual([
      'OPTION Latest appraisal', 'OPTION 12-month average', 'OPTGROUP One month',
    ]);
    expect([...select.querySelector('optgroup')!.children].map(o => o.textContent)).toEqual(['Nov 2026', 'Oct 2026']);
    fireEvent.change(select, { target: { value: '2026-10' } });
    expect(picked).toBe('2026-10');
    page.rerender(<PillSelect label="Period" value="2026-10" onChange={() => {}} options={[
      { value: 'latest', label: 'Latest appraisal' }, { value: '2026-10', label: 'Oct 2026', group: 'One month' },
    ]} />);
    expect(pillOf(screen.getByRole('combobox', { name: 'Period' })).textContent).toContain('Oct 2026');
    expect((screen.getByRole('combobox', { name: 'Period' }) as HTMLSelectElement).value).toBe('2026-10');
  });

  it('when off, stays readable — greyed, never faded — and says why: the reason as its tooltip and read out with it (BR-AA-61)', () => {
    const page = render(<><PillSelect label="Branch" disabled title="The school has one branch." describedBy="why" value="" onChange={() => {}} options={[{ value: '', label: 'All branches' }]} /><p id="why">The school has one branch.</p></>);
    const select = screen.getByRole('combobox', { name: 'Branch' });
    const pill = pillOf(select);
    expect(select).toBeDisabled();
    expect(select).toHaveAccessibleDescription('The school has one branch.');
    expect(pill).toHaveAttribute('title', 'The school has one branch.');
    expect(pill).toHaveClass('pill-select', 'pill-select--disabled');
    expect(pill.style.opacity).toBe('');
    expect(pill.style.cursor).toBe('default');
    expect(pill.textContent).toContain('All branches');
    page.unmount();
    // On, a reason passed by mistake is neither shown nor read out.
    render(<PillSelect label="Branch" title="The school has one branch." describedBy="why" value="" onChange={() => {}} options={OPTIONS} />);
    expect(pillOf(screen.getByRole('combobox', { name: 'Branch' }))).not.toHaveAttribute('title');
    expect(screen.getByRole('combobox', { name: 'Branch' })).not.toHaveAttribute('aria-describedby');
    expect(pillOf(screen.getByRole('combobox', { name: 'Branch' }))).not.toHaveClass('pill-select--disabled');
  });

  it('tints the border and background on hover but never grows a shadow (house rule)', () => {
    const { container } = render(<FilterPillStyles />);
    const css = container.querySelector('style')!.textContent!;
    const hover = css.split('\n').find(l => l.includes(':hover'))!;
    expect(hover).toContain('background: #f8fafc');
    expect(hover).toContain('border-color: #cbd5e1');
    expect(hover).not.toContain('box-shadow');
  });

  it('rings a pill only while the keyboard is on it — focus-visible inside it, never on a disabled pill', () => {
    const { container } = render(<FilterPillStyles />);
    const css = container.querySelector('style')!.textContent!;
    const ring = css.split('\n').find(l => l.includes('box-shadow'))!;
    expect(ring).toContain('.pill-select:not(.pill-select--disabled):has(:focus-visible)');
    expect(ring).toContain('border-color: #5a67d8');
    expect(css).not.toContain('focus-within'); // a click would ring it, and a ✕ inside would keep it ringed
  });

  it('draws the chosen value at weight 500, with a 16 px hidden select so iOS doesn’t zoom when it’s tapped', () => {
    render(<PillSelect label="Months" value="all" onChange={() => {}} options={OPTIONS} />);
    const select = screen.getByRole('combobox', { name: 'Months' });
    const value = [...pillOf(select).children].find(c => c.textContent === 'All months') as HTMLElement;
    expect([value.style.fontWeight, value.style.fontSize, value.style.color]).toEqual(['500', '13px', 'rgb(30, 41, 59)']);
    expect(select.style.fontSize).toBe('16px');
  });
});

describe('Filter pill — in a filter bar (prefix and ✕)', () => {
  const BRANCHES = [{ value: '', label: 'All branches', short: 'All' }, { value: 'b1', label: 'Skudai' }, { value: 'b2', label: 'Tebrau' }];
  /** A Branch filter as the Talent matrix draws it; `seen` records every value sent. */
  function Branch({ start = '', seen, disabled }: { start?: string; seen?: string[]; disabled?: boolean }) {
    const [value, setValue] = useState(start);
    return <PillSelect prefix="Branch" clearValue="" icon={faFilter} disabled={disabled} value={value} onChange={v => { seen?.push(v); setValue(v); }} options={BRANCHES} />;
  }
  const select = () => screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement;
  /** The pill's visible pieces, left to right: [prefix, value]. */
  const texts = () => [...pillOf(select()).querySelectorAll(':scope > span')] as HTMLElement[];

  it('reads “Branch  All” — named by its prefix, so no icon; the short text closed, the full one in the list and as its tooltip — hugging its text', () => {
    render(<Branch />);
    expect(texts().map(t => t.textContent)).toEqual(['Branch', 'All']);
    const [prefix, value] = texts();
    expect([prefix.style.fontWeight, prefix.style.color]).toEqual(['500', 'rgb(100, 116, 139)']);
    expect([value.style.fontWeight, value.style.color, value.style.flex]).toEqual(['500', 'rgb(30, 41, 59)', '']);
    expect([value.style.maxWidth, value.style.overflow, value.style.textOverflow, value.style.whiteSpace]).toEqual(['220px', 'hidden', 'ellipsis', 'nowrap']);
    expect(pillOf(select()).querySelectorAll('svg')).toHaveLength(1); // the chevron only — the icon passed is left out
    expect(pillOf(select()).style.minWidth).toBe('');
    expect(pillOf(select())).toHaveAttribute('title', 'All branches');
    expect([...select().options].map(o => o.textContent)).toEqual(['All branches', 'Skudai', 'Tebrau']);
    expect(screen.queryByRole('button')).toBeNull(); // nothing to clear
  });

  it('shows a set filter in the accent at weight 600, with a ✕ “Clear branch filter” that puts it back to All and returns focus to the select (AC-AA-57)', () => {
    const seen: string[] = [];
    render(<Branch seen={seen} />);
    fireEvent.change(select(), { target: { value: 'b2' } });
    expect(texts()[1].textContent).toBe('Tebrau');
    expect([texts()[1].style.color, texts()[1].style.fontWeight]).toEqual(['rgb(67, 56, 202)', '600']);
    const clear = screen.getByRole('button', { name: 'Clear branch filter' });
    expect(clear).toHaveAttribute('title', 'Clear');
    expect([clear.style.width, clear.style.height]).toEqual(['28px', '28px']);
    // The select sits beside the ✕, not over it, so the ✕ can be pressed.
    expect([select().style.left, select().style.width]).toEqual(['28px', 'calc(100% - 28px)']);
    fireEvent.click(clear);
    expect(seen).toEqual(['b2', '']);
    expect(select().value).toBe('');
    expect(document.activeElement).toBe(select());
    expect(screen.queryByRole('button', { name: 'Clear branch filter' })).toBeNull();
    expect(texts()[1].style.color).toBe('rgb(30, 41, 59)');
  });

  it('has no ✕ and no applied look while off — its value greyed — nor without a clear value', () => {
    const off = render(<Branch start="b1" disabled />);
    expect(screen.queryByRole('button')).toBeNull();
    expect([texts()[1].textContent, texts()[1].style.color, texts()[1].style.fontWeight]).toEqual(['Skudai', 'rgb(100, 116, 139)', '500']);
    off.unmount();
    render(<PillSelect prefix="Period" value="year" onChange={() => {}} options={[{ value: 'latest', label: 'Latest appraisal' }, { value: 'year', label: '12-month average' }]} />);
    expect(screen.queryByRole('button')).toBeNull();
    const period = [...screen.getByRole('combobox', { name: 'Period' }).parentElement!.querySelectorAll(':scope > span')] as HTMLElement[];
    expect(period.map(t => t.textContent)).toEqual(['Period', '12-month average']);
    expect(period[1].style.color).toBe('rgb(30, 41, 59)'); // a choice, never "applied"
  });

  it('is 44 px high with 15 px text on a phone, and its ✕ is 44 × 44', () => {
    screenSize.isMobile = true;
    render(<Branch start="b1" />);
    expect(pillOf(select()).style.height).toBe('44px');
    expect(texts().map(t => t.style.fontSize)).toEqual(['15px', '15px']);
    const clear = screen.getByRole('button', { name: 'Clear branch filter' });
    expect([clear.style.width, clear.style.height]).toEqual(['44px', '44px']);
    expect(select().style.fontSize).toBe('16px');
  });
});

describe('Filter pill — the one-of toggle', () => {
  const PERIODS = [{ value: 'latest', label: 'Latest appraisal' }, { value: 'year', label: '12-month average' }];

  it('says which choice is on to a screen reader, and sends the one pressed', () => {
    let picked = '';
    render(<PillToggle value="latest" onChange={v => { picked = v; }} options={PERIODS} />);
    expect(screen.getByRole('button', { name: 'Latest appraisal' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '12-month average' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: '12-month average' }));
    expect(picked).toBe('year');
  });

  it('looks as before with no new options — 36 px high, only as wide as its choices', () => {
    render(<PillToggle value="latest" onChange={() => {}} options={PERIODS} />);
    const bar = screen.getByRole('button', { name: 'Latest appraisal' }).parentElement as HTMLElement;
    expect([bar.style.height, bar.style.display]).toEqual(['36px', 'inline-flex']);
    expect(screen.getByRole('button', { name: 'Latest appraisal' }).style.flex).toBe('');
  });
});
