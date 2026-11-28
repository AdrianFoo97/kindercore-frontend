import { describe, it, expect } from 'vitest';
import { filterPoints, positionsIn, quadrantOf, quadrantText, toPixel } from '../../pages/appraisals/analysis/appraisalGrid';

// HRMS → Appraisal analysis: the grid's corners, positions on screen and filters.

describe('Appraisal analysis — the grid', () => {
  it('splits staff into four corners at the High Performer mark, and says each in words', () => {
    expect(quadrantOf(80, 80, 80)).toBe('both'); // at the mark counts
    expect(quadrantOf(90, 40, 80)).toBe('xOnly');
    expect(quadrantOf(40, 90, 80)).toBe('yOnly');
    expect(quadrantOf(10, 10, 80)).toBe('neither');
    expect(quadrantText('xOnly', 'Teaching', 'Teamwork')).toBe('Strong on Teaching');
    expect(quadrantText('neither', 'Teaching', 'Teamwork')).toBe('Room to grow on both');
  });

  it('places a score along an axis — Y counts up from the bottom, out-of-range scores stay on the grid', () => {
    expect(toPixel(50, 200)).toBe(100);
    expect(toPixel(100, 200, true)).toBe(0);
    expect(toPixel(120, 200)).toBe(200);
  });

  it('filters by branch and position, and lists the positions present', () => {
    const pts = [
      { name: 'Amy', branchIds: ['a'], position: 'Junior EI' },
      { name: 'Ben', branchIds: ['a', 'b'], position: 'Senior EI' },
      { name: 'Cat', branchIds: ['b'], position: null },
    ];
    expect(filterPoints(pts, { branchId: 'b', position: null }).map(p => p.name)).toEqual(['Ben', 'Cat']);
    expect(filterPoints(pts, { branchId: 'a', position: 'Senior EI' }).map(p => p.name)).toEqual(['Ben']);
    expect(positionsIn(pts)).toEqual(['Junior EI', 'Senior EI']);
  });
});
