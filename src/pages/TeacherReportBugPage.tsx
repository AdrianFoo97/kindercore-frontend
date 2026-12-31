import { useRef, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCamera, faPlay, faSpinner, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useKeptDraft } from '../hooks/useKeptDraft.js';
import { useWarnOnUnload } from '../hooks/useWarnOnUnload.js';
import { keptValue, myDraftKey, readDraft } from '../utils/formDrafts.js';
import { createBugReport } from '../api/bug-reports.js';
import { uploadBugReportPhotos, uploadUrl } from '../api/upload.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { useToast } from '../components/common/Toast.js';
import { STAFF, STAFF_H1, STAFF_RADIUS } from '../components/common/staffTheme.js';
import { OptionalMark, SEND_FAILED, STAFF_FIELD_GAP, StaffSendArea, useStaffFormLook } from '../components/common/staffForm.js';
import { APP_VERSION } from '../version.js';
import { BUG_MEDIA_ACCEPT, bugFileProblem, isVideoUrl } from './bugReports/bugMedia.js';

const MAX_PHOTOS = 4;
/** Matches the server's limit on a bug report title. */
const MAX_TITLE_LENGTH = 120;

// ─────────────────────────────────────────────────────────────────────────────
// Report a Bug — a real page, not a bottom sheet. The sheet version
// stacked a dimmed backdrop, a pull handle, a header row, and the form
// all competing for a small strip of screen; a plain page just reads
// top to bottom like everything else in this app.
// ─────────────────────────────────────────────────────────────────────────────

/** What a half-written report keeps until the page reloads (ADR 0091): photos are kept as the URLs they were uploaded to. */
interface KeptBugReport { title: string; message: string; photoUrls: string[] }

const FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** An attached photo or video: a 72 tile with a hairline edge. */
const THUMB: React.CSSProperties = { width: 72, height: 72, borderRadius: STAFF_RADIUS.tile, border: `1px solid ${STAFF.outline}`, boxSizing: 'border-box' };

export default function TeacherReportBugPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();

  // A short title (what to scan for in the list) and a description (the details) — as left, until the page reloads.
  const draftKey = myDraftKey(id!, 'bug', 'new');
  const [restored] = useState(() => keptValue(readDraft<KeptBugReport>(draftKey, null)));
  const [title, setTitle] = useState(restored?.title ?? '');
  const [message, setMessage] = useState(restored?.message ?? '');
  const [submitting, setSubmitting] = useState(false);
  // Why the last send failed, in the button area, until the next change.
  const [failed, setFailed] = useState<string | null>(null);
  const [photoUrls, setPhotoUrls] = useState<string[]>(restored?.photoUrls ?? []);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const photoFileRef = useRef<HTMLInputElement | null>(null);
  const hasWork = !!title.trim() || !!message.trim() || photoUrls.length > 0;
  useWarnOnUnload(hasWork);
  const { settled } = useKeptDraft(draftKey, { title, message, photoUrls } satisfies KeptBugReport, hasWork);

  const handlePhotoSelect = async (files: FileList) => {
    const room = MAX_PHOTOS - photoUrls.length;
    if (room <= 0) return;
    const picked = Array.from(files).slice(0, room);
    const problem = picked.map(bugFileProblem).find(Boolean);
    if (problem) { showToast(problem, 'error'); return; }
    setUploadingPhotos(true);
    try {
      const { urls } = await uploadBugReportPhotos(picked);
      setPhotoUrls(prev => [...prev, ...urls]);
    } catch (e: any) {
      showToast(e?.message ?? (picked.some(f => f.type.startsWith('video/')) ? 'Could not attach that video' : 'Could not attach that photo'), 'error');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleSubmit = async () => {
    const trimmed = message.trim();
    const trimmedTitle = title.trim();
    if (!trimmed || !trimmedTitle || submitting) return;
    setSubmitting(true);
    setFailed(null);
    try {
      await createBugReport({
        title: trimmedTitle,
        message: trimmed,
        pageUrl: `${location.pathname}${location.search}`,
        appVersion: APP_VERSION,
        photoUrls: photoUrls.length ? photoUrls : undefined,
      });
      settled();
      showToast('Report sent', 'success');
      // Back to wherever they opened it from (the ⋯ menu on any tab) — real history.
      // `key` is 'default' only on a cold deep link, where this falls back to My Profile.
      if (location.key !== 'default') navigate(-1);
      else navigate(`/teachers/${id}/settings`, { replace: true });
    } catch {
      setFailed(SEND_FAILED);
    } finally {
      setSubmitting(false);
    }
  };

  const look = useStaffFormLook();
  const why = !title.trim() ? 'Add a title.' : !message.trim() ? 'Describe what went wrong.' : null;

  // The layout paints the staff wash behind the page (App.tsx), so the page has no background of its own.
  const pageStyle: React.CSSProperties = {
    paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28,
    paddingRight: isMobile ? 16 : 32,
    paddingBottom: 40,
    paddingLeft: isMobile ? 16 : 32,
    minHeight: '100vh',
    fontFamily: FONT,
    color: STAFF.ink,
  };

  return (
    <div style={pageStyle}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ ...STAFF_H1, margin: '0 0 24px' }}>Report a bug</h1>

        {/* ── Form ─────────────────────────────────────────────── */}
        <label htmlFor="bug-title" style={look.label}>Title</label>
        <input
          id="bug-title"
          autoFocus
          value={title}
          onChange={e => { setTitle(e.target.value); setFailed(null); }}
          disabled={submitting}
          maxLength={MAX_TITLE_LENGTH}
          placeholder="e.g. Save button on Steps does nothing"
          style={look.input}
        />

        <label htmlFor="bug-description" style={{ ...look.label, marginTop: STAFF_FIELD_GAP }}>Description</label>
        <textarea
          id="bug-description"
          value={message}
          onChange={e => { setMessage(e.target.value); setFailed(null); }}
          disabled={submitting}
          placeholder="What happened, and what were you doing?"
          style={{ ...look.textarea, minHeight: 160 }}
        />

        {/* ── Photos ───────────────────────────────────────────── */}
        <p style={{ ...look.label, marginTop: STAFF_FIELD_GAP }}>
          Photos or videos<OptionalMark />
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap' as const, gap: 10 }}>
          {photoUrls.map(url => (
            <div key={url} style={{ position: 'relative', width: 72, height: 72, flexShrink: 0 }}>
              {isVideoUrl(url) ? (
                // A short screen recording — the first frame, with a play mark.
                <span style={{ ...THUMB, position: 'relative', display: 'block', overflow: 'hidden', background: STAFF.plum }}>
                  <video src={uploadUrl(url)} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <FontAwesomeIcon icon={faPlay} style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', color: '#fff', fontSize: 16 }} />
                </span>
              ) : (
                <img
                  src={uploadUrl(url)}
                  alt="Attached screenshot"
                  style={{ ...THUMB, objectFit: 'cover' }}
                />
              )}
              <button
                type="button"
                onClick={() => setPhotoUrls(prev => prev.filter(u => u !== url))}
                disabled={submitting}
                aria-label={isVideoUrl(url) ? 'Remove video' : 'Remove photo'} title={isVideoUrl(url) ? 'Remove video' : 'Remove photo'}
                style={{
                  position: 'absolute', top: -6, right: -6, width: 20, height: 20,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  borderRadius: '50%', border: `1px solid ${STAFF.outline}`,
                  background: '#fff', color: STAFF.dusk, cursor: 'pointer', padding: 0,
                }}
              >
                <FontAwesomeIcon icon={faXmark} style={{ fontSize: 10 }} />
              </button>
            </div>
          ))}
          {photoUrls.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => photoFileRef.current?.click()}
              disabled={uploadingPhotos || submitting}
              style={{
                width: 72, height: 72, flexShrink: 0,
                display: 'flex', flexDirection: 'column' as const, alignItems: 'center', justifyContent: 'center', gap: 4,
                borderRadius: STAFF_RADIUS.tile, border: `1px dashed ${STAFF.track}`, background: STAFF.lilacSoft,
                color: STAFF.violetText, fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
                cursor: uploadingPhotos || submitting ? 'default' : 'pointer',
                opacity: uploadingPhotos ? 0.6 : 1,
              }}
            >
              <FontAwesomeIcon icon={uploadingPhotos ? faSpinner : faCamera} spin={uploadingPhotos} style={{ fontSize: 15 }} />
              Add
            </button>
          )}
        </div>
        <input
          ref={photoFileRef}
          type="file"
          accept={BUG_MEDIA_ACCEPT}
          multiple
          style={{ display: 'none' }}
          onChange={e => {
            const files = e.target.files;
            if (files && files.length > 0) handlePhotoSelect(files);
            e.target.value = '';
          }}
        />

        <StaffSendArea why={why} failed={failed} sending={submitting} label={submitting ? 'Sending…' : 'Send report'} onSend={() => { void handleSubmit(); }} />
      </div>
    </div>
  );
}
