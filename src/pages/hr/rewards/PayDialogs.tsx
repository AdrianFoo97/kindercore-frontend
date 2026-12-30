import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import FormModal from '../../../components/common/FormModal.js';
import ConfirmDialog from '../../../components/common/ConfirmDialog.js';
import { FormRow } from '../../../components/common/FormRow.js';
import PrivateAttachments from '../../../components/common/PrivateAttachments.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { ApiError } from '../../../api/client.js';
import type { HrRedemption } from '../../../api/points.js';
import {
  REWARD_RECEIPT_LIMITS, fetchReceiptFile, fetchRewardPayments, markRewardNotPaid, markRewardPaid, paidOnProblem,
  paymentsKey, receiptFileKey, senText,
} from '../../../api/rewardReceipts.js';
import { malaysiaDay } from '../../../utils/malaysiaDate.js';
import { fmtDay } from '../../rewards/rewardsUi.js';
import { FieldHint, HR, fieldStyle, limitBorder } from '../points/pointsHrUi.js';
import { approvedDayOf, personWord, toPaySen } from './rewardsHrUi.js';

// To pay's pop-ups (ADR 0073 §7; UI-CONVENTIONS §5): Mark as paid (the date paid and an optional reference — the money
// moves outside KinderCore), Mark as not paid (a mistake undone, with the reason the person is told) and the read-only
// payment record. Each closes on an answer; on no answer it stays open with what was typed.

const payText = (r: HrRedemption) => { const sen = toPaySen(r); return sen === null ? 'this' : senText(sen); };

/** A 409/404: someone got there first, or it's gone — said as info, and the list refreshes. */
const settledElsewhere = (e: unknown): e is ApiError => e instanceof ApiError && (e.status === 409 || e.status === 404);

export function MarkPaidModal({ row, today, onDone, onClose }: { row: HrRedemption; today: string; onDone: () => Promise<unknown>; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const dayWrong = paidOnProblem(paidOn, { approvedDay: approvedDayOf(row), today });
  const refTooLong = reference.length > REWARD_RECEIPT_LIMITS.referenceMax;
  const refWrong = refTooLong ? `Use ${REWARD_RECEIPT_LIMITS.referenceMax} characters or fewer for the reference.` : null;
  const problem = dayWrong ?? refWrong;

  const save = async () => {
    if (busy || problem) return;
    setBusy(true); setFailure(null);
    try {
      await markRewardPaid(row.id, { paidOn, reference: reference.trim() || null });
      showToast('Marked as paid');
    } catch (e) {
      if (!settledElsewhere(e)) {
        setFailure(e instanceof ApiError ? e.message : 'Couldn’t mark it as paid. Try again.');
        setBusy(false);
        return;
      }
      showToast(e.message, 'info');
    }
    void onDone();
    onClose();
  };

  return (
    <FormModal title="Mark as paid" subtitle={`${payText(row)} · ${row.teacherName ?? 'Unknown'} · ${row.label}`} onClose={onClose} width={400}
      primary={{ label: busy ? 'Saving…' : 'Mark as paid', onClick: () => void save(), busy, disabled: !!problem || busy, hint: problem ?? undefined }}
      problemText={failure ?? undefined}>
      <div style={{ display: 'grid', gap: 16 }}>
        <label style={{ display: 'block' }}>
          <span style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: HR.text }}>Date paid</span>
          <input type="date" value={paidOn} max={today} min={approvedDayOf(row) ?? undefined} onChange={e => { setPaidOn(e.target.value); setFailure(null); }}
            aria-invalid={!!dayWrong || undefined} style={{ ...fieldStyle(isMobile), width: '100%', ...(dayWrong ? { borderColor: HR.red } : {}) }} />
          {dayWrong && <FieldHint tone="error">{dayWrong}</FieldHint>}
        </label>
        <label style={{ display: 'block' }}>
          <span style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: HR.text }}>
            Reference <span style={{ fontWeight: 400, color: HR.muted }}>(optional)</span>
          </span>
          <input type="text" value={reference} placeholder="e.g. bank reference" onChange={e => { setReference(e.target.value); setFailure(null); }}
            aria-invalid={refTooLong || undefined} style={{ ...fieldStyle(isMobile), width: '100%', ...limitBorder(reference, REWARD_RECEIPT_LIMITS.referenceMax) }} />
          {refWrong && <FieldHint tone="error">{refWrong}</FieldHint>}
        </label>
      </div>
    </FormModal>
  );
}

/** Marked paid by mistake: back on Unpaid, and the person is told the reason (they were told it was paid). */
export function NotPaidDialog({ row, onDone, onClose }: { row: HrRedemption; onDone: () => Promise<unknown>; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { who } = personWord(row.teacherName);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const max = REWARD_RECEIPT_LIMITS.reasonMax;
  const tooLong = reason.length > max;
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { box.current?.focus(); }, []);

  const send = async () => {
    if (busy || !reason.trim() || tooLong) return;
    setBusy(true); setFailure(null);
    try {
      await markRewardNotPaid(row.id, reason.trim());
      showToast('Marked as not paid');
    } catch (e) {
      if (!settledElsewhere(e)) {
        setFailure(e instanceof ApiError ? e.message : 'Couldn’t mark it as not paid. Try again.');
        setBusy(false);
        return;
      }
      showToast(e.message, 'info');
    }
    void onDone();
    onClose();
  };

  return (
    <ConfirmDialog size="md" title={`Mark ${payText(row)} as not paid?`} confirmLabel="Mark as not paid" loadingLabel="Saving…" loading={busy}
      cancelLabel="Back" disabled={!reason.trim() || tooLong} onConfirm={() => void send()} onCancel={onClose}
      message={
        <div style={{ textAlign: 'left' }}>
          <p style={{ margin: '0 0 12px' }}>It goes back to Unpaid, and {who} is told your reason.</p>
          <label style={{ display: 'block' }}>
            <span style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: HR.text }}>Reason</span>
            <textarea ref={box} rows={3} value={reason} onChange={e => setReason(e.target.value)} aria-invalid={tooLong}
              style={{ ...fieldStyle(isMobile), width: '100%', padding: '8px 12px', resize: 'vertical', ...limitBorder(reason, max) }} />
          </label>
          {tooLong && <FieldHint tone="error">Use {max} characters or fewer.</FieldHint>}
          {failure && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12, color: HR.red }}>{failure}</p>}
        </div>
      } />
  );
}

/** Read-only: what was spent and paid, when, the reference, who, the receipts, and each step of the record. */
export function PaymentRecordModal({ row, onClose }: { row: HrRedemption; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const history = useQuery({ queryKey: paymentsKey(row.id), queryFn: () => fetchRewardPayments(row.id) });
  const showLoading = useDelayedFlag(history.isPending);
  const rc = row.receipt;
  const pay = toPaySen(row);
  const fact = (label: string, value: React.ReactNode, muted = false) => (
    <FormRow label={label} isMobile={isMobile}>
      <p style={{ margin: 0, minHeight: isMobile ? undefined : 36, display: 'flex', alignItems: 'center', fontSize: 13, color: muted ? HR.muted : HR.strong, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{value}</p>
    </FormRow>
  );
  return (
    <FormModal title="Payment record" subtitle={`${row.label} · ${row.teacherName ?? 'Unknown'}`} onClose={onClose} width={440}>
      <div style={{ display: 'grid', gap: 12 }}>
        {rc && fact('Spent', senText(rc.spentSen))}
        {fact('Paid', pay === null ? '—' : senText(pay), pay === null)}
        {fact('Date paid', rc?.paidOn ? fmtDay(rc.paidOn) : 'Not paid', !rc?.paidOn)}
        {fact('Reference', rc?.paidReference ?? 'None', !rc?.paidReference)}
        {fact('Marked by', rc?.paidByName ?? '—', !rc?.paidByName)}
        {rc && fact('Receipt date', fmtDay(rc.receiptDate))}
        {rc && rc.files.length > 0 && (
          <FormRow label="Receipt" isMobile={isMobile}>
            <PrivateAttachments files={rc.files} size={44} allowDownload={false} marginTop={0} cacheKey={receiptFileKey(rc.id)}
              load={fileId => fetchReceiptFile(row.teacherId, row.id, rc.id, fileId)} />
          </FormRow>
        )}
        <FormRow label="History" isMobile={isMobile}>
          {history.isPending ? <p style={{ margin: 0, fontSize: 13, color: HR.muted, minHeight: 36, display: 'flex', alignItems: 'center' }}>{showLoading ? 'Loading…' : ''}</p>
            : history.isError ? (
              <p style={{ margin: 0, fontSize: 13, color: HR.text, minHeight: 36, display: 'flex', alignItems: 'center', gap: 8 }}>
                Couldn’t load the record.
                <button type="button" onClick={() => void history.refetch()} style={{ minHeight: isMobile ? 44 : 28, padding: 0, border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
              </p>
            ) : (
              <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8, paddingTop: isMobile ? 0 : 9 }}>
                {history.data.map(p => (
                  <li key={p.id} style={{ fontSize: 13, color: HR.strong, lineHeight: 1.45 }}>
                    <span style={{ fontWeight: 600 }}>{p.kind === 'PAID' ? `Paid ${senText(p.amountSen)}` : 'Marked as not paid'}</span>
                    <span style={{ color: HR.muted }}>
                      {' · '}{p.kind === 'PAID' && p.paidOn ? fmtDay(p.paidOn) : fmtDay(malaysiaDay(new Date(p.at)))}
                      {p.byName ? ` · ${p.byName}` : ''}
                    </span>
                    {p.reference && <span style={{ display: 'block', color: HR.text }}>{p.reference}</span>}
                    {p.reason && <span style={{ display: 'block', color: HR.text, whiteSpace: 'pre-line' }}>{p.reason}</span>}
                  </li>
                ))}
              </ol>
            )}
        </FormRow>
      </div>
    </FormModal>
  );
}
