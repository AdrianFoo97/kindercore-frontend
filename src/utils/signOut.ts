import { logout } from '../api/auth.js';
import { viewedStaffId } from './staffAppWindow.js';
import { forgetDeviceTraces, type DeviceStorage } from './careerSeen.js';

export const LOGIN_PATH = '/login';

/**
 * Sign out on this device. Asks the server to clear the session cookie,
 * forgets who was signed in, then fully reloads the app: everything already
 * loaded (pay, finance, staff and student records) lives in memory, and a
 * plain in-app navigation would keep it there for the next person who signs
 * in on a shared tablet or office computer.
 */
export async function signOut(
  to: string = LOGIN_PATH,
  storage: DeviceStorage = localStorage,
  go: (url: string) => void = url => window.location.replace(url),
  endSession: () => Promise<unknown> = logout,
): Promise<void> {
  // A View Staff App window shares the admin's sign-in: leaving it only closes the window (ADR 0067).
  if (viewedStaffId()) { window.close(); return; }
  // A failed request (offline) still signs out locally; the cookie then expires on its own.
  try { await endSession(); } catch { /* signed out locally regardless */ }
  storage.removeItem('user');
  storage.removeItem('token'); // left by older versions
  forgetDeviceTraces(storage);
  go(to);
}
