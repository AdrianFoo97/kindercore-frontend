import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { faCircleCheck, faCircleXmark, faClock, faRotateLeft, faUserSlash } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { fetchMyPointsRequests, fetchTeacherPoints, withdrawPointsRequest, type MyPointsRequest, type PointsRequestStatus } from '../../api/points.js';
import { wasRefused } from '../../api/client.js';
import { fetchRequestFile, requestFileKey } from '../../api/pointsRequestFiles.js';
import { ON_RETURN } from '../../api/refresh.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import { PAGE, RC, RewardsFrame, LoadState, EmptyCard, StatusPill, card, fmtDay, fmtPts, onlyOwnerCanUse, textButton, useRewardsViewer } from './rewardsUi.js';
import { useAskOff } from './useAskOff.js';
import { withdrawMessage } from './requestFileWords.js';

// My requests (ADR 0045; BR-PTS-172, 173; UI-CONVENTIONS §5): the points the person asked for colleagues, newest first,
// and where each stands. Never who decided. A row shows its photos and videos only while the request holds them (ADR 0054):
// approved ones are the moment's, withdrawn ones the server no longer sends.

const GREY = { color: RC.sub, bg: '#f1f5f9' };
const PILL: Record<PointsRequestStatus, { label: string; icon: IconDefinition; color: string; bg: string }> = {
  WAITING: { label: 'Waiting', icon: faClock, color: RC.amber, bg: '#fffbeb' },
  APPROVED: { label: 'Approved', icon: faCircleCheck, color: RC.green, bg: '#ecfdf5' },
  // A no is not an error: grey, never red.
  DECLINED: { label: 'Declined', icon: faCircleXmark, ...GREY },
  WITHDRAWN: { label: 'Withdrawn', icon: faRotateLeft, ...GREY },
  CLOSED: { label: 'Closed', icon: faUserSlash, ...GREY },
};

/** The line under a row that says what became of it; null when there's nothing to add. */
export function outcomeLine(r: MyPointsRequest): string | null {
  if (r.status === 'APPROVED') {
    const day = r.endedAt ? ` on ${fmtDay(malaysiaDay(new Date(r.endedAt)))}` : '';
    return `${r.self ? 'You' : r.colleagueName} got ${fmtPts(r.amount ?? 0)} happiness points${day}.`;
  }
  if (r.status === 'DECLINED') return r.reason ? `Why: ${r.reason}` : null;
  if (r.status === 'CLOSED') return `${r.colleagueName} has left.`;
  return null;
}

/** Statuses whose row may show files: approved ones belong to the moment, withdrawn ones are gone (ADR 0054 E). */
const SHOWS_FILES: ReadonlySet<PointsRequestStatus> = new Set(['WAITING', 'DECLINED', 'CLOSED']);

/** The name a row opens with: "Myself" for a nomination for yourself, the word picked in Who (ADR 0055). */
export const rowName = (r: Pick<MyPointsRequest, 'self' | 'colleagueName'>): string => (r.self ? 'Myself' : r.colleagueName);

/**
 * The files a row shows, the same for a colleague or yourself: on Waiting, Declined and Closed rows, gone ones as tiles.
 * An approved nomination's files have moved to its moment (BR-PTS-258); a withdrawn one's are deleted.
 */
export function rowFiles(r: Pick<MyPointsRequest, 'status' | 'files'>): NonNullable<MyPointsRequest['files']> {
  if (!r.files) return [];
  return SHOWS_FILES.has(r.status) ? r.files : [];
}

/** The page's title, where the focus goes once a row it was on is gone (or after sending). */
const focusTitle = () => document.querySelector<HTMLElement>('h1')?.focus();

export default function MyRequestsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner } = useRewardsViewer(id);
  const owner = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const q = useQuery({ queryKey: ['points-requests', id], queryFn: () => fetchMyPointsRequests(id), enabled: !!id && isOwner, ...ON_RETURN });
  const load = useFailedLoad(q);
  const askOff = useAskOff(isOwner, owner.data?.name);
  const [count, setCount] = useState(PAGE);
  const [withdrawing, setWithdrawing] = useState<MyPointsRequest | null>(null);
  const { state } = useLocation() as { state: { sent?: boolean } | null };

  // Just sent: the focus goes to the title, above the new row.
  useEffect(() => { if (state?.sent) focusTitle(); }, [state?.sent]);

  const body = () => {
    if (!isOwner) return <EmptyCard>{onlyOwnerCanUse(owner.data?.name, 'see')}</EmptyCard>;
    if (!q.data) return <LoadState loading={q.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="your nominations" />;
    if (q.data.length === 0) {
      return (
        <EmptyCard line={<>
          Nominations you send show here.
          <AskLink to={`/teachers/${id}/rewards/requests/new`} off={askOff} />
        </>}>
          No nominations yet.
        </EmptyCard>
      );
    }
    return (
      <>
        <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
          {q.data.slice(0, count).map((r, i) => <RequestRow key={r.id} r={r} first={i === 0} onWithdraw={() => setWithdrawing(r)} />)}
        </ul>
        {q.data.length > count && <LoadMoreSentinel key={count} onReach={() => setCount(c => c + PAGE)} />}
      </>
    );
  };

  return (
    <RewardsFrame title="My nominations">
      {body()}
      {withdrawing && <WithdrawDialog teacherId={id} request={withdrawing} onClose={() => setWithdrawing(null)} />}
    </RewardsFrame>
  );
}

/** "Request points ›", or — off — the same words greyed, no ›, with why under them (as on How to earn; never hidden). */
function AskLink({ to, off }: { to: string; off: string | null }) {
  if (off === null) {
    return <span style={{ display: 'block', marginTop: 8 }}><Link to={to} style={{ ...textButton, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Nominate ›</Link></span>;
  }
  return (
    <span style={{ display: 'block', marginTop: 8 }}>
      <span role="link" tabIndex={0} aria-disabled="true" aria-describedby={off ? 'ask-off-why' : undefined}
        style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 15, fontWeight: 700, color: RC.muted, cursor: 'default' }}>
        Nominate
      </span>
      {off && <span id="ask-off-why" style={{ display: 'block', fontSize: 13, color: RC.muted }}>{off}</span>}
    </span>
  );
}

function RequestRow({ r, first, onWithdraw }: { r: MyPointsRequest; first: boolean; onWithdraw: () => void }) {
  const { isMobile } = useIsMobile();
  const [open, setOpen] = useState(false);
  // "Show more" only when the words really are cut off at three lines — measured, not guessed from their length.
  const [clipped, setClipped] = useState(false);
  const words = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = words.current;
    if (!el || open) return;
    const measure = () => setClipped(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [r.note, open]);
  const pill = PILL[r.status];
  const outcome = outcomeLine(r);
  const files = rowFiles(r);
  const day = fmtDay(malaysiaDay(new Date(r.createdAt)));
  return (
    <li style={{ padding: '16px 0', borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'baseline', gap: isMobile ? 4 : 12 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: RC.heading, overflowWrap: 'anywhere' }}>{rowName(r)}</span>
        <StatusPill label={pill.label} icon={pill.icon} color={pill.color} bg={pill.bg} />
      </div>
      <span style={{ display: 'block', marginTop: 4, fontSize: 13, color: RC.muted, overflowWrap: 'anywhere' }}>
        {r.ruleLabel} · {day}
      </span>
      <p ref={words} style={{
        margin: '4px 0 0', fontSize: 13, lineHeight: 1.45, color: RC.sub, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
        ...(open ? {} : { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }),
      }}>
        {r.note}
      </p>
      {(clipped || open) && (
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ ...textButton, fontSize: 13, minHeight: isMobile ? 44 : 28 }}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
      {files.length > 0 && (
        <PrivateAttachments files={files} cacheKey={requestFileKey(r.id)} load={fileId => fetchRequestFile(r.id, fileId)}
          allowDownload={false} caption={{ title: `${rowName(r)} · ${r.ruleLabel}`, sub: day }} />
      )}
      {outcome && <span style={{ display: 'block', marginTop: 4, fontSize: 13, lineHeight: 1.45, color: RC.sub, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{outcome}</span>}
      {r.status === 'WAITING' && (
        <div>
          <button type="button" onClick={onWithdraw} style={{ ...textButton, fontSize: 13, minHeight: isMobile ? 44 : 28 }}>Withdraw</button>
        </div>
      )}
    </li>
  );
}

/**
 * "Withdraw this request?" — a second tap (already withdrawn) counts as done; decided or gone meanwhile says so. The list
 * refreshes behind it: the dialog never waits for that, so a lost connection afterwards can't hold it open.
 */
function WithdrawDialog({ teacherId, request, onClose }: { teacherId: string; request: MyPointsRequest; onClose: () => void }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(false);

  const withdraw = async () => {
    setBusy(true);
    setLost(false);
    try {
      await withdrawPointsRequest(teacherId, request.id);
      showToast('Nomination withdrawn');
    } catch (e) {
      if (!wasRefused(e)) { setLost(true); setBusy(false); return; }
      if (e.code === 'ALREADY_DECIDED') showToast(e.body?.status === 'WITHDRAWN' ? 'Nomination withdrawn' : 'Already decided', e.body?.status === 'WITHDRAWN' ? 'success' : 'info');
      else if (e.status === 404) showToast('Nomination not found', 'info');
      else showToast(e.message, 'error');
    }
    // A withdrawn one no longer counts towards once a month, so the form's options change too.
    void qc.invalidateQueries({ queryKey: ['points-requests', teacherId] });
    void qc.invalidateQueries({ queryKey: ['points-request-options', teacherId] });
    onClose();
    // Its Withdraw button is gone with it.
    focusTitle();
  };

  return (
    <ConfirmDialog title="Withdraw this nomination?" accent={RC.accent} destructive
      message={<>
        {withdrawMessage(request.files ?? [])}
        {lost && <span role="alert" style={{ display: 'block', marginTop: 8, fontWeight: 600, color: RC.red }}>Couldn’t withdraw the nomination. Try again.</span>}
      </>}
      cancelLabel="Keep nomination" confirmLabel="Withdraw" loading={busy} loadingLabel="Withdrawing…"
      onCancel={() => { if (!busy) onClose(); }} onConfirm={() => { void withdraw(); }} />
  );
}
