import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { ApiError } from '../../api/client.js';
import { fetchMomentFile, momentFileKey, takeDownRequestFile } from '../../api/pointsRequestFiles.js';
import { fetchStrengthMoment, momentDay, momentKey, momentWhen, momentWho, type StrengthMoment } from '../../api/strengths.js';
import CoreValuesLine from '../../components/common/CoreValuesLine.js';
import FormModal from '../../components/common/FormModal.js';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import { filesLabel } from '../rewards/requestFileWords.js';
import { RC } from '../rewards/rewardsUi.js';

// A moment opens (UI-CONVENTIONS §5 "A moment opens"; ADR 0080; BR-PTS-354 to 361): the activity, its values, the day,
// who nominated, what they wrote, then the files in the viewer (no Download, BR-PTS-234). Shared by My strengths, the
// Moments page and the staff record's Strengths section. The header comes from the row at once; the words and the files
// come from the moment's own read, so the server decides what this reader may see. Never the points or who approved it.

const FILE_THUMB = 64;
const HAIRLINE: React.CSSProperties = { border: 'none', borderTop: '1px solid #e2e8f0', margin: '16px 0' };
const MUTED = '#64748b';
const BODY = '#334155';

export default function MomentSheet({ teacherId, moment, isOwner, onClose, accent = RC.accent }: {
  teacherId: string; moment: StrengthMoment;
  /** The person themselves: their own nomination reads "Your nomination", else "Self-nominated". */
  isOwner: boolean;
  onClose: () => void;
  /** The phone's Close colour: the staff app's violet, or the admin indigo on the staff record. */
  accent?: string;
}) {
  const who = momentWho(moment, isOwner);
  return (
    // A centred pop-up on the phone too, never a slide-up sheet (the user, 2026-12-30).
    <FormModal title="Moment" onClose={onClose} cancelLabel="Close" width={440} accent={accent} phone="popup">
      <span style={{ display: 'block', fontSize: 17, fontWeight: 700, lineHeight: 1.3, color: '#0f172a', overflowWrap: 'anywhere' }}>{moment.rule}</span>
      <div style={{ marginTop: 4 }}><CoreValuesLine values={moment.values} /></div>
      {/* The year always here: the sheet stands apart from the month it was listed under. */}
      <span style={{ display: 'block', marginTop: 4, fontSize: 13, color: MUTED }}>{momentDay(moment.date, false, '')} {moment.date.slice(0, 4)}</span>
      <hr style={HAIRLINE} />
      {who && <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: BODY, overflowWrap: 'anywhere' }}>{who}</span>}
      <MomentDetails teacherId={teacherId} moment={moment} isOwner={isOwner} accent={accent} />
    </FormModal>
  );
}

/** What the moment's own read brings: the words, then the files. Loading and failure stay under "Nominated by". */
function MomentDetails({ teacherId, moment, isOwner, accent }: { teacherId: string; moment: StrengthMoment; isOwner: boolean; accent: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: momentKey(teacherId, moment.id), queryFn: () => fetchStrengthMoment(teacherId, moment.id),
    // Gone (removed meanwhile) is an answer: say so at once rather than asking again.
    retry: (count, e) => !(e instanceof ApiError && e.status === 404) && count < 1,
  });
  const spin = useDelayedFlag(q.isLoading);

  if (!q.data) {
    if (q.isError && q.error instanceof ApiError && q.error.status === 404) {
      return <p style={{ margin: '8px 0 0', fontSize: 13, color: MUTED }}>This moment is no longer available.</p>;
    }
    if (q.isError) {
      return (
        <p role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '8px 0 0', fontSize: 13, color: BODY }}>
          Couldn’t load this moment.
          <button type="button" onClick={() => q.refetch()} disabled={q.isFetching} style={{
            minHeight: 44, padding: 0, border: 'none', background: 'none', font: 'inherit', fontWeight: 700, color: accent,
            cursor: q.isFetching ? 'default' : 'pointer',
          }}>
            {q.isFetching ? 'Trying again…' : 'Retry'}
          </button>
        </p>
      );
    }
    return spin ? (
      <p style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0 0', fontSize: 13, color: MUTED }}>
        <FontAwesomeIcon icon={faSpinner} spin aria-hidden style={{ fontSize: 12 }} /> Loading…
      </p>
    ) : null;
  }

  const { note, files, canRemoveFiles } = q.data;
  const whose = moment.selfRequested ? (isOwner ? 'What you did' : 'What they did') : moment.suggestedByName ? `What ${moment.suggestedByName} wrote` : 'What was written';
  const cacheKey = momentFileKey(teacherId, moment.id);
  return (
    <>
      {note && (
        <blockquote aria-label={whose} style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.5, color: BODY, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          “{note}”
        </blockquote>
      )}
      {files.length > 0 && (
        <>
          <hr style={HAIRLINE} />
          <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: BODY }}>{filesLabel(files)}</span>
          <PrivateAttachments files={files} cacheKey={cacheKey} load={fileId => fetchMomentFile(teacherId, moment.id, fileId)}
            size={FILE_THUMB} allowDownload={false}
            caption={{ title: moment.rule, sub: [momentWhen(moment, malaysiaDay(new Date())), momentWho(moment, isOwner)].filter(Boolean).join(' · ') }}
            {...(canRemoveFiles ? { onRemove: (fileId: string) => takeDownRequestFile(qc, fileId), removeNote: 'The moment stays.' } : {})} />
        </>
      )}
    </>
  );
}
