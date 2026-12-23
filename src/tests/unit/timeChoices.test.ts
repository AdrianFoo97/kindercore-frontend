import { describe, it, expect } from 'vitest';
import { TIME_CHOICES, TIME_STEP_MINUTES, timeChoicesWith } from '../../utils/timeChoices';

// Every hours picker (working hours, class hours, task windows, new hires, branch opening hours, the Planner's Details)
// offers one list of times, in quarter hours (BR-PLAN-112, 114; AC-PLAN-145, 146).

describe('Hours pickers — the times offered', () => {
  it('offers 6 AM to 9 PM every quarter hour — 61 times, 8:15 AM and 8:45 AM among them', () => {
    expect(TIME_STEP_MINUTES).toBe(15);
    expect(TIME_CHOICES.length).toBe(61);
    expect([TIME_CHOICES[0], TIME_CHOICES[1], TIME_CHOICES[TIME_CHOICES.length - 1]]).toEqual([360, 375, 1260]);
    expect(TIME_CHOICES.every((t, i) => i === 0 || t - TIME_CHOICES[i - 1] === 15)).toBe(true);
    expect([495, 525].every(t => TIME_CHOICES.includes(t))).toBe(true);
  });

  it('keeps a time already set off the quarter hour choosable, in order — never changing it to the nearest one', () => {
    const list = timeChoicesWith(470); // 7:50 AM, set before
    expect(list.length).toBe(62);
    expect(list.slice(list.indexOf(470) - 1, list.indexOf(470) + 2)).toEqual([465, 470, 480]);
    expect(timeChoicesWith(1290)).toContain(1290); // 9:30 PM, past the list's end
    expect(timeChoicesWith(1290).slice(-1)).toEqual([1290]);
  });

  it('adds nothing for an on-grid time or no time, and never changes the shared list', () => {
    expect(timeChoicesWith(480)).toEqual([...TIME_CHOICES]);
    expect(timeChoicesWith(495)).toEqual([...TIME_CHOICES]);
    expect(timeChoicesWith(null)).toEqual([...TIME_CHOICES]);
    expect(timeChoicesWith(undefined)).toEqual([...TIME_CHOICES]);
    timeChoicesWith(470).push(1);
    expect(TIME_CHOICES.length).toBe(61);
  });
});
