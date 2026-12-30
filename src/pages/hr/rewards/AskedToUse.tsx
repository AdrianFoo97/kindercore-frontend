import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import ConfirmDialog from '../../../components/common/ConfirmDialog.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { ApiError } from '../../../api/client.js';
import { POINTS_LIMITS, declineRewardUse, switchesOf, type HrRedemption } from '../../../api/points.js';
import { fetchReceiptFile, receiptFileKey, senText } from '../../../api/rewardReceipts.js';
import { EXPIRED_REWARD, HR_RECEIPT_STATUS, HR_USE_STATUS, resolveRewardIcon } from '../../../constants/pointsMeta.js';
import PrivateAttachments from '../../../components/common/PrivateAttachments.js';
import { malaysiaDay } from '../../../utils/malaysiaDate.js';
import { daysAgoText } from '../../../utils/lastDay.js';
import { deliveredDay, fmtDay, usedDay } from '../../rewards/rewardsUi.js';
import { HR, fieldStyle } from '../points/pointsHrUi.js';
import { OWN_USE, personWord, toPaySen } from './rewardsHrUi.js';

// Rewards to deliver → Asked to use (points-rewards.md): staff asked to use a reward they received (half-day leave, a
// voucher…); whole-school HR approves it (used, final) or declines it with a reason (it's theirs to use again). A receipt
// reward's ask carries the receipt and what approving pays (ADR 0073); approved, it moves to To pay. Oldest ask first,
// all of it. Nobody answers their own.

const REASON_MAX = POINTS_LIMITS.reasonMax;
/** The counter shows this close to the limit, as on Cancel. */
const REASON_COUNT_FROM = REASON_MAX - 50;
/** The person's own words, quoted so they never read as the reward's description. */
const quoted = (note: string) => `“${note}”`;
const askedDay = (r: HrRedemption) => (r.useRequestedAt ? malaysiaDay(new Date(r.useRequestedAt)) : r.redeemedDate);
const staffName = (r: HrRedemption) => `${r.teacherName ?? 'Unknown'}${r.isOwn ? ' (you)' : ''}`;

interface Props {
  rows: HrRedemption[]; today: string; highlight: string | null; highlightRef: React.MutableRefObject<HTMLElement | null>;
  /** The row being approved now. */
  approving: string | null;
  onApprove: (r: HrRedemption) => void; onDecline: (r: HrRedemption) => void;
}

/** The asks, a table on a computer and cards on a phone. */
export function AskedToUseList(props: Props) {
  const { isMobile } = useIsMobile();
  return isMobile ? <Cards {...props} /> : <Table {...props} />;
}

function Tile({ icon }: { icon: string }) {
  return (
    <span aria-hidden style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 6, background: '#f1f5f9', color: '#475569', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <FontAwesomeIcon icon={resolveRewardIcon(icon)} style={{ fontSize: 12 }} />
    </span>
  );
}

/** The day they want it, or "Any day" — a receipt reward's ask, the receipt's date. */
const forDay = (r: HrRedemption) => (r.receipt ? `Receipt ${fmtDay(r.receipt.receiptDate)}` : r.useOn ? fmtDay(r.useOn) : 'Any day');

/** A receipt ask: its files and "Spent RM 12.50 · Pay RM 12.00". */
function ReceiptFacts({ r, size }: { r: HrRedemption; size: number }) {
  const rc = r.receipt;
  if (!rc) return null;
  const pay = toPaySen(r);
  return (
    <>
      <span style={{ display: 'block', marginTop: 4, fontSize: 13, color: HR.text, fontVariantNumeric: 'tabular-nums' }}>
        Spent {senText(rc.spentSen)}{pay !== null && <> · Pay <strong style={{ color: HR.strong }}>{senText(pay)}</strong></>}
      </span>
      {rc.files.length > 0 && (
        <PrivateAttachments files={rc.files} size={size} marginTop={6} allowDownload={false} cacheKey={receiptFileKey(rc.id)}
          load={fileId => fetchReceiptFile(r.teacherId, r.id, rc.id, fileId)} />
      )}
    </>
  );
}

function Buttons({ r, approving, onApprove, onDecline, mobile = false }: Pick<Props, 'approving' | 'onApprove' | 'onDecline'> & { r: HrRedemption; mobile?: boolean }) {
  const busy = approving === r.id;
  const off = r.isOwn || busy;
  const base: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flex: mobile ? 1 : undefined,
    minHeight: mobile ? 44 : 28, padding: '0 10px', borderRadius: 8, background: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
  };
  return (
    <span style={{ display: 'flex', gap: 8 }}>
      <button type="button" aria-disabled={off || undefined} title={r.isOwn ? OWN_USE : undefined}
        onClick={() => { if (!off) onApprove(r); }}
        style={{ ...base, border: `1px solid ${off ? HR.border : '#c7d2fe'}`, color: off ? HR.muted : HR.accentText, cursor: off ? 'default' : 'pointer' }}>
        <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11 }} />{busy ? 'Approving…' : 'Approve'}
      </button>
      <button type="button" aria-disabled={off || undefined} title={r.isOwn ? OWN_USE : undefined}
        onClick={() => { if (!off) onDecline(r); }}
        style={{ ...base, border: `1px solid ${HR.border}`, color: off ? HR.muted : HR.text, cursor: off ? 'default' : 'pointer' }}>
        <FontAwesomeIcon icon={faXmark} style={{ fontSize: 11 }} />Decline
      </button>
    </span>
  );
}

const sub: React.CSSProperties = { display: 'block', marginTop: 2, fontSize: 12, color: HR.muted };

function Table({ rows, today, highlight, highlightRef, approving, onApprove, onDecline }: Props) {
  const th = (label: string, width?: number) => (
    <th key={label} style={{ width, padding: '0 16px', height: 36, textAlign: 'left', fontSize: 12, fontWeight: 600, color: HR.muted, borderBottom: `1px solid ${HR.border}` }}>{label}</th>
  );
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr>{[th('Asked', 112), th('Reward'), th('Staff', 200), th('For', 112), th('', 200)]}</tr></thead>
        <tbody>
          {rows.map(r => {
            const lit = highlight === r.id;
            const cell: React.CSSProperties = { padding: '12px 16px', verticalAlign: 'top' };
            return (
              <tr key={r.id} ref={lit ? el => { highlightRef.current = el; } : undefined} className="rtd-row"
                style={{ borderTop: `1px solid ${HR.border}`, background: lit ? HR.soft : undefined, boxShadow: lit ? `inset 3px 0 0 ${HR.accent}` : undefined }}>
                <td style={{ ...cell, fontSize: 13, color: HR.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {fmtDay(askedDay(r))}<span style={sub}>{daysAgoText(askedDay(r), today)}</span>
                </td>
                <td style={cell}>
                  <span style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <Tile icon={r.icon} />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: HR.strong }}>{r.label}</span>
                      <ReceiptFacts r={r} size={40} />
                      {r.useNote && <span style={{ ...sub, color: HR.text, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{quoted(r.useNote)}</span>}
                      <span style={{ ...sub, fontVariantNumeric: 'tabular-nums' }}>{r.redemptionCode}</span>
                    </span>
                  </span>
                </td>
                <td style={{ ...cell, fontSize: 13, color: HR.text }}>
                  {staffName(r)}
                  {/* The buttons' reason in words, not only a tooltip. */}
                  {r.isOwn && <span style={sub}>{OWN_USE}</span>}
                </td>
                <td style={{ ...cell, fontSize: 13, color: HR.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{forDay(r)}</td>
                <td style={{ ...cell, padding: '8px 16px', textAlign: 'right' }}>
                  <span style={{ display: 'inline-flex' }}><Buttons r={r} approving={approving} onApprove={onApprove} onDecline={onDecline} /></span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Cards({ rows, today, highlight, highlightRef, approving, onApprove, onDecline }: Props) {
  return (
    <>
      {rows.map((r, i) => {
        const lit = highlight === r.id;
        return (
          <div key={r.id} ref={lit ? el => { highlightRef.current = el; } : undefined}
            style={{ padding: '12px 16px', borderTop: i ? `1px solid ${HR.border}` : 'none', background: lit ? HR.soft : undefined, boxShadow: lit ? `inset 3px 0 0 ${HR.accent}` : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Tile icon={r.icon} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: HR.strong }}>{r.label}</span>
            </div>
            <div style={{ marginTop: 4, fontSize: 13, color: HR.text }}>{staffName(r)} · {r.receipt ? forDay(r) : `For ${forDay(r)}`}</div>
            <ReceiptFacts r={r} size={44} />
            <div style={{ marginTop: 2, fontSize: 13, color: HR.muted }}>Asked {fmtDay(askedDay(r))} · {daysAgoText(askedDay(r), today)}</div>
            {r.useNote && <p style={{ margin: '6px 0 0', fontSize: 13, color: HR.text, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{quoted(r.useNote)}</p>}
            {r.isOwn && <p style={{ margin: '6px 0 0', fontSize: 13, color: HR.muted }}>{OWN_USE}</p>}
            <div style={{ marginTop: 10 }}><Buttons r={r} approving={approving} onApprove={onApprove} onDecline={onDecline} mobile /></div>
          </div>
        );
      })}
    </>
  );
}

/**
 * On HR's Delivered list: where a delivered reward's use stands — asked, used, expired, or its last day; a receipt
 * reward's receipt sent, to pay or paid. One that needs no OK to use was simply received: no ask words. Nothing otherwise.
 */
export function UseLine({ r }: { r: HrRedemption }) {
  const pay = toPaySen(r);
  const receiptChip = r.receiptState === 'sent' || r.receiptState === 'approved' || r.receiptState === 'paid' ? HR_RECEIPT_STATUS[r.receiptState] : null;
  const chip = receiptChip ?? (r.status === 'use_requested' || r.status === 'used' ? HR_USE_STATUS[r.status] : r.expired ? EXPIRED_REWARD : null);
  const text = r.receiptState === 'paid' ? `Paid ${r.receipt?.paidOn ? fmtDay(r.receipt.paidOn) : ''}${pay !== null ? ` · ${senText(pay)}` : ''}`
    : r.receiptState === 'approved' ? `Approved ${fmtDay(usedDay(r))}${pay !== null ? ` · Pay ${senText(pay)}` : ''}`
    : r.status === 'used' ? `Used ${fmtDay(usedDay(r))}${r.usedByName ? ` · by ${r.usedByName}` : ''}`
    : r.status === 'delivered' && !switchesOf(r).needsUseApproval ? `Received ${fmtDay(deliveredDay(r))}`
    : r.expired && r.expiresOn ? `Expired ${fmtDay(r.expiresOn)}`
    : r.status === 'use_requested' ? (r.receipt ? forDay(r) : `For ${forDay(r)}`)
    : r.expiresOn ? `Use by ${fmtDay(r.expiresOn)}` : null;
  if (!chip && !text) return null;
  return (
    <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4, fontSize: 12, color: HR.muted }}>
      {chip && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 22, padding: '0 8px', borderRadius: 999, background: chip.bg, color: chip.color, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
          <FontAwesomeIcon icon={chip.icon} style={{ fontSize: 10 }} />{chip.label}
        </span>
      )}
      {text && <span style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</span>}
    </span>
  );
}

/** Decline an ask to use, with the reason the person is told; it goes back to theirs to use. Stays open on no answer. */
export function DeclineUseDialog({ row, onDone, onClose }: { row: HrRedemption; onDone: () => Promise<unknown>; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { who, whose } = personWord(row.teacherName);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const tooLong = reason.length > REASON_MAX;
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const decline = async () => {
    if (busy || !reason.trim() || tooLong) return;
    setBusy(true); setFailure(null);
    try {
      await declineRewardUse(row.id, reason.trim());
      showToast(row.receipt ? 'Receipt declined' : 'Use declined');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
        showToast(e.message, 'info');
      } else {
        setFailure(e instanceof ApiError ? e.message : 'Couldn’t decline it. Try again.');
        setBusy(false);
        void onDone();
        return;
      }
    }
    void onDone();
    onClose();
  };
  return (
    <ConfirmDialog size="md" title={row.receipt ? `Decline ${row.teacherName ? whose : 'this'} receipt?` : `Decline ${row.teacherName ? whose : 'this'} ${row.label}?`}
      confirmLabel="Decline" loadingLabel="Declining…" loading={busy} cancelLabel="Back" disabled={!reason.trim() || tooLong}
      onConfirm={() => void decline()} onCancel={onClose}
      message={
        <div style={{ textAlign: 'left' }}>
          <p style={{ margin: '0 0 12px' }}>{row.receipt ? row.label : 'It'} stays {who === 'the staff member' ? 'theirs' : `${who}’s`} to use, and {who} is told your reason.</p>
          <label style={{ display: 'block' }}>
            <span style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: HR.text }}>Reason</span>
            <textarea ref={box} rows={4} value={reason} onChange={e => setReason(e.target.value)} aria-invalid={tooLong}
              style={{ ...fieldStyle(isMobile), width: '100%', padding: '8px 12px', resize: 'vertical', ...(tooLong ? { borderColor: HR.red } : {}) }} />
          </label>
          {(tooLong || reason.length > REASON_COUNT_FROM) && (
            <div style={{ display: 'flex', gap: 8, marginTop: 4, fontSize: 12 }}>
              <span role={tooLong ? 'alert' : undefined} style={{ flex: 1, color: HR.red }}>{tooLong ? `Use ${REASON_MAX} characters or fewer.` : ''}</span>
              <span style={{ color: tooLong ? HR.red : HR.muted, fontVariantNumeric: 'tabular-nums' }}>{reason.length} / {REASON_MAX}</span>
            </div>
          )}
          {failure && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12, color: HR.red }}>{failure}</p>}
        </div>
      } />
  );
}
