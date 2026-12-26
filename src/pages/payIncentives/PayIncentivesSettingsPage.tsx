import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { faArrowDown, faArrowUp, faCircleInfo, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import Segmented from '../../components/common/Segmented.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import {
  fetchIncentiveSettings, incentiveSettingsKey, invalidateIncentives, invalidateTierPay, saveRequiredTraining, saveTiers,
  type RequiredTraining, type Tier,
} from '../../api/payIncentives.js';
import { amountProblem, amountUnfinished, senOf } from '../medicalClaims/claimWords.js';
import { MoneyBox, failText, fieldStyle } from '../medicalClaims/claimUi.js';
import { coursesProblem, moved, repricedHoldersText, senInput, tiersProblem, type CourseDraft, type TierDraft } from './incentiveWords.js';
import { FormCard, HR, IconButton, LoadFailed, SaveRow, labelStyle } from './payIncentivesUi.js';

// Settings → Compensation & Benefits → Training & qualification: the required training behind the per-semester
// allowance (the courses, mandatory or optional, and how many optional ones are needed) and the qualification incentive
// tiers (name, condition, RM a month). Each card saves on its own. A removed course keeps the completions recorded for it.

const TITLE = 'Training & qualification';
const KIND_CHOICES: { key: 'mandatory' | 'optional'; text: string }[] = [{ key: 'mandatory', text: 'Mandatory' }, { key: 'optional', text: 'Optional' }];

let nextKey = 0;
const newKey = () => `row-${++nextKey}`;

export default function PayIncentivesSettingsPage() {
  const { isMobile } = useIsMobile();
  const q = useQuery({ queryKey: incentiveSettingsKey, queryFn: fetchIncentiveSettings });
  const slow = useDelayedFlag(q.isPending);
  return (
    <div className="m-pad">
      <h1>{TITLE}</h1>
      {q.data ? (
        <>
          {/* Keyed by what's saved, so a fresh copy from the server starts the form again. */}
          <TrainingForm key={JSON.stringify(q.data.training)} saved={q.data.training} isMobile={isMobile} />
          <TiersForm key={JSON.stringify(q.data.tiers)} saved={q.data.tiers} holders={q.data.holders} isMobile={isMobile} />
        </>
      ) : q.isError ? (
        <LoadFailed text="Couldn’t load these settings." onRetry={() => void q.refetch()} isMobile={isMobile} />
      ) : slow && <LoadingSpinner />}
    </div>
  );
}

function useSaver(fallback: string, refresh: (qc: ReturnType<typeof useQueryClient>) => Promise<unknown> = invalidateIncentives) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = async (save: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setFailure(null);
    try {
      await save();
      showToast('Saved');
      await refresh(qc);
    } catch (e) {
      setFailure(failText(e, fallback));
    }
    setBusy(false);
  };
  return { busy, failure, clearFailure: () => setFailure(null), run };
}

function TrainingForm({ saved, isMobile }: { saved: RequiredTraining; isMobile: boolean }) {
  const ids = useId();
  const [amount, setAmount] = useState(senInput(saved.allowanceSen));
  const [min, setMin] = useState(String(saved.minOptional));
  const [courses, setCourses] = useState<CourseDraft[]>(() => saved.courses.map(c => ({ key: c.id, id: c.id, name: c.name, mandatory: c.mandatory })));
  const saver = useSaver('Couldn’t save the training. Check it before trying again.');

  const edit = (next: CourseDraft[]) => { setCourses(next); saver.clearFailure(); };
  const optionalCount = courses.filter(c => !c.mandatory).length;
  // No optional courses: none can be needed, and the box shows 0 (off).
  const minUsed = optionalCount === 0 ? '0' : min;
  const amountWrong = amountProblem(amount, 0, 'Enter the allowance.');
  const problem = amountWrong ?? coursesProblem(courses, minUsed);
  const missing = !!problem && (amount.trim() === '' || amountUnfinished(amount) || minUsed.trim() === '' || courses.some(c => !c.name.trim()));

  const save = () => {
    const sen = senOf(amount);
    if (problem || sen === null) return;
    void saver.run(() => saveRequiredTraining({
      allowanceSen: sen, minOptional: Number(minUsed.trim()),
      courses: courses.map(c => ({ ...(c.id ? { id: c.id } : {}), name: c.name.trim(), mandatory: c.mandatory })),
    }));
  };

  return (
    <FormCard title="Required training" isMobile={isMobile} onSubmit={save}>
      <div>
        <label htmlFor={`${ids}-amount`} style={labelStyle}>Allowance per semester</label>
        <MoneyBox id={`${ids}-amount`} value={amount} onChange={v => { setAmount(v); saver.clearFailure(); }} isMobile={isMobile}
          width={isMobile ? undefined : 160} invalid={!!amountWrong && !amountUnfinished(amount) && amount.trim() !== ''} />
      </div>

      <div>
        <span style={labelStyle}>Courses</span>
        {courses.length === 0 ? (
          <p style={{ margin: '0 0 8px', fontSize: 13, color: HR.muted }}>No courses yet.</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: '0 0 8px', padding: 0, display: 'grid', gap: 8 }}>
            {courses.map((c, i) => (
              <li key={c.key} style={isMobile ? { display: 'grid', gap: 4 } : { display: 'flex', alignItems: 'center', gap: 8 }}>
                <input aria-label={`Course ${i + 1} name`} value={c.name} placeholder="Course name" autoComplete="off"
                  onChange={e => edit(courses.map(x => (x.key === c.key ? { ...x, name: e.target.value } : x)))}
                  style={{ ...fieldStyle(isMobile), flex: '1 1 auto', minWidth: 0 }} />
                {/* Kind and the row's buttons: one line under the name on a phone, beside it on a desktop. */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '0 0 auto' }}>
                  <div style={{ flex: isMobile ? '1 1 auto' : '0 0 auto', minWidth: 0, marginRight: 4 }}>
                    <Segmented label={`Course ${i + 1} kind`} fit={!isMobile} height={isMobile ? 44 : 32} options={KIND_CHOICES}
                      isOn={k => (k === 'mandatory') === c.mandatory}
                      onPick={k => edit(courses.map(x => (x.key === c.key ? { ...x, mandatory: k === 'mandatory' } : x)))} />
                  </div>
                  <IconButton icon={faArrowUp} label="Move up" disabled={i === 0} isMobile={isMobile} onClick={() => edit(moved(courses, i, -1))} />
                  <IconButton icon={faArrowDown} label="Move down" disabled={i === courses.length - 1} isMobile={isMobile} onClick={() => edit(moved(courses, i, 1))} />
                  <IconButton icon={faTrash} label="Remove course" danger isMobile={isMobile} onClick={() => edit(courses.filter(x => x.key !== c.key))} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <AddButton text="Add course" isMobile={isMobile} onClick={() => edit([...courses, { key: newKey(), name: '', mandatory: true }])} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, color: HR.strong }}>
        <label htmlFor={`${ids}-min`} style={{ fontWeight: 600 }}>At least</label>
        <input id={`${ids}-min`} inputMode="numeric" autoComplete="off" value={minUsed} readOnly={optionalCount === 0}
          aria-disabled={optionalCount === 0 || undefined} onChange={e => { if (optionalCount === 0) return; setMin(e.target.value); saver.clearFailure(); }}
          style={{
            ...fieldStyle(isMobile), width: 72, textAlign: 'center', fontVariantNumeric: 'tabular-nums',
            ...(optionalCount === 0 ? { background: '#f1f5f9', color: HR.muted, cursor: 'default' } : {}),
          }} />
        <span>{optionalCount === 0 ? 'No optional courses' : optionalCount === 1 ? 'of the 1 optional course' : `of the ${optionalCount} optional courses`}</span>
      </div>

      <SaveRow problem={problem} missing={missing} failure={saver.failure} busy={saver.busy} isMobile={isMobile} />
    </FormCard>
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

function AddButton({ text, onClick, isMobile }: { text: string; onClick: () => void; isMobile: boolean }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 32, padding: 0, border: 'none', background: 'none',
      color: HR.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', justifySelf: 'start',
    }}>
      <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} />{text}
    </button>
  );
}
