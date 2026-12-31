import { usePermissions } from '../../hooks/usePermissions.js';
import { useSettingsGroups } from '../settings/useSettingsAccess.js';
import { visibleManagerGroups, type ManagerAreaGroup } from './managerAreas.js';

export interface ManagerAreas {
  /** What they may open — empty while loading and when the read failed (never "nothing to manage" then). */
  groups: ManagerAreaGroup[];
  loading: boolean;
  /** Their access couldn't be read: unknown, not "nothing to manage" (BR-VIEW-22). */
  failed: boolean;
  retry: () => void;
}

/** The manager-view groups the signed-in person can open. */
export function useManagerAreas(): ManagerAreas {
  const { hasModule, hasView, loading, failed, retry } = usePermissions();
  const { groups: settingsGroups, loading: settingsLoading } = useSettingsGroups();
  if (failed) return { groups: [], loading: false, failed: true, retry };
  if (loading || settingsLoading) return { groups: [], loading: true, failed: false, retry };
  return { groups: visibleManagerGroups({ hasModule, hasView, hasSettings: settingsGroups.length > 0 }), loading: false, failed: false, retry };
}

/** Where the manager view lives. */
export const MANAGER_HOME = '/manage';
