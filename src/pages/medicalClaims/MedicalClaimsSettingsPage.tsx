import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import Segmented from '../../components/common/Segmented.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { fetchMedicalSetting, invalidateMedical, medicalBenefitKey, medicalSettingKey, saveMedicalSetting, type Period, type SchoolLimit } from '../../api/medicalClaims.js';
import { PERIOD_CHOICES, amountProblem, amountUnfinished, senInput, senOf } from './claimWords.js';
import { HR, MoneyBox, failText } from './claimUi.js';

// Settings → Compensation & Benefits → Medical claims (UC-MED-1; BR-MED-3 to 6; UI-CONVENTIONS §5 "Medical claims"):
// the school's one limit — an amount and a period. No on / off: without a limit there are no claims (BR-MED-4).

/** How long Save waits for the fresh copy before it lets go (offline, the refresh may never answer). */
const REFRESH_WAIT_MS = 5000;
const CHANGE_NOTE = 'Applies to claims recorded from now on. Approved amounts already recorded don’t change.';

export default function MedicalClaimsSettingsPage() {
  const q = useQuery({ queryKey: medicalSettingKey, queryFn: fetchMedicalSetting });
  const slow = useDelayedFlag(q.isPending);
  if (!q.data) {
    return (
      <div className="m-pad">
        <h1>Medical claims</h1>
        {q.isError ? (
          <p role="alert" style={{ fontSize: 13, color: HR.text }}>
            Couldn’t load this setting.{' '}
            <button type="button" onClick={() => void q.refetch()} style={{ border: 'none', background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: HR.accent, cursor: 'pointer' }}>Retry</button>
          </p>
        ) : slow && <LoadingSpinner />}
      </div>
    );
  }
  // Keyed by what's saved, so a fresh copy from the server starts the form again.
  return <LimitForm key={JSON.stringify(q.data.limit)} saved={q.data.limit} claimsRecorded={q.data.claimsRecorded} />;
}

function LimitForm({ saved, claimsRecorded }: { saved: SchoolLimit | null; claimsRecorded: boolean }) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const ids = useId();
  const [amount, setAmount] = useState(saved ? senInput(saved.amountSen) : '');
  const [period, setPeriod] = useState<Period | null>(saved?.period ?? null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const amountWrong = amountProblem(amount, 1, 'Enter the limit.');
  const problem = amountWrong ?? (period ? null : 'Choose a period.');
  const missing = !!problem && (problem === 'Choose a period.' || amountUnfinished(amount));
  const sen = senOf(amount);
  const changed = !saved || sen !== saved.amountSen || period !== saved.period;

  const save = async () => {
    if (busy || problem || sen === null || !period) return;
    if (!changed) { showToast('Saved'); return; }
    setBusy(true); setFailure(null);
    try {
      await saveMedicalSetting({ amountSen: sen, period });
      showToast('Saved');
      const fresh = Promise.all([qc.invalidateQueries({ queryKey: medicalSettingKey }), qc.invalidateQueries({ queryKey: medicalBenefitKey }), invalidateMedical(qc)]);
      await Promise.race([fresh, new Promise(done => setTimeout(done, REFRESH_WAIT_MS))]);
      setBusy(false);
    } catch (e) {
      setFailure(failText(e, 'Couldn’t save the limit. Check it before trying again.'));
      setBusy(false);
    }
  };

  return (
    <div className="m-pad">
      <h1>Medical claims</h1>
      <form onSubmit={e => { e.preventDefault(); void save(); }}
        style={{ maxWidth: 680, padding: isMobile ? 16 : 24, background: '#fff', border: `1px solid ${HR.border}`, borderRadius: 12, display: 'grid', gap: 16 }}>
        <div>
          <label htmlFor={`${ids}-limit`} style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: HR.strong }}>Limit</label>
          <MoneyBox id={`${ids}-limit`} value={amount} onChange={v => { setAmount(v); setFailure(null); }} isMobile={isMobile} width={isMobile ? undefined : 160}
            invalid={!!amountWrong && !amountUnfinished(amount)} />
        </div>
        <div>
          <span id={`${ids}-period`} style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: HR.strong }}>Period</span>
          <div style={{ maxWidth: isMobile ? undefined : 360 }}>
            <Segmented label="Period" fit height={isMobile ? 44 : 32} options={PERIOD_CHOICES} isOn={k => k === period} onPick={k => { setPeriod(k); setFailure(null); }} />
          </div>
        </div>
        {claimsRecorded && saved && changed && !problem && (
          <p style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: 0, fontSize: 12, color: HR.muted }}>
            <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginTop: 2 }} />{CHANGE_NOTE}
          </p>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button type="submit" aria-disabled={problem || busy ? true : undefined} title={problem ?? undefined} style={{
            minHeight: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 8, background: problem ? '#f1f5f9' : HR.accent,
            color: problem ? HR.muted : '#fff', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: problem || busy ? 'default' : 'pointer',
          }}>{busy ? 'Saving…' : 'Save'}</button>
          {(failure || problem) && (
            <span role={failure || !missing ? 'alert' : undefined} style={{ fontSize: 12, color: failure || !missing ? HR.red : HR.muted }}>{failure ?? problem}</span>
          )}
        </div>
      </form>
    </div>
  );
}
