import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../../components/common/FormModal.js';
import { FormRow } from '../../../components/common/FormRow.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { ApiError } from '../../../api/client.js';
import { POINTS_LIMITS, invalidatePoints, updateTransaction, type PointTransaction } from '../../../api/points.js';
import { fmtDay } from '../../rewards/rewardsUi.js';
import { FieldHint, HR, LimitHint, fieldStyle, firstNameOf, limitBorder } from './pointsHrUi.js';
import { tooLongText } from '../../../utils/tooLongText.js';
import { correctPointsProblem, rowWhat } from './staffPointsHistory.js';

// Correct a grant or deduction (FB-102 F1 §5.3): every field prefilled; the points are always typed as a positive number
// and sent back with the row's sign. Why it's corrected is required and logged, and the person sees it.

const REASON_MAX = POINTS_LIMITS.reasonMax;
/** The counter shows this close to the limit. */
const REASON_COUNT_FROM = REASON_MAX - 50;

export default function CorrectGrantModal({ row, name, balance, onClose }: {
  row: PointTransaction & { kind: 'earned' | 'deducted' };
  /** The person's real name. */
  name: string;
  balance: number;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const ids = useId();
  const who = firstNameOf(name);
  const isGrant = row.kind === 'earned';
  const old = Math.abs(row.delta);
  const [pointsText, setPointsText] = useState(String(old));
  const [label, setLabel] = useState(row.label);
  const [note, setNote] = useState(row.note ?? '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const pointsWrong = correctPointsProblem(pointsText, row, balance, who);
  const n = Number(pointsText.trim());
  const amountChanged = !pointsWrong && n !== old;
  const labelChanged = label.trim() !== row.label;
  const noteChanged = (note.trim() || null) !== (row.note ?? null);
  const changed = amountChanged || labelChanged || noteChanged;
  const reasonTooLong = reason.length > REASON_MAX;
  const missing = (label.trim() ? null : 'Add what it’s for.') ?? (changed && !reason.trim() ? 'Add why it’s corrected.' : null);
  // Shown in red at its field, so not repeated above the buttons.
  const tooLong = tooLongText(label, POINTS_LIMITS.labelMax) ?? tooLongText(note, POINTS_LIMITS.noteMax) ?? tooLongText(reason, REASON_MAX);
  const problem = pointsWrong ?? tooLong ?? missing;

  const save = async () => {
    if (problem || busy) return;
    // Nothing changed: there's nothing to log.
    if (!changed) { onClose(); return; }
    setBusy(true); setFailure(null);
    try {
      await updateTransaction(row.id, {
        ...(amountChanged ? { amount: isGrant ? n : -n } : {}),
        ...(labelChanged ? { label: label.trim() } : {}),
        ...(noteChanged ? { note: note.trim() || null } : {}),
        reason: reason.trim(),
      });
      invalidatePoints(qc, [row.teacherId]);
      showToast(isGrant ? 'Grant corrected' : 'Deduction corrected');
      onClose();
    } catch (e) {
      // Most refusals mean the balance on screen was out of date: fetch it again.
      invalidatePoints(qc, [row.teacherId]);
      setFailure(e instanceof ApiError ? e.message : 'Couldn’t save the correction. Try again.');
      setBusy(false);
    }
  };

  const field = fieldStyle(isMobile);
  // Only the points or what it's for reach the person; a note alone tells nobody.
  // Said as soon as the points or what it's for change — it explains why a reason is now asked for.
  const told = amountChanged || labelChanged;
  const fieldProblemShown = !!pointsWrong && pointsText.trim() !== '';

  return (
    <FormModal title={isGrant ? 'Correct grant' : 'Correct deduction'} subtitle={`${rowWhat(row)} · ${fmtDay(row.date)}`} onClose={onClose} width={480}
      primary={{ label: busy ? 'Saving…' : 'Save', onClick: () => void save(), busy, disabled: !!problem, hint: problem ?? undefined }}
      problemText={failure ?? ((!fieldProblemShown && !tooLong && (pointsWrong ?? missing)) || undefined)}
      problemTone={failure ? 'error' : 'info'}
      notice={told ? <span><FontAwesomeIcon icon={faBell} style={{ color: HR.muted, marginRight: 6 }} />{who} is told, with your reason.</span> : undefined}>
      <div style={{ display: 'grid', gap: 16 }}>
        <FormRow label="Happiness points" htmlFor={`${ids}-points`} isMobile={isMobile}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <input id={`${ids}-points`} inputMode="numeric" value={pointsText} onChange={e => setPointsText(e.target.value)}
              aria-invalid={fieldProblemShown} aria-describedby={fieldProblemShown ? `${ids}-points-hint` : undefined}
              style={{ ...field, width: 96, ...(fieldProblemShown ? { borderColor: HR.red } : {}) }} />
            <span style={{ fontSize: 13, color: HR.muted }}>pts</span>
          </span>
          {fieldProblemShown && <FieldHint tone="error" id={`${ids}-points-hint`}>{pointsWrong}</FieldHint>}
        </FormRow>
        <FormRow label="For" htmlFor={`${ids}-label`} isMobile={isMobile}>
          <input id={`${ids}-label`} value={label} onChange={e => setLabel(e.target.value)} style={{ ...field, width: '100%', ...limitBorder(label, POINTS_LIMITS.labelMax) }} />
          <LimitHint text={label} max={POINTS_LIMITS.labelMax}>Staff see this in their history.</LimitHint>
        </FormRow>
        <FormRow label="Note" htmlFor={`${ids}-note`} isMobile={isMobile}>
          <textarea id={`${ids}-note`} rows={3} value={note} onChange={e => setNote(e.target.value)}
            style={{ ...field, width: '100%', padding: '8px 12px', resize: 'vertical', ...limitBorder(note, POINTS_LIMITS.noteMax) }} />
          <LimitHint text={note} max={POINTS_LIMITS.noteMax}>Only managers and HR see it.</LimitHint>
        </FormRow>
        <FormRow label="Why it’s corrected" htmlFor={`${ids}-reason`} isMobile={isMobile}>
          <textarea id={`${ids}-reason`} rows={3} value={reason} onChange={e => setReason(e.target.value)}
            aria-invalid={reasonTooLong} style={{ ...field, width: '100%', padding: '8px 12px', resize: 'vertical', ...(reasonTooLong ? { borderColor: HR.red } : {}) }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <span style={{ flex: 1 }}>{reasonTooLong ? <FieldHint tone="error">Use {REASON_MAX} characters or fewer.</FieldHint> : <FieldHint>{who} sees it.</FieldHint>}</span>
            {reason.length > REASON_COUNT_FROM && (
              <span style={{ marginTop: 4, fontSize: 12, color: reasonTooLong ? HR.red : HR.muted, fontVariantNumeric: 'tabular-nums' }}>{reason.length} / {REASON_MAX}</span>
            )}
          </div>
        </FormRow>
      </div>
    </FormModal>
  );
}
