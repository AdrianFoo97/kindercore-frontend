import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import TeacherFab from './TeacherFab.js';
import { STAFF_PRIMARY_PILL } from './staffTheme.js';

/**
 * A staff list page's one "add" action, for the title row's `action` slot: the floating "+" on a phone (leave
 * TEACHER_FAB_CLEARANCE + 16 under the list), a violet pill beside the title on wider screens. Left out in someone
 * else's app.
 */
export function StaffCreateAction({ label, onClick }: { label: string; onClick: () => void }) {
  const { isMobile } = useIsMobile();
  if (isMobile) return <TeacherFab label={label} onClick={onClick} />;
  return (
    <button type="button" onClick={onClick} className="kc-press" style={{
      ...STAFF_PRIMARY_PILL, display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 20px',
    }}>
      <FontAwesomeIcon icon={faPlus} aria-hidden style={{ fontSize: 13 }} /> {label}
    </button>
  );
}

export default StaffCreateAction;
