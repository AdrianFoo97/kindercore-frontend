import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { faCircleCheck, faClockRotateLeft, faPen, faRotateLeft, faTrash } from '@fortawesome/free-solid-svg-icons';
import RowMenu, { type RowMenuEntry } from '../../components/common/RowMenu.js';
import { PrivateFileViewer } from '../../components/common/PrivateAttachments.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { deleteClaim, fetchHrReceipt, invalidateMedical, receiptKey, type HrClaim } from '../../api/medicalClaims.js';
import { firstNameOf } from '../hr/points/pointsHrUi.js';
import { dayText, fullDayText, hrStatusText, senText } from './claimWords.js';
import { ClaimFormModal, HistoryModal, MarkPaidModal, NotPaidDialog, type ClaimPerson } from './ClaimDialogs.js';
import { HR, ReceiptButton, StatusPill, failText, isStale } from './claimUi.js';

// HR's claims, as a table (desktop) or cards (phone), with each row's ⋯ menu and receipts (UI-CONVENTIONS §5 "Medical
// claims"). The HR list shows the Staff column; a staff record leaves it out. `useClaimActions` holds the pop-ups.

const PAID_LOCKED = 'A paid claim can’t change. Mark it as not paid first.';
const NOTHING_TO_PAY = 'Nothing to pay on this claim.';
const OWN_CLAIM = 'You can’t record or change your own medical claims.';

type Dialog = { kind: 'edit' | 'paid' | 'notPaid' | 'history'; claim: HrClaim } | null;

/**
 * The row actions and their pop-ups. `personOf` gives the dates an edited claim's visit must fall between (BR-MED-9).
 * Nobody acts on their own claim (BR-MED-20): every item is off with the reason.
 */
export function useClaimActions(ownTeacherId: string | null, personOf: (c: HrClaim) => ClaimPerson) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { confirm } = useDeleteDialog();
  const today = todayInMalaysia();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [viewing, setViewing] = useState<{ claim: HrClaim; index: number } | null>(null);

  const remove = async (c: HrClaim) => {
    let gone: string | null = null;
    const ok = await confirm({
      entityType: 'Claim', entityName: '',
      title: `Delete ${firstNameOf(c.teacherName)}’s claim from ${dayText(c.visitDate, today)}?`,
      consequence: `${senText(c.amountSen)} claimed, ${senText(c.approvedSen)} approved.${c.receipts.length ? ' Its receipts are removed.' : ''}`,
      onConfirm: async () => {
        try {
          await deleteClaim(c.teacherId, c.id, c.version);
        } catch (e) {
          // Paid or gone meanwhile: close, say why, show the fresh list.
          if (!isStale(e)) throw new Error(failText(e, 'Couldn’t delete the claim. Check the list before trying again.'));
          gone = failText(e, 'This claim changed.');
        }
        void invalidateMedical(qc, c.teacherId);
      },
    });
    if (ok) showToast(gone ?? 'Claim deleted', gone ? 'info' : 'success');
  };

  const menuFor = (c: HrClaim): RowMenuEntry[] => {
    const own = c.teacherId === ownTeacherId ? OWN_CLAIM : null;
    const paid = c.status === 'PAID' ? PAID_LOCKED : null;
    const paidItem: RowMenuEntry = c.status === 'PAID'
      ? { icon: faRotateLeft, label: 'Mark as not paid…', disabledReason: own, onClick: () => setDialog({ kind: 'notPaid', claim: c }) }
      : { icon: faCircleCheck, label: 'Mark as paid…', disabledReason: own ?? (c.status === 'NOTHING_TO_PAY' ? NOTHING_TO_PAY : null), onClick: () => setDialog({ kind: 'paid', claim: c }) };
    return [
      paidItem,
      { icon: faPen, label: 'Edit…', disabledReason: own ?? paid, onClick: () => setDialog({ kind: 'edit', claim: c }) },
      { icon: faClockRotateLeft, label: 'History…', onClick: () => setDialog({ kind: 'history', claim: c }) },
      'separator',
      { icon: faTrash, label: 'Delete…', danger: true, disabledReason: own ?? paid, onClick: () => void remove(c) },
    ];
  };

  const close = () => setDialog(null);
  const dialogs = (
    <>
      {dialog?.kind === 'edit' && <ClaimFormModal claim={dialog.claim} person={personOf(dialog.claim)} ownTeacherId={ownTeacherId} onClose={close} />}
      {dialog?.kind === 'paid' && <MarkPaidModal claim={dialog.claim} onClose={close} />}
      {dialog?.kind === 'notPaid' && <NotPaidDialog claim={dialog.claim} onClose={close} />}
      {dialog?.kind === 'history' && <HistoryModal claim={dialog.claim} onClose={close} />}
      {viewing && (
        <PrivateFileViewer files={viewing.claim.receipts} index={viewing.index} cacheKey={receiptKey(viewing.claim.id)}
          load={fileId => fetchHrReceipt(viewing.claim.teacherId, viewing.claim.id, fileId)}
          caption={{ title: viewing.claim.clinic, sub: `${viewing.claim.teacherName} · ${fullDayText(viewing.claim.visitDate)}` }}
          onClose={() => setViewing(null)} />
      )}
    </>
  );
  return { menuFor, openReceipts: (claim: HrClaim) => setViewing({ claim, index: 0 }), dialogs };
}

interface ListProps {
  claims: HrClaim[];
  /** The HR list names whose claim each row is; a staff record doesn't. */
  showStaff: boolean;
  menuFor: (c: HrClaim) => RowMenuEntry[];
  openReceipts: (c: HrClaim) => void;
  /** The side padding of the first and last cells — a card's own (24) when the table sits inside one. */
  edge?: number;
}

const receiptLabel = (c: HrClaim, today: string) => `Open receipts for ${firstNameOf(c.teacherName)}, ${dayText(c.visitDate, today)}`;
const num: React.CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
const sub: React.CSSProperties = { display: 'block', marginTop: 2, fontSize: 12, color: HR.muted };

/** The desktop table: newest visit first (the server's order). */
export function ClaimsTable({ claims, showStaff, menuFor, openReceipts, edge }: ListProps) {
  const today = todayInMalaysia();
  const first: React.CSSProperties = edge === undefined ? {} : { paddingLeft: edge };
  const last: React.CSSProperties = edge === undefined ? {} : { paddingRight: edge };
  const th = (label: string, width?: number, right = false, srOnly = false, pad: React.CSSProperties = {}) => (
    <th key={label || String(width)} style={{ width, padding: '0 12px', height: 36, textAlign: right ? 'right' : 'left', fontSize: 12, fontWeight: 600, color: HR.muted, borderBottom: `1px solid ${HR.border}`, whiteSpace: 'nowrap', ...pad }}>
      {srOnly ? <span style={SR_ONLY}>{label}</span> : label}
    </th>
  );
  const cell: React.CSSProperties = { padding: '10px 12px', verticalAlign: 'top', fontSize: 13, color: HR.text };
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            {showStaff && th('Staff', 180, false, false, first)}
            {th('Date of visit', 120, false, false, showStaff ? {} : first)}
            {th('Clinic')}
            {th('Claimed', 110, true)}
            {th('Approved', 120, true)}
            {th('Status', 130)}
            {th('Receipt', 72, false, true)}
            {th('Actions', 48, false, true, last)}
          </tr>
        </thead>
        <tbody>
          {claims.map(c => (
            <tr key={c.id} className="mc-row" style={{ borderTop: `1px solid ${HR.border}` }}>
              {showStaff && <td style={{ ...cell, ...first, fontWeight: 600, color: HR.strong }}>{c.teacherName}</td>}
              <td style={{ ...cell, ...(showStaff ? {} : first), fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fullDayText(c.visitDate)}</td>
              <td style={{ ...cell, maxWidth: 280 }}>
                <span title={c.clinic} style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.clinic}</span>
                {c.note && <span title={c.note} style={{ ...sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.note}</span>}
              </td>
              <td style={{ ...cell, ...num }}>{senText(c.amountSen)}</td>
              <td style={{ ...cell, ...num }}>
                <span style={{ color: HR.strong, fontWeight: 600 }}>{senText(c.approvedSen)}</span>
                {c.approval === 'LIMIT_REACHED' && <span style={sub}>Limit reached</span>}
              </td>
              <td style={cell}><StatusPill status={c.status} text={hrStatusText(c, today)} /></td>
              <td style={{ ...cell, padding: '8px 12px' }}><ReceiptButton count={c.receipts.length} label={receiptLabel(c, today)} onClick={() => openReceipts(c)} isMobile={false} /></td>
              <td style={{ ...cell, padding: '6px 8px', ...last, textAlign: 'right' }}>
                <RowMenu label={`Actions for ${firstNameOf(c.teacherName)}’s claim, ${dayText(c.visitDate, today)}`} items={menuFor(c)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <style>{'@media (hover: hover) { .mc-row:hover { background: #f8fafc; } }'}</style>
    </div>
  );
}

/** The phone cards: "Aisyah · Klinik Mediviron" + approved; "12 Dec · Claimed RM 60.00 · Limit reached" + the pill. */
export function ClaimCards({ claims, showStaff, menuFor, openReceipts }: ListProps) {
  const today = todayInMalaysia();
  return (
    <>
      {claims.map((c, i) => {
        const facts = [dayText(c.visitDate, today), `Claimed ${senText(c.amountSen)}`, ...(c.approval === 'LIMIT_REACHED' ? ['Limit reached'] : [])];
        return (
          <div key={c.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 4, padding: '12px 4px 12px 16px', borderTop: i ? `1px solid ${HR.border}` : 'none' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: HR.strong, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {showStaff ? `${firstNameOf(c.teacherName)} · ${c.clinic}` : c.clinic}
                </span>
                <span style={{ fontSize: 15, fontWeight: 700, color: HR.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{senText(c.approvedSen)}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: HR.muted }}>{facts.join(' · ')}</span>
                <StatusPill status={c.status} text={hrStatusText(c, today)} />
              </div>
              {c.note && <p style={{ margin: '4px 0 0', fontSize: 12, color: HR.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.note}</p>}
            </div>
            <ReceiptButton count={c.receipts.length} label={receiptLabel(c, today)} onClick={() => openReceipts(c)} isMobile />
            <RowMenu label={`Actions for ${firstNameOf(c.teacherName)}’s claim, ${dayText(c.visitDate, today)}`} title={`${c.teacherName} · ${c.clinic}`} items={menuFor(c)} />
          </div>
        );
      })}
    </>
  );
}
