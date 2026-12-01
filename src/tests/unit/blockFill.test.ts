import { describe, it, expect } from 'vitest';
import { blockEdge, blockFill } from '../../utils/blockFill.js';

// How a timetable block is filled — the one look for the Planner week, the staff day grid and Next up
// (task-categories.md BR-TCAT-18, AC-TCAT-17; item-colours.md AC-COLOUR-13): a task is striped, a lesson is a plain
// wash, so a green lunch never looks like a green Malay lesson.

describe('Timetable blocks — a task never looks like a lesson', () => {
  it('fills a lesson with a plain light wash of its colour, and a task of the same colour with diagonal stripes', () => {
    const lesson = blockFill('#22c55e', false);
    const task = blockFill('#22c55e', true);
    expect(lesson).toBe('color-mix(in srgb, #22c55e 16%, white)');
    expect(task).toBe('repeating-linear-gradient(135deg, color-mix(in srgb, #22c55e 10%, white) 0 6px, color-mix(in srgb, #22c55e 24%, white) 6px 12px)');
    expect(task).not.toBe(lesson);
  });

  it('gives a task’s edge bar (Next up) diagonal dashes and a lesson’s a solid colour', () => {
    expect(blockEdge('#ef4444', false)).toBe('#ef4444');
    expect(blockEdge('#ef4444', true)).toBe('repeating-linear-gradient(135deg, #ef4444 0 4px, color-mix(in srgb, #ef4444 35%, white) 4px 8px)');
  });

  it('accepts a colour in capitals, and falls back to a quiet wash for anything that isn’t a 6-digit colour code', () => {
    expect(blockFill('#22C55E', true)).toContain('repeating-linear-gradient');
    for (const bad of ['green', '#2c5', '#22c55e80', '', 'url(x)']) {
      expect(blockFill(bad, true), bad).toBe('#f5f3ff');
      expect(blockFill(bad, false), bad).toBe('#f5f3ff');
      expect(blockEdge(bad, true), bad).toBe('#f5f3ff');
    }
  });
});
