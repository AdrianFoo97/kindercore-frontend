import { useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useKeptDraft } from '../../hooks/useKeptDraft.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import { keptValue, myDraftKey, readDraft } from '../../utils/formDrafts.js';
import { createFeatureRequest } from '../../api/feature-requests.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { STAFF, STAFF_H1, STAFF_STATUS } from '../../components/common/staffTheme.js';
import { STAFF_FIELD_GAP, StaffSendArea, useStaffFormLook } from '../../components/common/staffForm.js';
import { primaryButton } from '../../components/common/staffButtons.js';
import { APP_VERSION } from '../../version.js';

// Request a feature — from the ⋯ menu, next to Report a Bug. A title and what
// it should do; once sent, the page says so plainly. There's no status to
// follow afterwards — admins review the ideas in Tools → Feature requests.

/** Matches the server's limits. */
const MAX_TITLE_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 2000;

/** "Request sent." — the done tone (STAFF_STATUS.done). */
const SENT = STAFF_STATUS.done;

export default function TeacherRequestFeaturePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { isMobile } = useIsMobile();

  // As left, until the page reloads (ADR 0091).
  const draftKey = myDraftKey(id!, 'feature', 'new');
  const [restored] = useState(() => keptValue(readDraft<{ title: string; message: string }>(draftKey, null)));
  const [title, setTitle] = useState(restored?.title ?? '');
  const [message, setMessage] = useState(restored?.message ?? '');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasWork = !sent && (!!title.trim() || !!message.trim());
  useWarnOnUnload(hasWork);
  const { settled } = useKeptDraft(draftKey, { title, message }, hasWork);
  const ready = !!title.trim() && !!message.trim() && !sending;
  const look = useStaffFormLook();

  const send = async () => {
    if (!ready) return;
    setSending(true);
    setError(null);
    try {
      await createFeatureRequest({ title: title.trim(), message: message.trim(), pageUrl: `${location.pathname}${location.search}`, appVersion: APP_VERSION });
      settled();
      setSent(true);
    } catch {
      setError('Couldn’t send that. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  // Back to wherever they opened it from; on a cold deep link, My Profile.
  const done = () => {
    if (location.key !== 'default') navigate(-1);
    else navigate(`/teachers/${id}/settings`, { replace: true });
  };

  const why = !title.trim() ? 'Add a title.' : !message.trim() ? 'Say what it should do.' : null;

  // The layout paints the staff wash behind the page (App.tsx), so the page has no background of its own.
  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingRight: isMobile ? 16 : 32, paddingBottom: 48, paddingLeft: isMobile ? 16 : 32,
      minHeight: '100vh', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: STAFF.ink,
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {sent ? <SentConfirmation onDone={done} /> : (
          <>
            <h1 style={{ ...STAFF_H1, margin: '0 0 24px' }}>Request a feature</h1>

            <label htmlFor="feature-title" style={look.label}>Title</label>
            <input id="feature-title" autoFocus value={title} onChange={e => setTitle(e.target.value)} disabled={sending}
              maxLength={MAX_TITLE_LENGTH} placeholder="e.g. Remind me before a child's birthday" style={look.input} />

            <label htmlFor="feature-description" style={{ ...look.label, marginTop: STAFF_FIELD_GAP }}>What should it do?</label>
            <textarea id="feature-description" value={message} onChange={e => setMessage(e.target.value)} disabled={sending}
              maxLength={MAX_DESCRIPTION_LENGTH}
              placeholder="What you'd like the app to do, and how it would help you."
              style={{ ...look.textarea, minHeight: 160 }} />

            <StaffSendArea why={why} failed={error} sending={sending} label={sending ? 'Sending…' : 'Send request'} onSend={() => { void send(); }} />
          </>
        )}
      </div>
    </div>
  );
}

/** Shown once it's sent — the whole answer the sender gets. */
function SentConfirmation({ onDone }: { onDone: () => void }) {
  const { isMobile } = useIsMobile();
  return (
    <div role="status" style={{ textAlign: 'center', paddingTop: 48 }}>
      <div aria-hidden style={{
        width: 64, height: 64, margin: '0 auto 16px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: SENT.bg, color: SENT.fg, fontSize: 30,
      }}>
        <FontAwesomeIcon icon={faCircleCheck} />
      </div>
      <h1 style={{ ...STAFF_H1, margin: '0 0 8px' }}>Request sent</h1>
      <p style={{ margin: 0, fontSize: 15, color: STAFF.dusk, lineHeight: 1.5 }}>Thanks for the idea. The team will review it.</p>
      <button type="button" onClick={onDone} className="kc-press" style={{
        ...primaryButton, marginTop: STAFF_FIELD_GAP, ...(isMobile ? {} : { display: 'inline-flex', width: 'auto', minHeight: 40, padding: '0 24px' }),
      }}>Done</button>
    </div>
  );
}
