import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faBoxOpen, faCircleExclamation, faCircleInfo, faHourglassHalf, faReceipt, faUser } from '@fortawesome/free-solid-svg-icons';
import SegmentedControl from '../../../components/common/SegmentedControl.js';
import { PillSelect } from '../../../components/common/FilterPill.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import LoadMoreSentinel from '../../../components/common/LoadMoreSentinel.js';
import RowMenu, { type RowMenuEntry } from '../../../components/common/RowMenu.js';
import ConfirmDialog from '../../../components/common/ConfirmDialog.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { ApiError } from '../../../api/client.js';
import {
  POINTS_LIMITS, REDEMPTION_SUMMARY_KEY, approveRewardUse, cancelRedemption, fetchRedemptionSummary, fetchRedemptions, invalidatePoints, redemptionsKey, updateRedemption,
  type HrRedemption, type HrRedemptionView,
} from '../../../api/points.js';
import { senText } from '../../../api/rewardReceipts.js';
import { HR_REWARD_STATUS, resolveRewardIcon } from '../../../constants/pointsMeta.js';
import { formatMoney } from '../../../utils/money.js';
import { todayInMalaysia, malaysiaDay } from '../../../utils/malaysiaDate.js';
import { daysAgoText, lastDayText, leftDayText } from '../../../utils/lastDay.js';
import { cancelledDay, deliveredDay, fmtDay } from '../../rewards/rewardsUi.js';
import { HR, fieldStyle } from '../points/pointsHrUi.js';
import DeliverRewardModal from './DeliverRewardModal.js';
import DeliveryDetailsModal from './DeliveryDetailsModal.js';
import { AskedToUseList, DeclineUseDialog, UseLine } from './AskedToUse.js';
import ToPay from './ToPay.js';
import {
  CANCEL_REASON_HINT, OWN_REWARD, OWN_REWARD_LINE, alreadyDoneLine, cancelsWhenDelivered, leaverCounts, leaverSentences, parseView, personWord, toPaySen,
} from './rewardsHrUi.js';

// HRMS → Compensation & Benefits → Rewards to deliver (FB-102 F2 §6): whole-school HR delivers what staff redeemed.
// To deliver (New and Pending, oldest first), Asked to use (staff asking to use a received reward, oldest first — approve
// or decline), To pay (receipt rewards approved and paid back outside payroll, ADR 0073; `?view=pay&paid=1` for the paid
// ones), Delivered and Cancelled (newest first, 50 at a time). Nobody delivers, cancels, approves, declines or pays their
// own (BR-PTS-39). A notification's link (`?r=`, with `?view=use` for an ask) picks its row out.

const REASON_MAX = POINTS_LIMITS.reasonMax;
/** The counter shows this close to the limit. */
const REASON_COUNT_FROM = REASON_MAX - 50;
const AMBER = { bg: '#fffbeb', border: '#fde68a', text: '#b45309' } as const;

type Dialog = { kind: 'deliver' | 'details' | 'cancel' | 'decline'; row: HrRedemption } | null;

export default function RewardsToDeliverPage() {
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const today = todayInMalaysia();
  const [params, setParams] = useSearchParams();
  const view = parseView(params.get('view'));
  const paid = view === 'pay' && params.get('paid') === '1';
  const picked = params.get('r');
  const [highlight, setHighlight] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [approving, setApproving] = useState<string | null>(null);

  const setView = (v: HrRedemptionView) => setParams(p => {
    const next = new URLSearchParams(p);
    if (v === 'open') next.delete('view'); else next.set('view', v);
    next.delete('paid');
    return next;
  }, { replace: true });
  const setPaid = (on: boolean) => setParams(p => {
    const next = new URLSearchParams(p);
    if (on) next.set('paid', '1'); else next.delete('paid');
    return next;
  }, { replace: true });

  const summary = useQuery({ queryKey: REDEMPTION_SUMMARY_KEY, queryFn: fetchRedemptionSummary });
  // The open rows feed the banner on every view, so they always load.
  const open = useQuery({ queryKey: redemptionsKey('open'), queryFn: () => fetchRedemptions('open') });
  // Asked to use: all of it, like To deliver — fetched while it's the view.
  const asked = useQuery({ queryKey: redemptionsKey('use'), queryFn: () => fetchRedemptions('use'), enabled: view === 'use' });
  /** The views that come whole (no pages). */
  const whole = view === 'open' || view === 'use';
  const wholeQ = view === 'use' ? asked : open;
  const pagedView = view === 'cancelled' ? 'cancelled' : 'delivered';
  /** To pay brings its own lists (ToPay). */
  const isPay = view === 'pay';
  const paged = useInfiniteQuery({
    queryKey: redemptionsKey(pagedView),
    queryFn: ({ pageParam }) => fetchRedemptions(pagedView, pageParam),
    initialPageParam: 0,
    getNextPageParam: last => last.nextOffset ?? undefined,
    enabled: !whole && !isPay,
  });

  /** After a reward moves: HR's lists, the count, and the person's own Rewards (status) and points (a cancel refunds). Settles once refetched. */
  const refresh = (teacherId?: string) => {
    if (teacherId) {
      invalidatePoints(qc, [teacherId]);
      void qc.invalidateQueries({ queryKey: ['points-redemptions', teacherId] });
    }
    return Promise.all([
      qc.invalidateQueries({ queryKey: ['points-hr', 'redemptions'] }),
      qc.invalidateQueries({ queryKey: REDEMPTION_SUMMARY_KEY }),
    ]);
  };

  // A notification's row: scrolled into view and tinted until the next click; the address loses `r` after use.
  const highlightRef = useRef<HTMLElement | null>(null);
  // Decided on a list that's fetched since the page opened, or still fresh — a stale cached one may not hold the new
  // reward yet (the bell marks it stale).
  const settled = (wholeQ.isFetchedAfterMount || !wholeQ.isStale) && !wholeQ.isFetching;
  useEffect(() => {
    if (!picked || !wholeQ.data || !settled) return;
    const found = wholeQ.data.rows.some(r => r.id === picked);
    setParams(p => { const next = new URLSearchParams(p); next.delete('r'); return next; }, { replace: true });
    if (found) setHighlight(picked);
  }, [picked, wholeQ.data, settled, setParams]);
  // Scrolled to once its row is drawn.
  useEffect(() => {
    if (!highlight) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    highlightRef.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }, [highlight]);
  useEffect(() => {
    if (!highlight) return;
    const clear = () => setHighlight(null);
    // Added after this click finishes, so the click that opened the page doesn't clear it.
    const t = window.setTimeout(() => document.addEventListener('click', clear, { once: true }), 0);
    return () => { window.clearTimeout(t); document.removeEventListener('click', clear); };
  }, [highlight]);

  const markPending = async (row: HrRedemption) => {
    setMoving(row.id);
    try {
      await updateRedemption(row.id, { status: 'pending' });
      showToast('Marked as pending');
    } catch (e) {
      // A 409: someone got there first — say who and when, as Deliver and Cancel do.
      const line = e instanceof ApiError && e.status === 409 ? alreadyDoneLine(e.body, iso => fmtDay(malaysiaDay(new Date(iso)))) ?? e.message : null;
      showToast(line ?? (e instanceof ApiError ? e.message : 'Couldn’t mark it as pending. Try again.'), line ? 'info' : 'error');
    }
    // "Pending…" stays until the list holds the new status.
    await refresh(row.teacherId);
    setMoving(null);
  };

  /** Approve an ask to use: final, so the toast names it; someone first → their outcome as info. */
  const approve = async (row: HrRedemption) => {
    setApproving(row.id);
    try {
      await approveRewardUse(row.id);
      // A receipt reward moves to To pay: the toast says what's to pay.
      const pay = row.receipt ? toPaySen(row) : null;
      showToast(pay !== null ? `Approved · ${senText(pay)} to pay` : 'Use approved');
    } catch (e) {
      showToast(e instanceof ApiError ? e.message : 'Couldn’t approve it. Try again.', e instanceof ApiError && e.status === 409 ? 'info' : 'error');
    }
    await refresh(row.teacherId);
    setApproving(null);
  };

  const menuFor = (row: HrRedemption): RowMenuEntry[] => {
    const own = row.isOwn ? OWN_REWARD : null;
    const { whose } = personWord(row.teacherName);
    if (view === 'delivered') {
      const details: RowMenuEntry = { icon: faReceipt, label: 'View delivery details…', onClick: () => setDialog({ kind: 'details', row }) };
      // Ready at once: never delivered by hand, so it can still be cancelled while it's theirs to use (BR-PTS-311).
      if (!cancelsWhenDelivered(row)) return [details];
      return [details, 'separator', { icon: faBan, label: 'Cancel reward…', danger: true, disabledReason: own, onClick: () => setDialog({ kind: 'cancel', row }) }];
    }
    return [
      { icon: faHourglassHalf, label: 'Mark as pending', disabledReason: own ?? (moving === row.id ? 'Saving…' : row.status === 'pending' ? 'Already pending.' : null), onClick: () => void markPending(row) },
      { icon: faUser, label: row.isOwn ? 'Open my happiness points' : `Open ${whose} happiness points`, onClick: () => navigate(`/hr/points/${row.teacherId}`) },
      'separator',
      { icon: faBan, label: 'Cancel reward…', danger: true, disabledReason: own, onClick: () => setDialog({ kind: 'cancel', row }) },
    ];
  };

  const slowWhole = useDelayedFlag(wholeQ.isPending);
  const slowPaged = useDelayedFlag(paged.isPending);
  const seen = new Set<string>();
  // Pages are read by offset: a row pushed onto the next page by a colleague's change shows once.
  const rows = whole ? wholeQ.data?.rows ?? [] : (paged.data?.pages ?? []).flatMap(p => p.rows).filter(r => !seen.has(r.id) && !!seen.add(r.id));
  const loading = whole ? wholeQ.isPending : paged.isPending;
  const failed = whole ? wholeQ.isError && !wholeQ.data : paged.isError && !paged.data;
  const banner = open.data ? leaverSentences(leaverCounts(open.data.rows)) : [];

  const body = () => {
    if (isPay) return <ToPay paid={paid} onPaidChange={setPaid} today={today} isMobile={isMobile} refresh={refresh} />;
    if (loading) return <div style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{(whole ? slowWhole : slowPaged) && <LoadingSpinner inline />}</div>;
    if (failed) return <Empty title="Couldn’t load rewards." action={{ label: 'Retry', onClick: () => void (whole ? wholeQ.refetch() : paged.refetch()) }} mobile={isMobile} />;
    if (!rows.length) {
      if (view === 'open') return <Empty title="Nothing to deliver." action={{ label: 'Show delivered', onClick: () => setView('delivered') }} mobile={isMobile} />;
      if (view === 'use') return <Empty title="Nobody is waiting to use a reward." mobile={isMobile} />;
      return <Empty title={view === 'delivered' ? 'No rewards delivered yet.' : 'No cancelled rewards.'} mobile={isMobile} />;
    }
    if (view === 'use') {
      return <AskedToUseList rows={rows} today={today} highlight={highlight} highlightRef={highlightRef} approving={approving}
        onApprove={row => void approve(row)} onDecline={row => setDialog({ kind: 'decline', row })} />;
    }
    const props = { rows, view, today, highlight, highlightRef, moving, menuFor, onDeliver: (row: HrRedemption) => setDialog({ kind: 'deliver', row }) };
    return (
      <>
        {isMobile ? <PhoneCards {...props} /> : <RewardsTable {...props} />}
        {!whole && paged.hasNextPage && !paged.isFetchNextPageError && (
          <LoadMoreSentinel key={rows.length} onReach={() => { if (!paged.isFetchingNextPage) void paged.fetchNextPage(); }} />
        )}
        {!whole && paged.isFetchingNextPage && <div style={{ padding: 12, textAlign: 'center' }}><LoadingSpinner inline /></div>}
        {!whole && paged.isFetchNextPageError && (
          <p style={{ margin: 0, padding: 12, textAlign: 'center', fontSize: 13, color: HR.muted }}>
            Couldn’t load more.{' '}
            <button type="button" onClick={() => void paged.fetchNextPage()} style={{ minHeight: isMobile ? 44 : 28, padding: 0, border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
          </p>
        )}
      </>
    );
  };

  const toDeliver = summary.data?.toDeliver;
  const askedToUse = summary.data?.askedToUse;
  const toPay = summary.data?.toPay;
  const views: { key: HrRedemptionView; label: string; count?: number }[] = [
    { key: 'open', label: 'To deliver', count: toDeliver || undefined },
    { key: 'use', label: 'Asked to use', count: askedToUse || undefined },
    { key: 'pay', label: 'To pay', count: toPay || undefined },
    { key: 'delivered', label: 'Delivered' },
    { key: 'cancelled', label: 'Cancelled' },
  ];
  return (
    <div style={{ padding: isMobile ? '20px 16px 40px' : '24px 32px 48px', minHeight: '100vh', background: HR.bg }}>
      <div style={{ maxWidth: 1040, margin: '0 auto' }}>
        <h1 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 800, color: HR.strong }}>Rewards to deliver</h1>
        {banner.length > 0 && (
          <div role="status" style={{
            display: 'flex', gap: 8, marginTop: 16, padding: '12px 16px', borderRadius: 12, background: AMBER.bg, border: `1px solid ${AMBER.border}`,
            fontSize: 13, color: HR.text,
          }}>
            <FontAwesomeIcon icon={faCircleExclamation} style={{ color: AMBER.text, marginTop: 2 }} />
            <span>{banner.map((s, i) => <span key={i}>{i ? ' ' : ''}<strong>{s.bold}</strong>{s.rest}</span>)}</span>
          </div>
        )}
        {/* Phone: five views don't fit 360 wide — one full-width pick ("To pay · 4") instead of the segments. */}
        {isMobile ? (
          <div style={{ display: 'flex', margin: '16px 0' }}>
            <PillSelect prefix="View" grow value={view} onChange={v => setView(parseView(v))}
              options={views.map(v => ({ value: v.key, label: v.count ? `${v.label} · ${v.count}` : v.label }))} />
          </div>
        ) : (
          <div style={{ margin: '16px 0', maxWidth: 640 }}>
            <SegmentedControl ariaLabel="Rewards view" value={view} onChange={setView} accent={HR.accentText} segments={views} />
          </div>
        )}
        <div style={{ background: '#fff', border: `1px solid ${HR.border}`, borderRadius: HR.radius, overflow: 'hidden' }}>{body()}</div>
      </div>

      {dialog?.kind === 'deliver' && (
        <DeliverRewardModal row={dialog.row} onDone={() => refresh(dialog.row.teacherId)} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'details' && <DeliveryDetailsModal row={dialog.row} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'decline' && (
        <DeclineUseDialog row={dialog.row} onDone={() => refresh(dialog.row.teacherId)} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'cancel' && (
        <CancelRewardDialog row={dialog.row} onDone={() => refresh(dialog.row.teacherId)} onClose={() => setDialog(null)} />
      )}
      <style>{'@media (hover: hover) { .rtd-row:hover { background: #f8fafc; } }'}</style>
    </div>
  );
}

/**
 * Cancel a reward (§6.5): its points go back and the person is told the reason, which is required. Closes on an answer
 * (done, or settled elsewhere); on no answer it stays open with what was typed.
 */
function CancelRewardDialog({ row, onDone, onClose }: { row: HrRedemption; onDone: () => Promise<unknown>; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { who, Who, whose } = personWord(row.teacherName);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const tooLong = reason.length > REASON_MAX;
  // The only field: focus it (the dialog first puts focus on "Keep reward").
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const cancel = async () => {
    if (busy || !reason.trim() || tooLong) return;
    setBusy(true); setFailure(null);
    try {
      await cancelRedemption(row.id, reason.trim());
      showToast('Reward cancelled');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
        const line = alreadyDoneLine(e.body, iso => fmtDay(malaysiaDay(new Date(iso))));
        showToast(line ?? (e.status === 404 ? 'This reward is no longer on the list.' : e.message), 'info');
      } else {
        setFailure(e instanceof ApiError ? e.message : 'Couldn’t cancel the reward. Try again.');
        setBusy(false);
        void onDone();
        return;
      }
    }
    void onDone();
    onClose();
  };
  return (
    <ConfirmDialog size="md" destructive title={`Cancel ${row.teacherName ? whose : 'this'} ${row.label}?`}
      confirmLabel="Cancel reward" loadingLabel="Cancelling…" loading={busy} cancelLabel="Keep reward" disabled={!reason.trim() || tooLong}
      onConfirm={() => void cancel()} onCancel={onClose}
      message={
        <div style={{ textAlign: 'left' }}>
          <p style={{ margin: '0 0 12px' }}>The {row.pointsSpent.toLocaleString('en-MY')} happiness points go back to {who}, and {who} is told your reason.</p>
          <label style={{ display: 'block' }}>
            <span style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: HR.text }}>Reason</span>
            <textarea ref={box} rows={4} value={reason} onChange={e => setReason(e.target.value)} aria-invalid={tooLong}
              style={{ ...fieldStyle(isMobile), width: '100%', padding: '8px 12px', resize: 'vertical', ...(tooLong ? { borderColor: HR.red } : {}) }} />
          </label>
          <div style={{ display: 'flex', gap: 8, marginTop: 4, fontSize: 12 }}>
            <span role={tooLong ? 'alert' : undefined} style={{ flex: 1, color: tooLong ? HR.red : HR.muted }}>
              {tooLong ? `Use ${REASON_MAX} characters or fewer.` : reason.trim() ? CANCEL_REASON_HINT(Who)
                : <><FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />Add a reason. {CANCEL_REASON_HINT(Who)}</>}
            </span>
            {reason.length > REASON_COUNT_FROM && <span style={{ color: tooLong ? HR.red : HR.muted, fontVariantNumeric: 'tabular-nums' }}>{reason.length} / {REASON_MAX}</span>}
          </div>
          {failure && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12, color: HR.red }}>{failure}</p>}
        </div>
      } />
  );
}

function Empty({ title, action, mobile }: { title: string; action?: { label: string; onClick: () => void }; mobile: boolean }) {
  return (
    <div style={{ padding: 24, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: HR.text }}>{title}</p>
      {action && (
        <button type="button" onClick={action.onClick} style={{
          marginTop: 8, minHeight: mobile ? 44 : 32, padding: '0 8px', border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>{action.label}</button>
      )}
    </div>
  );
}

interface ListProps {
  rows: HrRedemption[]; view: HrRedemptionView; today: string; highlight: string | null; highlightRef: React.MutableRefObject<HTMLElement | null>;
  moving: string | null; menuFor: (r: HrRedemption) => RowMenuEntry[]; onDeliver: (r: HrRedemption) => void;
}

function Tile({ icon }: { icon: string }) {
  return (
    <span aria-hidden style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 6, background: '#f1f5f9', color: '#475569', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <FontAwesomeIcon icon={resolveRewardIcon(icon)} style={{ fontSize: 12 }} />
    </span>
  );
}

/** Amber here: a reward must reach them before (or since) they go. */
function LeaverPill({ r, today }: { r: HrRedemption; today: string }) {
  if (!r.lastWorkingDay && !r.hasLeft) return null;
  const text = r.hasLeft ? (r.lastWorkingDay ? leftDayText(r.lastWorkingDay, today) : 'Left') : lastDayText(r.lastWorkingDay!, today);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 20, padding: '0 8px', borderRadius: 999, background: AMBER.bg, color: AMBER.text, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>
      <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 10 }} />{text}
    </span>
  );
}

function StatusPill({ r, moving }: { r: HrRedemption; moving: boolean }) {
  const s = HR_REWARD_STATUS[moving ? 'pending' : r.status === 'pending' ? 'pending' : 'redeemed'];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 22, padding: '0 8px', borderRadius: 999, verticalAlign: 'top', background: s.bg, color: s.color, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
      <FontAwesomeIcon icon={s.icon} style={{ fontSize: 10 }} />{moving ? 'Pending…' : s.label}
    </span>
  );
}

const money = (r: HrRedemption) => r.rmValue
  ? <>{formatMoney(Number(r.rmValue))}</>
  : <span title="Redeemed before the reward had an RM value." aria-label="No RM value" style={{ color: HR.muted }}>—</span>;

const staffName = (r: HrRedemption) => `${r.teacherName ?? 'Unknown'}${r.isOwn ? ' (you)' : ''}`;

function DeliverButton({ r, onDeliver, wide = false, mobile = false }: { r: HrRedemption; onDeliver: (r: HrRedemption) => void; wide?: boolean; mobile?: boolean }) {
  return (
    <button type="button" aria-disabled={r.isOwn ? true : undefined} title={r.isOwn ? OWN_REWARD : undefined}
      onClick={() => { if (!r.isOwn) onDeliver(r); }}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flex: wide ? 1 : undefined,
        minHeight: mobile ? 44 : 28, padding: '0 10px', borderRadius: 8, border: `1px solid ${r.isOwn ? HR.border : '#c7d2fe'}`, background: '#fff',
        color: r.isOwn ? HR.muted : HR.accentText, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: r.isOwn ? 'default' : 'pointer',
      }}>
      <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: 11 }} />Deliver
    </button>
  );
}

const sub: React.CSSProperties = { display: 'block', marginTop: 2, fontSize: 12, color: HR.muted };
const num: React.CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontSize: 13, color: HR.text };

function RewardsTable({ rows, view, today, highlight, highlightRef, moving, menuFor, onDeliver }: ListProps) {
  const th = (label: string, width?: number, right = false) => (
    <th key={label} style={{ width, padding: '0 16px', height: 36, textAlign: right ? 'right' : 'left', fontSize: 12, fontWeight: 600, color: HR.muted, borderBottom: `1px solid ${HR.border}` }}>{label}</th>
  );
  const heads = view === 'open'
    ? [th('Redeemed', 112), th('Reward'), th('Staff', 200), th('Status', 120), th('Points', 80, true), th('Value', 104, true), th('', 148)]
    : view === 'delivered'
      ? [th('Delivered', 112), th('Reward'), th('Staff', 200), th('Points', 80, true), th('Value', 104, true), th('', 44)]
      : [th('Cancelled', 112), th('Reward'), th('Staff', 200), th('Points back', 96, true), th('Reason')];
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr>{heads}</tr></thead>
        <tbody>
          {rows.map(r => {
            const lit = highlight === r.id;
            const when = view === 'open'
              ? <>{fmtDay(r.redeemedDate)}<span style={sub}>{daysAgoText(r.redeemedDate, today)}</span></>
              : view === 'delivered'
                ? <>{fmtDay(deliveredDay(r))}{r.deliveredByName ? <span style={sub}>by {r.deliveredByName}</span> : r.readyAtOnce && <span style={sub}>Ready at once</span>}</>
                : <>{fmtDay(cancelledDay(r))}{r.cancelledByName && <span style={sub}>by {r.cancelledByName}</span>}</>;
            const cell: React.CSSProperties = { padding: '12px 16px', verticalAlign: 'top' };
            return (
              <tr key={r.id} ref={lit ? el => { highlightRef.current = el; } : undefined} className="rtd-row"
                style={{ borderTop: `1px solid ${HR.border}`, background: lit ? HR.soft : undefined, boxShadow: lit ? `inset 3px 0 0 ${HR.accent}` : undefined }}>
                <td style={{ ...cell, fontSize: 13, color: HR.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{when}</td>
                <td style={cell}>
                  <span style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <Tile icon={r.icon} />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: HR.strong }}>{r.label}</span>
                      <span style={{ ...sub, fontVariantNumeric: 'tabular-nums' }}>{r.redemptionCode}</span>
                      {view === 'open' && r.isOwn && <span style={sub}>{OWN_REWARD_LINE}</span>}
                      {view === 'delivered' && <UseLine r={r} />}
                    </span>
                  </span>
                </td>
                <td style={cell}>
                  <span style={{ display: 'block', fontSize: 13, color: HR.text }}>{staffName(r)}</span>
                  {view === 'open' && (r.lastWorkingDay || r.hasLeft) && <span style={{ display: 'block', marginTop: 4 }}><LeaverPill r={r} today={today} /></span>}
                </td>
                {view === 'open' && <td style={cell}><StatusPill r={r} moving={moving === r.id} /></td>}
                <td style={{ ...cell, ...num }}>{r.pointsSpent.toLocaleString('en-MY')}</td>
                {view !== 'cancelled' && <td style={{ ...cell, ...num }}>{money(r)}</td>}
                {view === 'open' && (
                  <td style={{ ...cell, padding: '8px 8px 8px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <DeliverButton r={r} onDeliver={onDeliver} />
                      <RowMenu label={`Actions for ${r.label}, ${r.teacherName ?? ''}`} items={menuFor(r)} />
                    </span>
                  </td>
                )}
                {view === 'delivered' && <td style={{ ...cell, padding: '6px 8px', textAlign: 'right' }}><RowMenu label={`Actions for ${r.label}, ${r.teacherName ?? ''}`} items={menuFor(r)} /></td>}
                {view === 'cancelled' && (
                  <td style={{ ...cell, fontSize: 13, color: HR.text }}>
                    <span title={r.cancelReason ?? undefined} style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{r.cancelReason}</span>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PhoneCards({ rows, view, today, highlight, highlightRef, moving, menuFor, onDeliver }: ListProps) {
  return (
    <>
      {rows.map((r, i) => {
        const lit = highlight === r.id;
        const facts = view === 'open'
          ? [fmtDay(r.redeemedDate), daysAgoText(r.redeemedDate, today), ...(r.rmValue ? [formatMoney(Number(r.rmValue))] : [])]
          : view === 'delivered'
            ? [r.readyAtOnce && !r.deliveredByName ? `Ready at once ${fmtDay(deliveredDay(r))}` : `Delivered ${fmtDay(deliveredDay(r))}${r.deliveredByName ? ` by ${r.deliveredByName}` : ''}`, ...(r.rmValue ? [formatMoney(Number(r.rmValue))] : [])]
            : [`Cancelled ${fmtDay(cancelledDay(r))}${r.cancelledByName ? ` by ${r.cancelledByName}` : ''}`];
        return (
          <div key={r.id} ref={lit ? el => { highlightRef.current = el; } : undefined}
            style={{ padding: '12px 16px', borderTop: i ? `1px solid ${HR.border}` : 'none', background: lit ? HR.soft : undefined, boxShadow: lit ? `inset 3px 0 0 ${HR.accent}` : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Tile icon={r.icon} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: HR.strong }}>{r.label}</span>
              <span style={{ fontSize: 15, fontWeight: 700, color: HR.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {r.pointsSpent.toLocaleString('en-MY')} pts{view === 'cancelled' ? ' back' : ''}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4, fontSize: 13, color: HR.text }}>
              <span>{staffName(r)}</span>
              {view === 'open' && <LeaverPill r={r} today={today} />}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4, fontSize: 12, color: HR.muted }}>
              {view === 'open' && <StatusPill r={r} moving={moving === r.id} />}
              <span>{facts.join(' · ')}</span>
            </div>
            {view === 'delivered' && <UseLine r={r} />}
            {view === 'cancelled' && r.cancelReason && <p style={{ margin: '6px 0 0', fontSize: 13, color: HR.text, overflowWrap: 'anywhere' }}>{r.cancelReason}</p>}
            {view === 'open' && r.isOwn && <p style={{ margin: '6px 0 0', fontSize: 12, color: HR.muted }}>{OWN_REWARD_LINE}</p>}
            {view === 'open' && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <DeliverButton r={r} onDeliver={onDeliver} wide mobile />
                <RowMenu label={`Actions for ${r.label}`} title={`${r.label} · ${staffName(r)}`} items={menuFor(r)} />
              </div>
            )}
            {view === 'delivered' && <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}><RowMenu label={`Actions for ${r.label}`} title={`${r.label} · ${staffName(r)}`} items={menuFor(r)} /></div>}
          </div>
        );
      })}
    </>
  );
}
