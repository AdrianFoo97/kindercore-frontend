import { describe, it, expect } from 'vitest';
import { appliedBranch, branchChanged, branchFormProblem } from '../../pages/branches/branchForm';
import {
  TIME_OPTIONS, formatDays, formatOpeningHours, hoursDraftOf, hoursDraftProblem, storedHours, timeOptionsFor, type HoursDraft,
} from '../../pages/branches/branchHours';
import { withMapsLink } from '../../utils/mapsLink';
import type { CompanyBranch } from '../../types/index';

// The Add / Edit branch pop-up's rules (Settings → Company → Branches; requirement docs/requirements/branches.md):
// what Add / Done leaves in the list, why Add / Done is off, and how a branch's opening hours read in the list.
// Stored hours never change unless the hours were edited (BR-BRANCH-12).

const SKUDAI: CompanyBranch = withMapsLink({ id: 'b1', name: 'Skudai', address: '1 Jalan Skudai', openDays: [0, 1, 2, 3], openMinute: 540, closeMinute: 720 });
/** Hours set before days could be picked: times only, no days stored. */
const TIMES_ONLY: CompanyBranch = withMapsLink({ id: 'b2', name: 'Bukit Indah', address: '12 Jalan Indah 1', openDays: null, openMinute: 420, closeMinute: 1140 });
const draft = (patch: Partial<HoursDraft> = {}): HoursDraft => ({ on: true, days: [0, 1, 2, 3, 4], open: 420, close: 1140, ...patch });

describe('Branch pop-up — what Add / Done leaves in the list', () => {
  it('a branch with only times stored keeps its days unset when its hours aren’t touched — and reads “Every day”', () => {
    const after = appliedBranch(TIMES_ONLY, 'Bukit Indah', '12 Jalan Indah 1', hoursDraftOf(TIMES_ONLY));
    expect(after.openDays).toBeNull(); // not silently turned into Mon–Sun (or Mon–Fri) on the next save
    expect(after).toEqual(TIMES_ONLY);
    expect(hoursDraftOf(TIMES_ONLY)).toEqual({ on: true, days: [0, 1, 2, 3, 4, 5, 6], open: 420, close: 1140 });
    expect(formatOpeningHours(TIMES_ONLY)).toBe('Every day · 7 AM–7 PM');
  });

  it('a renamed branch keeps its id and its opening hours, so its classes stay with it', () => {
    const after = appliedBranch(SKUDAI, '  Skudai Jaya ', '1 Jalan Skudai', hoursDraftOf(SKUDAI));
    expect(after).toEqual({ ...SKUDAI, name: 'Skudai Jaya' });
  });

  it('a changed address gets a fresh Google Maps link; name and address are saved without stray spaces', () => {
    const after = appliedBranch(SKUDAI, 'Skudai', '  9 Jalan Jaya ', hoursDraftOf(SKUDAI));
    expect(after.address).toBe('9 Jalan Jaya');
    expect(after.mapsUrl).toBe('https://www.google.com/maps/search/?api=1&query=9%20Jalan%20Jaya');
    expect(after.id).toBe('b1');
  });

  it('turning a branch’s hours off stores no days and no times at all', () => {
    const after = appliedBranch(SKUDAI, 'Skudai', '1 Jalan Skudai', { ...hoursDraftOf(SKUDAI), on: false });
    expect(after).toMatchObject({ id: 'b1', openDays: null, openMinute: null, closeMinute: null });
    expect(formatOpeningHours(after)).toBeNull();
  });

  it('a new branch with hours left off has none; with hours on, its days are stored in week order', () => {
    expect(appliedBranch(null, 'Tebrau', '3 Jalan Tebrau', hoursDraftOf({}))).toEqual(withMapsLink({ name: 'Tebrau', address: '3 Jalan Tebrau' }));
    const withHours = appliedBranch(null, 'Tebrau', '3 Jalan Tebrau', draft({ days: [4, 0, 2], open: 450, close: 1080 }));
    expect(withHours).toMatchObject({ name: 'Tebrau', openDays: [0, 2, 4], openMinute: 450, closeMinute: 1080 });
    expect(withHours.id).toBeUndefined(); // the server gives the id on save
  });

  it('changing only the hours keeps the name, address and id', () => {
    const after = appliedBranch(SKUDAI, 'Skudai', '1 Jalan Skudai', { ...hoursDraftOf(SKUDAI), close: 1020 });
    expect(after).toEqual({ ...SKUDAI, closeMinute: 1020 });
  });

  it('Done with nothing changed counts as no change; any edit, or a new branch, does', () => {
    expect(branchChanged(SKUDAI, appliedBranch(SKUDAI, 'Skudai', '1 Jalan Skudai', hoursDraftOf(SKUDAI)))).toBe(false);
    expect(branchChanged(TIMES_ONLY, appliedBranch(TIMES_ONLY, 'Bukit Indah', '12 Jalan Indah 1', hoursDraftOf(TIMES_ONLY)))).toBe(false);
    expect(branchChanged(SKUDAI, appliedBranch(SKUDAI, 'Skudai Jaya', '1 Jalan Skudai', hoursDraftOf(SKUDAI)))).toBe(true);
    expect(branchChanged(SKUDAI, appliedBranch(SKUDAI, 'Skudai', '1 Jalan Skudai', { ...hoursDraftOf(SKUDAI), days: [0, 1, 2, 3, 4] }))).toBe(true);
    expect(branchChanged(null, appliedBranch(null, 'Tebrau', '3 Jalan Tebrau', hoursDraftOf({})))).toBe(true);
  });
});

describe('Branch pop-up — why Add / Done is off', () => {
  it('names the first thing missing: the name, then the address, then the hours — and nothing once all is right', () => {
    const noDays = draft({ days: [] });
    expect(branchFormProblem('', '', noDays)).toBe('Add the branch name.');
    expect(branchFormProblem('   ', '1 Jalan Skudai', draft())).toBe('Add the branch name.');
    expect(branchFormProblem('Skudai', '', noDays)).toBe('Add the address.');
    expect(branchFormProblem('Skudai', '  ', draft())).toBe('Add the address.');
    expect(branchFormProblem('Skudai', '1 Jalan Skudai', noDays)).toBe('Pick at least one opening day.');
    expect(branchFormProblem('Skudai', '1 Jalan Skudai', draft({ open: 600, close: 600 }))).toBe('Closing time must be after opening time.');
    expect(branchFormProblem('Skudai', '1 Jalan Skudai', draft({ open: 600, close: 540 }))).toBe('Closing time must be after opening time.');
    expect(branchFormProblem('Skudai', '1 Jalan Skudai', draft())).toBeNull();
  });

  it('hours turned off are never a problem, whatever was picked before turning them off', () => {
    const off = draft({ on: false, days: [], open: 600, close: 540 });
    expect(hoursDraftProblem(off)).toBeNull();
    expect(branchFormProblem('Skudai', '1 Jalan Skudai', off)).toBeNull();
    expect(storedHours(off)).toEqual({ openDays: null, openMinute: null, closeMinute: null });
  });

  it('turning hours on for a branch without any starts at Mon–Fri, 7 AM–7 PM; one with hours starts at exactly its own', () => {
    expect(hoursDraftOf({})).toEqual({ on: false, days: [0, 1, 2, 3, 4], open: 420, close: 1140 });
    expect(hoursDraftOf(SKUDAI)).toEqual({ on: true, days: [0, 1, 2, 3], open: 540, close: 720 });
  });
});

describe('Branch opening hours — how they read in the list', () => {
  it('writes days as people read them: runs with a dash, pairs and singles with commas, all seven as “Every day”', () => {
    expect(formatDays([0, 1, 2, 3, 4])).toBe('Mon–Fri');
    expect(formatDays([5, 6])).toBe('Sat, Sun');
    expect(formatDays([0, 2, 4])).toBe('Mon, Wed, Fri');
    expect(formatDays([0, 1, 2, 3, 4, 6])).toBe('Mon–Fri, Sun');
    expect(formatDays([0, 1, 2, 3, 4, 5, 6])).toBe('Every day');
    expect(formatDays([0, 1])).toBe('Mon, Tue');
    expect(formatDays([3])).toBe('Thu');
    expect(formatDays([4, 2, 3, 3, 0])).toBe('Mon, Wed–Fri'); // any order, a day twice counts once
  });

  it('shows days and times on one line — or nothing when the branch has no hours', () => {
    expect(formatOpeningHours(SKUDAI)).toBe('Mon–Thu · 9 AM–12 PM');
    expect(formatOpeningHours({ openDays: [0, 1, 2, 3, 4, 5], openMinute: 450, closeMinute: 1080 })).toBe('Mon–Sat · 7:30 AM–6 PM');
    expect(formatOpeningHours({ openDays: [0, 2] })).toBe('Mon, Wed');
    expect(formatOpeningHours({})).toBeNull();
    expect(formatOpeningHours({ openDays: [], openMinute: null, closeMinute: null })).toBeNull();
    expect(formatOpeningHours(null)).toBeNull();
    expect(formatOpeningHours(undefined)).toBeNull();
  });

  it('offers times every quarter hour from 5 AM to 11 PM (73 of them) — plus a stored time off that grid (7:50), never shown as another', () => {
    expect(TIME_OPTIONS[0]).toBe(300);
    expect(TIME_OPTIONS[TIME_OPTIONS.length - 1]).toBe(1380);
    expect(TIME_OPTIONS).toHaveLength(73);
    expect(TIME_OPTIONS.every((t, i) => i === 0 || t - TIME_OPTIONS[i - 1] === 15)).toBe(true);
    expect(timeOptionsFor(435)).toEqual(TIME_OPTIONS); // 7:15 is on the grid now
    const offGrid = timeOptionsFor(470);
    expect(offGrid).toContain(470);
    expect(offGrid).toHaveLength(TIME_OPTIONS.length + 1);
    expect(offGrid.slice(offGrid.indexOf(470) - 1, offGrid.indexOf(470) + 2)).toEqual([465, 470, 480]); // in time order
  });
});
