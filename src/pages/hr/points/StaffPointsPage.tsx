import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faCircleInfo, faEye, faHeart, faLock, faMinus, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import LoadMoreSentinel from '../../../components/common/LoadMoreSentinel.js';
import { CoreValueNames } from '../../../components/common/CoreValuesLine.js';
import RowMenu, { type RowMenuEntry } from '../../../components/common/RowMenu.js';
import DeleteDialog from '../../../components/common/DeleteDialog.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { useGoBack } from '../../../hooks/useGoBack.js';
import { usePermissions } from '../../../hooks/usePermissions.js';
import { MODULES } from '../../../constants/authModules.js';
import { ApiError } from '../../../api/client.js';
import {
  POINTS_LIMITS, fetchPointChanges, fetchStaffPoints, fetchTeacherPoints, fetchTransactions, invalidatePoints, removeTransaction, staffPointsKey,
  type PointTransaction, type StaffPointsRow,
} from '../../../api/points.js';
import { useSignedInUser } from '../../../utils/signedInUser.js';
import { todayInMalaysia } from '../../../utils/malaysiaDate.js';
import { fmtDay } from '../../rewards/rewardsUi.js';
import GrantPointsModal from './GrantPointsModal.js';
import DeductPointsModal from './DeductPointsModal.js';
import CorrectGrantModal from './CorrectGrantModal.js';
import PointChangesModal from './PointChangesModal.js';
import { HR, LastDayPill, NO_GRANT_ACCESS, fieldStyle, firstNameOf, isPersonRefusal, refusalText } from './pointsHrUi.js';
import { correctBlocker, isCorrectable, removeWouldGoNegative, rowWhat } from './staffPointsHistory.js';

// HRMS → Staff points → one person (FB-102 F1 §4): their figures and their whole history, newest first. Grant and deduct
// from the header; correct or remove a grant or deduction from its row (whole-school HR with "Grant points"). The server
// says what this reader may do (`viewer`); the screen words why not.

const PAGE = 20;
const REASON_MAX = POINTS_LIMITS.reasonMax;

type Correctable = PointTransaction & { kind: 'earned' | 'deducted' };
type Dialog =
  | { kind: 'grant' } | { kind: 'deduct' } | { kind: 'changes' }
  | { kind: 'correct'; row: Correctable } | { kind: 'remove'; row: Correctable }
  | null;

export default function StaffPointsPage() {
  const { teacherId = '' } = useParams();
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const goBack = useGoBack('/hr/points');
  const { hasModule, hasView } = usePermissions();
  const today = todayInMalaysia();
  const me = useSignedInUser();
  // The correction log is whole-school HR's and admins' (BR-PTS-36); nobody else asks for it.
  const wholeSchool = hasModule(MODULES.HR) && hasView('HR_SEE_ALL_STAFF');

  const points = useQuery({ queryKey: ['points-teacher', teacherId], queryFn: () => fetchTeacherPoints(teacherId), enabled: !!teacherId, retry: noRetryOnRefusal });
  const history = useQuery({ queryKey: ['points-tx', teacherId], queryFn: () => fetchTransactions(teacherId), enabled: points.isSuccess });
  const changes = useQuery({ queryKey: ['points-changes', teacherId], queryFn: () => fetchPointChanges(teacherId), enabled: points.isSuccess && wholeSchool });
  const slow = useDelayedFlag(points.isPending);
  const [shown, setShown] = useState(PAGE);
  const [dialog, setDialog] = useState<Dialog>(null);
  // Granting from here may add others too: the list (shared with the list page) loads when the pop-up opens.
  const staffList = useQuery({ queryKey: staffPointsKey(false), queryFn: () => fetchStaffPoints(false), enabled: dialog?.kind === 'grant' });

  const p = points.data;
  const name = p?.fullName ?? p?.name ?? '';
  const who = name ? firstNameOf(name) : '';
  const balance = p?.balance.current ?? 0;
  const hasLeft = p?.hasLeft ?? false;
  // The server's one rule (ADR 0042), first that applies: your own → they've left → no "Grant points" → not in your line.
  // The first two are the person's (they outrank a row's kind), the rest the reader's; all hold for correcting too.
  // A reply without a viewer is read as view only; `changeRefusal: null` means they may.
  const refusal = !p ? null : p.viewer ? p.viewer.changeRefusal : 'noGrant';
  const canGrant = !!p && !refusal;
  const blocker = refusalText(refusal, { name, lastWorkingDay: p?.lastWorkingDay ?? null }, today);
  const personReason = isPersonRefusal(refusal) ? blocker : null;
  const grantOff = refusal === 'noGrant' ? `View only. ${NO_GRANT_ACCESS}` : blocker;
  const deductOff = grantOff ?? (balance <= 0 ? `${who} has no happiness points to deduct.` : null);

  const status = points.error instanceof ApiError ? points.error.status : null;
  const backLink = (
    <button type="button" onClick={goBack} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 28, padding: 0, border: 'none', background: 'none',
      color: isMobile ? '#475569' : HR.muted, fontSize: isMobile ? 15 : 13, fontWeight: isMobile ? 600 : 500, fontFamily: 'inherit', cursor: 'pointer',
    }}>
      <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 11 }} />Staff happiness points
    </button>
  );
  const frame = (children: React.ReactNode) => (
    <div style={{ padding: isMobile ? '12px 16px 40px' : '24px 32px 48px', minHeight: '100vh', background: HR.bg }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>{backLink}{children}</div>
    </div>
  );

  if (status === 403 || status === 404) {
    return frame(
      <Card style={{ marginTop: 16 }}>
        <Message title={status === 403 ? 'You can’t see this person’s happiness points.' : 'This person isn’t on the staff list.'}
          action={{ label: 'Back to Staff happiness points', onClick: goBack }} mobile={isMobile} />
      </Card>,
    );
  }
  // Only with nothing to show: a failed refetch behind the screen keeps the page (and any open pop-up).
  if (points.isError && !p) {
    return frame(
      <Card style={{ marginTop: 16 }}>
        <Message title="Couldn’t load this person’s happiness points." action={{ label: 'Retry', onClick: () => void points.refetch() }} mobile={isMobile} />
      </Card>,
    );
  }
  if (!p) {
    return frame(
      <>
        <Card style={{ marginTop: 16 }}><Waiting slow={slow} /></Card>
        <Card style={{ marginTop: 32 }}><Waiting slow={slow} /></Card>
      </>,
    );
  }

  const meta = [p.positionName, (p.branchNames ?? []).join(', ')].filter(Boolean).join(' · ');
  const rows = history.data ?? [];
  const changeCount = changes.data?.length ?? 0;

  const rowMenu = (t: PointTransaction): RowMenuEntry[] => {
    const reason = correctBlocker(t, { personReason, readerReason: personReason ? null : blocker });
    const row = isCorrectable(t) ? (t as Correctable) : null;
    // Whole-school HR can cancel the reward instead: the reason links there.
    const note = !personReason && t.kind === 'redeemed' && wholeSchool
      ? <>Happiness points spent on a reward can’t be changed. To give them back, cancel the reward in <Link to="/hr/rewards" style={{ color: HR.accent, fontWeight: 600 }}>Rewards to deliver</Link>, if it hasn’t been delivered yet.</>
      : undefined;
    return [
      { icon: faPen, label: 'Correct…', disabledReason: reason, disabledNote: note, onClick: () => { if (row) setDialog({ kind: 'correct', row }); } },
      'separator',
      { icon: faTrash, label: 'Remove…', danger: true, disabledReason: reason, disabledNote: note, onClick: () => { if (row) setDialog({ kind: 'remove', row }); } },
    ];
  };

  const actionButton = (kind: 'grant' | 'deduct', off: string | null, wide = false) => {
    const grant = kind === 'grant';
    return (
      <button type="button" aria-disabled={off ? true : undefined} title={off ?? undefined} aria-describedby={blocker ? 'points-off' : undefined}
        onClick={() => { if (!off) setDialog({ kind }); }}
        style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, flex: wide ? 1 : undefined,
          minHeight: isMobile ? 44 : 36, padding: '0 16px', borderRadius: 8, fontSize: 13, fontWeight: grant ? 700 : 600, fontFamily: 'inherit',
          border: grant ? 'none' : `1px solid ${HR.border}`,
          background: off ? (grant ? '#f1f5f9' : '#fff') : grant ? HR.accent : '#fff',
          color: off ? HR.muted : grant ? '#fff' : HR.text, cursor: off ? 'default' : 'pointer',
        }}>
        <FontAwesomeIcon icon={grant ? faPlus : faMinus} style={{ fontSize: 11 }} />
        {grant ? 'Grant happiness points' : isMobile ? 'Deduct' : 'Deduct happiness points'}
      </button>
    );
  };
  const more = (
    <RowMenu label="More" items={[
      { icon: faEye, label: `See ${who}’s Rewards page`, onClick: () => navigate(`/teachers/${teacherId}/rewards`) },
      // This page is HR's, so the staff record's Strengths section. A Team Lead without HR's way in is for later.
      { icon: faHeart, label: `See ${who}’s strengths`, onClick: () => navigate(`/teachers/${teacherId}?tab=strengths`) },
    ]} />
  );
  const offLine = blocker && (
    <p id="points-off" style={{ margin: '8px 0 0', fontSize: 12, color: HR.muted }}>
      <FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />{grantOff}
      {/* Nobody set above them: whole-school HR keeps staff records, so the fix is one step away. */}
      {refusal === 'noManager' && wholeSchool && (
        <> <Link to={`/teachers/${teacherId}?focus=reports-to`} style={{ color: HR.accent, fontWeight: 600 }}>Set who {who} reports to ›</Link></>
      )}
    </p>
  );

  const historyBody = () => {
    if (history.isPending) return <Waiting slow />;
    if (history.isError) return <Message title="Couldn’t load the history." action={{ label: 'Retry', onClick: () => void history.refetch() }} mobile={isMobile} />;
    if (!rows.length) return <Message title="No happiness points yet." line={`Happiness points granted to ${who} show here.`} mobile={isMobile} />;
    const page = rows.slice(0, shown);
    return (
      <>
        {isMobile
          ? page.map((t, i) => <PhoneRow key={t.id} t={t} first={i === 0} menu={rowMenu(t)} />)
          : <HistoryTable rows={page} menuFor={rowMenu} />}
        {shown < rows.length && <LoadMoreSentinel key={shown} onReach={() => setShown(s => s + PAGE)} />}
      </>
    );
  };

  return frame(
    <>
      <div style={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 800, color: HR.strong, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span>{name}</span>
            {!isMobile && <LastDayPill lastWorkingDay={p.lastWorkingDay ?? null} hasLeft={hasLeft} today={today} />}
          </h1>
          {(meta || isMobile) && (
            <p style={{ margin: '4px 0 0', fontSize: 13, color: HR.muted, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              {meta && <span>{meta}</span>}
              {isMobile && <LastDayPill lastWorkingDay={p.lastWorkingDay ?? null} hasLeft={hasLeft} today={today} />}
            </p>
          )}
        </div>
        {!isMobile && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{more}{actionButton('deduct', deductOff)}{actionButton('grant', grantOff)}</div>}
      </div>
      {isMobile && <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>{actionButton('grant', grantOff, true)}{actionButton('deduct', deductOff)}{more}</div>}
      {offLine}

      <Card style={{ marginTop: isMobile ? 16 : 24, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {([
          [isMobile ? 'Balance' : 'Balance', p.balance.current],
          [isMobile ? 'This month' : 'Earned this month', p.balance.earnedThisMonth],
          [isMobile ? 'In total' : 'Earned in total', p.balance.lifetimeEarned],
        ] as const).map(([label, n], i) => (
          <div key={label} style={{ padding: 16, borderLeft: i ? `1px solid ${HR.border}` : 'none', minWidth: 0 }}>
            <div style={{ fontSize: 12, color: HR.muted }}>{label}</div>
            <div style={{ marginTop: 4, fontSize: isMobile ? 20 : 24, fontWeight: 700, color: HR.strong, fontVariantNumeric: 'tabular-nums' }}>{n.toLocaleString('en-MY')}</div>
          </div>
        ))}
      </Card>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: isMobile ? '24px 0 8px' : '32px 0 8px' }}>
        <h2 style={isMobile
          ? { flex: 1, margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: 0.4, textTransform: 'uppercase', color: HR.muted }
          : { flex: 1, margin: 0, fontSize: 15, fontWeight: 700, color: HR.strong }}>History</h2>
        {changeCount > 0 && (
          <button type="button" onClick={() => setDialog({ kind: 'changes' })} style={{
            minHeight: isMobile ? 44 : 28, padding: 0, border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
          }}>Changes · {changeCount} ›</button>
        )}
      </div>
      <Card>{historyBody()}</Card>

      {dialog?.kind === 'grant' && (
        <GrantPointsModal staff={staffList.data?.staff ?? [asStaffRow(teacherId, name, p.positionName ?? null, balance)]} initial={[teacherId]}
          viewer={staffList.data?.viewer ?? { canGrant, scope: wholeSchool ? 'all' : 'team', onStaff: !!me?.teacherId }} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'deduct' && (
        <DeductPointsModal teacherId={teacherId} name={name} balance={balance} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'correct' && <CorrectGrantModal row={dialog.row} name={name} balance={balance} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'remove' && <RemoveDialog row={dialog.row} name={name} balance={balance} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'changes' && <PointChangesModal teacherId={teacherId} name={name} onClose={() => setDialog(null)} />}
    </>,
  );
}

/** A 403 or 404 is an answer, not a hiccup: show it straight away. */
const noRetryOnRefusal = (count: number, e: unknown) => !(e instanceof ApiError && (e.status === 403 || e.status === 404)) && count < 3;

/** Until the list is in, the Grant pop-up holds just this person, prefilled. */
const asStaffRow = (teacherId: string, name: string, positionName: string | null, balance: number): StaffPointsRow => ({
  teacherId, name, positionName, balance, earnedThisMonth: 0, lastGrant: null, lastWorkingDay: null, hasLeft: false,
  changeRefusal: null,
});

/** Remove a grant or deduction (§5.4): a reason is required; a grant already partly spent can't be removed. */
function RemoveDialog({ row, name, balance, onClose }: { row: Correctable; name: string; balance: number; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const who = firstNameOf(name);
  const isGrant = row.kind === 'earned';
  const n = Math.abs(row.delta).toLocaleString('en-MY');
  const [reason, setReason] = useState('');
  const tooLong = reason.length > REASON_MAX;
  // The only field: focus it (after the dialog puts focus on Cancel).
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const remove = async () => {
    try {
      await removeTransaction(row.id, reason.trim());
    } catch (e) {
      // Most refusals mean the balance on screen was out of date: fetch it again.
      invalidatePoints(qc, [row.teacherId]);
      showToast(e instanceof ApiError ? e.message : 'Couldn’t remove it. Try again.', 'error');
      throw e;
    }
    invalidatePoints(qc, [row.teacherId]);
    showToast(isGrant ? 'Grant removed' : 'Deduction removed');
  };
  return (
    <DeleteDialog entityType={isGrant ? 'Grant' : 'Deduction'} entityName={row.label} actionLabel="Remove"
      title={`Remove “${row.label}”?`}
      consequence={isGrant
        ? `${who} loses these ${n} happiness points and is told why. The change is logged.`
        : `${who} gets these ${n} happiness points back and is told why. The change is logged.`}
      blocked={removeWouldGoNegative(row, balance)}
      blockedHint={`${who} has spent some of these points, so removing this grant would take the balance below zero.`}
      confirmDisabled={!reason.trim() || tooLong}
      extra={removeWouldGoNegative(row, balance) ? undefined : (
        <label style={{ display: 'block', textAlign: 'left' }}>
          <span style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: HR.text }}>Why it’s removed</span>
          <textarea ref={box} rows={3} value={reason} onChange={e => setReason(e.target.value)} aria-invalid={tooLong}
            style={{ ...fieldStyle(isMobile), width: '100%', padding: '8px 12px', resize: 'vertical', ...(tooLong ? { borderColor: HR.red } : {}) }} />
          <span role={tooLong ? 'alert' : undefined} style={{ display: 'block', marginTop: 4, fontSize: 12, color: tooLong ? HR.red : HR.muted }}>
            {tooLong ? `Use ${REASON_MAX} characters or fewer.`
              : reason.trim() ? `${who} sees it.`
              : <><FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />Add a reason. {who} sees it.</>}
          </span>
        </label>
      )}
      onConfirm={remove} onCancel={onClose} />
  );
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: '#fff', border: `1px solid ${HR.border}`, borderRadius: HR.radius, overflow: 'hidden', ...style }}>{children}</div>;
}

function Waiting({ slow }: { slow: boolean }) {
  return <div style={{ minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{slow && <LoadingSpinner inline />}</div>;
}

function Message({ title, line, action, mobile }: { title: string; line?: string; action?: { label: string; onClick: () => void }; mobile: boolean }) {
  return (
    <div style={{ padding: 24, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: HR.text }}>{title}</p>
      {line && <p style={{ margin: '4px 0 0', fontSize: 12, color: HR.muted }}>{line}</p>}
      {action && (
        <button type="button" onClick={action.onClick} style={{
          marginTop: 8, minHeight: mobile ? 44 : 32, padding: '0 8px', border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>{action.label}</button>
      )}
    </div>
  );
}

/** "+30" for a grant (green — green means earned, BR-PTS-87), "−10" / "+150" in slate for everything else; a true minus. */
function Delta({ t, size = 13 }: { t: PointTransaction; size?: number }) {
  const text = `${t.delta < 0 ? '−' : '+'}${Math.abs(t.delta).toLocaleString('en-MY')}`;
  return <span style={{ fontSize: size, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: t.kind === 'earned' ? '#047857' : HR.text, whiteSpace: 'nowrap' }}>{text}</span>;
}

/** Under a row's What: the core values it was granted for, a corrected row's "Was" lines (one per changed fact), then the note. */
function RowDetails({ t }: { t: PointTransaction }) {
  const lines: React.ReactNode[] = [];
  if (t.was && t.was.delta !== t.delta) lines.push(<>Was <del>{Math.abs(t.was.delta).toLocaleString('en-MY')}</del></>);
  if (t.was && t.was.label !== t.label) lines.push(<>Was <del>{t.was.label}</del></>);
  return (
    <>
      <CoreValueNames names={(t.coreValues ?? []).map(v => v.name)} size={12} />
      {lines.map((l, i) => <span key={i} style={{ display: 'block', marginTop: 2, fontSize: 12, color: HR.muted, fontWeight: 400 }}>{l}</span>)}
      {t.note && (
        <span style={{ display: 'flex', gap: 8, marginTop: 2, fontSize: 12, color: HR.muted, fontWeight: 400, overflowWrap: 'anywhere' }}>
          <FontAwesomeIcon icon={faLock} aria-label="Note for managers and HR" style={{ flexShrink: 0, fontSize: 11, marginTop: 3 }} />{t.note}
        </span>
      )}
    </>
  );
}

function CorrectedBadge({ leading = false }: { leading?: boolean }) {
  return <span style={{ display: 'inline-block', marginLeft: leading ? 0 : 8, marginRight: leading ? 6 : 0, padding: '2px 8px', borderRadius: 999, background: '#f1f5f9', color: '#475569', fontSize: 11, fontWeight: 700, verticalAlign: 'middle' }}>Corrected</span>;
}

function ByName({ t }: { t: PointTransaction }) {
  return t.createdByName ? <>{t.createdByName}</> : <span title="No name recorded">—</span>;
}

function HistoryTable({ rows, menuFor }: { rows: PointTransaction[]; menuFor: (t: PointTransaction) => RowMenuEntry[] }) {
  const th = (label: string, width?: number, right = false): React.ReactNode => (
    <th style={{ width, padding: '0 16px', height: 36, textAlign: right ? 'right' : 'left', fontSize: 12, fontWeight: 600, color: HR.muted, borderBottom: `1px solid ${HR.border}` }}>{label}</th>
  );
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            {th('Date', 88)}{th('What')}{th('By', 140)}{th('Points', 80, true)}{th('Balance', 88, true)}
            <th style={{ width: 44, borderBottom: `1px solid ${HR.border}` }}><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(t => (
            <tr key={t.id} style={{ borderTop: `1px solid ${HR.border}`, verticalAlign: 'top' }}>
              <td style={{ padding: '12px 16px', fontSize: 13, color: HR.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtDay(t.date)}</td>
              <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: HR.strong, overflowWrap: 'anywhere' }}>
                {rowWhat(t)}{t.was && <CorrectedBadge />}
                <RowDetails t={t} />
              </td>
              <td style={{ padding: '12px 16px', fontSize: 13, color: HR.text }}>
                <ByName t={t} />
                {t.selfRequested ? <span style={{ display: 'block', fontSize: 12, color: HR.muted }}>Self-nominated</span>
                  : t.suggestedByName && <span style={{ display: 'block', fontSize: 12, color: HR.muted }}>Nominated by {t.suggestedByName}</span>}
              </td>
              <td style={{ padding: '12px 16px', textAlign: 'right', fontSize: 13 }}><Delta t={t} /></td>
              <td style={{ padding: '12px 16px', textAlign: 'right', fontSize: 13, color: HR.muted, fontVariantNumeric: 'tabular-nums' }}>{t.balanceAfter.toLocaleString('en-MY')}</td>
              <td style={{ padding: '6px 8px', textAlign: 'right' }}><RowMenu label={`Actions for ${rowWhat(t)}`} items={menuFor(t)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PhoneRow({ t, first, menu }: { t: PointTransaction; first: boolean; menu: RowMenuEntry[] }) {
  return (
    <div style={{ display: 'flex', gap: 8, padding: '12px 4px 12px 16px', borderTop: first ? 'none' : `1px solid ${HR.border}` }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: HR.strong, overflowWrap: 'anywhere' }}>{rowWhat(t)}</span>
          <Delta t={t} size={15} />
        </div>
        <div style={{ marginTop: 2, fontSize: 13, color: HR.muted }}>
          {t.was && <CorrectedBadge leading />}{fmtDay(t.date)} · <ByName t={t} />{t.selfRequested ? ' · Self-nominated' : t.suggestedByName && ` · Nominated by ${t.suggestedByName}`} · Balance {t.balanceAfter.toLocaleString('en-MY')}
        </div>
        <RowDetails t={t} />
      </div>
      <RowMenu label={`Actions for ${rowWhat(t)}`} title={rowWhat(t)} items={menu} />
    </div>
  );
}
