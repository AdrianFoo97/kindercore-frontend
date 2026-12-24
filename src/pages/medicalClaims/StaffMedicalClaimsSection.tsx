import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { fetchPersonClaims, medicalPersonKey, type PersonMedicalClaims } from '../../api/medicalClaims.js';
import { perPeriod, senText } from './claimWords.js';
import { ClaimFormModal, type ClaimPerson } from './ClaimDialogs.js';
import { ClaimCards, ClaimsTable, useClaimActions } from './ClaimsList.js';
import { Empty, HR, OutlineButton, failText } from './claimUi.js';

// The staff record's "Medical claims" section (UC-MED-2, 3; UI-CONVENTIONS §5 "Medical claims" → The staff record): this
// period's figures and every claim of theirs with the HR list's actions. The own limit is changed on Edit (ADR 0061). Shown only to those
// who see pay (EditTeacherPage); the server checks again (`teamPay`).

const NO_LIMIT = 'Set the medical claim limit in Settings first.';

/** 24 on a desktop, 16 on a phone; the claims table's first and last cells take the same, so its columns line up. */
const edgeOf = (isMobile: boolean) => (isMobile ? 16 : 24);
const cardOf = (isMobile: boolean): React.CSSProperties => ({
  background: '#fff', borderRadius: 14, padding: edgeOf(isMobile), border: '1px solid #eef0f4', marginBottom: 16,
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
});
const eyebrow: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: HR.muted, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 14px' };

export default function StaffMedicalClaimsSection({ teacherId }: { teacherId: string }) {
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const user = useSignedInUser();
  const ownTeacherId = user?.teacherId ?? null;
  const q = useQuery({ queryKey: medicalPersonKey(teacherId), queryFn: () => fetchPersonClaims(teacherId) });
  const slow = useDelayedFlag(q.isPending);
  const [recording, setRecording] = useState(false);
  const person: ClaimPerson | null = q.data ? { id: teacherId, ...q.data.teacher } : null;
  const actions = useClaimActions(ownTeacherId, () => person ?? { id: teacherId, name: '', joinDate: '0000-00-00', lastWorkingDay: null });

  if (!q.data) {
    return (
      <section aria-label="Medical claims" style={cardOf(isMobile)}>
        {q.isError ? (
          <p role="alert" style={{ margin: 0, fontSize: 13, color: HR.text }}>
            {failText(q.error, 'Couldn’t load the claims.')}{' '}
            <button type="button" onClick={() => void q.refetch()} style={{ border: 'none', background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: HR.accent, cursor: 'pointer' }}>Retry</button>
          </p>
        ) : <div style={{ minHeight: 40 }}>{slow && <LoadingSpinner inline label="Loading the claims" />}</div>}
      </section>
    );
  }

  const d = q.data;
  const own = teacherId === ownTeacherId;
  const recordOff = own ? 'You can’t record or change your own medical claims.' : !d.schoolLimit ? NO_LIMIT : null;
  return (
    <>
      <section aria-labelledby="medical-figures" style={cardOf(isMobile)}>
        <h2 id="medical-figures" style={eyebrow}>{d.current ? d.current.label : 'Medical claims'}</h2>
        {d.current ? <Figures d={d} teacherId={teacherId} canChange={!own} isMobile={isMobile} /> : (
          <p style={{ margin: 0, fontSize: 13, color: HR.text }}>
            No limit set{' · '}
            <button type="button" onClick={() => navigate('/settings/medical-claims')} style={{ border: 'none', background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: HR.accent, cursor: 'pointer' }}>Open Settings</button>
          </p>
        )}
      </section>

      <section aria-labelledby="medical-claims" style={{ ...cardOf(isMobile), padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: `${edgeOf(isMobile)}px ${edgeOf(isMobile)}px 12px` }}>
          <h2 id="medical-claims" style={{ ...eyebrow, margin: 0 }}>Claims</h2>
          <OutlineButton label="Record claim" icon={faPlus} onClick={() => setRecording(true)} off={recordOff} isMobile={isMobile} />
        </div>
        {d.claims.length === 0
          ? <Empty title="No claims yet." mobile={isMobile} />
          : isMobile
            ? <ClaimCards claims={d.claims} showStaff={false} menuFor={actions.menuFor} openReceipts={actions.openReceipts} />
            : <ClaimsTable claims={d.claims} showStaff={false} edge={edgeOf(false)} menuFor={actions.menuFor} openReceipts={actions.openReceipts} />}
      </section>

      {recording && person && <ClaimFormModal person={person} ownTeacherId={ownTeacherId} onClose={() => setRecording(false)} />}
      {actions.dialogs}
    </>
  );
}

/** Limit · Used · Left · To pay, in one row (phone 2 × 2); under the limit, whose it is and the way to change it. */
function Figures({ d, teacherId, canChange, isMobile }: { d: PersonMedicalClaims; teacherId: string; canChange: boolean; isMobile: boolean }) {
  const c = d.current!;
  const items: { label: string; value: string; warn?: boolean }[] = [
    { label: 'Limit', value: `${senText(c.limitSen)} ${perPeriod(c.period)}` },
    { label: 'Used', value: senText(c.usedSen) },
    { label: 'Left', value: c.leftSen === 0 ? 'None left' : senText(c.leftSen), warn: c.leftSen === 0 },
    { label: 'To pay', value: senText(d.toPaySen) },
  ];
  return (
    <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, max-content)', columnGap: 32, rowGap: 12 }}>
      {items.map(it => (
        <div key={it.label}>
          <dt style={{ fontSize: 12, color: HR.muted }}>{it.label}</dt>
          <dd style={{ margin: '2px 0 0', fontSize: 15, fontWeight: 700, color: it.warn ? '#b45309' : HR.strong, fontVariantNumeric: 'tabular-nums' }}>{it.value}</dd>
          {it.label === 'Limit' && <LimitSource own={d.ownLimitSen !== null} teacherId={teacherId} canChange={canChange} isMobile={isMobile} />}
        </div>
      ))}
    </dl>
  );
}

/** "Own limit · Change" / "School's limit · Change" — Change opens Edit on the limit (not on the person's own record). */
function LimitSource({ own, teacherId, canChange, isMobile }: { own: boolean; teacherId: string; canChange: boolean; isMobile: boolean }) {
  // The link's hit area grows past the text: 44 tall on a phone, 28 on a computer.
  const grow = isMobile ? 12 : 6;
  return (
    <dd style={{ margin: '2px 0 0', fontSize: 12, color: HR.muted }}>
      {own ? 'Own limit' : 'School’s limit'}
      {canChange && <>{' · '}<Link to={`/teachers/${encodeURIComponent(teacherId)}?focus=medical-limit`} style={{
        display: 'inline-block', padding: `${grow}px 4px`, margin: `-${grow}px -4px`, color: HR.accent, fontWeight: 600, textDecoration: 'none',
      }}>Change</Link></>}
    </dd>
  );
}
