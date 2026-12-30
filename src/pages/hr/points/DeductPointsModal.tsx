import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../../components/common/FormModal.js';
import { FormRow } from '../../../components/common/FormRow.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { wasRefused } from '../../../api/client.js';
import { POINTS_LIMITS, deductPoints, invalidatePoints, pointsProblem } from '../../../api/points.js';
import { FieldHint, HR, LimitHint, fieldStyle, firstNameOf, limitBorder } from './pointsHrUi.js';
import { tooLongText } from '../../../utils/tooLongText.js';
import { forgetRequestId, purposeOf, requestIdFor, usedUp } from '../../../utils/requestIds.js';
import { earlierDeductLine, earlierOf, idWasUsed } from './sentTwice.js';

// Deduct points (FB-102 F1 §5.2): one person, up to their balance, with the reason they'll see. A grant made by mistake
// is corrected or removed instead, so the Leaderboard stays right.

export default function DeductPointsModal({ teacherId, name, balance, onClose }: {
  teacherId: string; name: string;
  /** Their balance as the screen has it now (refetched after a refusal, so pass the live copy). */
  balance: number;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const ids = useId();
  const who = firstNameOf(name);
  const [pointsText, setPointsText] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** An earlier deduction that went through is news, not a failure (ADR 0047). */
  const [failureTone, setFailureTone] = useState<'error' | 'info'>('error');

  const max = Math.min(balance, POINTS_LIMITS.grantMax);
  const t = pointsText.trim();
  const rangeProblem = pointsProblem(pointsText, 1, max);
  // Past the balance, say what they have rather than the bare range.
  const pointsWrong = rangeProblem && /^\d+$/.test(t) && Number(t) >= 1
    ? `${who} has ${balance.toLocaleString('en-MY')} happiness points. Deduct ${max.toLocaleString('en-MY')} or fewer.`
    : rangeProblem;
  const missing = reason.trim() ? null : 'Add a reason.';
  // Shown in red at its field, so not repeated above the buttons.
  const tooLong = tooLongText(reason, POINTS_LIMITS.labelMax) ?? tooLongText(note, POINTS_LIMITS.noteMax);
  const problem = pointsWrong ?? missing ?? tooLong;
  const n = Number(t);

  const deduct = async () => {
    if (problem || busy) return;
    setBusy(true); setFailure(null);
    // The same id until the server says it was used, so a press after a lost answer can't take twice (ADR 0047).
    const purpose = purposeOf.deduct(teacherId);
    try {
      const done = await deductPoints(teacherId, { amount: n, reason: reason.trim(), note: note.trim() || null, requestId: requestIdFor(purpose) });
      forgetRequestId(purpose);
      invalidatePoints(qc, [teacherId]);
      showToast(done.repeated ? 'Already deducted' : 'Happiness points deducted');
      onClose();
    } catch (e) {
      if (usedUp(e)) forgetRequestId(purpose);
      // Most refusals mean the balance on screen was out of date: fetch it again.
      invalidatePoints(qc, [teacherId]);
      const earlier = earlierOf(e);
      setFailureTone(earlier ? 'info' : 'error');
      setFailure(earlier ? earlierDeductLine(who, earlier)
        : idWasUsed(e) ? `Couldn’t deduct from ${who}. Nothing was taken — deduct again.`
        : wasRefused(e) ? e.message : `We couldn’t confirm the deduction from ${who}. Check ${who}’s history before deducting again.`);
      setBusy(false);
    }
  };

  const field = fieldStyle(isMobile);
  const typedWrong = t !== '' && !!pointsWrong;

  return (
    <FormModal title="Deduct happiness points" subtitle={name} onClose={onClose} width={440}
      primary={{ label: busy ? 'Deducting…' : isMobile ? 'Deduct' : 'Deduct happiness points', onClick: () => void deduct(), busy, disabled: !!problem, hint: problem ?? undefined, tone: HR.red }}
      problemText={failure ?? ((!typedWrong && (pointsWrong ?? missing)) || undefined)} problemTone={failure ? failureTone : 'info'}
      notice={!problem ? <span><FontAwesomeIcon icon={faBell} style={{ color: HR.muted, marginRight: 6 }} /><strong>{who} loses {n.toLocaleString('en-MY')} happiness points</strong> and is told why.</span> : undefined}>
      <div style={{ display: 'grid', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 12, color: HR.muted }}>
          <span>Granted by mistake? Correct or remove that grant instead, so the Leaderboard stays right.</span>
        </p>
        <FormRow label="Happiness points" htmlFor={`${ids}-points`} isMobile={isMobile}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <input id={`${ids}-points`} inputMode="numeric" value={pointsText} onChange={e => setPointsText(e.target.value)}
              aria-invalid={typedWrong} aria-describedby={`${ids}-points-hint`}
              style={{ ...field, width: 96, ...(typedWrong ? { borderColor: HR.red } : {}) }} />
            <span style={{ fontSize: 13, color: HR.muted }}>pts</span>
          </span>
          {typedWrong
            ? <FieldHint tone="error" id={`${ids}-points-hint`}>{pointsWrong}</FieldHint>
            : <FieldHint id={`${ids}-points-hint`}>{who} has {balance.toLocaleString('en-MY')} happiness points.</FieldHint>}
        </FormRow>
        <FormRow label="Reason" htmlFor={`${ids}-reason`} isMobile={isMobile}>
          <input id={`${ids}-reason`} value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, width: '100%', ...limitBorder(reason, POINTS_LIMITS.labelMax) }} />
          <LimitHint text={reason} max={POINTS_LIMITS.labelMax}>{who} sees this.</LimitHint>
        </FormRow>
        <FormRow label="Note" htmlFor={`${ids}-note`} isMobile={isMobile}>
          <textarea id={`${ids}-note`} rows={3} value={note} onChange={e => setNote(e.target.value)}
            style={{ ...field, width: '100%', padding: '8px 12px', resize: 'vertical', ...limitBorder(note, POINTS_LIMITS.noteMax) }} />
          <LimitHint text={note} max={POINTS_LIMITS.noteMax}>Only managers and HR see it.</LimitHint>
        </FormRow>
      </div>
    </FormModal>
  );
}
