import {
  faRightFromBracket, faPenToSquare, faListCheck, faBriefcase, faCoins, faStar, faHeart, faNotesMedical, faMobileScreen,
  faGraduationCap,
} from '@fortawesome/free-solid-svg-icons';
import RowMenu, { type RowMenuEntry, type RowMenuItem } from '../../components/common/RowMenu.js';

/** The staff record's sections besides Edit — each opens the record on that section. */
export type RecordSection = 'career' | 'strengths' | 'training' | 'salary' | 'medical' | 'appraisals';

interface ActionMenuProps {
  /** Whose row it is — names the menu ("Actions for Aisyah") and heads the phone's pop-up list. */
  name: string;
  onEdit: () => void;
  /** Opens the staff record on one section. Omit to hide those entries. */
  onSection?: (section: RecordSection) => void;
  /** False hides Salary and Medical claims (people who can’t see pay; BR-MED-20). */
  showPay?: boolean;
  /** True shows Training: admins, and HR with "Record staff training" (their own row opens read-only). */
  showTraining?: boolean;
  /** Omit to hide the Resign entry (e.g. for already-resigned teachers). */
  onResign?: () => void;
  /** "Create Onboarding Tasks" — omit to hide (e.g. resigned staff). */
  onStartOnboarding?: () => void;
  /** Admins: "View Staff App" — opens this person's staff app in a phone-sized window. Omit to hide. */
  onViewStaffApp?: () => void;
  /** Shown greyed out while they're already on HR → Onboarding. */
  onboardingInProgress?: boolean;
}

/** A staff row's ⋯ (the shared RowMenu; a centred pop-up list on a phone): the record's sections, then onboarding, then Resign. */
export function ActionMenu({ name, onEdit, onSection, showPay = true, showTraining = false, onResign, onStartOnboarding, onboardingInProgress, onViewStaffApp }: ActionMenuProps) {
  const section = (key: RecordSection, label: string, icon: RowMenuItem['icon']): RowMenuItem => ({ icon, label, onClick: () => onSection?.(key) });
  const record: RowMenuItem[] = [
    { icon: faPenToSquare, label: 'Edit', onClick: onEdit },
    ...(onSection ? [
      section('career', 'Career History', faBriefcase),
      section('strengths', 'Strengths', faHeart),
      ...(showTraining ? [section('training', 'Training', faGraduationCap)] : []),
      ...(showPay ? [section('salary', 'Salary', faCoins), section('medical', 'Medical claims', faNotesMedical)] : []),
      section('appraisals', 'Appraisals', faStar),
    ] : []),
  ];
  const view: RowMenuItem[] = onViewStaffApp ? [{ icon: faMobileScreen, label: 'View Staff App', onClick: onViewStaffApp }] : [];
  const onboarding: RowMenuItem[] = onStartOnboarding ? [{
    icon: faListCheck, label: 'Create Onboarding Tasks', onClick: onStartOnboarding,
    disabledReason: onboardingInProgress ? 'Onboarding already in progress — see HR → Onboarding' : null,
  }] : [];
  const leaving: RowMenuItem[] = onResign ? [{ icon: faRightFromBracket, label: 'Resign', onClick: onResign, danger: true }] : [];
  // One line between groups, none at the ends.
  const items = [record, view, onboarding, leaving].filter(g => g.length > 0)
    .flatMap((g, i): RowMenuEntry[] => (i ? ['separator', ...g] : g));
  return <RowMenu label={`Actions for ${name}`} title={name} items={items} />;
}
