import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCamera, faGraduationCap } from '@fortawesome/free-solid-svg-icons';
import { ApiError, wasRefused } from '../../api/client.js';
import {
  externalCourseKey, fetchExternalCourse, invalidateOwnProofs, fetchProofFile, proofFileKey, withdrawTrainingProof,
  type StaffCoursePage, type StaffProof,
} from '../../api/externalTraining.js';
import { ON_RETURN } from '../../api/refresh.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { StaffNote } from '../../components/common/StaffRowList.js';
import { offStyle, primaryButton } from '../../components/common/staffButtons.js';
import { STAFF, STAFF_CARD, STAFF_H1, STAFF_H3, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useToast } from '../../components/common/Toast.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';
import { filesNoun } from '../rewards/requestFileWords.js';
import { VIEW_ONLY_BAND_ID, ViewOnlyBand } from '../rewards/rewardsUi.js';
import { periodText, proofSentText } from './trainingWords.js';
import {
  AFTER_LAST_DAY, canSendFor, courseKindText, NO_LONGER_ON_LIST, PROOF_PILL, proofCountsText, staffDate, statusWord,
  viewingTrainingText, waitingForText, whyText,
} from './staffTrainingWords.js';
import { CONTENT_MAX, STATUS_LOOK, StatusCircle } from './staffTrainingUi.js';

// Staff app → External training → a course (the designer's spec §5, §10): its status card, Send proof when there is
// something to send, and the proofs sent, a waiting one with Withdraw proof. Both are off in someone else's app (the band
// says why) and after the last working day (a line says why). Withdrawing the last thing a course no longer on their list
// had leaves nothing to show (404): back to the list, in this page's place.

const isNotFound = (e: unknown) => e instanceof ApiError && e.status === 404;
const isDecidedMeanwhile = (e: unknown) => e instanceof ApiError && e.status === 409;

export default function TeacherExternalCoursePage() {
  const { id = '', courseId = '' } = useParams<{ id: string; courseId: string }>();
  const [params] = useSearchParams();
  const semester = params.get('semester');
  const { isMobile } = useIsMobile();
  // A 404 is the server's answer, not a blip: no retry (the failed card has its own Retry).
  const q = useQuery({
    queryKey: externalCourseKey(id, courseId, semester), queryFn: () => fetchExternalCourse(id, courseId, semester),
    enabled: !!id && !!courseId, retry: false, ...ON_RETURN,
  });
  const load = useFailedLoad(q);

  let body: ReactNode;
  // Until the course's name is known, the page is headed "Course" (as the top bar).
  const untitled = (state: ReactNode) => <><h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4 }}>Course</h1>{state}</>;
  if (!q.data && isNotFound(q.error)) body = untitled(<StaffStateCard icon={faGraduationCap} title={(q.error as Error).message} />);
  else if (load.failed) {
    body = untitled(
      <StaffStateCard tone="error" title="Couldn’t load this course." body="Check your connection and try again.">
        <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
      </StaffStateCard>,
    );
  } else if (!q.data) body = untitled(<LoadingSpinner delay={250} label="Loading this course" />);
  else body = <CourseView teacherId={id} page={q.data} semester={semester} refetch={q.refetch} />;

  return (
    <div style={{ padding: `${TEACHER_CONTENT_TOP} ${isMobile ? 16 : 32}px 32px`, minHeight: '100%', color: STAFF.ink }}>
      <div style={{ maxWidth: CONTENT_MAX, margin: '0 auto' }}>{body}</div>
    </div>
  );
}

function CourseView({ teacherId, page, semester, refetch }: {
  teacherId: string; page: StaffCoursePage; semester: string | null; refetch: () => Promise<{ error: unknown }>;
}) {
  const { course } = page;
  const others = useOthersStaffApp(teacherId);
  const lastDayId = useId();
  const sendRef = useRef<HTMLAnchorElement>(null);
  const proofsRef = useRef<HTMLHeadingElement>(null);
  const [withdrawing, setWithdrawing] = useState<StaffProof | null>(null);
  /** After a withdraw: focus goes to Send proof, or else the proofs heading, once the page has read again. */
  const [refocus, setRefocus] = useState(false);
  const { isMobile } = useIsMobile();
  const withdraw = useWithdraw(teacherId, semester, refetch, { closed: () => setWithdrawing(null), readAgain: () => setRefocus(true) });
  /** Why the last withdraw failed (not decided meanwhile), said in the dialog, which stays open. */
  const failure = withdraw.error && !isDecidedMeanwhile(withdraw.error)
    ? (wasRefused(withdraw.error) ? withdraw.error.message : 'Couldn’t withdraw the proof. Try again.') : null;
  const askWithdraw = (proof: StaffProof | null) => { withdraw.reset(); setWithdrawing(proof); };

  useEffect(() => {
    if (!refocus) return;
    setRefocus(false);
    (sendRef.current ?? proofsRef.current)?.focus();
  }, [refocus]);

  const offersSend = canSendFor(course, page.sendFor);
  const off = others || !page.canSend;
  // The one "after their last working day" line sits under the first action that's off: Send proof, else a Withdraw.
  const firstWaiting = page.proofs.find(p => p.status === 'WAITING');
  const lastDayLine = !others && !page.canSend && <p id={lastDayId} style={{ margin: '8px 0 0', fontSize: 13, color: STAFF.dusk }}>{AFTER_LAST_DAY}</p>;
  const offReason = others ? VIEW_ONLY_BAND_ID : !page.canSend ? lastDayId : undefined;
  const query = semester ? `?semester=${encodeURIComponent(semester)}` : '';

  return (
    <>
      <h1 style={{ ...STAFF_H1, margin: '0 0 4px', paddingLeft: 4, overflowWrap: 'anywhere' }}>{course.name}</h1>
      <p style={{ margin: '0 0 16px', paddingLeft: 4, fontSize: 15, color: STAFF.dusk }}>{courseKindText(course)}</p>
      {others && <ViewOnlyBand name={page.firstName} preview={false} text={viewingTrainingText(page.firstName)} />}
      <StatusCard page={page} />
      {offersSend && (
        <div style={{ marginTop: 16 }}>
          {off ? (
            <button type="button" aria-disabled="true" aria-describedby={offReason} title={others ? `Only ${page.firstName} can send proof.` : undefined}
              style={{ ...primaryButton, ...offStyle, ...sendSize(isMobile) }}>
              <FontAwesomeIcon icon={faCamera} aria-hidden /> Send proof
            </button>
          ) : (
            <Link ref={sendRef} to={`/teachers/${teacherId}/my-training/external/${encodeURIComponent(course.id)}/proof${query}`} className="kc-press"
              style={{ ...primaryButton, ...sendSize(isMobile) }}>
              <FontAwesomeIcon icon={faCamera} aria-hidden /> Send proof
            </Link>
          )}
          {lastDayLine}
        </div>
      )}
      {page.proofs.length > 0 && (
        <section style={{ marginTop: 24 }}>
          <h2 ref={proofsRef} tabIndex={-1} style={{ ...STAFF_H3, outline: 'none' }}>Proofs sent</h2>
          <ul style={{ ...STAFF_CARD, listStyle: 'none', margin: 0, padding: 0 }}>
            {page.proofs.map((p, n) => (
              <ProofItem key={p.id} teacherId={teacherId} proof={p} page={page} divided={n > 0} off={off} offReason={offReason}
                offTitle={others ? `Only ${page.firstName} can withdraw proof.` : undefined}
                onWithdraw={() => askWithdraw(p)} after={!offersSend && p === firstWaiting ? lastDayLine : null} />
            ))}
          </ul>
        </section>
      )}
      {withdrawing && (
        <ConfirmDialog title="Withdraw this proof?" destructive accent={STAFF.violet}
          message={<>
            {withdrawMessage(withdrawing)}
            {failure && <span role="alert" style={{ display: 'block', marginTop: 8, fontWeight: 600, color: STAFF.errorText }}>{failure}</span>}
          </>}
          cancelLabel="Keep proof" confirmLabel="Withdraw"
          loading={withdraw.isPending} loadingLabel="Withdrawing…"
          onConfirm={() => withdraw.mutate(withdrawing.id)} onCancel={() => askWithdraw(null)} />
      )}
    </>
  );
}

/** A phone: the full-width 48 pill; wider: it hugs its words, 40 high. */
const sendSize = (isMobile: boolean) => (isMobile ? {} : { width: 'auto', minHeight: 40, padding: '0 24px', display: 'inline-flex' });

/** "It won’t be decided, and its photos are deleted. You can send a new one." — the file word from what it holds. */
function withdrawMessage(proof: StaffProof): string {
  const noun = filesNoun(proof.files) || 'files';
  return `It won’t be decided, and its ${noun} ${noun.endsWith('s') ? 'are' : 'is'} deleted. You can send a new one.`;
}

/**
 * Withdraw: "Proof withdrawn", then the course read again — a 404 (it was all a history course had) goes back to the
 * list in this page's place. Decided meanwhile (409): "Already decided", and the course read again. Any other failure
 * stays in the open dialog (the caller reads `error`).
 */
function useWithdraw(teacherId: string, semester: string | null, refetch: () => Promise<{ error: unknown }>, on: {
  /** The dialog can close. */
  closed: () => void;
  /** The course has been read again (and is still there). */
  readAgain: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const readAgain = async () => {
    // The list, the card and the staff record are out of date too; this page reads itself once, below.
    await invalidateOwnProofs(qc, teacherId, 'none');
    const r = await refetch();
    if (isNotFound(r.error)) {
      navigate(`/teachers/${teacherId}/my-training/external${semester ? `?semester=${encodeURIComponent(semester)}` : ''}`, { replace: true });
    } else on.readAgain();
  };
  return useMutation({
    mutationFn: (proofId: string) => withdrawTrainingProof(teacherId, proofId),
    onSuccess: async () => { showToast('Proof withdrawn'); on.closed(); await readAgain(); },
    onError: async (e: Error) => {
      if (isDecidedMeanwhile(e)) { showToast('Already decided', 'info'); on.closed(); await readAgain(); }
    },
  });
}

/** The status: its circle and word, then its lines (§10.7), "Sent for …, waiting", and "No longer on your list". */
function StatusCard({ page }: { page: StaffCoursePage }) {
  const { course, semester } = page;
  const look = STATUS_LOOK[course.status];
  const lines: ReactNode[] = [];
  const by = page.periodEnd ? `By ${staffDate(page.periodEnd, semester)}` : null;
  if (course.status === 'TO_DO' && by) lines.push(by);
  if (course.status === 'WAITING') {
    const sent = page.proofs.find(p => p.status === 'WAITING' && p.countsForShown);
    if (sent) lines.push(proofSentText(sent, semester));
  }
  if (course.status === 'NOT_APPROVED' && by) lines.push(by);
  if (course.status === 'DONE' && course.done) {
    if (course.done.source === 'PROOF') lines.push(`Attended ${staffDate(course.done.on, semester)}`, 'From your proof');
    else lines.push(`Recorded by the school on ${staffDate(course.done.on, semester)}`);
  }
  if (course.status === 'NOT_DONE' && !course.removed) lines.push(`${periodText(course.frequency, semester)} has ended.`);
  return (
    <div style={{ background: STAFF.card, borderRadius: STAFF_RADIUS.banner, padding: 16, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <StatusCircle status={course.status} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: '10px 0 0', fontSize: 17, fontWeight: 800, color: look.word, lineHeight: 1.3 }}>{statusWord({ status: course.status, done: null }, semester)}</p>
        {lines.map((l, n) => <p key={n} style={{ margin: '4px 0 0', fontSize: 14, color: STAFF.dusk, lineHeight: 1.45 }}>{l}</p>)}
        {course.waitingFor && (
          <p style={{ margin: '4px 0 0', fontSize: 14, fontWeight: 600, color: STAFF.amberText }}>{waitingForText(course.frequency, course.waitingFor)}</p>
        )}
        {course.removed && <p style={{ margin: '4px 0 0', fontSize: 14, color: STAFF.dusk }}>{NO_LONGER_ON_LIST}</p>}
        {course.status === 'NOT_APPROVED' && course.reason && <StaffNote>{whyText(course.reason)}</StaffNote>}
      </div>
    </div>
  );
}

const PILL_TONE: Record<StaffProof['status'], { bg: string; fg: string }> = {
  WAITING: { bg: STAFF.amberBg, fg: STAFF.amberText },
  APPROVED: { bg: '#DCFCE7', fg: '#166534' },
  REJECTED: { bg: STAFF.tileFill, fg: STAFF.dusk },
};

function ProofItem({ teacherId, proof: p, page, divided, off, offReason, offTitle, onWithdraw, after }: {
  teacherId: string; proof: StaffProof; page: StaffCoursePage; divided: boolean; off: boolean; offReason: string | undefined;
  /** Someone else's app: who may withdraw it, on the off button. */
  offTitle: string | undefined;
  onWithdraw: () => void;
  /** The "after their last working day" line, under this proof's Withdraw when it's the one there. */
  after: ReactNode;
}) {
  const tone = PILL_TONE[p.status];
  return (
    <li style={{ padding: 16, borderTop: divided ? `1px solid ${STAFF.hairline}` : undefined }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 16, fontWeight: 700, color: STAFF.plum }}>{proofSentText(p, page.semester)}</span>
        <span style={{
          display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 8px', borderRadius: STAFF_RADIUS.pill,
          fontSize: 12, fontWeight: 700, background: tone.bg, color: tone.fg,
        }}>{PROOF_PILL[p.status]}</span>
      </div>
      <p style={{ margin: '2px 0 0', fontSize: 13, color: STAFF.dusk }}>Attended {staffDate(p.attendedOn, page.semester)}</p>
      {!p.countsForShown && <p style={{ margin: '2px 0 0', fontSize: 13, color: STAFF.dusk }}>{proofCountsText(page.course.frequency, p)}</p>}
      {p.files.length > 0 && (
        <PrivateAttachments files={p.files} cacheKey={proofFileKey(p.id)} allowDownload={false}
          load={fileId => fetchProofFile(teacherId, p.id, fileId)} caption={{ title: page.course.name, sub: `Attended ${staffDate(p.attendedOn, page.semester)}` }} />
      )}
      {p.note && <p style={{ margin: '8px 0 0', fontSize: 14, color: STAFF.ink, lineHeight: 1.45, overflowWrap: 'anywhere' }}>{p.note}</p>}
      {p.status === 'REJECTED' && p.reason && <StaffNote>{whyText(p.reason)}</StaffNote>}
      {p.status === 'WAITING' && (
        <>
          <button type="button" onClick={off ? undefined : onWithdraw} aria-disabled={off || undefined} aria-describedby={off ? offReason : undefined}
            title={off ? offTitle : undefined}
            className={off ? undefined : 'kc-press-text'} style={{
              minHeight: 44, marginTop: 4, padding: '0 8px', marginLeft: -8, border: 'none', background: 'none', fontFamily: 'inherit',
              fontSize: 15, fontWeight: 700, color: off ? STAFF.dusk : STAFF.violetText, cursor: off ? 'default' : 'pointer',
            }}>
            Withdraw proof
          </button>
          {after}
        </>
      )}
    </li>
  );
}
