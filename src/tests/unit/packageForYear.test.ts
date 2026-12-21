import { describe, it, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import type { Package, Programme } from '../../types/index.js';
import { ageInYear, followPackage, packageProblem, packagesForAge, useFollowPackage, yearsWith } from '../../pages/packageForYear.js';

// A student's package for a year, on its own (pages/packageForYear.ts; UI-CONVENTIONS "A select never shows an option it
// doesn't hold"): the child's age in a package year, the list to show, which package follows a year change, why Save is
// off, the year list, and the hook the three package forms share. The 3Y/4Y bug (2026-12-21): Year set to 2027 showed
// "Full Day (4Y)" while the form still held the 3Y package, and Save kept 3Y.

const pkg = (year: number, programme: Programme, age: number, price = 700): Package =>
  ({ id: `${year}-${programme}-${age}`, year, programme, age, name: `${year} ${programme} (${age}Y)`, price, updatedAt: '' });
const FD3_26 = pkg(2026, 'Full Day', 3);
const FD4_26 = pkg(2026, 'Full Day', 4);
const HD3_26 = pkg(2026, 'Half Day', 3, 500);
const HE3_26 = pkg(2026, 'Half Day + Enrichment', 3, 600);
const FD3_27 = pkg(2027, 'Full Day', 3, 750);
const FD4_27 = pkg(2027, 'Full Day', 4, 900);
const HD4_27 = pkg(2027, 'Half Day', 4, 550);
const Y2026 = [FD3_26, FD4_26, HD3_26, HE3_26];
const Y2027 = [FD3_27, FD4_27, HD4_27];

describe('A package year — the child’s age, the list and the follow', () => {
  it('works out the child’s age in the package year from the birth year, plus a class-age offset, and 0 with no date of birth', () => {
    expect(ageInYear('2023-03-01', 2026)).toBe(3);
    expect(ageInYear('2023-03-01', 2027)).toBe(4);
    expect(ageInYear('2023-03-01', 2027, 1)).toBe(5);
    expect(ageInYear('2023-03-01', 2027, -1)).toBe(3);
    expect([ageInYear(null, 2027), ageInYear(undefined, 2027), ageInYear('', 2027)]).toEqual([0, 0, 0]);
  });

  it('lists the year’s packages for that age, and always the one held, first — or the whole year when none is for that age', () => {
    expect(packagesForAge(Y2027, 4)).toEqual([FD4_27, HD4_27]);
    expect(packagesForAge(Y2027, 4, FD3_27.id)).toEqual([FD3_27, FD4_27, HD4_27]);
    expect(packagesForAge(Y2027, 4, FD4_27.id)).toEqual([FD4_27, HD4_27]);
    expect(packagesForAge(Y2027, 9, FD3_27.id)).toEqual(Y2027);
    // A held package from another year isn't in this year's list: nothing is made up.
    expect(packagesForAge(Y2027, 4, FD3_26.id)).toEqual([FD4_27, HD4_27]);
    expect(packagesForAge([], 4, FD3_26.id)).toEqual([]);
  });

  it('follows to the same programme at the new age — keeps one already for that age — and never to another programme or age', () => {
    expect(followPackage(Y2027, FD3_26.id, 'Full Day', 4)).toBe(FD4_27);
    expect(followPackage(Y2027, FD4_27.id, 'Full Day', 4)).toBe(FD4_27);
    expect(followPackage(Y2027, HD3_26.id, 'Half Day', 4)).toBe(HD4_27);
    expect(followPackage(Y2027, FD3_27.id, 'Full Day', 4)).toBe(FD4_27);
    expect(followPackage(Y2027, HE3_26.id, 'Half Day + Enrichment', 4)).toBeNull();
    expect(followPackage(Y2027, FD3_26.id, 'Full Day', 6)).toBeNull();
    expect(followPackage(Y2027, '', null, 4)).toBeNull();
    expect(followPackage([], FD3_26.id, 'Full Day', 4)).toBeNull();
  });

  it('says why Save is off: the packages didn’t load, the year has none, or no package of the year is held — and nothing while loading', () => {
    expect(packageProblem(false, [], '', true)).toBe('Couldn’t load the packages.');
    expect(packageProblem(true, Y2027, FD4_27.id, true)).toBe('Couldn’t load the packages.');
    expect(packageProblem(false, [], '')).toBeNull();
    expect(packageProblem(true, [], FD3_26.id)).toBe('Choose a year with packages.');
    expect(packageProblem(true, Y2027, '')).toBe('Choose a package.');
    expect(packageProblem(true, Y2027, FD3_26.id)).toBe('Choose a package.');
    expect(packageProblem(true, Y2027, FD4_27.id)).toBeNull();
  });

  it('always lists the year chosen, in order, without repeating it', () => {
    expect(yearsWith([2025, 2026, 2027], 2026)).toEqual([2025, 2026, 2027]);
    expect(yearsWith([2025, 2026, 2027], 2023)).toEqual([2023, 2025, 2026, 2027]);
    expect(yearsWith([2025, 2026, 2027], 2029)).toEqual([2025, 2026, 2027, 2029]);
  });
});

type Props = { ready: boolean; packages: Package[]; year: number; age: number; programme?: string | null; followAge?: boolean };
/** A form holding a package, as the student forms do: `pick` changes what it holds; `choose` is a pick by hand. */
function form(initial: Props & { held: string }) {
  const { held, ...props } = initial;
  return renderHook((p: Props) => {
    const [heldId, setHeld] = useState(held);
    const [note, clear, reopen] = useFollowPackage({ programme: null, ...p, heldId, pick: next => setHeld(next?.id ?? '') });
    return { heldId, note, clear, reopen, choose: setHeld };
  }, { initialProps: props });
}

describe('A package form — following the year (useFollowPackage)', () => {
  it('never moves the package held on opening, and says nothing when it is in the year’s list', () => {
    const f = form({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day', held: FD3_26.id });
    expect([f.result.current.heldId, f.result.current.note]).toEqual([FD3_26.id, null]);
  });

  it('keeps a held package that isn’t in the year’s list on opening, and says to choose one', () => {
    const f = form({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day', held: FD3_26.id });
    expect([f.result.current.heldId, f.result.current.note]).toEqual([FD3_26.id, 'Their package isn’t in the 2027 list. Choose one.']);
  });

  it('gives a form opening with nothing held a starting pick — the same programme at the child’s age — quietly', () => {
    const f = form({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day', held: '' });
    expect([f.result.current.heldId, f.result.current.note]).toEqual([FD4_27.id, null]);
    const none = form({ ready: true, packages: Y2027, year: 2027, age: 4, programme: null, held: '' });
    expect([none.result.current.heldId, none.result.current.note]).toEqual(['', null]);
  });

  it('moves to the new year’s package for the age when the year changes, and says so (the 3Y/4Y bug)', () => {
    const f = form({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day', held: FD3_26.id });
    f.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day' });
    expect([f.result.current.heldId, f.result.current.note]).toEqual([FD4_27.id, 'Changed to the 2027 package for age 4.']);
  });

  it('empties the package, saying why, when the new year has nothing in that programme for the age — never another programme', () => {
    const f = form({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Half Day + Enrichment', held: HE3_26.id });
    f.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Half Day + Enrichment' });
    expect([f.result.current.heldId, f.result.current.note]).toEqual(['', 'No 2027 Half Day + Enrichment package for age 4. Choose another.']);
  });

  it('empties it quietly for a year with no packages, and finds the programme again in the next year chosen', () => {
    const f = form({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day', held: FD3_26.id });
    f.rerender({ ready: true, packages: [], year: 2028, age: 5, programme: 'Full Day' });
    expect([f.result.current.heldId, f.result.current.note]).toEqual(['', null]);
    f.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day' });
    expect([f.result.current.heldId, f.result.current.note]).toEqual([FD4_27.id, 'Changed to the 2027 package for age 4.']);
  });

  it('follows the programme picked by hand, not the one on record, and a pick by hand clears the line', () => {
    const f = form({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day', held: FD3_26.id });
    act(() => f.result.current.choose(HD3_26.id));
    f.rerender({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day' });
    f.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day' });
    expect([f.result.current.heldId, f.result.current.note]).toEqual([HD4_27.id, 'Changed to the 2027 package for age 4.']);
    act(() => f.result.current.clear());
    expect(f.result.current.note).toBeNull();
  });

  it('waits for the year’s packages: a year change while they load moves the package once they are in', () => {
    const f = form({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day', held: FD3_26.id });
    f.rerender({ ready: false, packages: [], year: 2027, age: 4, programme: 'Full Day' });
    expect(f.result.current.heldId).toBe(FD3_26.id);
    f.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day' });
    expect(f.result.current.heldId).toBe(FD4_27.id);
  });

  it('waits while there is no age yet (a sibling’s date of birth not typed), then treats the first real age as opening', () => {
    const f = form({ ready: true, packages: Y2027, year: 2027, age: 0, programme: 'Full Day', held: '' });
    expect(f.result.current.heldId).toBe('');
    f.rerender({ ready: true, packages: Y2027, year: 2027, age: -2, programme: 'Full Day' });
    expect(f.result.current.heldId).toBe('');
    f.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day' });
    expect([f.result.current.heldId, f.result.current.note]).toEqual([FD4_27.id, null]);
  });

  it('moves on a change of age too by default (a new sibling), but with followAge off only a year change moves it', () => {
    const sibling = form({ ready: true, packages: Y2027, year: 2027, age: 3, programme: 'Full Day', held: FD3_27.id });
    sibling.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day' });
    expect([sibling.result.current.heldId, sibling.result.current.note]).toEqual([FD4_27.id, 'Changed to the 2027 package for age 4.']);
    const student = form({ ready: true, packages: Y2027, year: 2027, age: 3, programme: 'Full Day', held: FD3_27.id, followAge: false });
    student.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day', followAge: false });
    expect([student.result.current.heldId, student.result.current.note]).toEqual([FD3_27.id, null]);
    student.rerender({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day', followAge: false });
    expect(student.result.current.heldId).toBe(FD3_26.id);
  });

  it('after reopen() treats the next run as opening: a package put back that isn’t in its year’s list stays, with the note', () => {
    // On record: a 2026 package that is no longer in the 2026 list (e.g. it was replaced).
    const OLD = pkg(2026, 'Full Day', 3);
    OLD.id = 'retired-fd3';
    const f = form({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day', held: OLD.id });
    expect(f.result.current.heldId).toBe(OLD.id);
    f.rerender({ ready: true, packages: Y2027, year: 2027, age: 4, programme: 'Full Day' });
    expect(f.result.current.heldId).toBe(FD4_27.id);
    // Cancel: what was on record is put back, then the form starts again as on opening.
    act(() => { f.result.current.choose(OLD.id); f.result.current.reopen(); });
    f.rerender({ ready: true, packages: Y2026, year: 2026, age: 3, programme: 'Full Day' });
    expect([f.result.current.heldId, f.result.current.note]).toEqual([OLD.id, 'Their package isn’t in the 2026 list. Choose one.']);
  });
});
