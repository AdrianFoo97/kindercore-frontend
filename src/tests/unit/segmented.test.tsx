import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Segmented from '../../components/common/Segmented.js';
import PlannerSegmented from '../../pages/planner/Segmented.js';

// The shared one-choice row (components/common/Segmented.tsx — moved from the Operations Planner for Settings → Talent
// matrix; UI-CONVENTIONS §4): a radio group whose chosen option is raised. The Planner still imports it from its old place.

const AXES = [{ key: 'PERFORMANCE', text: 'Performance' }, { key: 'VALUES', text: 'Values' }, { key: 'NOT_COUNTED', text: 'Not counted' }] as const;

describe('Segmented — one choice of a few', () => {
  it('is a named radio group saying which one is chosen, and sends the one picked', () => {
    let picked = '';
    render(<Segmented label="Monthly EI — KPI" options={[...AXES]} isOn={k => k === 'VALUES'} onPick={k => { picked = k; }} />);
    const group = screen.getByRole('radiogroup', { name: 'Monthly EI — KPI' });
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map(r => [r.textContent, r.getAttribute('aria-checked')])).toEqual([
      ['Performance', 'false'], ['Values', 'true'], ['Not counted', 'false'],
    ]);
    fireEvent.click(screen.getByRole('radio', { name: 'Performance' }));
    expect(picked).toBe('PERFORMANCE');
  });

  it('fills the width with equal choices 32 px high by default; “fit” sizes it to its choices, and it takes a phone height', () => {
    const plain = render(<Segmented label="Plain" options={[...AXES]} isOn={() => false} onPick={() => {}} />);
    let group = screen.getByRole('radiogroup');
    expect(group.style.width).toBe('');
    expect(screen.getAllByRole('radio').map(r => [r.style.flex, r.style.minHeight])).toEqual(Array(3).fill(['1 1 0%', '32px']));
    plain.unmount();
    render(<Segmented label="Fit" options={[...AXES]} isOn={() => false} onPick={() => {}} fit height={44} />);
    group = screen.getByRole('radiogroup');
    expect(group.style.width).toBe('fit-content');
    expect(screen.getAllByRole('radio').map(r => [r.style.flex, r.style.minHeight])).toEqual(Array(3).fill(['0 0 auto', '44px'])); // flex: none
  });

  it('keeps a choice that can’t be picked in its place, dimmed and said to be unavailable — a tap on it does nothing (UI-CONVENTIONS §4)', () => {
    const picked: number[] = [];
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((text, key) => ({ key, text, disabled: key === 4 }));
    render(<Segmented label="Day" options={days} isOn={() => false} onPick={k => { picked.push(k); }} />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map(r => r.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']); // never hidden
    const friday = screen.getByRole('radio', { name: 'Fri' });
    expect(friday.getAttribute('aria-disabled')).toBe('true');
    expect(friday.style.color).toBe('rgb(148, 163, 184)'); // #94a3b8
    expect(friday.style.cursor).toBe('default'); // never not-allowed
    fireEvent.click(friday);
    expect(picked).toEqual([]);
    // The others stay as they were: pickable, no aria-disabled, a pointer.
    const thursday = screen.getByRole('radio', { name: 'Thu' });
    expect([thursday.getAttribute('aria-disabled'), thursday.style.cursor]).toEqual([null, 'pointer']);
    fireEvent.click(thursday);
    expect(picked).toEqual([3]);
  });

  it('is the very same component the Operations Planner imports from its old place', () => {
    expect(PlannerSegmented).toBe(Segmented);
  });
});
