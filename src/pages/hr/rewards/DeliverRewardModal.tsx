import { useId, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../../components/common/FormModal.js';
import { FormRow } from '../../../components/common/FormRow.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { ApiError } from '../../../api/client.js';
import { POINTS_LIMITS, updateRedemption, type HrRedemption } from '../../../api/points.js';
import { malaysiaDay } from '../../../utils/malaysiaDate.js';
import { fmtDay } from '../../rewards/rewardsUi.js';
import { HR, LimitHint, fieldStyle, limitBorder } from '../points/pointsHrUi.js';
import { tooLongText } from '../../../utils/tooLongText.js';
import { alreadyDoneLine, personWord } from './rewardsHrUi.js';

// Deliver a reward (FB-102 F2 §6.4): an optional voucher code and instructions the person sees, then Delivered. If
// someone else got there first, the pop-up says so in one line and only closes.

export default function DeliverRewardModal({ row, onDone, onClose }: {
  row: HrRedemption;
  /** Delivered, or found already done — the lists refetch. */
  onDone: () => void;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const ids = useId();
  const { Who } = personWord(row.teacherName);
  const [code, setCode] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Settled elsewhere (delivered or cancelled by someone else, or gone), or refused: one line, Close only.
  const [settled, setSettled] = useState<string | null>(null);

  const tooLong = tooLongText(code, POINTS_LIMITS.voucherCodeMax) ?? tooLongText(instructions, POINTS_LIMITS.instructionsMax);
  const deliver = async () => {
    if (busy || tooLong) return;
    setBusy(true); setFailure(null);
    try {
      await updateRedemption(row.id, { status: 'delivered', voucherCode: code.trim() || null, instructions: instructions.trim() || null });
      showToast('Reward delivered');
      onDone();
      onClose();
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
        setSettled(alreadyDoneLine(e.body, iso => fmtDay(malaysiaDay(new Date(iso)))) ?? (e.status === 404 ? 'This reward is no longer on the list.' : e.message));
        onDone();
      } else if (e instanceof ApiError && e.status === 403) {
        // Their own reward, or their access changed: the server's words say which.
        setSettled(e.message);
      } else {
        setFailure(e instanceof ApiError ? e.message : 'Couldn’t deliver the reward. Try again.');
      }
    }
  };

  const field: React.CSSProperties = { ...fieldStyle(isMobile), width: '100%' };
  const subtitle = `${row.label} · ${row.teacherName ?? 'Unknown'}`;

  if (settled) {
    return (
      <FormModal title="Deliver reward" subtitle={subtitle} onClose={onClose} width={480}>
        <p style={{ margin: 0, fontSize: 13, color: HR.text }}>{settled}</p>
      </FormModal>
    );
  }
  return (
    <FormModal title="Deliver reward" subtitle={subtitle} onClose={onClose} width={480}
      primary={{ label: busy ? 'Delivering…' : isMobile ? 'Deliver' : 'Mark as delivered', onClick: () => void deliver(), busy, disabled: !!tooLong, hint: tooLong ?? undefined }}
      problemText={failure ?? undefined}
      notice={<span><FontAwesomeIcon icon={faBell} style={{ color: HR.muted, marginRight: 6 }} />{Who} is told it’s delivered.</span>}>
      <div style={{ display: 'grid', gap: 16 }}>
        <FormRow label="Voucher code" htmlFor={`${ids}-code`} isMobile={isMobile}>
          <input id={`${ids}-code`} value={code} onChange={e => setCode(e.target.value)} style={{ ...field, ...limitBorder(code, POINTS_LIMITS.voucherCodeMax) }} autoComplete="off" />
          <LimitHint text={code} max={POINTS_LIMITS.voucherCodeMax}>If there is one. {Who} sees it.</LimitHint>
        </FormRow>
        <FormRow label="Instructions" htmlFor={`${ids}-instructions`} isMobile={isMobile}>
          <textarea id={`${ids}-instructions`} rows={3} value={instructions} onChange={e => setInstructions(e.target.value)}
            style={{ ...field, padding: '8px 12px', resize: 'vertical', ...limitBorder(instructions, POINTS_LIMITS.instructionsMax) }} />
          <LimitHint text={instructions} max={POINTS_LIMITS.instructionsMax}>How to use or collect it. {Who} sees it.</LimitHint>
        </FormRow>
      </div>
    </FormModal>
  );
}
