import { safeNextPath } from '../../../utils/loginReturn.js';

// The Planner home's ← (UI-CONVENTIONS non-negotiable: Back goes where the person came from). The Planner fills the
// window in its own layout, so the app shell notes the last page outside it; ← returns there, else to the start page.
// Not the browser history: home → editor → home would send ← back into the editor. Only an in-app path is kept or used
// (safeNextPath), and it's forgotten when nobody is signed in — the next person never inherits it.

const KEY = 'kc-before-planner';

/** Called by the app shell on every page that isn't the Planner, while someone is signed in. */
export function rememberBeforePlanner(path: string): void {
  const safe = safeNextPath(path);
  try { if (safe) sessionStorage.setItem(KEY, safe); } catch { /* not remembered — ← falls back to the start page */ }
}

/** Called by the app shell when nobody is signed in. */
export function forgetBeforePlanner(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ }
}

/** Where ← goes: the page they came from, else `fallback` (their start page). */
export function plannerBackPath(fallback: string | null | undefined): string | null {
  let kept: string | null = null;
  try { kept = sessionStorage.getItem(KEY); } catch { /* none */ }
  return safeNextPath(kept) ?? fallback ?? null;
}
