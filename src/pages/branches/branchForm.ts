// The Add / Edit branch pop-up's rules (BranchFormModal): what Add / Done leaves in the list, and why it's off.
// Stored hours are never changed unless the hours were edited (BR-BRANCH-12). Pure, unit-tested.

import type { CompanyBranch } from '../../types/index.js';
import { withMapsLink } from '../../utils/mapsLink.js';
import { hoursDraftOf, hoursDraftProblem, storedHours, type HoursDraft } from './branchHours.js';

const sameHours = (a: HoursDraft, b: HoursDraft) => JSON.stringify(storedHours(a)) === JSON.stringify(storedHours(b));

/** The branch as Add / Done leaves it. Keeps its id (its classes stay with it); untouched hours stay exactly as stored. */
export function appliedBranch(original: CompanyBranch | null, name: string, address: string, hours: HoursDraft): CompanyBranch {
  const base: CompanyBranch = original ?? { name: '', address: '' };
  const hoursChanged = !sameHours(hours, hoursDraftOf(base));
  return withMapsLink({ ...base, name: name.trim(), address: address.trim(), ...(hoursChanged ? storedHours(hours) : {}) });
}

/** Why Add / Done is off (null = ready). */
export function branchFormProblem(name: string, address: string, hours: HoursDraft): string | null {
  if (!name.trim()) return 'Add the branch name.';
  if (!address.trim()) return 'Add the address.';
  return hoursDraftProblem(hours);
}

/** Did Add / Done change anything? (Done with nothing changed leaves the list — and its Save bar — alone.) */
export const branchChanged = (before: CompanyBranch | null, after: CompanyBranch): boolean =>
  !before || JSON.stringify(before) !== JSON.stringify(after);
