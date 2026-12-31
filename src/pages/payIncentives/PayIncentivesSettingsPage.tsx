import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { faArrowDown, faArrowUp, faCircleInfo, faTrash } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { fetchIncentiveSettings, incentiveSettingsKey, invalidateTierPay, saveTiers, type Tier } from '../../api/payIncentives.js';
import { fetchTrainingCourses, trainingCoursesKey } from '../../api/externalTraining.js';
import { amountProblem, amountUnfinished, senOf } from '../medicalClaims/claimWords.js';
import { MoneyBox, fieldStyle } from '../medicalClaims/claimUi.js';
import { moved, repricedHoldersText, senInput, tiersProblem, type TierDraft } from './incentiveWords.js';
import { AddButton, FormCard, HR, IconButton, LoadFailed, SaveRow, useSaver } from './payIncentivesUi.js';
import TrainingListForm from '../externalTraining/TrainingListForm.js';

// Settings → Compensation & Benefits → Training & qualification: the external training course list (each course's
// positions, how often, kind and — with pay — whether it counts toward the training allowance, the allowance and the
// minimum of optional courses; ADR 0095), and the qualification incentive tiers (name, condition, RM a month; pay only).
// Each card saves on its own. A removed course keeps the Done records recorded for it.

const TITLE = 'Training & qualification';
/** Below this the course list is a block per course: one line per course with its heads needs a desktop's width. */
const WIDE_LIST_FROM = 1200;

let nextKey = 0;
const newKey = () => `row-${++nextKey}`;

export default function PayIncentivesSettingsPage() {
  const { isMobile, width } = useIsMobile();
  const list = useQuery({ queryKey: trainingCoursesKey, queryFn: fetchTrainingCourses });
  // The tiers are pay: asked for only when the list says the reader has it.
  const seePay = list.data?.access.seePay ?? false;
  const tiers = useQuery({ queryKey: incentiveSettingsKey, queryFn: fetchIncentiveSettings, enabled: seePay });
  const slow = useDelayedFlag(list.isPending);
  return (
    <div className="m-pad">
      <h1>{TITLE}</h1>
      {list.data ? (
        <>
          {/* Keyed by what's saved, so a fresh copy from the server starts the form again. */}
          <TrainingListForm key={JSON.stringify(list.data)} saved={list.data} isMobile={isMobile} wide={!isMobile && width >= WIDE_LIST_FROM} />
          {seePay && (tiers.data ? (
            <TiersForm key={JSON.stringify(tiers.data.tiers)} saved={tiers.data.tiers} holders={tiers.data.holders} isMobile={isMobile} />
          ) : tiers.isError && (
            <LoadFailed text="Couldn’t load the qualification tiers." onRetry={() => void tiers.refetch()} isMobile={isMobile} />
          ))}
        </>
      ) : list.isError ? (
        <LoadFailed text="Couldn’t load the training." onRetry={() => void list.refetch()} isMobile={isMobile} />
      ) : slow && <LoadingSpinner />}
    </div>
  );
}

function TiersForm({ saved, holders, isMobile }: { saved: Tier[]; holders: Record<string, number>; isMobile: boolean }) {
  const [tiers, setTiers] = useState<TierDraft[]>(() => saved.map(t => ({ key: t.id, id: t.id, name: t.name, condition: t.condition, amount: senInput(t.amountSen) })));
  // A tier sets its holders' Qualification Allowance, so their pay figures refresh too.
  const saver = useSaver('Couldn’t save the tiers. Check them before trying again.', invalidateTierPay);
  const edit = (next: TierDraft[]) => { setTiers(next); saver.clearFailure(); };
  const set = (key: string, patch: Partial<TierDraft>) => edit(tiers.map(t => (t.key === key ? { ...t, ...patch } : t)));

  const amountOf = (a: string) => amountProblem(a, 0, 'Enter the amount.');
  const fieldProblem = tiersProblem(tiers, amountOf);
  // Removing a tier someone holds: refused here, in the server's words, before Save.
  const problem = tiersProblem(tiers, amountOf, { saved, holders });
  // Held tiers whose amount is being changed: saving rewrites their holders' Qualification Allowance.
  const repriced = tiers.reduce((n, t) => {
    const was = saved.find(x => x.id === t.id);
    return was && senOf(t.amount) !== null && senOf(t.amount) !== was.amountSen ? n + (holders[t.id] ?? 0) : n;
  }, 0);
  const payChange = problem ? null : repricedHoldersText(repriced);
  const missing = !!problem && problem === fieldProblem && tiers.some(t => !t.name.trim() || t.amount.trim() === '' || amountUnfinished(t.amount));

  const save = () => {
    if (problem) return;
    void saver.run(() => saveTiers(tiers.map(t => ({
      ...(t.id ? { id: t.id } : {}), name: t.name.trim(), condition: t.condition.trim(), amountSen: senOf(t.amount) ?? 0,
    }))));
  };

  const buttons = (t: TierDraft, i: number) => (
    <div style={{ display: 'flex', gap: 4 }}>
      <IconButton icon={faArrowUp} label="Move up" disabled={i === 0} isMobile={isMobile} onClick={() => edit(moved(tiers, i, -1))} />
      <IconButton icon={faArrowDown} label="Move down" disabled={i === tiers.length - 1} isMobile={isMobile} onClick={() => edit(moved(tiers, i, 1))} />
      <IconButton icon={faTrash} label="Remove tier" danger isMobile={isMobile} onClick={() => edit(tiers.filter(x => x.key !== t.key))} />
    </div>
  );
  /** Qualification, condition, amount, then the three 32 px buttons. */
  const columns = '1fr 1fr 150px 104px';
  return (
    <FormCard title="Qualification incentive" isMobile={isMobile} onSubmit={save}>
      {tiers.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: HR.muted }}>No tiers yet.</p>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {!isMobile && (
            <div aria-hidden style={{ display: 'grid', gridTemplateColumns: columns, gap: 8, fontSize: 12, fontWeight: 600, color: HR.muted }}>
              <span>Qualification</span><span>Condition</span><span>A month</span>
            </div>
          )}
          {tiers.map((t, i) => (
            <div key={t.key} style={isMobile
              ? { display: 'grid', gap: 8, paddingBottom: 12, borderBottom: i < tiers.length - 1 ? `1px solid ${HR.border}` : 'none' }
              : { display: 'grid', gridTemplateColumns: columns, gap: 8, alignItems: 'center' }}>
              <input aria-label={`Tier ${i + 1} qualification`} value={t.name} placeholder="e.g. Diploma in ECE" autoComplete="off"
                onChange={e => set(t.key, { name: e.target.value })} style={{ ...fieldStyle(isMobile), minWidth: 0 }} />
              <input aria-label={`Tier ${i + 1} condition`} value={t.condition} placeholder="e.g. CGPA ≥ 3.0" autoComplete="off"
                onChange={e => set(t.key, { condition: e.target.value })} style={{ ...fieldStyle(isMobile), minWidth: 0 }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MoneyBox id={`tier-${t.key}-amount`} ariaLabel={`Tier ${i + 1} amount a month`} value={t.amount} onChange={v => set(t.key, { amount: v })}
                  isMobile={isMobile} width={isMobile ? 160 : undefined}
                  invalid={!!t.amount.trim() && !amountUnfinished(t.amount) && !!amountProblem(t.amount, 0, '')} />
                {isMobile && <span style={{ fontSize: 13, color: HR.muted }}>a month</span>}
              </div>
              {buttons(t, i)}
            </div>
          ))}
        </div>
      )}
      <AddButton text="Add tier" isMobile={isMobile} onClick={() => edit([...tiers, { key: newKey(), name: '', condition: '', amount: '' }])} />
      {payChange && (
        <p style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: 0, fontSize: 13, color: HR.text }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginTop: 3, color: HR.muted }} />{payChange}
        </p>
      )}
      <SaveRow problem={problem} missing={missing} failure={saver.failure} busy={saver.busy} isMobile={isMobile} />
    </FormCard>
  );
}
