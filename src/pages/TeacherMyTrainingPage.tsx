import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faChalkboardUser, faChevronRight, faCircleExclamation, faGraduationCap, faRocket } from '@fortawesome/free-solid-svg-icons';
import { fetchMyTraining, recordTrainingGiven, trainingKey, type TrainingItem } from '../api/sop-observations.js';
import { externalTrainingKey, fetchExternalTraining } from '../api/externalTraining.js';
import { ON_RETURN } from '../api/refresh.js';
import { cardWords } from './externalTraining/staffTrainingWords.js';
import FormModal from '../components/common/FormModal.js';
import SegmentedControl, { type Segment } from '../components/common/SegmentedControl.js';
import { useToast } from '../components/common/Toast.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { useDelayedFlag } from '../hooks/useDelayedFlag.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { STAFF, STAFF_CARD, STAFF_H1, STAFF_RADIUS } from '../components/common/staffTheme.js';
import { RefreshFailedLine, StaffStateCard, StaffStatePill } from '../components/common/StaffStateCard.js';
import { myOnboardingQuery } from './staffOnboarding/MyOnboardingPanel.js';
import { useOthersStaffApp } from '../hooks/useOthersStaffApp.js';
import { viewedStaffId } from '../utils/staffAppWindow.js';
import { ViewOnlyBand } from './rewards/rewardsUi.js';
import { useStaffName } from './staffApp/OthersAppOnly.js';
import {
  TRAINING_STATUS, showsOnboarding, sortTraining, todayDay, trainedOnProblem, type TrainingTab,
} from './teacherHome/myTraining.js';

const C = {
  card: STAFF.card, text: STAFF.plum, sub: STAFF.ink, muted: STAFF.dusk, accent: STAFF.violet,
  accentText: STAFF.violetText, accentSoft: STAFF.lilac, green: '#047857', greenSoft: '#DCFCE7',
  amber: STAFF.amberText, amberSoft: STAFF.amberBg, hairline: STAFF.hairline,
};
/** A finished onboarding's track fill. */
const DONE_FILL = '#16A34A';
/** The training read, as the list uses it. */
type TrainingQuery = ReturnType<typeof useQuery<Awaited<ReturnType<typeof fetchMyTraining>>>>;
/** The content column on a wide screen (the staff app is a phone app first). */
const CONTENT_MAX = 640;
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const retryButton: React.CSSProperties = {
  minHeight: 44, padding: '0 8px', border: 'none', background: 'none', fontFamily: 'inherit', fontSize: 14, fontWeight: 800,
  color: C.accentText, cursor: 'pointer',
};

/** Training rows: the hairline inset 16 from the left after the first, and a lilac tint on hover, only where there is hover. */
const ROW_CSS = `.kc-train-rule{position:relative}.kc-train-rule::before{content:'';position:absolute;top:0;left:16px;right:0;height:1px;background:${C.hairline}}@media (hover: hover){.kc-train-row:hover{background:${STAFF.lilacSoft}!important}}`;

/**
 * Teacher app → My training: a new joiner's onboarding (while they're onboarding, with tasks of their own), the SOP
 * observations they're being trained on (Trainee) and who they're training (Trainer).
 */
export default function TeacherMyTrainingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const training = useQuery({ queryKey: trainingKey(id), queryFn: () => fetchMyTraining(id) });
  // Shares the onboarding panel's copy (same key and options).
  const onboarding = useQuery(myOnboardingQuery(id));
  const onboardingLoad = useFailedLoad(onboarding);
  // External training (ADR 0095 §8): this semester's summary for the card; no card without a live course (BR-TRN-25).
  // Read only as the person: their own app, or a View Staff App window of theirs (the server answers as them). A manager
  // opening someone else's My training elsewhere gets no card — the server would refuse the read (ADR 0095 §8).
  const readsAsPerson = !useOthersStaffApp(id) || viewedStaffId() === id;
  const external = useQuery({ queryKey: externalTrainingKey(id), queryFn: () => fetchExternalTraining(id), enabled: !!id && readsAsPerson, ...ON_RETURN });
  const externalLoad = useFailedLoad(external);
  // Both failing say so once, with one Retry for both.
  const checksLoad = useFailedLoad(onboarding, external);
  const externalCard = external.data ? cardWords(external.data.summary) : null;
  /** The training a trainer is recording as given (the sheet is open for it). */
  const [recording, setRecording] = useState<TrainingItem | null>(null);
  // Someone else's app (View Staff App): their training, read-only — "Record training given" would record it as the
  // viewer (user, 2026-12-28).
  const others = useOthersStaffApp(id);
  const name = useStaffName(id, others);

  // Two segments only: a new joiner's onboarding is training they receive, so it sits on Trainee, above their SOP
  // training (user, 2026-12-28). An old ?tab=onboarding link opens Trainee.
  const tab: TrainingTab = params.get('tab') === 'trainer' ? 'trainer' : 'trainee';
  const withOnboarding = tab === 'trainee' && showsOnboarding(onboarding.data);
  const withExternal = tab === 'trainee' && !!externalCard;
  const notChecked = [onboardingLoad.failed && 'onboarding', externalLoad.failed && 'external training'].filter(Boolean).join(' and ');
  const openCount = (list: TrainingItem[] | undefined) => {
    const n = (list ?? []).filter(i => i.status !== 'CERTIFIED').length;
    return n > 0 ? n : undefined;
  };
  const segments: Segment<TrainingTab>[] = [
    { key: 'trainee', label: 'Trainee', count: openCount(training.data?.asTrainee) },
    { key: 'trainer', label: 'Trainer', count: openCount(training.data?.asTrainer) },
  ];
  // Replace keeps the entry's state, so a page reached through the old My onboarding address still goes back to Home.
  const choose = (key: TrainingTab) => setParams(p => { p.set('tab', key); return p; }, { replace: true, state });

  return (
    <div style={{ padding: `${TEACHER_CONTENT_TOP} 16px 32px`, minHeight: '100%', color: C.sub }}>
      <div style={{ maxWidth: CONTENT_MAX, margin: '0 auto' }}>
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4 }}>My training</h1>
        <div style={{ marginBottom: 16 }}>
          <SegmentedControl tone="staff" segments={segments} value={tab} onChange={choose} ariaLabel="My training" />
        </div>
        {others && <ViewOnlyBand name={name} preview={false} text={`Viewing ${name ? `${name}’s` : 'their'} training. Only ${name ?? 'they'} can record training given.`} />}
        {/* Failed with nothing to show: SOP training works as ever; onboarding waits for a Retry. */}
        {tab === 'trainee' && notChecked && (
          <p role="alert" style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 14, color: C.sub }}>
            <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 13, color: C.amber }} />
            Couldn’t check your {notChecked}.
            <button type="button" aria-disabled={checksLoad.retrying || undefined} onClick={checksLoad.retrying ? undefined : checksLoad.retry}
              className="kc-press-text" style={checksLoad.retrying ? { ...retryButton, color: C.muted, cursor: 'default' } : retryButton}>
              {checksLoad.retrying ? 'Trying again…' : 'Retry'}
            </button>
          </p>
        )}
        {/* A new joiner's onboarding, then their external training: cards above their SOP training (user, 2026-12-28). */}
        {(withOnboarding || withExternal) && (
          <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {withOnboarding && onboarding.data && <OnboardingRow teacherId={id} groups={onboarding.data.groups} />}
            {withExternal && externalCard && (
              <SummaryCard icon={faGraduationCap} title="External training" count={externalCard.count} finished={externalCard.finished}
                share={externalCard.share} line={externalCard.line} to={`/teachers/${id}/my-training/external`} ariaLabel={externalCard.ariaLabel} />
            )}
          </ul>
        )}
        <TrainingList asTrainer={tab === 'trainer'} q={training} onRecord={others ? null : setRecording} />
      </div>
      {recording && !others && <RecordTrainingSheet teacherId={id} item={recording} onClose={() => setRecording(null)} />}
      <style>{ROW_CSS}</style>
    </div>
  );
}

/** Trainee or Trainer: loading, the error with Retry, nothing yet, or the list (one card, inset hairlines). */
function TrainingList({ asTrainer, q, onRecord }: {
  /** Null in someone else's app: nothing to record there. */
  asTrainer: boolean; onRecord: ((i: TrainingItem) => void) | null;
  q: TrainingQuery;
}) {
  const slow = useDelayedFlag(q.isPending);
  const load = useFailedLoad(q);
  if (load.failed) {
    return (
      <StaffStateCard tone="error" role="alert" title="Couldn’t load your training." body="Check your connection and try again.">
        <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
      </StaffStateCard>
    );
  }
  if (!q.data) return slow ? <LoadingSpinner label="Loading your training" /> : null;
  const items = sortTraining(asTrainer ? q.data.asTrainer : q.data.asTrainee);
  // A failed refresh keeps the rows, with this line above them.
  const refreshFailed = q.isError && (
    <div style={{ marginBottom: 12 }}>
      <RefreshFailedLine what="your training" onRetry={() => void q.refetch()} busy={q.isFetching} />
    </div>
  );
  if (items.length === 0) {
    return (
      <>
        {refreshFailed}
        <StaffStateCard icon={faChalkboardUser} title={asTrainer ? 'No one to train yet' : 'No training yet'}
          body={asTrainer ? 'When you’re made someone’s trainer for an SOP, it shows here.' : 'SOP training you’re given shows here.'} />
      </>
    );
  }
  return (
    <>
      {refreshFailed}
      <ul style={{ ...STAFF_CARD, listStyle: 'none', margin: 0, padding: 0 }}>
        {items.map((i, n) => <TrainingRow key={i.id} item={i} asTrainer={asTrainer} divider={n > 0} onRecord={onRecord && (() => onRecord(i))} />)}
      </ul>
    </>
  );
}

/**
 * The onboarding checklist as a card above the SOP training, set apart from them (user, 2026-12-28): a violet card with
 * its own icon and a progress bar. Tapping it opens the checklist.
 */
function OnboardingRow({ teacherId, groups }: { teacherId: string; groups: { tasks: { done: boolean }[] }[] }) {
  const tasks = groups.flatMap(g => g.tasks);
  const done = tasks.filter(t => t.done).length;
  const finished = done === tasks.length;
  const left = tasks.length - done;
  return (
    <SummaryCard icon={faRocket} title="Onboarding" count={finished ? 'Done' : `${done} of ${tasks.length} done`} finished={finished}
      share={tasks.length ? done / tasks.length : 0} line={finished ? 'All tasks ticked' : `${left} ${left === 1 ? 'task' : 'tasks'} to do`}
      to={`/teachers/${teacherId}/my-training/onboarding`} ariaLabel={`Onboarding, ${done} of ${tasks.length} done`} />
  );
}

/**
 * A programme on Trainee, set apart from the SOP rows (onboarding, external training): white, the one filled violet tile,
 * its title and count, a bar, and a line. With no count (only optional courses) there is no bar either.
 */
function SummaryCard({ icon, title, count, finished, share, line, to, ariaLabel }: {
  icon: IconDefinition; title: string;
  /** "1 of 3 done" / "Done"; null: no count and no bar. */
  count: string | null; finished: boolean;
  /** The bar's share done, 0–1; null: no bar. */
  share: number | null;
  line: string; to: string; ariaLabel: string;
}) {
  return (
    <li>
      <Link to={to} aria-label={ariaLabel} className="kc-press-row kc-focus-in" style={{
        display: 'flex', alignItems: 'center', gap: 14, textDecoration: 'none', color: 'inherit', WebkitTapHighlightColor: 'transparent',
        background: C.card, borderRadius: STAFF_RADIUS.banner, padding: 16,
      }}>
        <span aria-hidden style={{
          width: 44, height: 44, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: C.accent, color: '#fff', fontSize: 18,
        }}>
          <FontAwesomeIcon icon={icon} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 800, color: C.text }}>{title}</span>
            {count && (
              <span style={{ fontSize: 13, fontWeight: 700, color: finished ? C.green : C.accentText, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {count}
              </span>
            )}
          </span>
          {/* The shared track: a nub for any progress, empty for none. The count says it, so it's hidden. */}
          {share !== null && (
            <span aria-hidden style={{ display: 'block', height: 8, borderRadius: STAFF_RADIUS.pill, background: STAFF.track, marginTop: 8, overflow: 'hidden' }}>
              <span style={{ display: 'block', height: '100%', width: `${Math.round(share * 100)}%`, minWidth: share > 0 ? 8 : 0, borderRadius: STAFF_RADIUS.pill, background: finished ? DONE_FILL : C.accent }} />
            </span>
          )}
          <span style={{ display: 'block', fontSize: 13, color: C.muted, marginTop: share !== null ? 6 : 2 }}>{line}</span>
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron, flexShrink: 0 }} />
      </Link>
    </li>
  );
}

/** One SOP training in the list: opens its guide; a trainer's waiting one has "Record training given" under it. */
function TrainingRow({ item: i, asTrainer, divider, onRecord }: { item: TrainingItem; asTrainer: boolean; divider: boolean; onRecord: (() => void) | null }) {
  const { isMobile } = useIsMobile();
  const toRecord = asTrainer && i.status === 'PENDING_TRAINER' && !!onRecord;
  const st = TRAINING_STATUS[i.status];
  const tone = st.done ? { fg: C.green, bg: C.greenSoft } : { fg: C.amber, bg: C.amberSoft };
  const who = asTrainer ? `Trainee: ${i.teacherName}` : i.trainerName ? `Trainer: ${i.trainerName}` : 'No trainer yet';
  return (
    <li className={divider ? 'kc-train-rule' : undefined}>
      {/* Opens the SOP's guide (in the teacher app) — the steps being trained. */}
      <Link to={`/operations/sops/${i.sopTemplateId}?app=teacher`} className="kc-train-row kc-press-row kc-focus-in" style={{
        display: 'block', boxSizing: 'border-box', minHeight: isMobile ? 64 : 56, padding: '14px 16px', textDecoration: 'none', color: 'inherit',
        WebkitTapHighlightColor: 'transparent',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.3, color: C.text }}>{i.sopTitle}</span>
          {/* The status in words and colour together. */}
          <span style={{
            flexShrink: 0, display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 8px', borderRadius: STAFF_RADIUS.pill,
            fontSize: 12, fontWeight: 700, background: tone.bg, color: tone.fg, whiteSpace: 'nowrap',
          }}>
            {asTrainer ? st.trainer : st.trainee}
          </span>
          {/* It opens the guide, so it says so, as the other tappable rows. */}
          <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ flexShrink: 0, alignSelf: 'center', fontSize: 12, color: STAFF.chevron }} />
        </div>
        <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
          {who} · {st.done && i.assessorAt ? `Certified ${fmtDate(i.assessorAt)}` : `Since ${fmtDate(i.createdAt)}`}
        </div>
      </Link>
      {/* The trainer's part: say they've given it — then the assessor marks each step. The row's own action, not the page's primary. */}
      {toRecord && (
        <div style={{ padding: '0 16px 14px' }}>
          <button type="button" onClick={onRecord!} className="kc-press" style={{
            width: '100%', minHeight: 44, border: 'none', borderRadius: STAFF_RADIUS.pill, cursor: 'pointer', fontFamily: 'inherit',
            fontSize: 15, fontWeight: 800, background: C.accentSoft, color: C.accentText,
          }}>
            Record training given
          </button>
        </div>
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
    <FormModal title="Record training given" subtitle={`${item.sopTitle} · Trainee: ${item.teacherName}`} onClose={onClose} width={420} accent={C.accentText}
      primary={{ label: 'Record', onClick: () => save.mutate(), busy: save.isPending, disabled: !!problem, hint: problem ?? undefined }}>
      <label htmlFor="trained-on" style={{ display: 'block', fontSize: 13, fontWeight: 700, color: C.sub, marginBottom: 4 }}>Day you gave the training</label>
      <input id="trained-on" type="date" value={day} max={today} onChange={e => setDay(e.target.value)}
        style={{ width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '8px 12px', border: `1px solid ${STAFF.outline}`, borderRadius: STAFF_RADIUS.tile, fontSize: 16, fontFamily: 'inherit', color: C.text }} />
      <p style={{ margin: '8px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.5 }}>Next, an assessor watches {item.teacherName} and marks each step.</p>
      {save.error && <p role="alert" style={{ margin: '8px 0 0', color: STAFF.errorText, fontSize: 14 }}>{(save.error as Error).message}</p>}
    </FormModal>
  );
}
