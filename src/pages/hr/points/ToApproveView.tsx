import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo, faPaperclip } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { fetchWaitingRequests, waitingRequestsKey, type WaitingPointsRequest } from '../../../api/points.js';
import { daysAgoText, shortDay } from '../../../utils/lastDay.js';
import { todayInMalaysia } from '../../../utils/malaysiaDate.js';
import { HR, firstNameOf } from './pointsHrUi.js';
import { requestDay, ruleOffShort } from './requestFacts.js';
import { filesSummary } from '../../rewards/requestFileWords.js';
import ReviewRequestModal from './ReviewRequestModal.js';

// Staff points → To approve (ADR 0045 piece 6; UI-CONVENTIONS §5 "Staff points gets two views"): the waiting requests this
// reader may decide, oldest first; whole-school HR also sees, under "Others decide", those they can only view. Never any
// sign of a request about the reader (the server leaves them out).

/** The segmented control's tab, focused when the last row is decided. */
export const VIEWS_LABEL = 'Staff happiness points views';

/** The count on the "To approve" segment: the rows this reader can decide. */
export const decidableCount = (rows: WaitingPointsRequest[] | undefined): number | undefined =>
  rows ? rows.filter(r => r.canDecide).length : undefined;

export function useWaitingRequests() {
  return useQuery({ queryKey: waitingRequestsKey, queryFn: fetchWaitingRequests });
}

export default function ToApproveView({ mobile }: { mobile: boolean }) {
  const today = todayInMalaysia();
  const q = useWaitingRequests();
  const slow = useDelayedFlag(q.isPending);
  const [params, setParams] = useSearchParams();
  const picked = params.get('r');
  const [highlight, setHighlight] = useState<string | null>(null);
  const [goneLine, setGoneLine] = useState(false);
  const [open, setOpen] = useState<WaitingPointsRequest | null>(null);
  const focusAfter = useRef<string | null>(null);

  const rows = q.data ?? [];
  const mine = rows.filter(r => r.canDecide);
  const others = rows.filter(r => !r.canDecide);

  // The bell's link: its row tinted and its Review focused; the pop-up doesn't open by itself. Not listed → one line (the
  // page can't tell decided, withdrawn, closed or not theirs apart). Decided on a list fetched since the page opened.
  const settled = (q.isFetchedAfterMount || !q.isStale) && !q.isFetching;
  useEffect(() => {
    if (!picked || !q.data || !settled) return;
    setParams(p => { const next = new URLSearchParams(p); next.delete('r'); return next; }, { replace: true });
    if (q.data.some(r => r.id === picked)) { setHighlight(picked); setGoneLine(false); focusAfter.current = picked; }
    else setGoneLine(true);
  }, [picked, q.data, settled, setParams]);

  // Focus after the list changes: the next row's Review, or the "To approve" segment when none is left.
  useEffect(() => {
    const target = focusAfter.current;
    if (!target || q.isFetching) return;
    focusAfter.current = null;
    const button = document.querySelector<HTMLElement>(`[data-review="${target}"]`);
    if (button) {
      button.focus();
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      button.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    } else {
      document.querySelector<HTMLElement>(`[aria-label="${VIEWS_LABEL}"] [aria-selected="true"]`)?.focus();
    }
  });

  const done = (r: WaitingPointsRequest) => {
    const list = r.canDecide ? mine : others;
    const at = list.findIndex(x => x.id === r.id);
    const next = list[at + 1] ?? list[at - 1];
    focusAfter.current = next ? next.id : 'segment';
    setOpen(null);
  };

  // The row as the list holds it now (a reload shows a rule switched off meanwhile), else as it was opened.
  const current = open ? rows.find(r => r.id === open.id) ?? open : null;

  if (q.isPending) return <div style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{slow && <LoadingSpinner inline />}</div>;
  if (q.isError && !q.data) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: HR.text }}>Couldn’t load the nominations.</p>
        <button type="button" onClick={() => void q.refetch()} style={{
          marginTop: 8, minHeight: mobile ? 44 : 32, padding: '0 8px', border: 'none', background: 'none', color: HR.accent,
          fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>Retry</button>
      </div>
    );
  }

  const button = (r: WaitingPointsRequest) => (
    <button type="button" data-review={r.id} onClick={() => setOpen(r)} style={{
      minHeight: mobile ? 44 : 28, width: mobile ? '100%' : 88, padding: '0 12px', borderRadius: 8, border: `1px solid ${HR.border}`,
      background: '#fff', color: HR.accentText, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
    }}>{r.canDecide ? 'Review' : 'View'}</button>
  );
  const lit = (r: WaitingPointsRequest): React.CSSProperties =>
    highlight === r.id ? { background: HR.soft, boxShadow: `inset 3px 0 0 ${HR.accent}` } : {};
  const ruleLines = (r: WaitingPointsRequest) => (
    <>
      <span style={{ display: 'block', fontSize: 13, color: HR.strong, overflowWrap: 'anywhere' }}>{r.ruleLabel}</span>
      {ruleOffShort(r.rule) && <span style={{ display: 'block', fontSize: 12, color: HR.muted }}>{ruleOffShort(r.rule)}</span>}
      <span style={{
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginTop: 2,
        fontSize: 12, color: HR.muted, overflowWrap: 'anywhere',
      } as React.CSSProperties}>{r.note}</span>
      {/* The files themselves only in Review; here how many are still there (gone ones aren't counted). */}
      {filesSummary(r.files ?? []) && (
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4, fontSize: 12, color: HR.muted }}>
          <FontAwesomeIcon icon={faPaperclip} aria-hidden style={{ fontSize: 11 }} />{filesSummary(r.files ?? [])}
        </span>
      )}
    </>
  );
  const points = (r: WaitingPointsRequest) => (r.rule ? r.rule.amount.toLocaleString('en-MY') : '—');
  const band = others.length > 0 && (
    <div style={{ height: 36, display: 'flex', alignItems: 'center', padding: '0 16px', background: HR.band, borderTop: `1px solid ${HR.border}`, fontSize: 12, fontWeight: 700, color: '#475569' }}>
      Others decide · {others.length}
    </div>
  );
  const empty = mine.length === 0 && (
    <p style={{ margin: 0, padding: 24, textAlign: 'center', fontSize: 13, fontWeight: 600, color: HR.text }}>Nothing to approve.</p>
  );

  const phoneCard = (r: WaitingPointsRequest, i: number) => (
    <div key={r.id} style={{ padding: '12px 16px', borderTop: i ? `1px solid ${HR.border}` : 'none', ...lit(r) }}>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: HR.strong, overflowWrap: 'anywhere' }}>
          {r.colleague.name}{r.colleague.position && <span style={{ fontSize: 13, fontWeight: 400, color: HR.muted }}> · {r.colleague.position}</span>}
        </span>
        <span style={{ fontSize: 15, fontWeight: 700, color: HR.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{points(r)} pts</span>
      </span>
      <span style={{ display: 'block', marginTop: 2 }}>{ruleLines(r)}</span>
      <span style={{ display: 'block', marginTop: 4, fontSize: 13, color: HR.muted }}>
        {r.self ? 'Self-nominated' : `Nominated by ${firstNameOf(r.requesterName)}`} · {shortDay(requestDay(r.createdAt), today)} · {daysAgoText(requestDay(r.createdAt), today)}
      </span>
      <div style={{ marginTop: 8 }}>{button(r)}</div>
    </div>
  );

  const cell: React.CSSProperties = { padding: '12px 16px', verticalAlign: 'top' };
  const tableRow = (r: WaitingPointsRequest) => (
    <tr key={r.id} style={{ borderTop: `1px solid ${HR.border}`, ...lit(r) }}>
      <td style={{ ...cell, width: 112, fontSize: 13, color: HR.text, whiteSpace: 'nowrap' }}>
        {shortDay(requestDay(r.createdAt), today)}
        <span style={{ display: 'block', fontSize: 12, color: HR.muted }}>{daysAgoText(requestDay(r.createdAt), today)}</span>
      </td>
      <td style={{ ...cell, width: 200, fontSize: 13, fontWeight: 600, color: HR.strong, overflowWrap: 'anywhere' }}>
        {r.colleague.name}
        {r.colleague.position && <span style={{ display: 'block', fontSize: 12, fontWeight: 400, color: HR.muted }}>{r.colleague.position}</span>}
      </td>
      <td style={cell}>{ruleLines(r)}</td>
      <td style={{ ...cell, width: 80, textAlign: 'right', fontSize: 13, fontWeight: 600, color: HR.strong, fontVariantNumeric: 'tabular-nums' }}>{points(r)}</td>
      <td style={{ ...cell, width: 160, fontSize: 13, color: r.self ? '#475569' : HR.text, overflowWrap: 'anywhere' }}>{r.self ? 'Self-nominated' : r.requesterName}</td>
      <td style={{ ...cell, width: 88, padding: '10px 16px 10px 0' }}>{button(r)}</td>
    </tr>
  );
  const heads = ['Sent', 'Staff', 'For', 'Points', 'Nominated by', ''];

  return (
    <>
      {goneLine && (
        <p style={{ margin: 0, padding: '12px 16px', display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 13, color: '#475569', borderBottom: `1px solid ${HR.border}` }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12 }} />That nomination is no longer waiting.
        </p>
      )}
      {mobile ? (
        <>
          {empty}
          {mine.map(phoneCard)}
          {band}
          {others.map((r, i) => phoneCard(r, i))}
        </>
      ) : (
        <>
          {empty}
          {rows.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ height: 36 }}>
                    {heads.map((h, i) => (
                      <th key={i} style={{ padding: '0 16px', textAlign: h === 'Points' ? 'right' : 'left', fontSize: 12, fontWeight: 600, color: HR.muted, borderBottom: `1px solid ${HR.border}` }}>
                        {h || <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Actions</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mine.map(tableRow)}
                  {others.length > 0 && (
                    <tr><td colSpan={6} style={{ padding: 0 }}>{band}</td></tr>
                  )}
                  {others.map(tableRow)}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {current && <ReviewRequestModal request={current} onClose={() => setOpen(null)} onDone={() => done(current)} />}
    </>
  );
}
