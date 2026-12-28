import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChalkboardUser, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { fetchMyTraining, recordTrainingGiven, trainingKey, type TrainingItem } from '../api/sop-observations.js';
import FormModal from '../components/common/FormModal.js';
import SegmentedControl, { type Segment } from '../components/common/SegmentedControl.js';
import { useToast } from '../components/common/Toast.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { useDelayedFlag } from '../hooks/useDelayedFlag.js';
import MyOnboardingPanel, { myOnboardingQuery } from './staffOnboarding/MyOnboardingPanel.js';
import { useOthersStaffApp } from '../hooks/useOthersStaffApp.js';
import { ViewOnlyBand } from './rewards/rewardsUi.js';
import { useStaffName } from './staffApp/OthersAppOnly.js';
import {
  TRAINING_STATUS, defaultTab, pickTab, showsOnboarding, sortTraining, todayDay, trainedOnProblem, type TrainingTab,
} from './teacherHome/myTraining.js';

const C = {
  bg: '#f8fafc', card: '#ffffff', border: '#e2e8f0', text: '#0f172a', sub: '#334155', muted: '#64748b',
  accent: '#7c3aed', accentSoft: '#f5f3ff', green: '#047857', greenSoft: '#ecfdf5', amber: '#b45309', amberSoft: '#fffbeb',
};
/** The content column on a wide screen (the staff app is a phone app first). */
const CONTENT_MAX = 640;
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const retryButton: React.CSSProperties = {
  minHeight: 44, padding: '0 8px', border: 'none', background: 'none', fontFamily: 'inherit', fontSize: 14, fontWeight: 700,
  color: C.accent, cursor: 'pointer',
};

/**
 * Teacher app → My training: a new joiner's onboarding (while they're onboarding, with tasks of their own), the SOP
 * observations they're being trained on (Trainee) and who they're training (Trainer).
 */
export default function TeacherMyTrainingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const training = useQuery({ queryKey: trainingKey(id), queryFn: () => fetchMyTraining(id) });
  // Shares Home's card copy (same key and options).
  const onboarding = useQuery(myOnboardingQuery(id));
  // The segment it opens on when the address asks for none — worked out once, when the onboarding answer is in, so
  // ticking the last task doesn't swap the segment under the finger.
  const [opening, setOpening] = useState<TrainingTab | null>(() => (onboarding.isPending ? null : defaultTab(onboarding.data)));
  useEffect(() => {
    if (opening === null && !onboarding.isPending) setOpening(defaultTab(onboarding.data));
  }, [opening, onboarding.isPending, onboarding.data]);
  const slow = useDelayedFlag(opening === null);
  /** The training a trainer is recording as given (the sheet is open for it). */
  const [recording, setRecording] = useState<TrainingItem | null>(null);
  // Someone else's app (View Staff App): their training, read-only — "Record training given" would record it as the
  // viewer (user, 2026-12-28).
  const others = useOthersStaffApp(id);
  const name = useStaffName(id, others);

  const tab = opening === null ? null : pickTab(params.get('tab'), opening, onboarding.data);
  const openCount = (list: TrainingItem[] | undefined) => {
    const n = (list ?? []).filter(i => i.status !== 'CERTIFIED').length;
    return n > 0 ? n : undefined;
  };
  const segments: Segment<TrainingTab>[] = [
    ...(showsOnboarding(onboarding.data) ? [{ key: 'onboarding' as const, label: 'Onboarding' }] : []),
    { key: 'trainee', label: 'Trainee', count: openCount(training.data?.asTrainee) },
    { key: 'trainer', label: 'Trainer', count: openCount(training.data?.asTrainer) },
  ];
  // Replace keeps the entry's state, so a page reached through the old My onboarding address still goes back to Home.
  const choose = (key: TrainingTab) => setParams(p => { p.set('tab', key); return p; }, { replace: true, state });

  return (
    <div style={{ padding: `${TEACHER_CONTENT_TOP} 16px 32px`, background: C.bg, minHeight: '100%', fontFamily: 'Nunito, system-ui, sans-serif' }}>
      <div style={{ maxWidth: CONTENT_MAX, margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 16px', paddingLeft: 4, fontSize: 30, fontWeight: 800, color: C.text, letterSpacing: '-0.02em' }}>My training</h1>
        {tab === null ? (slow && <LoadingSpinner label="Loading your training" />) : (
          <>
            {/* Failed with nothing to show: Trainee and Trainer work as ever; Onboarding waits for a Retry. */}
            {onboarding.isError && !onboarding.data && (
              <p role="alert" style={{ margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 14, color: C.sub }}>
                <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 13, color: C.amber }} />
                Couldn’t check your onboarding.
                <button type="button" onClick={() => void onboarding.refetch()} style={retryButton}>Retry</button>
              </p>
            )}
            <div style={{ marginBottom: 16 }}>
              <SegmentedControl segments={segments} value={tab} onChange={choose} ariaLabel="My training" accent={C.accent} />
            </div>
            {/* The Onboarding panel brings its own. */}
            {others && tab !== 'onboarding' && <ViewOnlyBand name={name} preview={false} text={`Viewing ${name ? `${name}’s` : 'their'} training. Only ${name ?? 'they'} can record training given.`} />}
            {tab === 'onboarding' ? <MyOnboardingPanel teacherId={id} /> : (
              <TrainingList asTrainer={tab === 'trainer'} q={training} onRecord={others ? null : setRecording} />
            )}
          </>
        )}
      </div>
      {recording && !others && <RecordTrainingSheet teacherId={id} item={recording} onClose={() => setRecording(null)} />}
    </div>
  );
}

/** Trainee or Trainer: loading, the error with Retry, nothing yet, or the list. */
function TrainingList({ asTrainer, q, onRecord }: {
  /** Null in someone else's app: nothing to record there. */
  asTrainer: boolean; onRecord: ((i: TrainingItem) => void) | null;
  q: { data?: { asTrainee: TrainingItem[]; asTrainer: TrainingItem[] }; isPending: boolean; isError: boolean; refetch: () => unknown };
}) {
  const slow = useDelayedFlag(q.isPending);
  if (!q.data) {
    if (q.isError) {
      return (
        <p role="alert" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 15, color: C.sub }}>
          Couldn’t load your training.
          <button type="button" onClick={() => void q.refetch()} style={retryButton}>Retry</button>
        </p>
      );
    }
    return slow ? <LoadingSpinner label="Loading your training" /> : null;
  }
  const items = sortTraining(asTrainer ? q.data.asTrainer : q.data.asTrainee);
  if (items.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '40px 16px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 16 }}>
        <FontAwesomeIcon icon={faChalkboardUser} style={{ fontSize: 26, color: C.accent }} />
        <p style={{ margin: '12px 0 0', fontSize: 15, fontWeight: 700, color: C.text }}>{asTrainer ? 'No one to train yet' : 'No training yet'}</p>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
          {asTrainer ? 'When you’re made someone’s trainer for an SOP, it shows here.' : 'SOP training you’re given shows here.'}
        </p>
      </div>
    );
  }
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map(i => <TrainingRow key={i.id} item={i} asTrainer={asTrainer} onRecord={onRecord && (() => onRecord(i))} />)}
    </ul>
  );
}

function TrainingRow({ item: i, asTrainer, onRecord }: { item: TrainingItem; asTrainer: boolean; onRecord: (() => void) | null }) {
  const toRecord = asTrainer && i.status === 'PENDING_TRAINER' && !!onRecord;
  const st = TRAINING_STATUS[i.status];
  const tone = st.done ? { fg: C.green, bg: C.greenSoft } : { fg: C.amber, bg: C.amberSoft };
  const who = asTrainer ? `Trainee: ${i.teacherName}` : i.trainerName ? `Trainer: ${i.trainerName}` : 'No trainer yet';
  return (
    <li>
      {/* Opens the SOP's guide (in the teacher app) — the steps being trained. */}
      <Link to={`/operations/sops/${i.sopTemplateId}?app=teacher`} style={{ display: 'block', textDecoration: 'none', color: 'inherit', background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: '12px 14px', WebkitTapHighlightColor: 'transparent' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 800, color: C.text }}>{i.sopTitle}</span>
        <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: tone.bg, color: tone.fg, whiteSpace: 'nowrap' }}>
          {asTrainer ? st.trainer : st.trainee}
        </span>
      </div>
      <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
        {who} · {st.done && i.assessorAt ? `Certified ${fmtDate(i.assessorAt)}` : `Since ${fmtDate(i.createdAt)}`}
      </div>
      </Link>
      {/* The trainer's part: say they've given it — then the assessor marks each step. */}
      {toRecord && (
        <button type="button" onClick={onRecord!} style={{
          marginTop: 6, width: '100%', minHeight: 44, border: 'none', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit',
          fontSize: 14, fontWeight: 800, background: C.accentSoft, color: C.accent,
        }}>
          Record training given
        </button>
      )}
    </li>
  );
}

/** The trainer records the day they gave the training; it then waits for the assessor. */
function RecordTrainingSheet({ teacherId, item, onClose }: { teacherId: string; item: TrainingItem; onClose: () => void }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const today = todayDay();
  const [day, setDay] = useState(today);
  const problem = trainedOnProblem(day, today);
  const save = useMutation({
    mutationFn: () => recordTrainingGiven(teacherId, item.id, day),
    onSuccess: () => { qc.invalidateQueries({ queryKey: trainingKey(teacherId) }); showToast('Training recorded'); onClose(); },
  });
  return (
    <FormModal title="Record training given" subtitle={`${item.sopTitle} · Trainee: ${item.teacherName}`} onClose={onClose} width={420}
      primary={{ label: 'Record', onClick: () => save.mutate(), busy: save.isPending, disabled: !!problem, hint: problem ?? undefined }}>
      <label htmlFor="trained-on" style={{ display: 'block', fontSize: 13, fontWeight: 700, color: C.sub, marginBottom: 4 }}>Day you gave the training</label>
      <input id="trained-on" type="date" value={day} max={today} onChange={e => setDay(e.target.value)}
        style={{ width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '8px 12px', border: `1px solid ${C.border}`, borderRadius: 10, fontSize: 16, fontFamily: 'inherit', color: C.text }} />
      <p style={{ margin: '8px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.5 }}>Next, an assessor watches {item.teacherName} and marks each step.</p>
      {save.error && <p role="alert" style={{ margin: '8px 0 0', color: '#b91c1c', fontSize: 14 }}>{(save.error as Error).message}</p>}
    </FormModal>
  );
}
