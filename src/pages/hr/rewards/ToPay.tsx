import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRotateLeft, faFileInvoice, faReceipt } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import LoadMoreSentinel from '../../../components/common/LoadMoreSentinel.js';
import RowMenu, { type RowMenuEntry } from '../../../components/common/RowMenu.js';
import { PillToggle } from '../../../components/common/FilterPill.js';
import PrivateAttachments, { PrivateFileViewer } from '../../../components/common/PrivateAttachments.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { fetchRedemptions, redemptionsKey, type HrRedemption } from '../../../api/points.js';
import { fetchReceiptFile, receiptFileKey, senText } from '../../../api/rewardReceipts.js';
import { resolveRewardIcon } from '../../../constants/pointsMeta.js';
import { fmtDay } from '../../rewards/rewardsUi.js';
import { HR } from '../points/pointsHrUi.js';
import { OWN_PAY, approvedDayOf, toPaySen } from './rewardsHrUi.js';
import { MarkPaidModal, NotPaidDialog, PaymentRecordModal } from './PayDialogs.js';

// Rewards to deliver → To pay (ADR 0073 §7; UI-CONVENTIONS §5): receipt rewards approved and paid back outside payroll.
// Unpaid: oldest approval first, all of it, with the total; Mark as paid. Paid: newest first, 50 at a time; the payment
// record and Mark as not paid. Nobody marks their own.

type Dialog = { kind: 'paid' | 'notPaid' | 'record'; row: HrRedemption } | null;

export default function ToPay({ paid, onPaidChange, today, isMobile, refresh }: {
  paid: boolean; onPaidChange: (paid: boolean) => void; today: string; isMobile: boolean; refresh: (teacherId?: string) => Promise<unknown>;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [viewing, setViewing] = useState<HrRedemption | null>(null);
  const unpaid = useQuery({ queryKey: redemptionsKey('pay', false), queryFn: () => fetchRedemptions('pay', 0, false), enabled: !paid });
  const done = useInfiniteQuery({
    queryKey: redemptionsKey('pay', true),
    queryFn: ({ pageParam }) => fetchRedemptions('pay', pageParam, true),
    initialPageParam: 0,
    getNextPageParam: last => last.nextOffset ?? undefined,
    enabled: paid,
  });
  const seen = new Set<string>();
  const rows = paid ? (done.data?.pages ?? []).flatMap(p => p.rows).filter(r => !seen.has(r.id) && !!seen.add(r.id)) : unpaid.data?.rows ?? [];
  const pending = paid ? done.isPending : unpaid.isPending;
  const failed = paid ? done.isError && !done.data : unpaid.isError && !unpaid.data;
  const slow = useDelayedFlag(pending);

  const menuFor = (r: HrRedemption): RowMenuEntry[] => {
    const receipt: RowMenuEntry = { icon: faReceipt, label: 'View receipt…', disabledReason: r.receipt?.files.length ? null : 'No receipt files.', onClick: () => setViewing(r) };
    if (!paid) return [receipt];
    return [
      { icon: faFileInvoice, label: 'Payment record…', onClick: () => setDialog({ kind: 'record', row: r }) },
      receipt,
      'separator',
      { icon: faArrowRotateLeft, label: 'Mark as not paid…', disabledReason: r.isOwn ? OWN_PAY : null, onClick: () => setDialog({ kind: 'notPaid', row: r }) },
    ];
  };
  const onMarkPaid = (r: HrRedemption) => setDialog({ kind: 'paid', row: r });

  const list = () => {
    if (pending) return <div style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{slow && <LoadingSpinner inline />}</div>;
    if (failed) return <Message title="Couldn’t load payments." action={{ label: 'Retry', onClick: () => void (paid ? done.refetch() : unpaid.refetch()) }} mobile={isMobile} />;
    if (!rows.length) return <Message title={paid ? 'Nothing paid yet.' : 'Nothing to pay.'} mobile={isMobile} />;
    const props = { rows, paid, menuFor, onMarkPaid };
    return (
      <>
        {isMobile ? <PayCards {...props} /> : <PayTable {...props} />}
        {paid && done.hasNextPage && !done.isFetchNextPageError && (
          <LoadMoreSentinel key={rows.length} onReach={() => { if (!done.isFetchingNextPage) void done.fetchNextPage(); }} />
        )}
        {paid && done.isFetchingNextPage && <div style={{ padding: 12, textAlign: 'center' }}><LoadingSpinner inline /></div>}
        {paid && done.isFetchNextPageError && (
          <p style={{ margin: 0, padding: 12, textAlign: 'center', fontSize: 13, color: HR.muted }}>
            Couldn’t load more.{' '}
            <button type="button" onClick={() => void done.fetchNextPage()} style={linkButton(isMobile)}>Retry</button>
          </p>
        )}
      </>
    );
  };

  const total = !paid && unpaid.data && rows.length > 0 ? unpaid.data.totalSen ?? rows.reduce((s, r) => s + (toPaySen(r) ?? 0), 0) : null;
  const rc = viewing?.receipt;
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '12px 16px', borderBottom: `1px solid ${HR.border}` }}>
        <PillToggle value={paid ? 'paid' : 'unpaid'} onChange={v => onPaidChange(v === 'paid')} options={[{ value: 'unpaid', label: 'Unpaid' }, { value: 'paid', label: 'Paid' }]} />
        {total !== null && (
          <span style={{ fontSize: 13, fontWeight: 600, color: HR.strong, fontVariantNumeric: 'tabular-nums' }}>
            {rows.length} to pay · {senText(total)}
          </span>
        )}
      </div>
      {list()}

      {dialog?.kind === 'paid' && <MarkPaidModal row={dialog.row} today={today} onDone={() => refresh(dialog.row.teacherId)} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'notPaid' && <NotPaidDialog row={dialog.row} onDone={() => refresh(dialog.row.teacherId)} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'record' && <PaymentRecordModal row={dialog.row} onClose={() => setDialog(null)} />}
      {viewing && rc && rc.files.length > 0 && (
        <PrivateFileViewer files={rc.files} index={0} cacheKey={receiptFileKey(rc.id)} allowDownload={false}
          load={fileId => fetchReceiptFile(viewing.teacherId, viewing.id, rc.id, fileId)} onClose={() => setViewing(null)} />
      )}
    </>
  );
}

const linkButton = (mobile: boolean): React.CSSProperties => ({
  minHeight: mobile ? 44 : 28, padding: '0 8px', border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
});

function Message({ title, action, mobile }: { title: string; action?: { label: string; onClick: () => void }; mobile: boolean }) {
  return (
    <div style={{ padding: 24, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: HR.text }}>{title}</p>
      {action && <button type="button" onClick={action.onClick} style={{ ...linkButton(mobile), marginTop: 8 }}>{action.label}</button>}
    </div>
  );
}

interface ListProps { rows: HrRedemption[]; paid: boolean; menuFor: (r: HrRedemption) => RowMenuEntry[]; onMarkPaid: (r: HrRedemption) => void }

const staffName = (r: HrRedemption) => `${r.teacherName ?? 'Unknown'}${r.isOwn ? ' (you)' : ''}`;
const sub: React.CSSProperties = { display: 'block', marginTop: 2, fontSize: 12, color: HR.muted };
const payOf = (r: HrRedemption) => { const sen = toPaySen(r); return sen === null ? '—' : senText(sen); };
/** Unpaid: the day it was approved. Paid: the day paid and the reference. */
const dayOf = (r: HrRedemption) => { const d = approvedDayOf(r); return d ? fmtDay(d) : '—'; };

function Tile({ icon }: { icon: string }) {
  return (
    <span aria-hidden style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 6, background: '#f1f5f9', color: '#475569', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <FontAwesomeIcon icon={resolveRewardIcon(icon)} style={{ fontSize: 12 }} />
    </span>
  );
}

function MarkPaidButton({ r, onMarkPaid, mobile = false }: { r: HrRedemption; onMarkPaid: (r: HrRedemption) => void; mobile?: boolean }) {
  return (
    <button type="button" aria-disabled={r.isOwn || undefined} title={r.isOwn ? OWN_PAY : undefined} aria-label={r.isOwn ? `Mark as paid. ${OWN_PAY}` : undefined}
      onClick={() => { if (!r.isOwn) onMarkPaid(r); }}
      style={{
        flex: mobile ? 1 : undefined, minHeight: mobile ? 44 : 32, padding: '0 12px', borderRadius: 8, whiteSpace: 'nowrap',
        border: `1px solid ${r.isOwn ? HR.border : '#c7d2fe'}`, background: '#fff', color: r.isOwn ? HR.muted : HR.accentText,
        fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: r.isOwn ? 'default' : 'pointer',
      }}>
      Mark as paid
    </button>
  );
}

function Thumbs({ r, size }: { r: HrRedemption; size: number }) {
  const rc = r.receipt;
  if (!rc?.files.length) return <span style={{ fontSize: 13, color: HR.muted }}>—</span>;
  return <PrivateAttachments files={rc.files} size={size} max={1} marginTop={0} allowDownload={false} cacheKey={receiptFileKey(rc.id)}
    load={fileId => fetchReceiptFile(r.teacherId, r.id, rc.id, fileId)} />;
}

function PayTable({ rows, paid, menuFor, onMarkPaid }: ListProps) {
  const th = (label: string, width?: number, right = false) => (
    <th key={label} style={{ width, padding: '0 16px', height: 36, textAlign: right ? 'right' : 'left', fontSize: 12, fontWeight: 600, color: HR.muted, borderBottom: `1px solid ${HR.border}` }}>{label}</th>
  );
  const heads = [th('Staff', 180), th('Reward'), th('Receipt', 112), th('Spent', 96, true), th(paid ? 'Paid' : 'To pay', 96, true), th(paid ? 'Paid on' : 'Approved', 120), th('', paid ? 44 : 172)];
  const cell: React.CSSProperties = { padding: '12px 16px', verticalAlign: 'top', fontSize: 13, color: HR.text };
  const num: React.CSSProperties = { ...cell, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr>{heads}</tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id} className="rtd-row" style={{ borderTop: `1px solid ${HR.border}` }}>
              <td style={cell}>{staffName(r)}{r.isOwn && <span style={sub}>{OWN_PAY}</span>}</td>
              <td style={cell}>
                <span style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <Tile icon={r.icon} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 600, color: HR.strong }}>{r.label}</span>
                    <span style={{ ...sub, fontVariantNumeric: 'tabular-nums' }}>{r.redemptionCode}</span>
                  </span>
                </span>
              </td>
              <td style={{ ...cell, padding: '8px 16px' }}><Thumbs r={r} size={40} /></td>
              <td style={num}>{r.receipt ? senText(r.receipt.spentSen) : '—'}</td>
              <td style={{ ...num, fontWeight: 700, color: HR.strong }}>{payOf(r)}</td>
              <td style={{ ...cell, fontVariantNumeric: 'tabular-nums' }}>
                {paid ? (r.receipt?.paidOn ? fmtDay(r.receipt.paidOn) : '—') : dayOf(r)}
                {paid && r.receipt?.paidReference && <span style={{ ...sub, overflowWrap: 'anywhere' }}>{r.receipt.paidReference}</span>}
              </td>
              <td style={{ ...cell, padding: '8px 8px 8px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  {!paid && <MarkPaidButton r={r} onMarkPaid={onMarkPaid} />}
                  <RowMenu label={`Actions for ${r.label}, ${r.teacherName ?? ''}`} items={menuFor(r)} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PayCards({ rows, paid, menuFor, onMarkPaid }: ListProps) {
  return (
    <>
      {rows.map((r, i) => (
        <div key={r.id} style={{ padding: '12px 16px', borderTop: i ? `1px solid ${HR.border}` : 'none' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Tile icon={r.icon} />
                <span style={{ minWidth: 0, fontSize: 15, fontWeight: 600, color: HR.strong }}>{r.label}</span>
              </span>
              <span style={{ display: 'block', marginTop: 4, fontSize: 13, color: HR.text }}>{staffName(r)}</span>
              <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: HR.text, fontVariantNumeric: 'tabular-nums' }}>
                {r.receipt ? `Spent ${senText(r.receipt.spentSen)} · ` : ''}<strong style={{ color: HR.strong }}>{paid ? 'Paid' : 'Pay'} {payOf(r)}</strong>
              </span>
              <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: HR.muted, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
                {paid
                  ? `Paid ${r.receipt?.paidOn ? fmtDay(r.receipt.paidOn) : ''}${r.receipt?.paidReference ? ` · ${r.receipt.paidReference}` : ''}`
                  : `Approved ${dayOf(r)}`}
              </span>
            </span>
            <Thumbs r={r} size={44} />
          </div>
          {r.isOwn && <p style={{ margin: '6px 0 0', fontSize: 12, color: HR.muted }}>{OWN_PAY}</p>}
          <div style={{ display: 'flex', gap: 8, marginTop: 10, justifyContent: 'flex-end' }}>
            {!paid && <MarkPaidButton r={r} onMarkPaid={onMarkPaid} mobile />}
            <RowMenu label={`Actions for ${r.label}`} title={`${r.label} · ${staffName(r)}`} items={menuFor(r)} />
          </div>
        </div>
      ))}
    </>
  );
}
