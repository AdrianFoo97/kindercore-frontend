import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FormSwitch } from '../../components/common/FormRow.js';
import LeaderboardTickCard from '../../pages/settings/LeaderboardTickCard.js';

// The staff record's Leaderboard switch, a bare row under Employment (pages/settings/LeaderboardTickCard.tsx; FB-102; ADR 0042; points-rewards.md
// BR-PTS-125) and the on / off switch it uses when it can't be changed (components/common/FormRow.tsx FormSwitch
// `disabled`): shown in its state, still reached by Tab, named by its title alone, with the hint read as why — and a
// click changes nothing. Drawn for real.

const card = (refusal: 'own' | 'notWholeSchool' | null, on = true) => {
  const onChange = vi.fn();
  render(<LeaderboardTickCard on={on} onChange={onChange} refusal={refusal} isMobile={false} />);
  return onChange;
};
const sw = (name = 'Show on the Leaderboard') => screen.getByRole('switch', { name }) as HTMLInputElement;
const description = (el: HTMLElement) => document.getElementById(el.getAttribute('aria-describedby')!)!.textContent;

describe('Staff record — the Leaderboard switch (BR-PTS-125)', () => {
  it('shows a “Show on the Leaderboard” switch, changeable, saying “Points and rewards work either way.” — a bare row, no card heading of its own', () => {
    const onChange = card(null, true);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(sw().checked).toBe(true);
    expect(sw()).not.toHaveAttribute('aria-disabled');
    expect(description(sw())).toBe('Ranked with colleagues by happiness points earned. Happiness points and rewards work either way.');
    fireEvent.click(sw());
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('on your own record says “Someone else in whole-school HR changes this for you.” and can’t be changed', () => {
    const onChange = card('own', false);
    expect(sw().checked).toBe(false);
    expect(sw()).toHaveAttribute('aria-disabled', 'true');
    expect(description(sw())).toBe('Ranked with colleagues by happiness points earned. Someone else in whole-school HR changes this for you.');
    fireEvent.click(sw());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('to someone who isn’t whole-school HR says “Only whole-school HR changes this.” and can’t be changed', () => {
    const onChange = card('notWholeSchool', true);
    expect(sw()).toHaveAttribute('aria-disabled', 'true');
    expect(description(sw())).toBe('Ranked with colleagues by happiness points earned. Only whole-school HR changes this.');
    fireEvent.click(sw());
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Forms — an on / off switch that can’t be changed', () => {
  it('is named by its title alone, with the hint as its description', () => {
    render(<FormSwitch on onChange={() => {}} title="Pin to the top" hint="Shows first on the board." />);
    const el = sw('Pin to the top');
    expect(description(el)).toBe('Shows first on the board.');
    expect(screen.queryByRole('switch', { name: /Shows first/ })).toBeNull();
  });

  it('has no description when there is no hint', () => {
    render(<FormSwitch on onChange={() => {}} title="Pin to the top" />);
    expect(sw('Pin to the top')).not.toHaveAttribute('aria-describedby');
  });

  it('stays in its state and reachable by Tab (aria-disabled, never the disabled attribute), and ignores a click', () => {
    const onChange = vi.fn();
    render(<FormSwitch on={false} onChange={onChange} title="Pin to the top" hint="Only HR changes this." disabled />);
    const el = sw('Pin to the top');
    expect(el).toHaveAttribute('aria-disabled', 'true');
    expect(el).not.toBeDisabled();
    el.focus();
    expect(document.activeElement).toBe(el);
    fireEvent.click(el);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('calls back with the new state when it can be changed', () => {
    const onChange = vi.fn();
    render(<FormSwitch on={false} onChange={onChange} title="Pin to the top" />);
    fireEvent.click(sw('Pin to the top'));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
