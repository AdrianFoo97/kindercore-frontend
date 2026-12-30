import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faRightFromBracket } from '@fortawesome/free-solid-svg-icons';
import { STAFF_APP_SIGNED_OUT_EVENT, VIEW_ONLY_MESSAGE, VIEW_ONLY_REFUSED_EVENT, viewedStaffId } from '../../utils/staffAppWindow.js';
import { TEACHER_NAV_SPACE } from './TeacherMobileNav.js';
import { useToast } from './Toast.js';

/**
 * A View Staff App window (HRMS → Staff → ⋯, admins): a floating pill just above the bottom tabs on every page, so it's
 * always clear this is someone else's app and nothing can be changed from it (user, 2026-12-28). It also says why when
 * the server refuses a change from the window, and covers the window once the admin's session has ended.
 */
export default function ViewOnlyPill() {
  const viewing = !!viewedStaffId();
  const { showToast } = useToast();
  const [signedOut, setSignedOut] = useState(false);
  useEffect(() => {
    if (!viewing) return;
    // After the page's own error toast (which runs once the refused request has settled), so this one is what stays.
    const onRefused = () => { window.setTimeout(() => showToast(VIEW_ONLY_MESSAGE, 'info'), 0); };
    const onSignedOut = () => setSignedOut(true);
    window.addEventListener(VIEW_ONLY_REFUSED_EVENT, onRefused);
    window.addEventListener(STAFF_APP_SIGNED_OUT_EVENT, onSignedOut);
    return () => {
      window.removeEventListener(VIEW_ONLY_REFUSED_EVENT, onRefused);
      window.removeEventListener(STAFF_APP_SIGNED_OUT_EVENT, onSignedOut);
    };
  }, [viewing, showToast]);
  if (!viewing) return null;
  if (signedOut) return <StaffAppSignedOut />;
  return (
    <div role="status" style={{
      position: 'fixed', left: '50%', transform: 'translateX(-50%)', zIndex: 46,
      bottom: `calc(${TEACHER_NAV_SPACE} + 8px)`, maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box',
      display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999,
      background: 'rgba(15,23,42,0.88)', color: '#ffffff', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap',
      boxShadow: '0 4px 16px rgba(15,23,42,0.18)', pointerEvents: 'none',
    }}>
      <FontAwesomeIcon icon={faEye} aria-hidden style={{ fontSize: 12 }} />
      View only · nothing can be changed here
    </div>
  );
}

/**
 * The View Staff App window once the admin's session has ended (signed out in the main window, or timed out): never a
 * login there — it would replace the admin's saved sign-in, which the main window shares.
 */
export function StaffAppSignedOut() {
  return (
    <div role="alert" style={{
      position: 'fixed', inset: 0, zIndex: 10000, background: '#f8fafc', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center',
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    }}>
      <FontAwesomeIcon icon={faRightFromBracket} aria-hidden style={{ fontSize: 28, color: '#94a3b8' }} />
      <div style={{ fontSize: 20, fontWeight: 800, color: '#0f172a' }}>Signed out — close this window</div>
    </div>
  );
}
