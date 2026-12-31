import { useId, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { fetchPersonIncentives, invalidateTierPay, personIncentivesKey, saveTier, type PersonIncentives } from '../../api/payIncentives.js';
import { failText, fieldStyle } from '../medicalClaims/claimUi.js';
import { moneyText, tierPayChangeText } from './incentiveWords.js';
import { EYEBROW, HR, LoadFailed, SaveRow, SetUpLine, recordCard } from './payIncentivesUi.js';

// The staff record's Salary section, below the allowances: the person's qualification incentive tier — which sets their
// Qualification Allowance (pay), said before saving. HR on their team with "See pay & salaries" changes it (the server
// checks: teamPay); nobody changes their own. The training they did moved to the Training section (ADR 0095 §6).

/** Room under the allowances' Save button above. */
const GAP_ABOVE = 16;
const OWN = 'This is your own record. Someone else in HR records these for you.';

export default function StaffIncentivesSection({ teacherId }: { teacherId: string }) {
  const { isMobile } = useIsMobile();
  const user = useSignedInUser();
  const own = (user?.teacherId ?? null) === teacherId;
  const q = useQuery({ queryKey: personIncentivesKey(teacherId, null), queryFn: () => fetchPersonIncentives(teacherId, null) });
  const slow = useDelayedFlag(q.isPending);

  if (!q.data) {
    return (
      <section aria-label="Qualification incentive" style={{ ...recordCard(isMobile), marginTop: GAP_ABOVE }}>
        {q.isError ? <LoadFailed text={failText(q.error, 'Couldn’t load the qualification incentive.')} onRetry={() => void q.refetch()} isMobile={isMobile} />
          : <div style={{ minHeight: 40 }}>{slow && <LoadingSpinner inline label="Loading the qualification incentive" />}</div>}
      </section>
    );
  }
  const d = q.data;
  return (
    <div style={{ marginTop: GAP_ABOVE }}>
      <TierCard key={d.tierId ?? 'none'} teacherId={teacherId} d={d} own={own} isMobile={isMobile} />
    </div>
  );
}

function TierCard({ teacherId, d, own, isMobile }: { teacherId: string; d: PersonIncentives; own: boolean; isMobile: boolean }) {
  const ids = useId();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [tierId, setTierId] = useState<string>(d.tierId ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const picked = d.tiers.find(t => t.id === tierId) ?? null;
  const payChange = tierId === (d.tierId ?? '') ? null : tierPayChangeText(d.qualificationAllowanceSen, picked, d.tierId !== null);

  const save = async () => {
    if (own || busy) return;
    setBusy(true); setFailure(null);
    try {
      await saveTier(teacherId, tierId || null);
      showToast('Saved');
      await invalidateTierPay(qc);
    } catch (e) {
      setFailure(failText(e, 'Couldn’t save the tier. Try again.'));
    }
    setBusy(false);
  };

  return (
    <section aria-labelledby={`${ids}-title`} style={recordCard(isMobile)}>
      <form onSubmit={e => { e.preventDefault(); void save(); }} style={{ display: 'grid', gap: 14 }}>
        <h2 id={`${ids}-title`} style={EYEBROW}>Qualification incentive</h2>
        {d.tiers.length === 0 ? <SetUpLine text="No qualification tiers set up" /> : (
          <>
            <select aria-label="Qualification incentive tier" value={tierId} disabled={own} onChange={e => { setTierId(e.target.value); setFailure(null); }}
              style={{ ...fieldStyle(isMobile), width: '100%', maxWidth: isMobile ? undefined : 480, cursor: own ? 'default' : 'pointer' }}>
              <option value="">None</option>
              {d.tiers.map(t => <option key={t.id} value={t.id}>{`${t.name} · ${moneyText(t.amountSen)} a month`}</option>)}
            </select>
            {payChange && (
              <p style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: 0, fontSize: 13, color: HR.text }}>
                <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginTop: 3, color: HR.muted }} />{payChange}
              </p>
            )}
            {own ? <p style={{ margin: 0, fontSize: 12, color: HR.muted }}>{OWN}</p>
              : <SaveRow label="Save tier" align="end" problem={null} missing={false} failure={failure} busy={busy} isMobile={isMobile} />}
          </>
        )}
      </form>
    </section>
  );
}
