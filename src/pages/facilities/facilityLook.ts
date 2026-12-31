import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faBolt, faBroom, faChair, faDoorOpen, faFaucetDrip, faShieldHalved, faSnowflake, faWrench,
} from '@fortawesome/free-solid-svg-icons';
import type { FacilityCategory, FacilityStatus } from '../../api/facilityIssues.js';
import type { StaffStep } from '../../components/common/StaffStatusLine.js';
import type { StaffStatusTone } from '../../components/common/staffTheme.js';

// How facility issues look — icon per kind of problem, colour per status.

export const CATEGORY_ICON: Record<FacilityCategory, IconDefinition> = {
  DOOR_WINDOW: faDoorOpen,
  PLUMBING: faFaucetDrip,
  ELECTRICAL: faBolt,
  AIRCON: faSnowflake,
  FURNITURE: faChair,
  SAFETY: faShieldHalved,
  CLEANING: faBroom,
  OTHER: faWrench,
};

export const STATUS_LOOK: Record<FacilityStatus, { fg: string; bg: string }> = {
  OPEN: { fg: '#b91c1c', bg: '#fef2f2' },
  IN_PROGRESS: { fg: '#b45309', bg: '#fffbeb' },
  RESOLVED: { fg: '#047857', bg: '#ecfdf5' },
};

export const URGENT_LOOK = { fg: '#ffffff', bg: '#dc2626' };

/** The staff app's look of each status: its step and tone (STAFF_STATUS). Admin keeps STATUS_LOOK. */
export const STAFF_STATUS_STEP: Record<FacilityStatus, { step: StaffStep; tone: StaffStatusTone }> = {
  OPEN: { step: 1, tone: 'waiting' },
  IN_PROGRESS: { step: 2, tone: 'moving' },
  RESOLVED: { step: 3, tone: 'done' },
};
