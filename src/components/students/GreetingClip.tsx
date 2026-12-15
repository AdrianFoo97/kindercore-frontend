import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { usePrivateFileUrl } from '../common/PrivateAttachments.js';
import { fetchStudentSpeechAudio } from '../../api/tts.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// A student's attendance greeting, played in place. The clip is private (a child's name in a voice), so it's
// fetched with the login and played from a blob URL (UI-CONVENTIONS §4 "A private file shown inline").

interface Props {
  studentId: string;
  clipId: string;
  /** Whether this person can make a new clip (admins) — decides what a lost file's message suggests. */
  canRegenerate: boolean;
}

export default function GreetingClip({ studentId, clipId, canRegenerate }: Props) {
  const { isMobile } = useIsMobile();
  const { url, failed, isFetching, reason, code, retry } = usePrivateFileUrl({
    file: { id: clipId },
    cacheKey: ['student-speech-audio', studentId],
    load: () => fetchStudentSpeechAudio(studentId),
  });
  const showLoading = useDelayedFlag(!url && !failed, 250);
  const gone = code === 'FILE_MISSING';

  return (
    <div aria-live="polite" style={{ flex: '1 1 240px', minWidth: 0, maxWidth: 360, minHeight: 32, display: 'flex', alignItems: 'center', gap: 6 }}>
      {url ? (
        <audio controls src={url} aria-label="Play the greeting" style={{ height: 32, width: '100%' }} />
      ) : failed ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, fontSize: 12, color: '#b91c1c', lineHeight: 1.5 }}>
          <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 12 }} />
          <span>
            {gone
              ? `${reason} ${canRegenerate ? 'Regenerate to make a new one.' : 'Ask an admin to make a new one.'}`
              : 'Couldn’t load the greeting.'}
          </span>
          {!gone && (
            <button type="button" onClick={retry} disabled={isFetching} style={{
              background: 'none', border: 'none', color: '#5a67d8', fontFamily: 'inherit', fontSize: 12, fontWeight: 600,
              padding: '0 4px', minHeight: isMobile ? 44 : 28, cursor: isFetching ? 'default' : 'pointer',
            }}>
              {isFetching ? 'Retrying…' : 'Retry'}
            </button>
          )}
        </span>
      ) : showLoading ? (
        <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748b' }}>
          <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: 12 }} />
          Loading greeting…
        </span>
      ) : null}
    </div>
  );
}
