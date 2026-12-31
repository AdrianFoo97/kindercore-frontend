import { useParams } from 'react-router-dom';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { STAFF_H1 } from '../../components/common/staffTheme.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import MyOnboardingPanel from './MyOnboardingPanel.js';

/**
 * Teacher app → My training → the Onboarding card: a new joiner's checklist on its own page, opened like an SOP
 * training (user, 2026-12-28: "it should be a card just like picking").
 */
export default function TeacherMyOnboardingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const side = isMobile ? 16 : 32;
  return (
    <div style={{ padding: `${TEACHER_CONTENT_TOP} ${side}px 32px`, minHeight: '100%', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 2 }}>Onboarding</h1>
        <MyOnboardingPanel teacherId={id} />
      </div>
    </div>
  );
}
