import { useSignedInUser } from '../utils/signedInUser.js';
import { isOthersStaffApp } from '../utils/staffAppWindow.js';

/** Hook form of isOthersStaffApp (utils/staffAppWindow.ts): true when the staff app shown isn't the signed-in person's. */
export function useOthersStaffApp(teacherId?: string | null): boolean {
  return isOthersStaffApp(teacherId, useSignedInUser()?.teacherId);
}
