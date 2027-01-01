import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCheck, faClock, faGraduationCap, faMinus, faRotateLeft } from '@fortawesome/free-solid-svg-icons';
import type { StaffStatus } from '../../api/externalTraining.js';
import { StaffLeadCircle } from '../../components/common/StaffRowList.js';
import { STAFF } from '../../components/common/staffTheme.js';

// The staff external training pages' one status look (the designer's spec §4 table, §10.2): a 44 circle (aria-hidden,
// the word says it) and the word's colour. The list's rows and the course page's status card share it.

interface StatusLook { icon: IconDefinition; bg: string; fg: string; word: string }

export const STATUS_LOOK: Record<StaffStatus, StatusLook> = {
  TO_DO: { icon: faGraduationCap, bg: STAFF.lilac, fg: STAFF.violet, word: STAFF.violetText },
  WAITING: { icon: faClock, bg: STAFF.amberBg, fg: STAFF.amberText, word: STAFF.amberText },
  NOT_APPROVED: { icon: faRotateLeft, bg: STAFF.tileFill, fg: STAFF.dusk, word: STAFF.dusk },
  DONE: { icon: faCheck, bg: '#DCFCE7', fg: '#166534', word: '#047857' },
  NOT_DONE: { icon: faMinus, bg: STAFF.tileFill, fg: STAFF.dusk, word: STAFF.dusk },
};

export function StatusCircle({ status }: { status: StaffStatus }) {
  const look = STATUS_LOOK[status];
  return <StaffLeadCircle icon={look.icon} bg={look.bg} fg={look.fg} />;
}

/** The 640 column every staff training page sits in. */
export const CONTENT_MAX = 640;
