import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faPlus } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { FilterPillStyles, PillSelect } from '../../components/common/FilterPill.js';
import FilterMultiPill from '../../components/common/FilterMultiPill.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { leftDayText } from '../../utils/lastDay.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { fetchSettings } from '../../api/settings.js';
import {
  fetchClaimStaffOptions, fetchMedicalClaims, medicalListKey, medicalStaffOptionsKey,
  type ClaimStaffOption, type HrClaim, type ListFilters, type ListStatus,
} from '../../api/medicalClaims.js';
import type { SearchOption } from '../../components/common/SearchSelect.js';
import { branchesFrom } from '../branches/useBranch.js';
import { senText } from './claimWords.js';
import { ClaimFormModal, type ClaimPerson } from './ClaimDialogs.js';
import { ClaimCards, ClaimsTable, useClaimActions } from './ClaimsList.js';
import { Empty, FilledButton, HR } from './claimUi.js';

// HRMS → Compensation & Benefits → Medical Claims (UC-MED-4, 6; BR-MED-24; UI-CONVENTIONS §5 "Medical claims"): every
// claim of the staff the holder can see, To pay first — where claims are paid from. The filters live in the address.

const NO_LIMIT = 'Set the medical claim limit in Settings first.';
const STAFF_FAILED = 'Couldn’t load the staff.';
const AMBER = { bg: '#fffbeb', border: '#fde68a', text: '#b45309' } as const;
const STATUSES: { value: ListStatus; label: string }[] = [
  { value: 'TO_PAY', label: 'To pay' }, { value: 'PAID', label: 'Paid' }, { value: 'NOTHING_TO_PAY', label: 'Nothing to pay' }, { value: 'ALL', label: 'All' },
];
const isStatus = (v: string | null): v is ListStatus => STATUSES.some(s => s.value === v);

function useListFilters(): [ListFilters, (patch: Partial<ListFilters>) => void, () => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get('status');
  const f: ListFilters = {
    status: isStatus(raw) ? raw : 'TO_PAY', period: params.get('period') ?? '', branchId: params.get('branch') ?? '',
    teacherIds: (params.get('staff') ?? '').split(',').filter(Boolean),
  };
  const NAMES: Record<keyof ListFilters, string> = { status: 'status', period: 'period', branchId: 'branch', teacherIds: 'staff' };
  const set = (patch: Partial<ListFilters>) => setParams(p => {
    const next = new URLSearchParams(p);
    for (const [k, raw] of Object.entries(patch) as [keyof ListFilters, string | string[]][]) {
      const v = Array.isArray(raw) ? raw.join(',') : raw;
      if (!v || (k === 'status' && v === 'TO_PAY')) next.delete(NAMES[k]); else next.set(NAMES[k], v);
    }
    return next;
  }, { replace: true });
  const clear = () => setParams(new URLSearchParams(), { replace: true });
  return [f, set, clear];
}

export default function MedicalClaimsPage() {
  const { isMobile } = useIsMobile();
  const user = useSignedInUser();
  const ownTeacherId = user?.teacherId ?? null;
  const [f, set, clear] = useListFilters();
  const [recording, setRecording] = useState(false);
  const list = useQuery({ queryKey: medicalListKey(f), queryFn: () => fetchMedicalClaims(f), placeholderData: keepPreviousData });
  const staff = useQuery({ queryKey: medicalStaffOptionsKey, queryFn: fetchClaimStaffOptions });
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const branches = branchesFrom(settings.data as Record<string, unknown> | undefined);
  const slow = useDelayedFlag(list.isPending);

  const personOf = (c: HrClaim): ClaimPerson => {
    const s = staff.data?.find(o => o.id === c.teacherId);
    return s ? { id: s.id, name: s.name, joinDate: s.joinDate, lastWorkingDay: s.lastWorkingDay } : { id: c.teacherId, name: c.teacherName, joinDate: '0000-00-00', lastWorkingDay: null };
  };
  const actions = useClaimActions(ownTeacherId, personOf);

  const d = list.data;
  const limitSet = d?.limitSet ?? true;
  const recordOff = !limitSet ? NO_LIMIT : staff.isError && !staff.data ? STAFF_FAILED : !staff.data ? 'Loading the staff…' : null;
  // What the server applied (it drops a period, branch or person that doesn't fit): the pills and the empty state follow
  // it, not only the address.
  const shown = d ? { status: d.applied.status, period: d.applied.period ?? '', branchId: d.applied.branchId ?? '', teacherIds: d.applied.teacherIds } : f;
  const filtered = shown.status !== 'TO_PAY' || !!shown.period || !!shown.branchId || shown.teacherIds.length > 0;

  const body = () => {
    if (list.isPending) return <div style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{slow && <LoadingSpinner inline />}</div>;
    if (!d) return <Empty alert title="Couldn’t load the claims." action={{ label: 'Retry', onClick: () => void list.refetch() }} mobile={isMobile} />;
    if (!d.claims.length) {
      if (!filtered && !d.periods.length) return <Empty title="No claims yet." action={limitSet ? { label: 'Record claim', onClick: () => setRecording(true) } : undefined} mobile={isMobile} />;
      if (!filtered) return <Empty title="Nothing to pay." mobile={isMobile} />;
      return <Empty title="No claims match these filters." action={{ label: 'Clear filters', onClick: clear }} mobile={isMobile} />;
    }
    const props = { claims: d.claims, showStaff: true, menuFor: actions.menuFor, openReceipts: actions.openReceipts };
    return isMobile ? <ClaimCards {...props} /> : <ClaimsTable {...props} />;
  };

  const people = staffFilterOptions(staff.data ?? [], todayInMalaysia());
  return (
    <div style={{ padding: isMobile ? '20px 16px 40px' : '24px 32px 48px', minHeight: '100vh', background: HR.bg }}>
      <div style={{ maxWidth: 1040, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 800, color: HR.strong }}>Medical Claims</h1>
          <FilledButton label="Record claim" icon={faPlus} onClick={() => setRecording(true)} off={recordOff} isMobile={isMobile} />
        </div>
        {staff.isError && !staff.data && (
          <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: HR.text, textAlign: isMobile ? 'left' : 'right' }}>
            {STAFF_FAILED}{' '}
            <button type="button" onClick={() => void staff.refetch()} style={{ minHeight: isMobile ? 44 : undefined, padding: 0, border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
          </p>
        )}
        {!limitSet && (
          <div role="status" style={{
            display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 16, padding: '12px 16px', borderRadius: 12,
            background: AMBER.bg, border: `1px solid ${AMBER.border}`, fontSize: 13, color: HR.text,
          }}>
            <FontAwesomeIcon icon={faCircleExclamation} style={{ color: AMBER.text }} />
            <span style={{ flex: 1 }}>{NO_LIMIT}</span>
            <Link to="/settings/medical-claims" style={{ color: HR.accent, fontWeight: 700, textDecoration: 'none' }}>Open Settings</Link>
          </div>
        )}

        <FilterPillStyles />
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: isMobile ? 8 : 16, rowGap: 8, margin: '16px 0 12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <PillSelect prefix="Status" value={shown.status} onChange={v => set({ status: v as ListStatus })} options={STATUSES} />
            <PillSelect prefix="Period" clearValue="" value={shown.period} onChange={v => set({ period: v })}
              disabled={!d?.periods.length} title={d && !d.periods.length ? 'No claims yet.' : undefined}
              options={[{ value: '', label: 'All periods', short: 'All' }, ...(d?.periods ?? []).map(p => ({ value: p.key, label: p.label }))]} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <PillSelect prefix="Branch" clearValue="" value={shown.branchId} onChange={v => set({ branchId: v })}
              disabled={!branches.length} title={!branches.length ? 'No branches set up.' : undefined}
              options={[{ value: '', label: 'All branches', short: 'All' }, ...branches.map(b => ({ value: b.id, label: b.name }))]} />
            <FilterMultiPill prefix="Staff" allLabel="All staff" emptyText="All" clearable searchPlaceholder="Search staff" noMatches="No staff match."
              values={shown.teacherIds} onChange={ids => set({ teacherIds: ids })} options={people}
              disabled={!people.length} title={!people.length ? (staff.isError ? STAFF_FAILED : 'No staff to show.') : undefined} />
          </div>
        </div>
        {d && d.claims.length > 0 && (
          <p style={{ margin: '0 0 12px', fontSize: 13, color: HR.muted }}>
            {d.claims.length} {d.claims.length === 1 ? 'claim' : 'claims'} · Claimed <Figure sen={d.totals.claimedSen} /> · Approved <Figure sen={d.totals.approvedSen} /> · To pay <Figure sen={d.totals.toPaySen} />
          </p>
        )}
        <div style={{ background: '#fff', border: `1px solid ${HR.border}`, borderRadius: HR.radius, overflow: 'hidden', opacity: list.isPlaceholderData ? 0.6 : 1 }}>{body()}</div>
      </div>

      {recording && staff.data && <ClaimFormModal staff={staff.data} ownTeacherId={ownTeacherId} onClose={() => setRecording(false)} />}
      {actions.dialogs}
    </div>
  );
}

const Figure = ({ sen }: { sen: number }) => <span style={{ fontWeight: 600, color: HR.strong, fontVariantNumeric: 'tabular-nums' }}>{senText(sen)}</span>;

/** The Staff filter: current staff A–Z (the server's order), then only leavers with a claim, "Left 30 Nov". */
function staffFilterOptions(staff: ClaimStaffOption[], today: string): SearchOption[] {
  return [
    ...staff.filter(p => p.current).map(p => ({ value: p.id, label: p.name })),
    ...staff.filter(p => !p.current && p.hasClaims).map(p => ({ value: p.id, label: p.name, hint: p.lastWorkingDay ? leftDayText(p.lastWorkingDay, today) : 'Left' })),
  ];
}
