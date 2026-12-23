// The Planner's edit pop-ups stay open after Save (BR-PLAN-125 to 127; UI-CONVENTIONS §5 "Edit pop-ups stay open after
// Save"): waiting for the saved copy, moving through the picker's items, and where to go when one is deleted. No React,
// so it can be unit-tested.

/** How long Save waits for the list behind the pop-up to refresh — offline, React Query pauses the refetch, and "Saving…" would never end. */
const REFRESH_WAIT_MS = 5000;

const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

/**
 * After a save: waits for the refetch it started (at most REFRESH_WAIT_MS), then one task more — React Query tells the
 * screen in a later task (setTimeout 0), so only then do the pop-up's props hold the server's copy to re-seed from.
 * False when the wait ran out: the props are still the old copy, so the pop-up keeps its draft (it equals what was
 * saved) instead of showing the old values.
 */
export async function untilScreenHasSaved(refresh: Promise<unknown>): Promise<boolean> {
  const caughtUp = await Promise.race([refresh.then(() => true), wait(REFRESH_WAIT_MS).then(() => false)]);
  await wait(0);
  return caughtUp;
}

/** The item before (-1) or after (+1) the one shown, in the picker's own order — null at an end (‹ › don't wrap). */
export function stepOption<T extends { id: string }>(options: T[], value: string, dir: -1 | 1): T | null {
  const at = options.findIndex(o => o.id === value);
  if (at < 0) return null;
  return options[at + dir] ?? null;
}

/** Where the pop-up goes once `id` is deleted: the next item, or the one before when it was the last — null when none is left. */
export function nextAfterRemoval<T extends { id: string }>(options: T[], id: string): T | null {
  const at = options.findIndex(o => o.id === id);
  if (at < 0) return options[0] ?? null;
  return options[at + 1] ?? options[at - 1] ?? null;
}
