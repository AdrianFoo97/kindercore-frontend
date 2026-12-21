import { useEffect, useRef, useState } from 'react';
import type { Package } from '../types/index.js';

// A student's package for a year: the one rule the student form, Change package and Edit enrolment period share.
// What a package select shows is always what it holds: a native select holding a value it has no option for shows its
// first option instead, and saves the one it holds (the 3Y/4Y bug, 2026-12-21).

/** The child's class age in a package year: that year minus the birth year, plus any class-age offset. 0 without a DOB. */
export function ageInYear(dob: string | null | undefined, year: number, offset = 0): number {
  return dob ? year - new Date(dob).getFullYear() + offset : 0;
}

/** The packages to list: those for that age (or all of the year's when none is), and always the one held. */
export function packagesForAge(packages: Package[], age: number, heldId = ''): Package[] {
  const forAge = packages.filter(p => p.age === age);
  if (forAge.length === 0) return packages;
  const held = packages.find(p => p.id === heldId);
  return held && !forAge.includes(held) ? [held, ...forAge] : forAge;
}

/**
 * The package after the year or age changed: the one held if it is for that age; else the same programme at that age;
 * else none. Never another programme or age.
 */
export function followPackage(packages: Package[], heldId: string, programme: string | null | undefined, age: number): Package | null {
  const held = packages.find(p => p.id === heldId);
  if (held && held.age === age) return held;
  return (programme ? packages.find(p => p.programme === programme && p.age === age) : undefined) ?? null;
}

/** Why Save is off for the package, or null: still loading is not a reason. */
export function packageProblem(ready: boolean, packages: Package[], heldId: string, failed = false): string | null {
  if (failed) return 'Couldn’t load the packages.';
  if (!ready) return null;
  if (packages.length === 0) return 'Choose a year with packages.';
  return packages.some(p => p.id === heldId) ? null : 'Choose a package.';
}

/** The year list, always holding the year chosen. */
export function yearsWith(years: number[], year: number): number[] {
  return years.includes(year) ? years : [...years, year].sort((a, b) => a - b);
}

/**
 * Moves the held package when the year or the age changes, and says so in a quiet line under the box. On opening nothing
 * moves: a package on record stays, and one not in the year's list is left for the user to choose (Save is off till
 * then). Only a form opening with none (Change package, a new sibling) gets a starting pick. `ready` once the year's packages have loaded and the form has its starting
 * values. Returns the line, a way to clear it (a pick by hand), and a way to start again as on opening (Cancel, after
 * putting back what was on record).
 */
export function useFollowPackage(opts: {
  ready: boolean; packages: Package[]; year: number; age: number; heldId: string;
  programme: string | null | undefined; pick: (pkg: Package | null) => void;
  /** Whether a change of age moves it too (false where the age is set on another tab, out of the package's sight). */
  followAge?: boolean;
}): [string | null, () => void, () => void] {
  const { ready, packages, year, age, heldId, programme, pick, followAge = true } = opts;
  const [note, setNote] = useState<string | null>(null);
  const last = useRef<string | null>(null);
  // The programme of the package last held, so a year change keeps what was picked by hand (its id isn't in the new list).
  const heldProgramme = useRef<string | null>(null);
  useEffect(() => {
    const held = packages.find(p => p.id === heldId);
    if (held) heldProgramme.current = held.programme;
  }, [packages, heldId]);
  const key = followAge ? `${year}:${age}` : String(year);
  useEffect(() => {
    // No age yet (a new sibling's DOB not typed, or half typed): wait, so the first real age counts as opening.
    if (!ready || age <= 0 || last.current === key) return;
    const opening = last.current === null;
    last.current = key;
    if (opening && heldId) {
      setNote(packages.length > 0 && !packages.some(p => p.id === heldId) ? `Their package isn’t in the ${year} list. Choose one.` : null);
      return;
    }
    const want = heldProgramme.current ?? programme;
    const next = followPackage(packages, heldId, want, age);
    if (next?.id !== heldId) pick(next);
    setNote(next
      ? (opening || next.id === heldId ? null : `Changed to the ${next.year} package for age ${next.age}.`)
      : (want && packages.length > 0 ? `No ${year} ${want} package for age ${age}. Choose another.` : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);
  return [note, () => setNote(null), () => { last.current = null; setNote(null); }];
}
