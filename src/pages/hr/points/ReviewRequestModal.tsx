import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../../components/common/FormModal.js';
import CoreValuesLine from '../../../components/common/CoreValuesLine.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { wasRefused, type ApiError } from '../../../api/client.js';
import {
  POINTS_LIMITS, approvePointsRequest, declinePointsRequest, invalidatePoints, waitingRequestsKey,
  type DecideRefusal, type WaitingPointsRequest,
} from '../../../api/points.js';
import { shortDay } from '../../../utils/lastDay.js';
import { todayInMalaysia } from '../../../utils/malaysiaDate.js';
import { HR, LimitHint, fieldStyle, firstNameOf, limitBorder } from './pointsHrUi.js';
import { alreadyDecidedText, alsoWaitingText, approvedText, howOftenText, requestDay, ruleOffText } from './requestFacts.js';

// Review a colleague's points request (ADR 0045 piece 6; UI-CONVENTIONS §5 "Review"): the facts, then Approve, or Decline
// with a reason as a second step in the same pop-up. Trying again is safe: the server answers a repeat with
// ALREADY_DECIDED and never grants twice. The server's sentences are never shown for a refusal: the screen words them.

const REASON_MAX = POINTS_LIMITS.requestNoteMax;
const DECLINE_ID = 'review-request-decline';

/** Settled: approved or declined (`next` focus is the list's job), or gone (decided elsewhere; the list reloads). */
export type ReviewOutcome = 'approved' | 'declined' | 'gone';

export default function ReviewRequestModal({ request, onClose, onDone }: {
  request: WaitingPointsRequest;
  onClose: () => void;
  onDone: (outcome: ReviewOutcome) => void;
}) {
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const today = todayInMalaysia();
  const [step, setStep] = useState<'review' | 'decline'>('review');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  // The points as shown: the rule's now, or the new ones after RULE_CHANGED (Approve then sends what's shown).
  const [amount, setAmount] = useState(request.rule?.amount ?? 0);
  const [changedTo, setChangedTo] = useState<number | null>(null);
  // Switched off or deleted meanwhile (RULE_OFF): Approve off; inactive or deleted is read from the reloaded row.
  const [offNow, setOffNow] = useState(false);
  // Someone else decided it (ALREADY_DECIDED, not by this reader): one line + Close.
  const [decided, setDecided] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const reasonBox = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (step === 'decline') reasonBox.current?.focus(); }, [step]);
  // Approve just turned off: focus the only action left.
  useEffect(() => { if (offNow) document.getElementById(DECLINE_ID)?.focus(); }, [offNow]);

  const asker = firstNameOf(request.requesterName);
  const them = firstNameOf(request.colleague.name);
  const off = ruleOffText(request.rule) ?? (offNow ? ruleOffText({ amount, active: false, coreValues: [] }) : null);
  const why = request.canDecide ? null : request.why;
  const reloadList = () => qc.invalidateQueries({ queryKey: waitingRequestsKey });

  const refused = (e: ApiError, action: 'approve' | 'decline') => {
    const body = (e.body ?? {}) as { rule?: { amount?: number; active?: boolean } | null; status?: string; decidedByName?: string | null; endedAt?: string | null; byYou?: boolean };
    const code = e.code as DecideRefusal | undefined;
    if (code === 'ALREADY_DECIDED') {
      // Their own earlier answer got through: say what the server holds, not the button just pressed.
      if (body.byYou) { finish(body.status === 'APPROVED' ? 'approved' : 'declined'); return; }
      setDecided(alreadyDecidedText(body, request, today));
      void reloadList();
      return;
    }
    if (code === 'RULE_CHANGED' && typeof body.rule?.amount === 'number') {
      // The list reloads so the core values shown are the rule's now, as the grant will write them.
      setAmount(body.rule.amount); setChangedTo(body.rule.amount); void reloadList(); return;
    }
    if (code === 'RULE_OFF') { setOffNow(true); void reloadList(); return; }
    // Refused for another reason (e.g. no longer theirs to decide): say it plainly, never the server's words.
    setDecided('You can’t decide this request now.');
    void reloadList();
  };

  const finish = (outcome: 'approved' | 'declined') => {
    showToast(outcome === 'approved' ? 'Points granted' : 'Request declined');
    if (outcome === 'approved') invalidatePoints(qc, [request.colleague.teacherId]);
    void reloadList();
    onDone(outcome);
  };

  const run = async (action: 'approve' | 'decline') => {
    setBusy(true); setUnconfirmed(false);
    try {
      if (action === 'approve') await approvePointsRequest(request.id, amount);
      else await declinePointsRequest(request.id, reason.trim());
      finish(action === 'approve' ? 'approved' : 'declined');
    } catch (e) {
      if (wasRefused(e)) refused(e, action);
      else setUnconfirmed(true);
    } finally {
      setBusy(false);
    }
  };

  const subtitle = `${request.colleague.name} · ${request.ruleLabel}`;
  const unconfirmedLine = (action: 'approve' | 'decline') =>
    `We couldn’t confirm this. Try again. It won’t be ${action === 'approve' ? 'granted' : 'declined'} twice.`;

  if (decided) {
    return (
      <FormModal title="Review request" subtitle={subtitle} onClose={() => onDone('gone')} width={520}>
        <p style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 13, color: '#475569' }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12 }} />{decided}
        </p>
      </FormModal>
    );
  }

  if (step === 'decline') {
    const tooLong = reason.length > REASON_MAX;
    const empty = !reason.trim();
    return (
      <FormModal title="Decline request" subtitle={subtitle} onClose={onClose} width={520}
        secondary={{ label: 'Back', onClick: () => setStep('review') }}
        primary={{ label: busy ? 'Declining…' : 'Decline', busy, disabled: empty || tooLong || busy, tone: HR.red, onClick: () => void run('decline'),
          hint: empty ? 'Write a reason.' : undefined }}
        problemText={unconfirmed ? unconfirmedLine('decline') : empty ? 'Write a reason.' : undefined}
        problemTone={unconfirmed ? 'error' : 'info'}>
        <label htmlFor="decline-reason" style={{ display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600, color: HR.text }}>Reason</label>
        <textarea id="decline-reason" ref={reasonBox} rows={3} value={reason} onChange={e => setReason(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') e.stopPropagation(); }}
          aria-describedby="decline-reason-hint" aria-invalid={tooLong || undefined}
          style={{ ...fieldStyle(isMobile), width: '100%', padding: '8px 12px', lineHeight: 1.45, resize: 'vertical', ...limitBorder(reason, REASON_MAX) }} />
        <div id="decline-reason-hint">
          <LimitHint text={reason} max={REASON_MAX}>{asker} sees this, not who declined. {them} isn’t told.</LimitHint>
        </div>
      </FormModal>
    );
  }

  const approveOff = why ?? off;
  return (
    <FormModal title="Review request" subtitle={subtitle} onClose={onClose} width={520}
      secondary={{ label: 'Decline…', id: DECLINE_ID, disabled: !request.canDecide, onClick: () => setStep('decline') }}
      primary={{ label: busy ? 'Approving…' : 'Approve', busy, disabled: !!approveOff || busy, hint: approveOff ?? undefined, onClick: () => void run('approve') }}
      problemText={unconfirmed ? unconfirmedLine('approve') : approveOff ?? undefined}
      problemTone={unconfirmed ? 'error' : 'info'}
      notice={approveOff ? undefined : (
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'baseline' }}>
          <FontAwesomeIcon icon={faBell} style={{ fontSize: 12 }} />
          <span><strong>{them} gets {amount.toLocaleString('en-MY')} points</strong> and is told {asker} suggested it.</span>
        </span>
      )}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Fact label="Points" mobile={isMobile}>
          {request.rule ? `${amount.toLocaleString('en-MY')} points` : '—'}
          {request.rule && <CoreValuesLine names={request.rule.coreValues.map(v => v.name)} />}
          {changedTo !== null && (
            <span role="alert" style={{ display: 'block', marginTop: 4, fontSize: 13, fontWeight: 600, color: HR.red }}>
              The points changed to {changedTo.toLocaleString('en-MY')}. Check before you approve.
            </span>
          )}
        </Fact>
        <Fact label={`What ${asker} saw`} mobile={isMobile}>
          <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{request.note}</span>
        </Fact>
        <Fact label="Suggested by" mobile={isMobile}>{asker} · {shortDay(requestDay(request.createdAt), today)}</Fact>
        <Fact label="Also waiting" mobile={isMobile}>{alsoWaitingText(request.othersWaiting)}</Fact>
        <Fact label="Approved this year" mobile={isMobile}>{approvedText(request)}</Fact>
        <Fact label="How often" mobile={isMobile}>{howOftenText(request)}</Fact>
        <p style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 12, color: HR.muted }}>
          <FontAwesomeIcon icon={faCircleInfo} />If this describes an incident, check that it’s in the Incident Log.
        </p>
      </div>
    </FormModal>
  );
}

/** A read-only row: label 12 over the value 13 (phone: 13 over 15). */
function Fact({ label, mobile, children }: { label: string; mobile: boolean; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: mobile ? 13 : 12, color: HR.muted, marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: mobile ? 15 : 13, color: HR.strong, lineHeight: 1.45, overflowWrap: 'anywhere' }}>{children}</div>
    </div>
  );
}
