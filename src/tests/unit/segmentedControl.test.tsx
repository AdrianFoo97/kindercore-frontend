import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SegmentedControl from '../../components/common/SegmentedControl.js';

// The iOS-style segmented control (e.g. the Leaderboard's This month / Last month): each segment is at least 44 high
// on a phone — the touch-target minimum — and keeps the desktop's compact 36 on a wider screen (UI-CONVENTIONS §5).

const DESKTOP = window.innerWidth;
afterEach(() => { window.innerWidth = DESKTOP; });

const heights = () => {
  render(
    <SegmentedControl ariaLabel="Month" value="current" onChange={() => {}}
      segments={[{ key: 'current', label: 'This month' }, { key: 'previous', label: 'Last month' }]} />,
  );
  return screen.getAllByRole('tab').map(t => t.style.minHeight);
};

describe('Segmented control — segment height', () => {
  it('makes each segment 44 high on a phone (390 wide)', () => {
    window.innerWidth = 390;
    expect(heights()).toEqual(['44px', '44px']);
  });

  it('keeps each segment 36 high on a wider screen', () => {
    window.innerWidth = 1280;
    expect(heights()).toEqual(['36px', '36px']);
  });
});
