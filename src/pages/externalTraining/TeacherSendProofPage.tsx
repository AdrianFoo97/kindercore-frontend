import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo, faGraduationCap } from '@fortawesome/free-solid-svg-icons';
import { ApiError, wasRefused } from '../../api/client.js';
import {
  externalCourseKey, fetchExternalCourse, invalidateOwnProofs, sendTrainingProof, type StaffCoursePage,
} from '../../api/externalTraining.js';
import AttachmentPicker from '../../components/common/AttachmentPicker.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { OptionalMark, RequiredMark, SEND_FAILED, STAFF_FIELD_GAP, StaffSendArea, useStaffFormLook } from '../../components/common/staffForm.js';
import { STAFF } from '../../components/common/staffTheme.js';
import { useToast } from '../../components/common/Toast.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useKeptDraft } from '../../hooks/useKeptDraft.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import { keptValue, myDraftKey, readDraft } from '../../utils/formDrafts.js';
import { tooLongByText } from '../../utils/tooLongText.js';
import { receiptRules } from '../medicalClaims/receiptFiles.js';
import { RewardsFrame } from '../rewards/rewardsUi.js';
import { OwnAppOnly } from '../staffApp/OthersAppOnly.js';
import { canSendFor, PROOF_NOTE_MAX, proofDateLine } from './staffTrainingWords.js';

// Staff app → a course → Send proof (the designer's spec §6, §10.4): photos or documents, the date attended and a note.
// The date is limited to the days the server takes (from the course read), and a date outside them stays as typed and
// says why. Send stays off until there is a file and a good date, saying what's missing. Sent: "Proof sent" and the
// course page in this one's place. What's typed and picked is kept until the page reloads (ADR 0091).

/** The medical receipts' one copy of the limits and words: up to 3 photos or PDFs, 10 MB each. */
const PROOF_RULES = receiptRules(0, 'A proof');
const PICKER_THEME = { accent: STAFF.violet, muted: STAFF.dusk, border: STAFF.chevron, inputBg: STAFF.card } as const;

/** Only in the person's own app: in anyone else's, nothing is sent as the viewer. */
export default function TeacherSendProofPage() {
  return <OwnAppOnly title="Send proof" action="send proof"><SendProofOwn /></OwnAppOnly>;
}

function SendProofOwn() {
  const { id = '', courseId = '' } = useParams<{ id: string; courseId: string }>();
  const [params] = useSearchParams();
  const semester = params.get('semester');
  const navigate = useNavigate();
  // Shares the course page's read (same key): its sendFor, today and canSend decide what may be sent.
  const q = useQuery({
    queryKey: externalCourseKey(id, courseId, semester), queryFn: () => fetchExternalCourse(id, courseId, semester),
    enabled: !!id && !!courseId, retry: false,
  });
  const load = useFailedLoad(q);
  const coursePath = `/teachers/${id}/my-training/external/${encodeURIComponent(courseId)}${semester ? `?semester=${encodeURIComponent(semester)}` : ''}`;
  const openCourse = () => navigate(coursePath, { replace: true });

  let body;
  if (!q.data && q.error instanceof ApiError && q.error.status === 404) body = <StaffStateCard icon={faGraduationCap} title={q.error.message} />;
  else if (load.failed) {
    body = (
      <StaffStateCard tone="error" title="Couldn’t load this course." body="Check your connection and try again.">
        <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
      </StaffStateCard>
    );
  } else if (!q.data) body = <LoadingSpinner delay={250} label="Loading this course" />;
  else if (!q.data.canSend) body = <StaffStateCard icon={faCircleExclamation} title="You can’t send proofs after your last working day." />;
  else if (!canSendFor(q.data.course, q.data.sendFor)) {
    body = (
      <StaffStateCard icon={faGraduationCap} title="There’s nothing to send for this course now.">
        <StaffStatePill onClick={openCourse}>Open the course</StaffStatePill>
      </StaffStateCard>
    );
  } else body = <ProofForm teacherId={id} page={q.data} onSent={openCourse} />;

  return <RewardsFrame title="Send proof">{body}</RewardsFrame>;
}

interface ProofDraft { files: File[]; day: string; note: string }

const hasWork = (d: ProofDraft) => d.files.length > 0 || !!d.day || !!d.note.trim();

function ProofForm({ teacherId, page, onSent }: { teacherId: string; page: StaffCoursePage; onSent: () => void }) {
  const look = useStaffFormLook();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const draftKey = myDraftKey(teacherId, 'training-proof', page.course.id);
  // Only files ready to send are kept: one still being prepared is picked again.
  const [draft, setDraft] = useState<ProofDraft>(() => keptValue(readDraft<ProofDraft>(draftKey, null)) ?? { files: [], day: '', note: '' });
  const [preparing, setPreparing] = useState<readonly File[]>([]);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useWarnOnUnload(hasWork(draft));
  const { settled } = useKeptDraft(draftKey, draft, hasWork(draft));
  const change = (next: Partial<ProofDraft>) => { setDraft(d => ({ ...d, ...next })); setFailed(null); };

  const dateLine = proofDateLine(draft.day, { today: page.today, frequency: page.course.frequency, sendFor: page.sendFor });
  const dateWrong = dateLine?.tone === 'error' ? dateLine.text : null;
  const noteTooLong = draft.note.length > PROOF_NOTE_MAX ? tooLongByText(draft.note.length, PROOF_NOTE_MAX) : null;
  const why = (preparing.length ? 'Getting the files ready…' : null)
    ?? (draft.files.length === 0 ? 'Add a photo or document.' : null)
    ?? (draft.day ? null : 'Add the date you attended.')
    // The note's own line says how long it is; here, only what to do (one sentence is never shown twice).
    ?? dateWrong ?? (noteTooLong ? 'Shorten the note.' : null);

  const send = async () => {
    if (why || sending) return;
    setSending(true);
    setFailed(null);
    try {
      await sendTrainingProof(teacherId, { courseId: page.course.id, attendedOn: draft.day, note: draft.note.trim() || undefined }, draft.files);
      settled();
      void invalidateOwnProofs(qc, teacherId);
      showToast('Proof sent', 'success');
      onSent();
    } catch (e) {
      setFailed(wasRefused(e) ? e.message : SEND_FAILED);
      setSending(false);
    }
  };

  return (
    <>
      <p style={{ margin: '-8px 0 24px', paddingLeft: 2, fontSize: 15, fontWeight: 600, color: STAFF.dusk, overflowWrap: 'anywhere' }}>{page.course.name}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: STAFF_FIELD_GAP }}>
        <div>
          <span style={look.label}>Photos or documents<RequiredMark /></span>
          <AttachmentPicker files={draft.files} onChange={files => change({ files })} rules={PROOF_RULES} theme={PICKER_THEME}
            disabled={sending} onBusyChange={setPreparing} addLabel="Add photos or documents" />
        </div>
        <div>
          <label htmlFor="proof-attended" style={look.label}>Date attended<RequiredMark /></label>
          <input id="proof-attended" type="date" value={draft.day} max={page.today} min={page.sendFor?.[0]?.from}
            onChange={e => change({ day: e.target.value })} disabled={sending}
            aria-invalid={!!dateWrong || undefined} aria-describedby={dateLine ? 'proof-attended-line' : undefined} style={look.input} />
          {dateLine && <FieldLine id="proof-attended-line" text={dateLine.text} error={dateLine.tone === 'error'} />}
        </div>
        <div>
          <label htmlFor="proof-note" style={look.label}>Note<OptionalMark /></label>
          <textarea id="proof-note" rows={3} value={draft.note} placeholder="e.g. Who ran the course" disabled={sending}
            onChange={e => change({ note: e.target.value })} aria-invalid={!!noteTooLong || undefined}
            aria-describedby={noteTooLong ? 'proof-note-line' : undefined} style={{ ...look.textarea, maxHeight: 6 * 24 + 26 }} />
          {noteTooLong && <FieldLine id="proof-note-line" text={noteTooLong} error />}
        </div>
      </div>
      <StaffSendArea why={why} failed={failed} sending={sending} label={sending ? 'Sending…' : 'Send proof'} onSend={send} />
    </>
  );
}

/** Under a field: its refusal in red, or (the date's) must-know "Counts for …" in grey. */
function FieldLine({ id, text, error }: { id: string; text: string; error: boolean }) {
  return (
    <p id={id} role={error ? 'alert' : undefined} style={{
      display: 'flex', alignItems: 'flex-start', gap: 6, margin: '8px 0 0', lineHeight: 1.45,
      fontSize: error ? 13 : 12, fontWeight: error ? 600 : 400, color: error ? STAFF.errorText : STAFF.dusk,
    }}>
      <FontAwesomeIcon icon={error ? faCircleExclamation : faCircleInfo} aria-hidden style={{ fontSize: 12, marginTop: 3, flexShrink: 0 }} />
      {text}
    </p>
  );
}
