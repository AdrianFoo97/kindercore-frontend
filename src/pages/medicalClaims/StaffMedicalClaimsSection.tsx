import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { FormSwitch } from '../../components/common/FormRow.js';
import { useToast } from '../../components/common/Toast.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { fetchPersonClaims, invalidateMedical, medicalPersonKey, saveOwnLimit, type PersonMedicalClaims } from '../../api/medicalClaims.js';
import { firstNameOf } from '../hr/points/pointsHrUi.js';
import { amountProblem, perPeriod, senInput, senOf, senText } from './claimWords.js';
import { ClaimFormModal, type ClaimPerson } from './ClaimDialogs.js';
import { ClaimCards, ClaimsTable, useClaimActions } from './ClaimsList.js';
import { Empty, HR, MoneyBox, OutlineButton, failText } from './claimUi.js';

// The staff record's "Medical claims" section (UC-MED-2, 3; UI-CONVENTIONS §5 "Medical claims" → The staff record): this
// period's figures, the person's own limit, and every claim of theirs with the HR list's actions. Shown only to those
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
  const first = firstNameOf(d.teacher.name);
  const own = teacherId === ownTeacherId;
  const recordOff = own ? 'You can’t record or change your own medical claims.' : !d.schoolLimit ? NO_LIMIT : null;
  return (
    <>
      <section aria-labelledby="medical-figures" style={cardOf(isMobile)}>
        <h2 id="medical-figures" style={eyebrow}>{d.current ? d.current.label : 'Medical claims'}</h2>
        {d.current ? <Figures d={d} isMobile={isMobile} /> : (
          <p style={{ margin: 0, fontSize: 13, color: HR.text }}>
            No limit set{' · '}
            <button type="button" onClick={() => navigate('/settings/medical-claims')} style={{ border: 'none', background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: HR.accent, cursor: 'pointer' }}>Open Settings</button>
          </p>
        )}
        <div style={{ height: 1, background: HR.border, margin: '18px 0' }} />
        <OwnLimit d={d} teacherId={teacherId} first={first} disabledReason={own ? 'You can’t change your own limit.' : null} isMobile={isMobile} />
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

/** Limit · Used · Left · To pay, in one row (phone 2 × 2). */
function Figures({ d, isMobile }: { d: PersonMedicalClaims; isMobile: boolean }) {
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
        </div>
      ))}
    </dl>
  );
}

/** The person's own limit (UC-MED-2): on → an amount with its own Save; off → back to the school's, saved at once. */
function OwnLimit({ d, teacherId, first, disabledReason, isMobile }: {
  d: PersonMedicalClaims; teacherId: string; first: string; disabledReason: string | null; isMobile: boolean;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const ids = useId();
  const saved = d.ownLimitSen;
  const [on, setOn] = useState(saved !== null);
  const [text, setText] = useState(saved !== null ? senInput(saved) : '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // A fresh copy from the server (another tab, a save) resets what's shown.
  useEffect(() => { setOn(saved !== null); setText(saved !== null ? senInput(saved) : ''); }, [saved]);

  const school = d.schoolLimit;
  const off = disabledReason ?? (school ? null : NO_LIMIT);
  const problem = amountProblem(text, 0, 'Enter the limit.');
  const write = async (amountSen: number | null) => {
    setBusy(true); setFailure(null);
    try {
      await saveOwnLimit(teacherId, amountSen);
      showToast('Saved');
      await invalidateMedical(qc, teacherId);
    } catch (e) {
      setFailure(failText(e, 'Couldn’t save the limit. Check it before trying again.'));
    }
    setBusy(false);
  };
  const toggle = (v: boolean) => {
    setOn(v); setFailure(null);
    if (!v && saved !== null) void write(null);
  };
  const save = () => {
    const sen = senOf(text);
    if (busy || problem || sen === null) return;
    if (sen === saved) { showToast('Saved'); return; }
    void write(sen);
  };
  return (
    <div>
      <FormSwitch on={on} onChange={toggle} title="Own limit" disabled={!!off || busy} controls={on ? `${ids}-own` : undefined}
        hint={off ?? `Replaces the school’s ${senText(school!.amountSen)} ${perPeriod(school!.period)} for ${first}.`} />
      {on && school && (
        <div id={`${ids}-own`} style={{ marginTop: 12, marginLeft: isMobile ? 0 : 48 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <MoneyBox id={`${ids}-amount`} ariaLabel={`${first}’s own limit`} value={text} onChange={v => { setText(v); setFailure(null); }} isMobile={isMobile}
              width={160} invalid={!!problem && text.trim() !== ''} describedBy={`${ids}-why`} onEnter={save} />
            <span style={{ fontSize: 13, color: HR.muted }}>{perPeriod(school.period)}</span>
            <button type="button" aria-disabled={problem || busy ? true : undefined} title={problem ?? undefined} onClick={save} style={{
              minHeight: isMobile ? 44 : 36, padding: '0 14px', borderRadius: 8, border: 'none', background: problem ? '#f1f5f9' : HR.accent,
              color: problem ? HR.muted : '#fff', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: problem || busy ? 'default' : 'pointer',
            }}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
          <p id={`${ids}-why`} role={failure ? 'alert' : undefined} style={{ margin: '4px 0 0', fontSize: 12, color: failure || (problem && text.trim()) ? HR.red : HR.muted, minHeight: 16 }}>
            {failure ?? (text.trim() ? problem : null)}
          </p>
        </div>
      )}
    </div>
  );
}
