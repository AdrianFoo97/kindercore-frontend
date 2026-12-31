// My Career's "missions done at your last visit", one count per person on this device, so only a newly done mission
// pulses. Kept here, not in the page, so signing out (by hand or when the session runs out) can forget them all.

/** Prefix of the per-person seen count on this device. */
export const SEEN_KEY_PREFIX = 'kc-career-seen-';

/** The promotion missions done when this person last looked at their career on this device, or null if never. */
export function readSeenCount(teacherId: string): number | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY_PREFIX + teacherId);
    const count = raw == null ? NaN : Number(raw);
    return Number.isInteger(count) && count >= 0 ? count : null;
  } catch {
    return null;
  }
}

export function writeSeenCount(teacherId: string, count: number) {
  try {
    localStorage.setItem(SEEN_KEY_PREFIX + teacherId, String(count));
  } catch {
    // Private mode or a full store: the pulse just won't know what was seen.
  }
}

/** A store to forget from: one that can't list its keys (a test stub) just has nothing to forget. */
export type DeviceStorage = Pick<Storage, 'removeItem'> & Partial<Pick<Storage, 'key' | 'length'>>;

/**
 * Forgets every person's seen count on this device, whoever's it was, so the next person learns nothing of them — on
 * Sign out and when the session runs out (a 401). Never fails a sign-out.
 */
export function forgetDeviceTraces(storage: DeviceStorage = localStorage): void {
  try {
    // Listed first, then removed: removing while counting through the keys would skip some.
    const keys = Array.from({ length: storage.length ?? 0 }, (_, i) => storage.key?.(i) ?? null);
    keys.filter((k): k is string => k !== null && k.startsWith(SEEN_KEY_PREFIX)).forEach(k => storage.removeItem(k));
  } catch {
    // A store that can't be read (private mode): there is nothing in it to forget.
  }
}
