import { describe, it, expect } from 'vitest';
import { TIME_CHOICES, timeChoicesWith } from '../../utils/timeChoices';

// Every hours picker (working hours, class hours, task windows, new hires, the Planner's Details) offers one list of times.

describe('Hours pickers — the times offered', () => {
  it('offers 6 AM to 9 PM every half hour', () => {
    expect(TIME_CHOICES.length).toBe(31);
    expect([TIME_CHOICES[0], TIME_CHOICES[1], TIME_CHOICES[TIME_CHOICES.length - 1]]).toEqual([360, 390, 1260]);
  });

  it('keeps a time already set off the half hour choosable, in order — never changing it to the nearest one', () => {
    const list = timeChoicesWith(495); // 8:15 AM
    expect(list.length).toBe(32);
    expect(list.slice(list.indexOf(495) - 1, list.indexOf(495) + 2)).toEqual([480, 495, 510]);
    expect(timeChoicesWith(1290)).toContain(1290); // 9:30 PM, past the list's end
    expect(timeChoicesWith(1290).slice(-1)).toEqual([1290]);
  });

  it('adds nothing for an on-grid time or no time, and never changes the shared list', () => {
    expect(timeChoicesWith(480)).toEqual([...TIME_CHOICES]);
    expect(timeChoicesWith(null)).toEqual([...TIME_CHOICES]);
    expect(timeChoicesWith(undefined)).toEqual([...TIME_CHOICES]);
    timeChoicesWith(495).push(1);
    expect(TIME_CHOICES.length).toBe(31);
  });
});
