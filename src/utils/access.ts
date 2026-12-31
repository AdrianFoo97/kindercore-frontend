import type { MyPermissions } from '../api/me.js';
import type { ModuleKey, ViewKey } from '../constants/authModules.js';
import type { SettingsViewer } from '../pages/settings/settingsNav.js';
import { viewedStaffId } from './staffAppWindow.js';

// What a permissions answer lets someone open — the one copy of the rules (Admin holds everything; nothing until read),
// shared by usePermissions, the settings access checks and sign-in, which has no hooks.

export interface Access {
  isAdmin: boolean;
  /** Holds any module at all — no access role (or one granting nothing) means nothing to show. */
  hasAnyModule: boolean;
  hasModule: (m: ModuleKey) => boolean;
  hasView: (v: ViewKey) => boolean;
}

export function accessOf(perms: MyPermissions | null | undefined): Access {
  const isAdmin = perms?.isAdmin ?? false;
  return {
    isAdmin,
    hasAnyModule: !!perms && (isAdmin || perms.modules.length > 0),
    hasModule: m => !!perms && (isAdmin || perms.modules.includes(m)),
    hasView: v => !!perms && (isAdmin || perms.views.includes(v)),
  };
}

/** The person viewing Settings, for settingsNav's access rules. */
export function settingsViewer({ isAdmin, hasAnyModule, hasModule, hasView }: Access): SettingsViewer {
  return { isAdmin, hasAnyModule, hasModule: m => hasModule(m as ModuleKey), hasView: v => hasView(v as ViewKey) };
}

// The signed-in account's id, straight from localStorage (where Navbar reads `user`), so the key below is per account.
function currentUserId(): string | null {
  try {
    const raw = localStorage.getItem('user');
    return raw ? (JSON.parse(raw) as { id?: string }).id ?? null : null;
  } catch {
    return null;
  }
}

/**
 * The permissions read's React Query key. Keyed by user id, not just 'my-permissions': without it, switching which
 * account is signed in (e.g. Test Teacher then Test Supervisor in one tab) kept serving one account's cached grants to
 * the other — seen as a teacher-only account briefly showing the Improvement Inbox and its Approve/Reject buttons. A View
 * Staff App window gets the person's grants (the server answers as them, ADR 0067): its own key.
 */
export function myPermissionsKey(): readonly unknown[] {
  const viewed = viewedStaffId();
  return ['my-permissions', viewed ? `view-as:${viewed}` : currentUserId()];
}
