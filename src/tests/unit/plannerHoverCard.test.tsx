import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import BlockHoverCard, { HOVER_DELAY_MS, hideBlockHover, showBlockHover, type BlockDetails } from '../../pages/planner/BlockHoverCard.js';

// Operations Planner → resting on a block shows a card with everything about it, and what is wrong with it first: red for a
// block on someone who isn't planned or one that breaks a rule, amber for a missing subject or teacher (operations-planner.md
// BR-PLAN-62, 63; ADR 0039). Never colour alone — each line has its icon and its words.

const lesson: BlockDetails = { title: 'Maths', teachers: ['Lea'], className: 'Nursery 1', when: 'Mon 9:00 AM – 10:00 AM', notes: null, color: '#7c3aed' };
afterEach(() => { act(() => hideBlockHover()); vi.useRealTimers(); });

const rest = (d: BlockDetails) => {
  vi.useFakeTimers();
  render(<BlockHoverCard />);
  act(() => { showBlockHover(d, 10, 10); vi.advanceTimersByTime(HOVER_DELAY_MS); });
  return screen.getByRole('tooltip');
};

describe('Planner — the card on a block: what is wrong with it', () => {
  it('lists the problems first, worst first, each with its own icon and colour — red then amber', () => {
    const card = rest({ ...lesson, problems: [
      { tone: 'red', text: 'Lea has left.' }, { tone: 'amber', text: 'Needs a subject' },
    ] });
    const lines = [...card.querySelectorAll('svg')].map(svg => {
      const line = svg.parentElement as HTMLElement;
      return [line.textContent, svg.getAttribute('data-icon'), line.style.color];
    });
    expect(lines).toEqual([['Lea has left.', 'triangle-exclamation', 'rgb(185, 28, 28)'], ['Needs a subject', 'circle-exclamation', 'rgb(180, 83, 9)']]);
    expect(card.textContent!.indexOf('Lea has left.')).toBeLessThan(card.textContent!.indexOf('Nursery 1'));
  });

  it('shows no problem lines for a block with nothing wrong', () => {
    const card = rest({ ...lesson, problems: [] });
    expect(card.querySelectorAll('svg')).toHaveLength(0);
    expect(card.textContent).toContain('Maths');
  });
});
