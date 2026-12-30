import { useParams } from 'react-router-dom';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import MyOnboardingPanel from './MyOnboardingPanel.js';

/**
 * Teacher app → My training → the Onboarding card: a new joiner's checklist on its own page, opened like an SOP
 * training (user, 2026-12-28: "it should be a card just like picking").
 */
export default function TeacherMyOnboardingPage() {
  const { id = '' } = useParams<{ id: string }>();
  return (
    <div style={{ padding: `${TEACHER_CONTENT_TOP} 16px 32px`, minHeight: '100%', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 16px', paddingLeft: 4, fontSize: 30, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>Onboarding</h1>
        <MyOnboardingPanel teacherId={id} />
      </div>
    </div>
  );
}
