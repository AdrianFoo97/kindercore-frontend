import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import RowSwitch from '../../components/common/RowSwitch.js';
import { useToast } from '../../components/common/Toast.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import {
  fetchGrowMyPay, growMyPayKey, invalidateGrowMyPay, saveGrowCard,
  type GrowCardBase, type GrowCardKey, type GrowCards, type GrowMyPay,
} from '../../api/growMyPay.js';
import { amountProblem, amountUnfinished, senInput, senOf } from '../medicalClaims/claimWords.js';
import { MoneyBox, failText, fieldStyle } from '../medicalClaims/claimUi.js';
import { HR, SaveRow, labelStyle } from '../payIncentives/payIncentivesUi.js';
import { ConditionsList, FromLine, GrowCard, TiersEditor, WordsFields, newKey } from './growMyPayFields.js';
import {
  appraisalProblem, conditionsProblem, rateInput, textProblem, tiersOf, tiersProblem,
  type LineDraft, type TextDraft, type TierDraft,
} from './growWords.js';

// Settings → Compensation & Benefits → Grow my pay: the six "Ways your earnings can grow" cards staff see in My pay, in
// their order. Each card: whether it shows, its words, and the numbers not set anywhere else — each with its own Save
// (the switch saves with it). Off keeps every field editable. Figures set elsewhere (salaries, level amounts, the
// training allowance and qualification tiers) say where, with a link.

const TITLE = 'Grow my pay';
const SAVE_FAILED = 'Couldn’t save the card. Try again.';

/** The card titles staff see (read-only here). */
const TITLES: Record<GrowCardKey, string> = {
  promotion: 'Get promoted to the next position',
  level: 'Level up within their position',
  trainingDay: 'Attend approved training',
  enrolment: 'Enrol new student with full payment',
  requiredTraining: 'Complete all required training',
  qualification: 'Earn a qualification',
};

const link = (to: string, text: string) => <Link to={to} style={{ color: HR.accentText, fontWeight: 600 }}>{text}</Link>;
const PAYROLL = '/settings/hr';
const MISSIONS = '/settings/career-missions';
const TIER_MARKS = '/settings/score-bands';
const TRAINING = '/settings/training-qualification';

export default function GrowMyPaySettingsPage() {
  const { isMobile } = useIsMobile();
  const q = useQuery({ queryKey: growMyPayKey, queryFn: fetchGrowMyPay });
  const slow = useDelayedFlag(q.isPending);
  const d = q.data;
  return (
    <div className="m-pad">
      {/* One wrapper: the settings frame sizes the page's top-level children to 1040, so the cards keep their 760 inside it. */}
      <div>
        <h1>{TITLE}</h1>
        {d ? (
          // Each keyed by what's saved, so a fresh copy from the server starts that card's form again (the others keep theirs).
          <>
            <PromotionForm key={JSON.stringify(d.cards.promotion)} data={d} isMobile={isMobile} />
            <WordsOnlyForm key={`level-${JSON.stringify(d.cards.level)}`} card="level" data={d} isMobile={isMobile}>
              <FromLine>Level amounts come from {link(PAYROLL, 'Payroll')}.</FromLine>
              <FromLine>+1 level at the Performer mark, +2 at the High Performer mark ({link(TIER_MARKS, 'Appraisal tiers')}).</FromLine>
            </WordsOnlyForm>
            <TrainingDayForm key={JSON.stringify(d.cards.trainingDay)} data={d} isMobile={isMobile} />
            <EnrolmentForm key={JSON.stringify(d.cards.enrolment)} data={d} isMobile={isMobile} />
            <WordsOnlyForm key={`required-${JSON.stringify(d.cards.requiredTraining)}`} card="requiredTraining" data={d} isMobile={isMobile}>
              <FromLine>The allowance and courses come from {link(TRAINING, 'Training & qualification')}.</FromLine>
            </WordsOnlyForm>
            <WordsOnlyForm key={`qualification-${JSON.stringify(d.cards.qualification)}`} card="qualification" data={d} isMobile={isMobile}>
              <FromLine>The tiers come from {link(TRAINING, 'Training & qualification')}.</FromLine>
            </WordsOnlyForm>
          </>
        ) : q.isError ? (
          <p role="alert" style={{ margin: 0, fontSize: 13, color: HR.text, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            Couldn’t load the cards.
            <button type="button" onClick={() => void q.refetch()} style={{
              minHeight: isMobile ? 44 : 28, border: 'none', background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: HR.accent, cursor: 'pointer',
            }}>Try again</button>
          </p>
        ) : slow && <LoadingSpinner />}
      </div>
    </div>
  );
}

/** Saves one card; the answer (all six) replaces the cached copy, so only that card's form starts again. */
function useCardSaver() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = async <K extends GrowCardKey>(card: K, body: GrowCards[K]) => {
    if (busy) return;
    setBusy(true); setFailure(null);
    try {
      const saved = await saveGrowCard(card, body);
      qc.setQueryData<GrowMyPay>(growMyPayKey, saved);
      showToast('Saved');
      void invalidateGrowMyPay(qc);
    } catch (e) {
      setFailure(failText(e, SAVE_FAILED));
    }
    setBusy(false);
  };
  return { busy, failure, clearFailure: () => setFailure(null), run };
}

/** The switch and the words every card has, as typed. */
function useBase(saved: GrowCardBase, defaults: { description: string; note: string }, clearFailure: () => void) {
  const [enabled, setEnabled] = useState(saved.enabled);
  const [words, setWords] = useState<TextDraft>({ description: saved.description ?? defaults.description, note: saved.note ?? defaults.note });
  return {
    enabled, words,
    setEnabled: (on: boolean) => { setEnabled(on); clearFailure(); },
    setWords: (next: TextDraft) => { setWords(next); clearFailure(); },
    /** What's sent: the text as typed, trimmed (the server stores null where it's the default). */
    body: (): GrowCardBase => ({ enabled, description: words.description.trim(), note: words.note.trim() }),
    ...textProblem(words),
  };
}

const linesOf = (saved: string[] | null, defaults: string[]): LineDraft[] => (saved ?? defaults).map(text => ({ key: newKey(), text }));

function WordsOnlyForm({ card, data, isMobile, children }: {
  card: 'level' | 'requiredTraining' | 'qualification'; data: GrowMyPay; isMobile: boolean; children: React.ReactNode;
}) {
  const saver = useCardSaver();
  const base = useBase(data.cards[card], data.defaults[card], saver.clearFailure);
  const save = () => { if (!base.problem) void saver.run(card, base.body()); };
  return (
    <GrowCard title={TITLES[card]} enabled={base.enabled} onEnabled={base.setEnabled} isMobile={isMobile} onSubmit={save}>
      <WordsFields value={base.words} defaults={data.defaults[card]} onChange={base.setWords} isMobile={isMobile} />
      {children}
      <SaveRow problem={base.problem} missing={base.missing} failure={saver.failure} busy={saver.busy} isMobile={isMobile} />
    </GrowCard>
  );
}

function PromotionForm({ data, isMobile }: { data: GrowMyPay; isMobile: boolean }) {
  const ids = useId();
  const saved = data.cards.promotion;
  const saver = useCardSaver();
  const base = useBase(saved, data.defaults.promotion, saver.clearFailure);
  const [appraisal, setAppraisal] = useState(String(saved.appraisalRequired));
  const [approval, setApproval] = useState(saved.needsSupervisorApproval);
  const appraisalWrong = appraisalProblem(appraisal);
  const problem = base.problem ?? appraisalWrong;
  const missing = base.problem ? base.missing : appraisal.trim() === '';
  const save = () => {
    if (problem) return;
    void saver.run('promotion', { ...base.body(), appraisalRequired: Number(appraisal.trim()), needsSupervisorApproval: approval });
  };
  return (
    <GrowCard title={TITLES.promotion} enabled={base.enabled} onEnabled={base.setEnabled} isMobile={isMobile} onSubmit={save}>
      <WordsFields value={base.words} defaults={data.defaults.promotion} onChange={base.setWords} isMobile={isMobile} />
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: isMobile ? 16 : 32, flexWrap: 'wrap' }}>
        <div>
          <label htmlFor={`${ids}-appraisal`} style={labelStyle}>Average appraisal needed</label>
          <PercentBox id={`${ids}-appraisal`} value={appraisal} isMobile={isMobile} invalid={!!appraisalWrong && appraisal.trim() !== ''}
            onChange={v => { setAppraisal(v); saver.clearFailure(); }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: isMobile ? 44 : 36 }}>
          <span aria-hidden onClick={() => { setApproval(!approval); saver.clearFailure(); }}
            style={{ fontSize: 13, fontWeight: 600, color: HR.strong, cursor: 'pointer', userSelect: 'none' }}>Needs supervisor approval</span>
          <RowSwitch on={approval} label="Needs supervisor approval" onChange={on => { setApproval(on); saver.clearFailure(); }} />
        </div>
      </div>
      <FromLine>Salaries come from {link(PAYROLL, 'Payroll')}, missions from {link(MISSIONS, 'Career missions')}.</FromLine>
      <SaveRow problem={problem} missing={missing} failure={saver.failure} busy={saver.busy} isMobile={isMobile} />
    </GrowCard>
  );
}

function PercentBox({ id, value, onChange, isMobile, invalid }: { id: string; value: string; onChange: (v: string) => void; isMobile: boolean; invalid: boolean }) {
  return (
    <div style={{ position: 'relative', width: 96 }}>
      <input id={id} inputMode="numeric" autoComplete="off" value={value} aria-invalid={invalid || undefined} onChange={e => onChange(e.target.value)}
        style={{ ...fieldStyle(isMobile), width: '100%', paddingRight: 28, textAlign: 'right', fontVariantNumeric: 'tabular-nums', ...(invalid ? { borderColor: HR.red } : {}) }} />
      <span aria-hidden style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: isMobile ? 16 : 14, color: HR.muted }}>%</span>
    </div>
  );
}

function TrainingDayForm({ data, isMobile }: { data: GrowMyPay; isMobile: boolean }) {
  const ids = useId();
  const saved = data.cards.trainingDay;
  const saver = useCardSaver();
  const base = useBase(saved, data.defaults.trainingDay, saver.clearFailure);
  const [perDay, setPerDay] = useState(senInput(saved.perDaySen));
  // Blank or 0 = no drive bonus.
  const [bonus, setBonus] = useState(saved.driveBonusSen ? senInput(saved.driveBonusSen) : '');
  const [lines, setLines] = useState<LineDraft[]>(() => linesOf(saved.conditions, data.defaults.trainingDayConditions));
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); saver.clearFailure(); };

  const perDayWrong = amountProblem(perDay, 1, 'Enter the allowance a day.');
  const bonusWrong = bonus.trim() === '' ? null : amountProblem(bonus, 0, '');
  const linesWrong = conditionsProblem(lines);
  const problem = base.problem ?? perDayWrong ?? bonusWrong ?? linesWrong;
  const missing = base.problem ? base.missing
    : perDayWrong ? perDay.trim() === '' || amountUnfinished(perDay)
    : bonusWrong ? amountUnfinished(bonus)
    : !!linesWrong && lines.some(l => l.text.trim() === '');

  const save = () => {
    const perDaySen = senOf(perDay);
    if (problem || perDaySen === null) return;
    void saver.run('trainingDay', {
      ...base.body(), perDaySen, driveBonusSen: bonus.trim() === '' ? 0 : senOf(bonus) ?? 0, conditions: lines.map(l => l.text.trim()),
    });
  };
  return (
    <GrowCard title={TITLES.trainingDay} enabled={base.enabled} onEnabled={base.setEnabled} isMobile={isMobile} onSubmit={save}>
      <WordsFields value={base.words} defaults={data.defaults.trainingDay} onChange={base.setWords} isMobile={isMobile} />
      <div style={{ display: 'flex', gap: isMobile ? 16 : 32, flexWrap: 'wrap' }}>
        <div>
          <label htmlFor={`${ids}-day`} style={labelStyle}>Allowance a day</label>
          <MoneyBox id={`${ids}-day`} value={perDay} onChange={edit(setPerDay)} isMobile={isMobile} width={160}
            invalid={!!perDayWrong && perDay.trim() !== '' && !amountUnfinished(perDay)} />
        </div>
        <div>
          <label htmlFor={`${ids}-bonus`} style={labelStyle}>Drive bonus a trip</label>
          <MoneyBox id={`${ids}-bonus`} value={bonus} onChange={edit(setBonus)} isMobile={isMobile} width={160}
            invalid={!!bonusWrong && !amountUnfinished(bonus)} />
        </div>
      </div>
      <ConditionsList lines={lines} onChange={edit(setLines)} isMobile={isMobile} />
      <SaveRow problem={problem} missing={missing} failure={saver.failure} busy={saver.busy} isMobile={isMobile} />
    </GrowCard>
  );
}

function EnrolmentForm({ data, isMobile }: { data: GrowMyPay; isMobile: boolean }) {
  const saved = data.cards.enrolment;
  const saver = useCardSaver();
  const base = useBase(saved, data.defaults.enrolment, saver.clearFailure);
  const [tiers, setTiers] = useState<TierDraft[]>(() => saved.tiers.map(t => ({ key: newKey(), enrolments: String(t.enrolments), rate: rateInput(t.ratePct) })));
  const [lines, setLines] = useState<LineDraft[]>(() => linesOf(saved.conditions, data.defaults.enrolmentConditions));
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); saver.clearFailure(); };

  const tiersWrong = tiersProblem(tiers);
  const linesWrong = conditionsProblem(lines);
  const problem = base.problem ?? tiersWrong.problem ?? linesWrong;
  const missing = base.problem ? base.missing : tiersWrong.problem ? tiersWrong.missing : !!linesWrong && lines.some(l => l.text.trim() === '');

  const save = () => {
    if (problem) return;
    void saver.run('enrolment', { ...base.body(), tiers: tiersOf(tiers), conditions: lines.map(l => l.text.trim()) });
  };
  return (
    <GrowCard title={TITLES.enrolment} enabled={base.enabled} onEnabled={base.setEnabled} isMobile={isMobile} onSubmit={save}>
      <WordsFields value={base.words} defaults={data.defaults.enrolment} onChange={base.setWords} isMobile={isMobile} />
      <TiersEditor tiers={tiers} onChange={edit(setTiers)} isMobile={isMobile} />
      <ConditionsList lines={lines} onChange={edit(setLines)} isMobile={isMobile} />
      <SaveRow problem={problem} missing={missing} failure={saver.failure} busy={saver.busy} isMobile={isMobile} />
    </GrowCard>
  );
}
