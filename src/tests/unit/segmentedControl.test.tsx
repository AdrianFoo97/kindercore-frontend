import { describe, it, expect, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import SegmentedControl from '../../components/common/SegmentedControl.js';

// The iOS-style segmented control (e.g. the Leaderboard's This month / All time): each segment is at least 44 high
// on a phone — the touch-target minimum — and keeps the desktop's compact 36 on a wider screen (UI-CONVENTIONS §5).

const DESKTOP = window.innerWidth;
afterEach(() => { window.innerWidth = DESKTOP; });

const heights = () => {
  render(
    <SegmentedControl ariaLabel="Period" value="current" onChange={() => {}}
      segments={[{ key: 'current', label: 'This month' }, { key: 'all', label: 'All time' }]} />,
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

describe('Segmented control — the sliding thumb (UI-CONVENTIONS §5)', () => {
  function Period() {
    const [value, setValue] = useState<'current' | 'all'>('current');
    return <SegmentedControl<'current' | 'all'> ariaLabel="Period" value={value} onChange={setValue}
      segments={[{ key: 'current', label: 'This month' }, { key: 'all', label: 'All time' }]} />;
  }
  const thumb = () => document.querySelector('[data-thumb]') as HTMLElement;

  it('draws the chosen segment on one white thumb, hidden from screen readers, that slides to a new choice — the segments themselves stay clear', () => {
    render(<Period />);
    expect(thumb().getAttribute('aria-hidden')).toBe('true');
    expect(thumb().style.width).toBe('calc(0.5 * (100% - 4px - 2px))'); // half, less the padding and the gap (jsdom's form)
    expect(thumb().style.transform).toBe('translateX(calc(0 * (100% + 2px)))');
    expect(screen.getAllByRole('tab').map(t => t.style.background)).toEqual(['transparent', 'transparent']);
    fireEvent.click(screen.getByRole('tab', { name: 'All time' }));
    expect(thumb().style.transform).toBe('translateX(calc(1 * (100% + 2px)))');
    expect(thumb().style.transition).toMatch(/^transform 240ms/);
    expect(screen.getByRole('tab', { name: 'All time' }).getAttribute('aria-selected')).toBe('true');
  });
});

// The staff app's pill switch (Timetable's Schedule / Planner, v4-tabs/timetable SPEC): the chosen label is always plum,
// whatever accent a page passes; every other use keeps the page's accent.
describe('Segmented control — the staff app’s pill switch', () => {
  const chosenColour = (props: { accent?: string; tone?: 'staff' }) => {
    const r = render(<SegmentedControl ariaLabel="Schedule or planner" value="schedule" onChange={() => {}} {...props}
      segments={[{ key: 'schedule', label: 'Schedule' }, { key: 'planner', label: 'Planner' }]} />);
    const colour = screen.getByRole('tab', { name: 'Schedule' }).style.color;
    r.unmount();
    return colour;
  };

  it('shows the chosen label in plum in the staff look, whatever accent the page passes — elsewhere in the page’s accent', () => {
    expect(chosenColour({ tone: 'staff', accent: '#ef4444' })).toBe('rgb(46, 16, 101)');
    expect(chosenColour({ tone: 'staff' })).toBe('rgb(46, 16, 101)');
    expect(chosenColour({ accent: '#ef4444' })).toBe('rgb(239, 68, 68)');
    expect(chosenColour({})).toBe('rgb(15, 23, 42)');
  });
});
