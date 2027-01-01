import { useEffect, useId, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faCircleInfo, faClock } from '@fortawesome/free-solid-svg-icons';
import { useQueryClient } from '@tanstack/react-query';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import { useToast } from '../../components/common/Toast.js';
import { ApiError } from '../../api/client.js';
import { approveProof, fetchProofFile, invalidateTrainingRecord, proofFileKey, rejectProof, type WaitingProof } from '../../api/externalTraining.js';
import { fullDayText } from '../medicalClaims/claimWords.js';
import { fieldStyle } from '../medicalClaims/claimUi.js';
import { EYEBROW, HR, recordCard } from '../payIncentives/payIncentivesUi.js';
import { APPROVE_UNCONFIRMED, rejectLine, rejectReasonText, rejectTitle, waitingProofText } from './trainingWords.js';

// The staff record's "Waiting for approval" card (external-training.md BR-TRN-16; the designer's spec §2 Card 1, §9.3,
// §9.4): every proof waiting for the person, oldest first, whatever semester the Courses card shows. Approve decides at
// once (it can be unticked); Reject… asks for the reason the person will see. The first decision wins: one made too late
// is told who decided first. On one's own record both stay off, pointing to the band; the files can still be opened.

const AMBER = { text: '#b45309', bg: '#fffbeb' };
const OFF = { background: '#f1f5f9', color: HR.muted, border: '1px solid transparent', cursor: 'default' } as const;

/** Someone decided it first, or the person withdrew it: the server's words go on the item, then the record is read again. */
const decidedMeanwhile = (e: unknown): e is ApiError => e instanceof ApiError && (e.status === 409 || e.status === 404);

export default function WaitingProofsCard({ teacherId, firstName, waiting, current, own, ownBandId, isMobile, highlight = null, ownApproval }: {
  teacherId: string; firstName: string; waiting: WaitingProof[];
  /** This semester: the sending date shows its year only outside this one's. */
  current: string;
  own: boolean; ownBandId: string; isMobile: boolean;
  /** The proof the bell opened (?proof=): tinted, scrolled to and its Approve focused, until the next click. */
  highlight?: string | null;
  /** The recorder's own approval: started (the Done set may change by their hand from now on — even a read before its
   *  answer shows it), and failed (it didn't). */
  ownApproval: { started: () => void; failed: () => void };
}) {
  const ids = useId();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [approving, setApproving] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<WaitingProof | null>(null);
  /** Proofs someone else decided (or the person withdrew) first: the server's words, shown until the item leaves. */
  const [late, setLate] = useState<Record<string, string>>({});
  const tellLate = (proofId: string, words: string) => setLate(was => ({ ...was, [proofId]: words }));
  const tinted = useBellHighlight(highlight);

  const approve = async (proof: WaitingProof) => {
    if (own || approving) return;
    setApproving(proof.id); setFailed(null);
    ownApproval.started();
    try {
      await approveProof(teacherId, proof.id);
      showToast('Proof approved');
    } catch (e) {
      ownApproval.failed();
      if (decidedMeanwhile(e)) tellLate(proof.id, e.message);
      else setFailed(proof.id);
    } finally {
      setApproving(null);
      void invalidateTrainingRecord(qc, teacherId);
    }
  };

  return (
    <section aria-labelledby={`${ids}-title`} style={{ ...recordCard(isMobile), marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 id={`${ids}-title`} style={EYEBROW}>Waiting for approval</h2>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 8px', borderRadius: 999, fontSize: 12, fontWeight: 700,
          color: AMBER.text, background: AMBER.bg, fontVariantNumeric: 'tabular-nums',
        }}>
          <FontAwesomeIcon icon={faClock} style={{ fontSize: 10 }} />{waiting.length}
        </span>
      </div>
      <ul style={{ listStyle: 'none', margin: isMobile ? '8px -8px 0' : '8px -12px 0', padding: 0 }}>
        {waiting.map((p, i) => (
          <li key={p.id} ref={p.id === tinted.id ? tinted.itemRef : undefined} style={{
            display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'flex-start',
            justifyContent: 'space-between', gap: 12, padding: isMobile ? 8 : 12, borderRadius: 8,
            borderTop: i === 0 ? undefined : `1px solid ${HR.border}`, background: p.id === tinted.id ? HR.soft : undefined,
          }}>
            <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: HR.strong }}>{p.courseName}</div>
              <div style={{ marginTop: 2, fontSize: 12, color: HR.muted }}>{waitingProofText(p, current)}</div>
              {p.files.length > 0 && (
                <PrivateAttachments files={p.files} size={64} cacheKey={proofFileKey(p.id)}
                  load={fileId => fetchProofFile(teacherId, p.id, fileId)} caption={{ title: p.courseName, sub: `Attended ${fullDayText(p.attendedOn)}` }} />
              )}
              {p.note && <p style={{ margin: '6px 0 0', fontSize: 13, color: HR.text, whiteSpace: 'pre-wrap' }}>{p.note}</p>}
            </div>
            <div style={{ flexShrink: 0 }}>
              {late[p.id] ? <p role="status" style={{ margin: 0, fontSize: 13, color: HR.text, maxWidth: isMobile ? undefined : 260 }}>{late[p.id]}</p> : (
                <>
                  {failed === p.id && <p role="alert" style={{ margin: '0 0 6px', fontSize: 12, color: HR.red, maxWidth: isMobile ? undefined : 260 }}>{APPROVE_UNCONFIRMED}</p>}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <DecideButton label="Reject…" quiet own={own} ownBandId={ownBandId} isMobile={isMobile} busy={approving !== null}
                      onPress={() => setRejecting(p)} />
                    <DecideButton label="Approve" own={own} ownBandId={ownBandId} isMobile={isMobile} busy={approving !== null}
                      buttonRef={p.id === tinted.id ? tinted.approveRef : undefined}
                      busyLabel={approving === p.id ? 'Approving…' : undefined} onPress={() => void approve(p)} />
                  </div>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {rejecting && (
        <RejectProofDialog teacherId={teacherId} firstName={firstName} proof={rejecting} isMobile={isMobile}
          onLate={words => tellLate(rejecting.id, words)} onClose={() => setRejecting(null)} />
      )}
    </section>
  );
}

/**
 * The proof the bell opened (?proof=, spec §2 B4): its item is tinted, scrolled into view and its Approve focused once;
 * the tint clears on the next click anywhere.
 */
function useBellHighlight(proofId: string | null) {
  const [id, setId] = useState(proofId);
  // Another bell for the same person (a new ?proof=): that proof now, even after a click cleared the last one.
  const [linked, setLinked] = useState(proofId);
  if (proofId !== linked) { setLinked(proofId); setId(proofId); }
  const itemRef = useRef<HTMLLIElement>(null);
  const approveRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!id) return;
    itemRef.current?.scrollIntoView({ block: 'center' });
    approveRef.current?.focus();
    const clear = () => setId(null);
    document.addEventListener('click', clear, { once: true });
    return () => document.removeEventListener('click', clear);
  }, [id]);
  return { id, itemRef, approveRef };
}

/**
 * Reject… (a quiet text button) or Approve (outline — Save training is the page's one filled button). On one's own record
 * it is off in place (`aria-disabled`, pointing to the band) and a press does nothing.
 */
function DecideButton({ label, quiet = false, own, ownBandId, isMobile, busy, busyLabel, buttonRef, onPress }: {
  label: string; quiet?: boolean; own: boolean; ownBandId: string; isMobile: boolean;
  buttonRef?: React.Ref<HTMLButtonElement>;
  /** Any approval is running: no second decision meanwhile. */
  busy: boolean;
  busyLabel?: string; onPress: () => void;
}) {
  const look: React.CSSProperties = own ? OFF
    : quiet ? { background: 'none', color: HR.accentText, border: '1px solid transparent', cursor: busy ? 'default' : 'pointer' }
    : { background: '#fff', color: HR.accentText, border: `1px solid ${HR.accent}`, cursor: busy ? 'default' : 'pointer' };
  return (
    <button ref={buttonRef} type="button" aria-disabled={own || undefined} aria-describedby={own ? ownBandId : undefined} disabled={!own && busy}
      onClick={() => { if (!own && !busy) onPress(); }}
      style={{
        ...look, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flex: isMobile ? 1 : undefined,
        minHeight: isMobile ? 44 : 36, padding: '0 14px', borderRadius: 8, fontSize: isMobile ? 15 : 13, fontWeight: 600, fontFamily: 'inherit',
        opacity: !own && busy && !busyLabel ? 0.6 : 1,
      }}>
      {!quiet && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 12 }} />}{busyLabel ?? label}
    </button>
  );
}

/** Reject, with the reason the person sees (1–500 characters). Stays open with the reason when it fails. */
function RejectProofDialog({ teacherId, firstName, proof, isMobile, onLate, onClose }: {
  teacherId: string; firstName: string; proof: WaitingProof; isMobile: boolean;
  /** Someone decided it first: the server's words, for the item. */
  onLate: (words: string) => void;
  onClose: () => void;
}) {
  const ids = useId();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // After the dialog's own focus (its Cancel): the reason is what's needed first.
  useEffect(() => { box.current?.focus(); }, []);
  const line = rejectReasonText(firstName, reason);
  const ok = reason.trim().length > 0 && !line.tooLong;

  const reject = async () => {
    if (busy || !ok) return;
    setBusy(true); setFailure(null);
    try {
      await rejectProof(teacherId, proof.id, reason.trim());
      showToast('Proof rejected');
      onClose();
    } catch (e) {
      if (decidedMeanwhile(e)) { onLate(e.message); onClose(); }
      else { setFailure('Couldn’t reject it. Try again.'); setBusy(false); }
    } finally {
      void invalidateTrainingRecord(qc, teacherId);
    }
  };

  return (
    <ConfirmDialog size="md" title={rejectTitle(firstName)} destructive confirmLabel="Reject" loadingLabel="Rejecting…" loading={busy}
      disabled={!ok} onConfirm={() => void reject()} onCancel={onClose}
      message={
        <div style={{ textAlign: 'left' }}>
          <p style={{ margin: '0 0 12px' }}>{rejectLine(proof)}</p>
          <label htmlFor={`${ids}-reason`} style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: HR.text }}>Reason</label>
          <textarea id={`${ids}-reason`} ref={box} rows={3} value={reason} onChange={e => setReason(e.target.value)}
            aria-invalid={line.tooLong || undefined} aria-describedby={`${ids}-line`}
            style={{ ...fieldStyle(isMobile), width: '100%', padding: '8px 12px', resize: 'vertical', ...(line.tooLong ? { borderColor: HR.red } : {}) }} />
          <p id={`${ids}-line`} role={line.tooLong ? 'alert' : undefined}
            style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: '4px 0 0', fontSize: 12, color: line.tooLong ? HR.red : HR.muted }}>
            {!line.tooLong && <FontAwesomeIcon icon={faCircleInfo} style={{ marginTop: 2, fontSize: 11 }} />}{line.text}
          </p>
          {failure && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12, color: HR.red }}>{failure}</p>}
        </div>
      } />
  );
}
