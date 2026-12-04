import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { faFilter } from '@fortawesome/free-solid-svg-icons';
import { FilterPillStyles, PILL_HEIGHT, PillSelect } from '../../components/common/FilterPill.js';

// The shared filter pill (components/common/FilterPill.tsx; UI-CONVENTIONS §4). The School events toolbar gave PillSelect
// a height, a "grow" and an accessible name; every page that already used it (Operating costs, the Analysis pages, Pay
// pages) must look exactly as before when it passes none of them. Hover tints only — never a growing shadow (house rule).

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

  it('tints the border and background on hover but never grows a shadow (house rule)', () => {
    const { container } = render(<FilterPillStyles />);
    const css = container.querySelector('style')!.textContent!;
    const hover = css.split('\n').find(l => l.includes(':hover'))!;
    expect(hover).toContain('background: #f8fafc');
    expect(hover).toContain('border-color: #cbd5e1');
    expect(hover).not.toContain('box-shadow');
  });
});
