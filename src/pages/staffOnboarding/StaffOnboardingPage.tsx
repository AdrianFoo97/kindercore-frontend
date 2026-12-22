import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faCircleExclamation, faGear, faListCheck, faUser } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import {
  completeStaffOnboarding, fetchStaffOnboardingRows, staffOnboardingKeys, type StaffOnboardingRow,
} from '../../api/staffOnboarding.js';
import { ApiError } from '../../api/client.js';
import { CALM } from '../../api/refresh.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import RowMenu, { type RowMenuEntry } from '../../components/common/RowMenu.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { FilterPillStyles, PillSelect } from '../../components/common/FilterPill.js';
import { useToast } from '../../components/common/Toast.js';
import { getAvatarColor, getInitials } from '../../components/onboarding/avatar.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { whatsappSendUrl } from '../../utils/whatsapp.js';
import { firstNameOf } from '../hr/points/pointsHrUi.js';
import { currentPeriodLabel, leftToComplete, overdueLine, readyToComplete, shortDay } from './periods.js';

// HR → Staff onboarding (FB-109; ADR 0043; UI-CONVENTIONS §5 "Staff onboarding, HR's list"): everyone still onboarding,
// one row each — the period they're in, the next due date and what's overdue. The row opens their page, where the
// tasks are ticked. Overdue people first, then those ready to complete, then by next due date (BR-ONB-36 to 38).

const C = { strong: '#0f172a', text: '#334155', muted: '#64748b', border: '#e2e8f0', bg: '#f8fafc', accent: '#4f5bd5', soft: '#eef2ff', red: '#b91c1c' };

type Filter = 'all' | 'overdue' | 'notStarted' | 'inProgress' | 'ready';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'overdue', label: 'Overdue' }, { key: 'notStarted', label: 'Not started' },
  { key: 'inProgress', label: 'In progress' }, { key: 'ready', label: 'Ready to complete' },
];

const overdueCount = (r: StaffOnboardingRow) => r.summary.overdue.hr + r.summary.overdue.own;
const doneCount = (r: StaffOnboardingRow) => r.summary.done.hr + r.summary.done.own;
const leftCount = (r: StaffOnboardingRow) => r.summary.total.hr + r.summary.total.own - doneCount(r);

/** Overdue cuts across the other three, so the counts don't add up to All. */
function inFilter(r: StaffOnboardingRow, f: Filter): boolean {
  if (f === 'all') return true;
  if (f === 'overdue') return overdueCount(r) > 0;
  const ready = readyToComplete(r.summary);
  if (f === 'ready') return ready;
  if (f === 'notStarted') return !ready && doneCount(r) === 0;
  return !ready && doneCount(r) > 0;
}

/** Overdue first, then ready to complete, then by next due date (none last); the server's order breaks ties. */
function sortRows(rows: StaffOnboardingRow[]): StaffOnboardingRow[] {
  const rank = (r: StaffOnboardingRow) => (overdueCount(r) > 0 ? 0 : readyToComplete(r.summary) ? 1 : 2);
  return rows.map((r, i) => ({ r, i })).sort((a, b) => rank(a.r) - rank(b.r)
    || (a.r.summary.nextDue ?? '9999').localeCompare(b.r.summary.nextDue ?? '9999')
    || a.i - b.i).map(x => x.r);
}

export default function StaffOnboardingPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const today = todayInMalaysia();
  const q = useQuery({ queryKey: staffOnboardingKeys.list, queryFn: fetchStaffOnboardingRows, ...CALM });
  const slow = useDelayedFlag(q.isPending);
  const [filter, setFilter] = useState<Filter>('all');
  const [completeAllFor, setCompleteAllFor] = useState<StaffOnboardingRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const rows = q.data ?? [];
  const countOf = (f: Filter) => rows.filter(r => inFilter(r, f)).length;
  const shown = sortRows(rows.filter(r => inFilter(r, filter)));

  const finish = async (r: StaffOnboardingRow, force: boolean) => {
    setBusy(r.id);
    try {
      await completeStaffOnboarding(r.id, force);
      showToast('Onboarding complete');
      setCompleteAllFor(null);
      void qc.invalidateQueries({ queryKey: staffOnboardingKeys.list });
      void qc.invalidateQueries({ queryKey: staffOnboardingKeys.person(r.id) });
      void qc.invalidateQueries({ queryKey: staffOnboardingKeys.mine(r.id) });
      void qc.invalidateQueries({ queryKey: ['planner-teachers'] });
    } catch (e) {
      showToast(e instanceof ApiError ? e.message : 'Couldn’t complete onboarding. Try again.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const menuFor = (r: StaffOnboardingRow): RowMenuEntry[] => {
    const who = firstNameOf(r.name);
    const notReady = leftToComplete(r.summary);
    return [
      { icon: faUser, label: 'Open staff record', onClick: () => navigate(`/teachers/${r.id}`) },
      {
        icon: faWhatsapp, label: `WhatsApp ${who}`, disabledReason: r.phone ? null : 'No phone number on their record.',
        onClick: () => { if (r.phone) window.open(whatsappSendUrl(r.phone), '_blank', 'noopener'); },
      },
      'separator',
      { icon: faCheck, label: 'Complete onboarding', disabledReason: notReady, onClick: () => void finish(r, false) },
      {
        icon: faListCheck, label: 'Complete all tasks…', disabledReason: notReady ? null : 'All tasks are ticked.',
        onClick: () => setCompleteAllFor(r),
      },
    ];
  };

  const body = () => {
    if (q.isPending) return <div style={{ minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{slow && <LoadingSpinner inline />}</div>;
    if (q.isError) return <Message title="Couldn’t load new staff." action={{ label: 'Retry', onClick: () => void q.refetch() }} mobile={isMobile} />;
    if (!rows.length) return <Message title="No one is onboarding." mobile={isMobile} />;
    if (!shown.length) {
      return <Message title={filter === 'overdue' ? 'No one is overdue.' : 'No one in this group.'} action={{ label: 'Show all', onClick: () => setFilter('all') }} mobile={isMobile} />;
    }
    return (
      <>
        {!isMobile && (
          <div role="row" style={{ ...gridRow, minHeight: 36, fontSize: 12, fontWeight: 600, color: C.muted, borderBottom: `1px solid ${C.border}` }}>
            <span>Name</span><span>Period</span><span>Next due</span><span>Overdue</span><span />
          </div>
        )}
        {shown.map((r, i) => (
          <PersonRow key={r.id} r={r} first={i === 0} today={today} isMobile={isMobile} busy={busy === r.id}
            menu={menuFor(r)} onOpen={() => navigate(`/hr/onboarding/${r.id}`)} onComplete={() => void finish(r, false)} />
        ))}
      </>
    );
  };

  const leftForConfirm = completeAllFor ? leftCount(completeAllFor) : 0;
  const whoConfirm = completeAllFor ? firstNameOf(completeAllFor.name) : '';

  return (
    <div style={{ padding: isMobile ? '16px 16px 40px' : '28px 32px 48px', background: C.bg, minHeight: '100vh' }}>
      <FilterPillStyles />
      {/* Rows tint on hover where there is a pointer — never a lift. */}
      <style>{'@media (hover: hover) { .onboarding-row:hover { background: #f8fafc; } }'}</style>
      <div style={{ maxWidth: 860, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 800, color: C.strong }}>Staff onboarding</h1>
          {!q.isPending && !q.isError && rows.length > 0 && (
            <span style={{ fontSize: 13, color: C.muted }}>{rows.length} {rows.length === 1 ? 'new joiner' : 'new joiners'}</span>
          )}
          <div style={{ flex: 1 }} />
          <Link to="/settings/staff-onboarding" style={{
            minHeight: isMobile ? 44 : 32, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 13, fontWeight: 600,
            color: C.text, background: '#fff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6,
          }}>
            <FontAwesomeIcon icon={faGear} style={{ fontSize: 11 }} /> Edit checklists
          </Link>
        </div>

        {!q.isPending && !q.isError && rows.length > 0 && (
          isMobile ? (
            <div style={{ display: 'flex', marginBottom: 16 }}>
              <PillSelect label="Show" value={filter} onChange={v => setFilter(v as Filter)} height={44} grow
                options={FILTERS.map(f => ({ value: f.key, label: `${f.label} (${countOf(f.key)})` }))} />
            </div>
          ) : (
            <div role="group" aria-label="Show" style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
              {FILTERS.map(f => {
                const n = countOf(f.key);
                const active = filter === f.key;
                const off = !active && n === 0;
                return (
                  <button key={f.key} type="button" aria-pressed={active} aria-disabled={off ? true : undefined}
                    title={off ? 'No one in this group.' : undefined}
                    onClick={() => { if (!off) setFilter(f.key); }}
                    style={{
                      minHeight: 32, padding: '0 12px', borderRadius: 8, fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                      border: `1px solid ${active ? C.accent : C.border}`, background: active ? C.soft : '#fff',
                      color: off ? '#94a3b8' : active ? '#4338ca' : C.text, cursor: off ? 'default' : 'pointer',
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                    }}>
                    {active && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 10 }} />}
                    {f.label}<span style={{ fontVariantNumeric: 'tabular-nums', color: off ? '#94a3b8' : C.muted }}>{n}</span>
                  </button>
                );
              })}
            </div>
          )
        )}

        <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden' }}>{body()}</div>
      </div>

      {completeAllFor && (
        <ConfirmDialog
          title={`Complete all of ${whoConfirm}’s tasks?`}
          message={completeAllFor.summary.total.hr === 0
            ? `Their HR tasks aren’t set up yet. This adds them from Settings, ticks every task on both lists, and completes ${whoConfirm}’s onboarding.`
            : `${leftForConfirm} ${leftForConfirm === 1 ? 'task isn’t' : 'tasks aren’t'} ticked yet. This ticks them all, on both lists, and completes ${whoConfirm}’s onboarding.`}
          confirmLabel="Complete all" loading={busy === completeAllFor.id} loadingLabel="Completing…"
          onConfirm={() => void finish(completeAllFor, true)}
          onCancel={() => setCompleteAllFor(null)}
        />
      )}
    </div>
  );
}

const gridRow: React.CSSProperties = {
  display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 130px 90px minmax(0, 200px) 44px', alignItems: 'center', gap: 12, padding: '0 16px',
};

function PersonRow({ r, first, today, isMobile, busy, menu, onOpen, onComplete }: {
  r: StaffOnboardingRow; first: boolean; today: string; isMobile: boolean; busy: boolean; menu: RowMenuEntry[];
  onOpen: () => void; onComplete: () => void;
}) {
  const s = r.summary;
  const overdue = overdueLine(s);
  const ready = readyToComplete(s);
  const avatar = getAvatarColor(r.name);
  const nextDue = s.nextDue ? shortDay(s.nextDue, today) : null;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  const person = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
      <span aria-hidden style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: avatar.bg, color: avatar.color, fontSize: 13, fontWeight: 700,
      }}>{getInitials(r.name)}</span>
      <span style={{ minWidth: 0 }}>
        <Link to={`/hr/onboarding/${r.id}`} onClick={stop} style={{
          display: 'block', fontSize: 14, fontWeight: 600, color: C.strong, textDecoration: 'none',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>{r.name}</Link>
        <span style={{ display: 'block', fontSize: 12, color: C.muted }}>{r.positionName ?? 'No position'}</span>
      </span>
    </div>
  );
  const status = overdue ? (
    <span style={{ fontSize: 13, fontWeight: 600, color: C.red, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <FontAwesomeIcon icon={faCircleExclamation} />{overdue}
    </span>
  ) : ready ? (
    <button type="button" onClick={e => { stop(e); if (!busy) onComplete(); }} aria-disabled={busy ? true : undefined} style={{
      width: isMobile ? '100%' : undefined, minHeight: isMobile ? 44 : 32, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.accent}`,
      background: '#fff', color: C.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: busy ? 'default' : 'pointer', whiteSpace: 'nowrap',
    }}>{busy ? 'Completing…' : 'Complete onboarding'}</button>
  ) : (
    <span style={{ fontSize: 13, color: C.muted }}>On track</span>
  );
  const menuCell = <div onClick={stop} style={{ display: 'flex', justifyContent: 'flex-end' }}><RowMenu label={`Actions for ${r.name}`} items={menu} title={r.name} /></div>;
  const rowStyle: React.CSSProperties = { borderTop: first ? 'none' : `1px solid ${C.border}`, cursor: 'pointer' };

  if (isMobile) {
    return (
      <div onClick={onOpen} style={{ ...rowStyle, padding: '12px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{person}{menuCell}</div>
        <p style={{ margin: '8px 0 0', fontSize: 13, color: C.text }}>
          {currentPeriodLabel(s.period)}{nextDue ? ` · Next due ${nextDue}` : ''}
        </p>
        <div style={{ marginTop: 4 }}>{status}</div>
      </div>
    );
  }
  return (
    <div onClick={onOpen} className="onboarding-row" style={{ ...gridRow, ...rowStyle, minHeight: 60, paddingTop: 8, paddingBottom: 8 }}>
      {person}
      <span style={{ fontSize: 13, color: C.text }}>{currentPeriodLabel(s.period)}</span>
      <span style={{ fontSize: 13, color: C.text, fontVariantNumeric: 'tabular-nums' }}>{nextDue ?? '—'}</span>
      <span>{status}</span>
      {menuCell}
    </div>
  );
}

function Message({ title, action, mobile }: { title: string; action?: { label: string; onClick: () => void }; mobile: boolean }) {
  return (
    <div style={{ padding: 24, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: C.text }}>{title}</p>
      {action && (
        <button type="button" onClick={action.onClick} style={{
          marginTop: 8, minHeight: mobile ? 44 : 32, padding: '0 8px', border: 'none', background: 'none', color: C.accent,
          fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>{action.label}</button>
      )}
    </div>
  );
}
