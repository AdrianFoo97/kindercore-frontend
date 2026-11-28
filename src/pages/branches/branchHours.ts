// A branch's opening days and hours (Settings → Working day). Nothing is
// planned while the branch is closed — the Planner greys that time and the
// server refuses it (rules.logic.ts `branchTimeProblems`). Pure, unit-tested.

/** Stored on each branch in the `company_branches` setting. Not set = no branch limit. */
export interface BranchHours {
  /** 0 = Monday … 6 = Sunday. */
  openDays?: number[] | null;
  /** Minutes from midnight. */
  openMinute?: number | null;
  closeMinute?: number | null;
}

export const DEFAULT_OPEN_DAYS = [0, 1, 2, 3, 4];
export const DEFAULT_OPEN_MINUTE = 7 * 60;
export const DEFAULT_CLOSE_MINUTE = 19 * 60;

/** Has this branch got opening hours set? */
export const hasBranchHours = (b: BranchHours | null | undefined): boolean =>
  !!b && (!!b.openDays?.length || (b.openMinute != null && b.closeMinute != null));

/** What's wrong with these hours (null = fine). Mirrors the server's `branchHoursProblem` — refused, never silently fixed. */
export function branchHoursProblem(b: BranchHours): string | null {
  if (b.openDays != null && !b.openDays.length) return 'Pick at least one opening day.';
  if ((b.openMinute == null) !== (b.closeMinute == null)) return 'Set both the opening and the closing time.';
  if (b.openMinute != null && b.closeMinute != null && b.closeMinute <= b.openMinute) return 'Closing time must be after opening time.';
  return null;
}
