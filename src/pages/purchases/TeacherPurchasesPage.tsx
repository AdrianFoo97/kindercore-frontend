import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCartShopping, faCheck, faClockRotateLeft, faNoteSticky, faPen, faPlus, faReceipt, faTrash, faUser,
} from '@fortawesome/free-solid-svg-icons';
import {
  fetchMyPurchaseRequests, fetchPurchasePhoto, markBoughtMyself, refreshPurchaseLists, withdrawPurchaseRequest,
  type PurchaseBuyer, type PurchaseRequest, type PurchaseStatus,
} from '../../api/purchaseRequests.js';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import FormModal from '../../components/common/FormModal.js';
import RowMenu, { type RowMenuEntry } from '../../components/common/RowMenu.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { TEACHER_FAB_CLEARANCE } from '../../components/common/TeacherFab.js';
import { useToast } from '../../components/common/Toast.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { StaffStatusLine, type StaffStep } from '../../components/common/StaffStatusLine.js';
import { StaffLeadCircle, StaffNote, StaffRow, StaffRowList, STAFF_ROW_META, STAFF_ROW_TITLE } from '../../components/common/StaffRowList.js';
import { StaffCreateAction } from '../../components/common/StaffCreateAction.js';
import { STAFF, STAFF_H3, STAFF_RADIUS, type StaffStatusTone } from '../../components/common/staffTheme.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';
import { ON_RETURN } from '../../api/refresh.js';
import { RewardsFrame } from '../rewards/rewardsUi.js';
import { OthersAppBand } from '../staffApp/OthersAppOnly.js';
import BoughtDetailsModal from './BoughtDetailsModal.js';
import PurchaseHistory from './PurchaseHistory.js';
import { PURCHASE_STATUS_LABEL, fmtRM, isOpen } from './purchaseDisplay.js';
import { fmtSubmitted } from './staffPurchaseDisplay.js';

// Teacher app → Requests: ask for something to be bought, and see where each
// request stands — waiting for approval, approved, bought, or not buying
// (with the reason). While a request is still waiting for approval it can be
// edited or withdrawn; once approved it's locked. Each request keeps a
// record (submitted, edited, carried over, approved, bought…) with exact
// times. Reached from Home's quick actions.

type Filter = 'REQUESTED' | 'APPROVED' | 'DONE';
/** Segment labels stay short so three fit across a phone. */
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'REQUESTED', label: 'Waiting' },
  { key: 'APPROVED', label: PURCHASE_STATUS_LABEL.APPROVED },
  { key: 'DONE', label: 'Done' },
];
/** "Filtered to nothing" — different from having no requests at all. */
const EMPTY_FILTER_TITLE: Record<Filter, string> = {
  REQUESTED: 'Nothing waiting for approval.',
  APPROVED: 'Nothing approved yet.',
  DONE: 'Nothing bought or turned down yet.',
};
/** How the Approved list is split — what the teacher still has to buy first, then what's being bought for them. */
const APPROVED_GROUPS: { label: string; buyer: PurchaseBuyer }[] = [
  { label: 'You’re buying it yourself', buyer: 'SELF' },
  { label: 'Being bought for you', buyer: 'SUPERVISOR' },
];
/** The staff look of each status: its step (0 = stopped) and tone. Admin keeps PURCHASE_STATUS_LOOK. */
const STATUS_STEP: Record<PurchaseStatus, { step: StaffStep; tone: StaffStatusTone }> = {
  REQUESTED: { step: 1, tone: 'waiting' },
  APPROVED: { step: 2, tone: 'moving' },
  BOUGHT: { step: 3, tone: 'done' },
  NOT_BUYING: { step: 0, tone: 'off' },
  CANCELLED: { step: 0, tone: 'off' },
};
const CART = { bg: '#d1fae5', fg: '#047857' };
/** Done = bought or not buying. */
const matches = (r: PurchaseRequest, f: Filter) => (f === 'DONE' ? !isOpen(r.status) : r.status === f);

export default function TeacherPurchasesPage() {
  const { id } = useParams<{ id: string }>();
  // Someone else's app (View Staff App): their requests, read-only — nothing filed or changed as the viewer (user, 2026-12-28).
  const others = useOthersStaffApp(id);
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const query = useQuery({ queryKey: ['my-purchase-requests'], queryFn: fetchMyPurchaseRequests, ...ON_RETURN });
  const load = useFailedLoad(query);
  const requests = query.data ?? [];
  const [filter, setFilter] = useState<Filter>('REQUESTED');
  const shown = requests.filter(r => matches(r, filter));
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [withdrawing, setWithdrawing] = useState<PurchaseRequest | null>(null);
  const [recordOf, setRecordOf] = useState<PurchaseRequest | null>(null);
  const [buyingSelf, setBuyingSelf] = useState<PurchaseRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const newRequest = () => navigate(`/teachers/${id}/purchases/new`);

  const withdraw = async () => {
    if (!withdrawing || busy) return;
    setBusy(true);
    try {
      await withdrawPurchaseRequest(withdrawing.id);
      refreshPurchaseLists(qc);
      showToast('Request withdrawn');
      setWithdrawing(null);
    } catch (e: any) {
      showToast(e?.message ?? 'Could not withdraw it', 'error');
    } finally {
      setBusy(false);
    }
  };

  const rowsOf = (items: PurchaseRequest[]) => (
    <StaffRowList>
      {items.map((r, i) => (
        <RequestRow key={r.id} request={r} divided={i > 0} readOnly={others}
          onEdit={() => navigate(`/teachers/${id}/purchases/${r.id}/edit`)}
          onWithdraw={() => setWithdrawing(r)}
          onRecord={() => setRecordOf(r)}
          onBoughtMyself={() => setBuyingSelf(r)} />
      ))}
    </StaffRowList>
  );

  return (
    // Phone: the floating "+" above the nav. Wider screens: a pill beside the title. Neither in someone else's app.
    <RewardsFrame title="Requests" action={others ? undefined : <StaffCreateAction label="Request an item" onClick={newRequest} />}>
      {others && <OthersAppBand what="requests" action="request or change items" />}

      {requests.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <SegmentedControl<Filter> tone="staff" ariaLabel="Show requests" value={filter} onChange={setFilter}
            segments={FILTERS.map(f => ({ ...f, count: requests.filter(r => matches(r, f.key)).length }))} />
        </div>
      )}

      {/* States in order: error (retry) → loading → empty → filtered to nothing → content. */}
      {load.failed ? (
        <StaffStateCard tone="error" title="Couldn’t load your requests.">
          <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
        </StaffStateCard>
      ) : query.isPending ? (
        <LoadingSpinner delay={250} />
      ) : requests.length === 0 ? (
        <StaffStateCard icon={faCartShopping} title="No requests yet." body="Ask for class supplies and they go on the shopping list.">
          {!others && <StaffStatePill variant="outline" icon={faPlus} onClick={newRequest}>Request an item</StaffStatePill>}
        </StaffStateCard>
      ) : shown.length === 0 ? (
        <StaffStateCard title={EMPTY_FILTER_TITLE[filter]} />
      ) : filter === 'APPROVED' ? (
        // Approved: split by who's buying — the teacher's own to-do first.
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {APPROVED_GROUPS.map(g => {
            const items = shown.filter(r => r.buyer === g.buyer);
            if (items.length === 0) return null;
            return (
              <section key={g.buyer}>
                <h2 style={STAFF_H3}>
                  {g.label} <span style={{ fontSize: 17, fontWeight: 700, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums' }}>{items.length}</span>
                </h2>
                {rowsOf(items)}
              </section>
            );
          })}
        </div>
      ) : rowsOf(shown)}

      {isMobile && !others && <div style={{ height: TEACHER_FAB_CLEARANCE + 16 }} />}

      {recordOf && (
        <FormModal title={`${recordOf.item} × ${recordOf.quantity}`} subtitle="Record of your request" onClose={() => setRecordOf(null)} width={460}>
          <PurchaseHistory entries={recordOf.history} />
        </FormModal>
      )}
      {buyingSelf && (
        <BoughtDetailsModal request={buyingSelf} onClose={() => setBuyingSelf(null)} save={markBoughtMyself} canViewReceipt={false}
          title={buyingSelf.status === 'BOUGHT' ? 'Cost & receipt' : 'Mark as bought'} />
      )}
      {withdrawing && (
        <ConfirmDialog
          title="Withdraw this request?"
          message={`${withdrawing.item} × ${withdrawing.quantity} comes off the shopping list. Its record is kept.`}
          confirmLabel="Withdraw"
          destructive
          loading={busy}
          onConfirm={withdraw}
          onCancel={() => setWithdrawing(null)}
        />
      )}
    </RewardsFrame>
  );
}

function RequestRow({ request: r, divided, readOnly, onEdit, onWithdraw, onRecord, onBoughtMyself }: {
  request: PurchaseRequest; divided: boolean; onEdit: () => void; onWithdraw: () => void; onRecord: () => void; onBoughtMyself: () => void;
  /** Someone else's app: the record only — no Mark as bought, Edit or Withdraw. */
  readOnly: boolean;
}) {
  const { isMobile } = useIsMobile();
  const { step, tone } = STATUS_STEP[r.status];
  // Only while it's waiting for approval — once approved it's locked.
  const editable = !readOnly && r.status === 'REQUESTED';
  const selfBuy = r.buyer === 'SELF';
  const costed = r.status === 'BOUGHT' && r.cost != null;
  // Their own self-buy: mark it bought once approved, or add the cost after — the row's one visible action.
  const nextStep = readOnly || !selfBuy ? null
    : r.status === 'APPROVED' ? { icon: faCheck, label: 'Mark as bought' }
    : r.status === 'BOUGHT' && r.cost == null ? { icon: faReceipt, label: 'Add cost & receipt' }
    : null;
  const menu: RowMenuEntry[] = [
    { icon: faClockRotateLeft, label: 'Show record', onClick: onRecord },
    ...(editable ? [{ icon: faPen, label: 'Edit', onClick: onEdit }] : []),
    ...(!readOnly && selfBuy && costed ? [{ icon: faReceipt, label: 'Cost & receipt', onClick: onBoughtMyself }] : []),
    ...(editable ? ['separator' as const, { icon: faTrash, label: 'Withdraw', onClick: onWithdraw, danger: true }] : []),
  ];
  // The ⋯ sits in the row's top right, over the title line; only the title keeps room for it.
  const menuInset = isMobile ? 6 : 12;
  return (
    <StaffRow divided={divided} lead={<StaffLeadCircle icon={faCartShopping} bg={CART.bg} fg={CART.fg} />}
      trail={(
        <div style={{ position: 'absolute', top: menuInset, right: menuInset }}>
          <RowMenu label={`Actions for ${r.item}`} title={r.item} items={menu} />
        </div>
      )}>
      <p style={{ ...STAFF_ROW_TITLE, paddingRight: isMobile ? 44 : 28 }}>{r.item} <span style={{ fontWeight: 500, color: STAFF.dusk }}>× {r.quantity}</span></p>
      <p style={{ ...STAFF_ROW_META, fontSize: 14, fontWeight: 400, color: STAFF.ink }}>{r.purpose}</p>
      {/* The exact submit time — the record that it was asked for. */}
      <p style={STAFF_ROW_META}>Submitted {fmtSubmitted(r.createdAt)}</p>
      {selfBuy && (
        <p style={{ ...STAFF_ROW_META, fontWeight: 600 }}>
          <FontAwesomeIcon icon={faUser} aria-hidden style={{ fontSize: 11, marginRight: 6 }} />You’re buying it
          {costed && <span style={{ fontVariantNumeric: 'tabular-nums' }}> · {fmtRM(r.cost)}</span>}
        </p>
      )}
      <StaffStatusLine step={step} tone={tone} label={PURCHASE_STATUS_LABEL[r.status]} />
      {!!r.photos?.length && (
        <PrivateAttachments files={r.photos} cacheKey={['purchase-photo', r.id]} load={fileId => fetchPurchasePhoto(r.id, fileId)} marginTop={12} />
      )}
      {r.status === 'NOT_BUYING' && r.declineReason && <StaffNote>{r.declineReason}</StaffNote>}
      {r.supervisorNote && (
        <StaffNote icon={faNoteSticky}>
          {r.supervisorNote}{r.supervisorNoteByName && <span style={{ color: STAFF.dusk }}> — {r.supervisorNoteByName}</span>}
        </StaffNote>
      )}
      {nextStep && (
        <button type="button" onClick={onBoughtMyself} className="kc-press" style={{
          display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 12, minHeight: isMobile ? 44 : 36, padding: '0 16px',
          border: 'none', borderRadius: STAFF_RADIUS.pill, background: STAFF.lilac, color: STAFF.violetText,
          fontSize: 15, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer',
        }}>
          <FontAwesomeIcon icon={nextStep.icon} aria-hidden style={{ fontSize: 13 }} /> {nextStep.label}
        </button>
      )}
    </StaffRow>
  );
}
