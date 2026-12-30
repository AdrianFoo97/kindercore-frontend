import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowDown, faArrowUp, faCheck, faChevronRight, faCircleInfo, faDoorOpen, faMinus, faPlus,
} from '@fortawesome/free-solid-svg-icons';
import { SearchBar } from '../../../components/common/SearchBar.js';
import SegmentedControl from '../../../components/common/SegmentedControl.js';
import { FilterPillStyles, PillSelect } from '../../../components/common/FilterPill.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import RowMenu from '../../../components/common/RowMenu.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { fetchStaffPoints, staffPointsKey, type StaffPointsRow, type StaffPointsViewer } from '../../../api/points.js';
import { todayInMalaysia } from '../../../utils/malaysiaDate.js';
import { shortDay } from '../../../utils/lastDay.js';
import GrantPointsModal from './GrantPointsModal.js';
import DeductPointsModal from './DeductPointsModal.js';
import { HR, LastDayPill, NO_GRANT_ACCESS, NO_ONE_IN_LINE, firstNameOf, refusalText } from './pointsHrUi.js';
import ToApproveView, { VIEWS_LABEL, decidableCount, useWaitingRequests } from './ToApproveView.js';
import { isDescending, matchesStaff, nextSort, parseSort, sortParam, sortStaff, type Sort, type SortKey } from './staffPointsList.js';

// HRMS → Compensation & Benefits → Staff points (FB-102 F1 §3): the staff the reader may see, never themselves, with
// their balance, this month's points and their last grant. Grant from the header or a row's ⋯; deduct from the ⋯.
// Staff who have left join the table under a "Left" band with the toggle. Search, sort and the toggle live in the address.
// Two views (ADR 0045 piece 6): Staff, and To approve (`/hr/points/requests`) — colleagues' points requests to decide.

const COLUMNS: { key: SortKey; label: string; width?: number; numeric?: boolean }[] = [
  { key: 'name', label: 'Staff' },
  { key: 'balance', label: 'Balance', width: 96, numeric: true },
  { key: 'month', label: 'This month', width: 112, numeric: true },
  { key: 'last', label: 'Last granted', width: 240 },
];
const SORT_OPTIONS = [
  { value: 'name', label: 'Name' }, { value: 'balance', label: 'Balance' }, { value: 'month', label: 'This month' }, { value: 'last', label: 'Last granted' },
];

type Dialog = { kind: 'grant'; ids: string[] } | { kind: 'deduct'; teacherId: string } | null;

export default function StaffPointsListPage() {
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const today = todayInMalaysia();
  const [params, setParams] = useSearchParams();
  const view: 'staff' | 'requests' = useLocation().pathname.replace(/\/$/, '').endsWith('/requests') ? 'requests' : 'staff';
  const waiting = useWaitingRequests();
  const toApprove = decidableCount(waiting.data);
  const query = params.get('q') ?? '';
  const showLeft = params.get('left') === '1';
  const sort = parseSort(params.get('sort'));
  const setParam = (key: string, value: string | null) => setParams(p => {
    const next = new URLSearchParams(p);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });

  const current = useQuery({ queryKey: staffPointsKey(false), queryFn: () => fetchStaffPoints(false) });
  const leavers = useQuery({ queryKey: staffPointsKey(true), queryFn: () => fetchStaffPoints(true), enabled: showLeft });
  const slow = useDelayedFlag(current.isPending);
  const [dialog, setDialog] = useState<Dialog>(null);

  const viewer = current.data?.viewer;
  const leftCount = current.data?.leftCount;
  // View only: no "Grant points" — or holding it with nobody on the list below them in the line (BR-PTS-121).
  const noneInLine = current.isSuccess && current.data.staff.length > 0 && current.data.staff.every(r => r.changeRefusal);
  const readOnlyText = !viewer ? null : !viewer.canGrant ? `View only. ${NO_GRANT_ACCESS}` : noneInLine ? `View only. ${NO_ONE_IN_LINE}` : null;
  const readOnly = !!readOnlyText;
  const rows = sortStaff((current.data?.staff ?? []).filter(r => matchesStaff(r, query)), sort);
  const leftRows = showLeft ? sortStaff((leavers.data?.staff ?? []).filter(r => matchesStaff(r, query)), sort) : [];
  const nobody = current.isSuccess && current.data.staff.length === 0;
  const grantOff = !current.isSuccess ? (current.isError ? 'Couldn’t load staff.' : 'Loading staff…')
    : !viewer?.canGrant ? NO_GRANT_ACCESS : readOnlyText ?? (nobody ? 'No one to grant happiness points to yet.' : null);
  // Deduct works from the live row, so a refetch after a refusal shows the new balance.
  const deductRow = dialog?.kind === 'deduct' ? [...(current.data?.staff ?? []), ...(leavers.data?.staff ?? [])].find(r => r.teacherId === dialog.teacherId) : undefined;

  const openGrant = (ids: string[] = []) => setDialog({ kind: 'grant', ids });
  const menuFor = (r: StaffPointsRow) => {
    const blocker = refusalText(r.changeRefusal, r, today);
    const deductBlocker = blocker ?? (r.balance <= 0 ? `${firstNameOf(r.name)} has no happiness points to deduct.` : null);
    return (
      <RowMenu label={`Actions for ${r.name}`} title={r.name} items={[
        { icon: faPlus, label: 'Grant happiness points…', disabledReason: blocker, onClick: () => openGrant([r.teacherId]) },
        { icon: faMinus, label: 'Deduct happiness points…', disabledReason: deductBlocker, onClick: () => setDialog({ kind: 'deduct', teacherId: r.teacherId }) },
      ]} />
    );
  };

  const body = () => {
    if (current.isPending) return <div style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{slow && <LoadingSpinner inline />}</div>;
    if (current.isError && !current.data) return <EmptyBody title="Couldn’t load staff happiness points." action={{ label: 'Retry', onClick: () => void current.refetch() }} mobile={isMobile} />;
    if (nobody && !leftRows.length) {
      return viewer?.scope === 'team'
        ? <EmptyBody title="No one reports to you yet." line="Staff you manage show here once their records name you as their manager." mobile={isMobile} />
        : <EmptyBody title="No other staff yet." mobile={isMobile} />;
    }
    if (query && !rows.length && !leftRows.length) {
      return (
        <EmptyBody title={`No staff match “${query}”.`} mobile={isMobile} action={{ label: 'Clear search', onClick: () => setParam('q', null) }}
          second={!showLeft && (leftCount ?? 0) > 0 ? { label: 'Include staff who have left', onClick: () => setParam('left', '1') } : undefined} />
      );
    }
    return isMobile
      ? <PhoneList rows={rows} leftRows={leftRows} today={today} showLeft={showLeft} leftLoading={showLeft && leavers.isPending} />
      : <Table rows={rows} leftRows={leftRows} today={today} sort={sort} showLeft={showLeft} leftLoading={showLeft && leavers.isPending}
          onSort={k => setParam('sort', sortParam(nextSort(sort, k)))} onOpen={id => navigate(`/hr/points/${id}`)} menuFor={menuFor} />;
  };

  return (
    <div style={{ padding: isMobile ? '20px 16px 40px' : '24px 32px 48px', minHeight: '100vh', background: HR.bg }}>
      <FilterPillStyles />
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1 style={{ flex: 1, margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 800, color: HR.strong }}>Staff happiness points</h1>
          <button type="button" aria-disabled={grantOff ? true : undefined} aria-describedby={readOnly ? 'points-readonly' : undefined}
            title={grantOff ?? undefined} onClick={() => { if (!grantOff) openGrant(); }}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 8,
              background: grantOff ? '#f1f5f9' : HR.accent, color: grantOff ? HR.muted : '#fff', fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
              cursor: grantOff ? 'default' : 'pointer',
            }}>
            <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} />{isMobile ? 'Grant' : 'Grant happiness points'}
          </button>
        </div>
        <div style={{ maxWidth: isMobile ? undefined : 280, marginTop: 16 }}>
          <SegmentedControl ariaLabel={VIEWS_LABEL} accent={HR.accentText} value={view}
            onChange={v => navigate(v === 'requests' ? '/hr/points/requests' : '/hr/points', { replace: true })}
            segments={[{ key: 'staff', label: 'Staff' }, { key: 'requests', label: 'To approve', ...(toApprove ? { count: toApprove } : {}) }]} />
        </div>
        {view === 'requests' ? (
          <div style={{ marginTop: 16, background: '#fff', border: `1px solid ${HR.border}`, borderRadius: HR.radius, overflow: 'hidden' }}>
            <ToApproveView mobile={isMobile} />
          </div>
        ) : <>
        {readOnly && (
          <p id="points-readonly" style={{ margin: '6px 0 0', fontSize: 12, color: HR.muted }}>
            <FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />{readOnlyText}
          </p>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: isMobile ? 8 : 12, margin: '16px 0' }}>
          <SearchBar value={query} onChange={v => setParam('q', v || null)} placeholder="Search staff" width={isMobile ? '100%' : 320} size={isMobile ? 'phone' : 'default'} />
          <LeaverToggle on={showLeft} count={leftCount} mobile={isMobile} onChange={on => setParam('left', on ? '1' : null)} />
          {isMobile && (
            <PillSelect prefix="Sort" value={sort.key} options={SORT_OPTIONS} height={44}
              onChange={v => setParam('sort', sortParam({ key: v as SortKey, reversed: false }))} />
          )}
        </div>
        <div style={{ background: '#fff', border: `1px solid ${HR.border}`, borderRadius: HR.radius, overflow: 'hidden' }}>
          {body()}
        </div>
        {viewer && <ScopeLine viewer={viewer} rows={current.data?.staff ?? []} />}
        </>}
      </div>
      {dialog?.kind === 'grant' && viewer && (
        <GrantPointsModal staff={current.data?.staff ?? []} viewer={viewer} initial={dialog.ids} onClose={() => setDialog(null)} />
      )}
      {deductRow && (
        <DeductPointsModal teacherId={deductRow.teacherId} name={deductRow.name} balance={deductRow.balance} onClose={() => setDialog(null)} />
      )}
      <style>{'@media (hover: hover) { .sp-row:hover { background: #f8fafc; } .sp-name:hover { text-decoration: underline; } }'}</style>
    </div>
  );
}

/** "Show staff who have left · 4" — a toggle; off with nobody left; no count until it's in. */
function LeaverToggle({ on, count, mobile, onChange }: { on: boolean; count: number | undefined; mobile: boolean; onChange: (on: boolean) => void }) {
  const off = count === undefined || count === 0;
  return (
    <button type="button" aria-pressed={on} aria-disabled={off && !on ? true : undefined} title={count === 0 ? 'Nobody has left yet.' : undefined}
      onClick={() => { if (!off || on) onChange(!on); }}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, height: mobile ? 44 : 36, padding: '0 12px', boxSizing: 'border-box', borderRadius: 9,
        border: `1px solid ${on ? HR.accent : HR.border}`, background: on ? HR.soft : off ? HR.bg : '#fff', fontFamily: 'inherit',
        color: on ? HR.accentText : off ? HR.muted : '#475569', fontSize: 13, fontWeight: 600, cursor: off && !on ? 'default' : 'pointer',
      }}>
      <FontAwesomeIcon icon={on ? faCheck : faDoorOpen} style={{ fontSize: 11, color: on ? HR.accentText : HR.muted }} />
      Show staff who have left
      {count !== undefined && <span style={{ color: on ? HR.accentText : HR.muted, fontVariantNumeric: 'tabular-nums' }}>· {count}</span>}
    </button>
  );
}

function ScopeLine({ viewer, rows }: { viewer: StaffPointsViewer; rows: StaffPointsRow[] }) {
  // Whole-school HR sees everyone but changes points only below them (ADR 0042): say how many, when it's some but not all.
  const inLine = rows.filter(r => !r.changeRefusal);
  const someInLine = viewer.scope === 'all' && viewer.canGrant && inLine.length > 0 && inLine.length < rows.length;
  const parts = [
    ...(viewer.scope === 'team' ? ['Staff who report to you.'] : []),
    ...(someInLine ? [inLine.length === 1
      ? `You can grant happiness points only to ${firstNameOf(inLine[0].name)}, the one person in your team.`
      : `You can grant happiness points only to the ${inLine.length} staff in your team.`] : []),
    ...(viewer.onStaff ? ['You aren’t listed: nobody grants happiness points to themselves.'] : []),
  ];
  if (!parts.length) return null;
  return (
    <p style={{ margin: '8px 0 0', fontSize: 12, color: HR.muted }}>
      <FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />{parts.join(' ')}
    </p>
  );
}

function EmptyBody({ title, line, action, second, mobile }: {
  title: string; line?: string; mobile: boolean;
  action?: { label: string; onClick: () => void }; second?: { label: string; onClick: () => void };
}) {
  const link = (a: { label: string; onClick: () => void }) => (
    <button type="button" onClick={a.onClick} style={{
      minHeight: mobile ? 44 : 32, padding: '0 8px', border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
    }}>{a.label}</button>
  );
  return (
    <div style={{ padding: 24, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: HR.text }}>{title}</p>
      {line && <p style={{ margin: '4px 0 0', fontSize: 12, color: HR.muted }}>{line}</p>}
      {(action || second) && <div style={{ marginTop: 8, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 4 }}>{action && link(action)}{second && link(second)}</div>}
    </div>
  );
}

const num: React.CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontSize: 13, fontWeight: 600 };
const zeroOr = (n: number): React.CSSProperties => ({ ...num, color: n === 0 ? HR.muted : HR.strong });

function Table({ rows, leftRows, today, sort, showLeft, leftLoading, onSort, onOpen, menuFor }: {
  rows: StaffPointsRow[]; leftRows: StaffPointsRow[]; today: string; sort: Sort; showLeft: boolean; leftLoading: boolean;
  onSort: (k: SortKey) => void; onOpen: (id: string) => void; menuFor: (r: StaffPointsRow) => React.ReactNode;
}) {
  const row = (r: StaffPointsRow) => (
    <tr key={r.teacherId} className="sp-row" onClick={() => onOpen(r.teacherId)} style={{ cursor: 'pointer', borderTop: `1px solid ${HR.border}` }}>
      <td style={{ padding: '12px 16px', minHeight: 56 }}>
        <Link className="sp-name" to={`/hr/points/${r.teacherId}`} onClick={e => e.stopPropagation()} style={{ fontSize: 13, fontWeight: 600, color: HR.strong, textDecoration: 'none' }}>{r.name}</Link>
        <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 2, fontSize: 12, color: HR.muted }}>
          {r.positionName && <span>{r.positionName}</span>}
          <LastDayPill lastWorkingDay={r.lastWorkingDay} hasLeft={r.hasLeft} today={today} />
        </span>
      </td>
      <td style={{ padding: '12px 16px', ...zeroOr(r.balance) }}>{r.balance.toLocaleString('en-MY')}</td>
      <td style={{ padding: '12px 16px', ...zeroOr(r.earnedThisMonth) }}>{r.earnedThisMonth.toLocaleString('en-MY')}</td>
      <td style={{ padding: '12px 16px', fontSize: 12, color: HR.muted, maxWidth: 240 }}>
        {r.lastGrant
          ? <span title={`${shortDay(r.lastGrant.date, today)} · ${r.lastGrant.label}`} style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {shortDay(r.lastGrant.date, today)} · {r.lastGrant.label}
            </span>
          : <span aria-label="Never">—</span>}
      </td>
      <td style={{ padding: '6px 8px', width: 44, textAlign: 'right' }} onClick={e => e.stopPropagation()}>{menuFor(r)}</td>
    </tr>
  );
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ height: 36 }}>
            {COLUMNS.map(c => {
              const active = sort.key === c.key;
              const desc = isDescending(sort);
              return (
                <th key={c.key} aria-sort={active ? (desc ? 'descending' : 'ascending') : undefined}
                  style={{ width: c.width, padding: '0 16px', textAlign: c.numeric ? 'right' : 'left', borderBottom: `1px solid ${HR.border}` }}>
                  <button type="button" onClick={() => onSort(c.key)} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: 0, border: 'none', background: 'none',
                    fontSize: 12, fontWeight: 600, color: HR.muted, fontFamily: 'inherit', cursor: 'pointer',
                  }}>
                    {c.label}
                    {active && <FontAwesomeIcon icon={desc ? faArrowDown : faArrowUp} style={{ fontSize: 10 }} />}
                  </button>
                </th>
              );
            })}
            <th style={{ width: 44, borderBottom: `1px solid ${HR.border}` }}><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row)}
          {showLeft && (leftLoading || leftRows.length > 0) && (
            <tr style={{ borderTop: `1px solid ${HR.border}` }}>
              <td colSpan={5} style={{ height: 36, padding: '0 16px', background: HR.band, fontSize: 12, fontWeight: 700, color: '#475569' }}>
                {leftLoading ? <LoadingSpinner inline /> : `Left · ${leftRows.length}`}
              </td>
            </tr>
          )}
          {leftRows.map(row)}
        </tbody>
      </table>
    </div>
  );
}

function PhoneList({ rows, leftRows, today, showLeft, leftLoading }: {
  rows: StaffPointsRow[]; leftRows: StaffPointsRow[]; today: string; showLeft: boolean; leftLoading: boolean;
}) {
  const card = (r: StaffPointsRow, i: number) => (
    <Link key={r.teacherId} to={`/hr/points/${r.teacherId}`} style={{
      display: 'flex', alignItems: 'center', gap: 8, minHeight: 64, padding: '12px 16px', boxSizing: 'border-box', textDecoration: 'none', color: 'inherit',
      borderTop: i ? `1px solid ${HR.border}` : 'none',
    }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: HR.strong }}>{r.name}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: r.balance ? HR.strong : HR.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{r.balance.toLocaleString('en-MY')} pts</span>
        </span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: HR.muted }}>
          {[r.positionName, `${r.earnedThisMonth.toLocaleString('en-MY')} this month`].filter(Boolean).join(' · ')}
        </span>
        {(r.lastWorkingDay || r.hasLeft) && <span style={{ display: 'block', marginTop: 6 }}><LastDayPill lastWorkingDay={r.lastWorkingDay} hasLeft={r.hasLeft} today={today} /></span>}
      </span>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: HR.faint }} />
    </Link>
  );
  return (
    <>
      {rows.map(card)}
      {showLeft && (leftLoading || leftRows.length > 0) && (
        <div style={{ borderTop: rows.length ? `1px solid ${HR.border}` : 'none' }}>
          <p style={{ margin: 0, padding: '12px 16px 4px', fontSize: 11, fontWeight: 800, letterSpacing: 0.4, color: HR.muted, textTransform: 'uppercase' }}>
            {leftLoading ? <LoadingSpinner inline /> : `Left · ${leftRows.length}`}
          </p>
          {leftRows.map((r, i) => card(r, i))}
        </div>
      )}
    </>
  );
}
