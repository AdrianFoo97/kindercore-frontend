import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCircleCheck, faCircleInfo, faCircleXmark, faClock, faEye } from '@fortawesome/free-solid-svg-icons';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { keptValue, myDraftKey, readDraft } from '../../utils/formDrafts.js';
import { useKeptDraft } from '../../hooks/useKeptDraft.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import { PrivateFileViewer } from '../../components/common/PrivateAttachments.js';
import { ApiError } from '../../api/client.js';
import {
  fetchProofFile, fetchTrainingRecord, invalidateTrainingRecord, proofFileKey, saveTrainingRecord, trainingRecordKey,
  type CourseProof, type RecordCourse, type TrainingRecord,
} from '../../api/externalTraining.js';
import type { Semester } from '../../api/payIncentives.js';
import { failText, fieldStyle } from '../medicalClaims/claimUi.js';
import { moneyText, semesterText, trainingProgress } from '../payIncentives/incentiveWords.js';
import { EYEBROW, HR, LoadFailed, RecordBand, SaveRow, SetUpLine, recordCard } from '../payIncentives/payIncentivesUi.js';
import { useStaffAccess } from '../teachers/staffAccess.js';
import {
  ONCE_ONLY, OWN_TRAINING, PROOF_NO_LONGER_WAITING, REMOVED_FROM_LIST, UNTICK_PROOF, proofRejectedText, proofSentText, recordGroups, recordedText, semesterGroupText,
  tickApprovesText, trainingChangedText, yearGroupText,
} from './trainingWords.js';
import { fullDayText } from '../medicalClaims/claimWords.js';
import WaitingProofsCard from './WaitingProofsCard.js';

// The staff record's Training section (external-training.md BR-TRN-11, 17; ADR 0095 §2, §5; the designer's spec §2):
// which courses on the list for the person's position they have Done, for a semester (this one, or one of the 5 before
// it). Whoever records their training ticks and saves (the server checks: trainingRecorder — it never needs pay); on
// their own record everything is shown but off. The allowance line shows only with pay (the server sends it only then).
// Above the courses, the proofs waiting for a decision (WaitingProofsCard); each course says what became of its proof.

const GREEN = '#047857';
const AMBER = '#b45309';

/** The unsaved ticks: for one semester at a time (saving one can change another's Done set — a yearly or once-only
 *  course), with what the page last read as Done for it (`base`, sent with the save so a stale page is refused). */
interface Ticks { semester: Semester; ids: string[]; base: string[] }

const TICKS_FORM = 'training-record';
/** The server's code for a save refused because someone else changed the record (the band); other 409s show their words. */
const RECORD_CHANGED = 'RECORD_CHANGED';
/** Same ids, in any order. */
const sameIds = (a: string[], b: string[]) => {
  const left = new Set(a), right = new Set(b);
  return left.size === right.size && [...left].every(id => right.has(id));
};

/** The ticks moved onto a new Done set: what it made Done is added, what it took off is dropped, the rest kept as ticked. */
function rebasedIds(ticks: Ticks, done: string[]): string[] {
  const added = done.filter(id => !ticks.base.includes(id));
  const taken = ticks.base.filter(id => !done.includes(id));
  return [...new Set([...ticks.ids.filter(id => !taken.includes(id)), ...added])];
}

export default function StaffTrainingSection({ teacherId }: { teacherId: string }) {
  const { isMobile } = useIsMobile();
  const user = useSignedInUser();
  const { opensTrainingSettings } = useStaffAccess();
  const own = (user?.teacherId ?? null) === teacherId;
  // One draft per person, kept until a reload (ADR 0091): leaving for another section of the record and coming back
  // reopens on the semester the ticks are for. Their base is checked against the record when it arrives.
  const draftKey = myDraftKey(teacherId, TICKS_FORM, teacherId);
  const [ticks, setTicks] = useState<Ticks | null>(() => keptValue(readDraft<Ticks>(draftKey, null)) ?? null);
  const { settled } = useKeptDraft(draftKey, ticks, ticks !== null);
  useWarnOnUnload(ticks !== null);
  const dropTicks = () => { settled(); setTicks(null); };
  /** The semester whose unsaved ticks were dropped because its record changed meanwhile — the band names it. */
  const [changedFor, setChangedFor] = useState<Semester | null>(null);
  // null = this semester.
  const [semester, setSemester] = useState<Semester | null>(() => ticks?.semester ?? null);
  const q = useQuery({
    queryKey: trainingRecordKey(teacherId, semester),
    queryFn: () => fetchTrainingRecord(teacherId, semester),
    placeholderData: keepPreviousData,
  });
  const slow = useDelayedFlag(q.isPending);

  /** The record on screen when the recorder's own approval started: the next other one read for that semester shows the
   *  Done set it moved (set before the approval is sent, so a read before its answer counts too; cleared if it fails). */
  const approvingOn = useRef<TrainingRecord | null>(null);
  // Whenever the ticks' semester is read (on opening, and after every refetch), ticks kept against another Done set go —
  // unless the recorder's own approval moved it: then they stay, on the new Done set, with what it made Done ticked too.
  const fresh = q.data && !q.isPlaceholderData ? q.data : null;
  useEffect(() => {
    if (!fresh) return;
    const mark = approvingOn.current;
    const byOwnApproval = !!mark && fresh !== mark && fresh.semester === mark.semester;
    if (byOwnApproval) approvingOn.current = null;
    if (!ticks || ticks.semester !== fresh.semester || sameIds(ticks.base, fresh.doneCourseIds)) return;
    if (byOwnApproval) {
      const ids = rebasedIds(ticks, fresh.doneCourseIds);
      if (sameIds(ids, fresh.doneCourseIds)) { settled(); setTicks(null); } else setTicks({ ...ticks, ids, base: fresh.doneCourseIds });
      return;
    }
    setChangedFor(ticks.semester);
    settled(); setTicks(null);
  }, [fresh, ticks, settled]);

  // Opened from the bell (?proof=): that proof is highlighted if it still waits, else a line says it doesn't (spec §2 B4).
  const [params] = useSearchParams();
  const linked = params.get('proof');
  // Checked once per link, on the first read after it — so approving the linked proof doesn't then call it gone.
  const [linkCheck, setLinkCheck] = useState<{ proofId: string; gone: boolean } | null>(null);
  useEffect(() => {
    if (!linked || !fresh || linkCheck?.proofId === linked) return;
    setLinkCheck({ proofId: linked, gone: !(fresh.waiting ?? []).some(p => p.id === linked) });
  }, [linked, fresh, linkCheck]);
  const linkGone = !!linked && linkCheck?.proofId === linked && linkCheck.gone;

  if (!q.data) {
    return (
      <section aria-label="Training" style={{ ...recordCard(isMobile), minHeight: 200 }}>
        {q.isError ? <LoadFailed text={failText(q.error, 'Couldn’t load the training.')} onRetry={() => void q.refetch()} isMobile={isMobile} />
          : slow && <LoadingSpinner inline label="Loading the training" />}
      </section>
    );
  }
  const d = q.data;
  const current = d.semesters[0] ?? d.semester;
  const ownBandId = `own-training-${teacherId}`;
  const waiting = d.waiting ?? [];
  return (
    <div>
      {own && <RecordBand id={ownBandId} icon={faEye} text={OWN_TRAINING} />}
      {changedFor && <RecordBand live icon={faCircleInfo} text={trainingChangedText(changedFor)} />}
      {linkGone && <RecordBand icon={faCircleInfo} text={PROOF_NO_LONGER_WAITING} />}
      {waiting.length > 0 && (
        <WaitingProofsCard teacherId={teacherId} firstName={d.firstName ?? ''} waiting={waiting} current={current} own={own}
          ownBandId={ownBandId} isMobile={isMobile} highlight={linked && waiting.some(p => p.id === linked) ? linked : null}
          ownApproval={{ started: () => { approvingOn.current = fresh; }, failed: () => { approvingOn.current = null; } }} />
      )}
      <CoursesCard teacherId={teacherId} d={d} current={current} picked={semester ?? current} activeKey={trainingRecordKey(teacherId, semester)}
        own={own} isMobile={isMobile} loading={q.isPlaceholderData} canOpenSettings={opensTrainingSettings}
        ticks={ticks} onTicks={next => { setChangedFor(null); if (next) setTicks(next); else dropTicks(); }}
        onChanged={s => { setChangedFor(s); dropTicks(); }}
        onSemester={s => setSemester(s === current ? null : s)} />
    </div>
  );
}

function CoursesCard({ teacherId, d, current, picked, activeKey, own, isMobile, loading, canOpenSettings, ticks, onTicks, onChanged, onSemester }: {
  teacherId: string; d: TrainingRecord; current: Semester;
  /** The semester asked for — shown in the picker at once, while its record still loads. */
  picked: Semester;
  /** The query key of the record on screen. */
  activeKey: readonly unknown[];
  own: boolean; isMobile: boolean; loading: boolean; canOpenSettings: boolean;
  ticks: Ticks | null;
  /** New unsaved ticks, or null when there are none (saved, discarded, or put back as they were saved). */
  onTicks: (next: Ticks | null) => void;
  /** The server refused a save because the semester's record changed meanwhile: the ticks go, and the band says so. */
  onChanged: (semester: Semester) => void;
  onSemester: (s: Semester) => void;
}) {
  const ids = useId();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const picker = useRef<HTMLSelectElement>(null);
  const mine = ticks?.semester === d.semester ? ticks : null;
  // The box shows the unsaved tick; the status and the allowance line, what's saved.
  const ticked = new Set(mine?.ids ?? d.doneCourseIds);
  const saved = new Set(d.doneCourseIds);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** The semester picked while ticks were unsaved: the question is open until it's answered. */
  const [leavingFor, setLeavingFor] = useState<Semester | null>(null);
  /** The proof whose files are open, with the course it is for. */
  const [viewing, setViewing] = useState<{ proof: CourseProof; courseName: string } | null>(null);
  // Off while a save runs too, so a tick can't land between what's sent and the answer.
  const off = own || loading || busy;

  const toggle = (id: string) => {
    if (off) return;
    setFailure(null);
    const next = new Set(mine?.ids ?? d.doneCourseIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    // Back to what's saved: nothing unsaved.
    onTicks(sameIds([...next], d.doneCourseIds) ? null : { semester: d.semester, ids: [...next], base: mine?.base ?? d.doneCourseIds });
  };

  /** Saves the unsaved ticks; true when they're saved (or there were none). */
  const saveTicks = async (): Promise<boolean> => {
    if (!mine) return true;
    setBusy(true); setFailure(null);
    const chosen = new Set(mine.ids);
    try {
      // History (removed courses) is shown, never saved. The base lets the server refuse a page out of date (409).
      const answer = await saveTrainingRecord(teacherId, mine.semester, d.courses.filter(c => !c.removed && chosen.has(c.id)).map(c => c.id), mine.base);
      // The answer shows at once — before the ticks go, so the boxes never flip back while the record reloads. Every other
      // semester is read again when next picked: this save may have changed its Done set.
      qc.setQueryData(activeKey, answer);
      qc.removeQueries({ queryKey: ['training-records', teacherId], predicate: query => query.queryKey[2] !== activeKey[2] });
      onTicks(null);
      return true;
    } catch (e) {
      // Every 409 drops the ticks; only a colleague's change (RECORD_CHANGED) gets the band, the others the server's words.
      if (e instanceof ApiError && e.status === 409) onTicks(null);
      if (e instanceof ApiError && e.code === RECORD_CHANGED) onChanged(mine.semester);
      else setFailure(failText(e, `Couldn’t save ${semesterText(mine.semester)}. Try again.`));
      return false;
    } finally {
      void invalidateTrainingRecord(qc, teacherId);
      setBusy(false);
    }
  };
  const save = async () => {
    if (off) return;
    // Nothing changed: no request, just the answer.
    if (await saveTicks()) showToast('Saved');
  };

  const pick = (s: Semester) => {
    if (mine && s !== mine.semester) { setLeavingFor(s); return; }
    onSemester(s);
  };
  const answer = {
    save: async () => {
      const target = leavingFor!;
      const ok = await saveTicks();
      setLeavingFor(null);
      if (!ok) { picker.current?.focus(); return; }
      onSemester(target);
      showToast('Saved');
    },
    discard: () => { const target = leavingFor!; setLeavingFor(null); onTicks(null); onSemester(target); },
    cancel: () => { setLeavingFor(null); picker.current?.focus(); },
  };

  const heading = (frequency: RecordCourse['frequency']) =>
    frequency === 'SEMESTER' ? semesterGroupText(d.semester, current, semesterText(d.semester))
      : frequency === 'YEAR' ? yearGroupText(d.semester, current) : ONCE_ONLY;
  // By period, then the history: courses removed from the list (or no longer for their position) that are Done — shown, off.
  const history = d.courses.filter(c => c.removed);
  const groups = [
    ...recordGroups(d.courses.filter(c => !c.removed)).map(g => ({ key: g.frequency, title: heading(g.frequency), courses: g.courses, history: false })),
    ...(history.length > 0 ? [{ key: 'removed', title: REMOVED_FROM_LIST, courses: history, history: true }] : []),
  ];

  return (
    <section aria-labelledby={`${ids}-title`} style={recordCard(isMobile)}>
      <form onSubmit={e => { e.preventDefault(); void save(); }} style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 id={`${ids}-title`} style={EYEBROW}>Courses</h2>
          {d.courses.length > 0 && (
            <select ref={picker} aria-label="Semester" value={picked} onChange={e => pick(e.target.value)}
              style={{ ...fieldStyle(isMobile), width: isMobile ? '100%' : 'auto', cursor: 'pointer' }}>
              {d.semesters.map((s, i) => <option key={s} value={s}>{semesterText(s)}{i === 0 ? ' (this semester)' : ''}</option>)}
            </select>
          )}
        </div>
        {d.courses.length === 0 ? <SetUpLine text="No external training for their position" canOpen={canOpenSettings} isMobile={isMobile} /> : (
          <>
            <div aria-busy={loading || undefined} style={{ display: 'grid', gap: 24, opacity: loading ? 0.6 : 1 }}>
              {groups.map(g => (
                <div key={g.key}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: HR.muted, marginBottom: 4 }}>{g.title}</div>
                  <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {g.courses.map((c, i) => <CourseRow key={c.id} course={c} first={i === 0} ticked={ticked.has(c.id)} done={saved.has(c.id)}
                      off={off || g.history || !!c.done?.tooOld} greyed={g.history} viewed={d.semester} own={own} ownBandId={`own-training-${teacherId}`} isMobile={isMobile}
                      firstName={d.firstName ?? ''} onToggle={() => toggle(c.id)} onViewProof={proof => setViewing({ proof, courseName: c.name })} />)}
                  </ul>
                </div>
              ))}
            </div>
            {(!own || d.allowanceSen !== undefined) && (
              <div style={{
                display: 'flex', alignItems: isMobile ? 'stretch' : 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
                flexDirection: isMobile ? 'column' : 'row', paddingTop: 16, borderTop: `1px solid ${HR.border}`,
              }}>
                <AllowanceLine d={d} done={saved} />
                {!own && <SaveRow label="Save training" align="end" fullWidth={isMobile} problem={null} missing={false} failure={failure} busy={busy} disabled={loading} isMobile={isMobile} />}
              </div>
            )}
          </>
        )}
      </form>
      {leavingFor && mine && (
        <ConfirmDialog title={`Save your ticks for ${semesterText(mine.semester)}?`} message="Unsaved ticks can’t be kept while you look at another semester."
          confirmLabel="Save" loading={busy} loadingLabel="Saving…" altLabel="Discard" altDestructive
          onConfirm={() => void answer.save()} onAlt={answer.discard} onCancel={answer.cancel} />
      )}
      {viewing && (
        <PrivateFileViewer files={viewing.proof.files} index={0} cacheKey={proofFileKey(viewing.proof.id)}
          load={fileId => fetchProofFile(teacherId, viewing.proof.id, fileId)}
          caption={{ title: viewing.courseName, sub: `Attended ${fullDayText(viewing.proof.attendedOn)}` }}
          onClose={() => setViewing(null)} />
      )}
    </section>
  );
}

/**
 * One course: the box (ticked = Done once saved; the row is its label), whether it's mandatory, and its saved status —
 * Done, Waiting for approval (a proof waits for the period), Not approved (its latest proof was rejected) or Not done —
 * with how it got there under it. A record too old to change keeps its box ticked and off, so the save sends it as it is
 * (the server refuses unticking it). A tick or untick that changes a proof says so under the row before Save.
 */
function CourseRow({ course: c, first, ticked, done, off, greyed, viewed, own, ownBandId, isMobile, firstName, onToggle, onViewProof }: {
  course: RecordCourse; first: boolean; ticked: boolean; done: boolean; off: boolean; greyed: boolean; viewed: Semester; own: boolean;
  ownBandId: string; isMobile: boolean; firstName: string; onToggle: () => void; onViewProof: (proof: CourseProof) => void;
}) {
  const proof = c.proof ?? null;
  const waiting = !done && proof?.status === 'WAITING';
  const rejected = !done && proof?.status === 'REJECTED';
  const kind = <span style={{ fontSize: 13, color: HR.muted }}>{c.mandatory ? 'Mandatory' : 'Optional'}</span>;
  const status = done ? <StatusPill icon={faCircleCheck} color={GREEN} text="Done" />
    : waiting ? <StatusPill icon={faClock} color={AMBER} text="Waiting for approval" />
    : rejected ? <StatusPill icon={faCircleXmark} color={HR.muted} text="Not approved" />
    : <span style={{ fontSize: 13, color: HR.muted }}>Not done</span>;
  // A proof that was decided can be looked at again (a waiting one is in the card above).
  const viewable = proof && proof.status !== 'WAITING' && ((done && c.done?.source === 'PROOF') || rejected) ? proof : null;
  const how = c.done ? recordedText(c.done, viewed) : waiting ? proofSentText(proof, viewed) : rejected ? proofRejectedText(proof, viewed) : null;
  const recorded = how && (
    <span style={{ display: 'block', marginTop: 2, fontSize: 12, fontWeight: 400, color: HR.muted }}>
      {how}
      {viewable && <>{' · '}<ViewProofButton isMobile={isMobile} onPress={() => onViewProof(viewable)} /></>}
    </span>
  );
  const consequence = ticked && !done && proof?.status === 'WAITING' ? tickApprovesText(firstName)
    : !ticked && done && c.done?.source === 'PROOF' ? UNTICK_PROOF : null;
  return (
    <li style={{ borderTop: first ? undefined : `1px solid ${HR.border}` }}>
      <label style={{
        display: 'grid', gridTemplateColumns: isMobile ? 'auto minmax(0, 1fr)' : 'auto minmax(0, 1fr) 96px 260px', columnGap: 10,
        alignItems: isMobile ? 'start' : 'center', minHeight: isMobile ? 44 : 40, padding: isMobile ? '10px 0' : '4px 0',
        cursor: off ? 'default' : 'pointer',
      }}>
        <input type="checkbox" checked={ticked} disabled={off} onChange={onToggle} aria-describedby={own ? ownBandId : undefined}
          style={{ width: 16, height: 16, margin: isMobile ? '2px 0 0' : 0, accentColor: HR.accent, cursor: off ? 'default' : 'pointer' }} />
        <span style={{ minWidth: 0, overflowWrap: 'anywhere', fontSize: isMobile ? 15 : 13, fontWeight: 500, color: greyed ? HR.muted : HR.strong }}>
          {c.name}
          {isMobile && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontWeight: 400 }}>
              {kind}<span aria-hidden="true" style={{ fontSize: 13, color: HR.muted }}>·</span>{status}
            </span>
          )}
          {isMobile && recorded}
        </span>
        {!isMobile && kind}
        {!isMobile && <span style={{ minWidth: 0, padding: recorded ? '4px 0' : undefined }}>{status}{recorded}</span>}
      </label>
      {consequence && (
        <p style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: '0 0 8px 26px', fontSize: 12, color: HR.text }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ marginTop: 2, fontSize: 11 }} />{consequence}
        </p>
      )}
    </li>
  );
}

function StatusPill({ icon, color, text }: { icon: IconDefinition; color: string; text: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color }}>
      <FontAwesomeIcon icon={icon} style={{ fontSize: 11 }} />{text}
    </span>
  );
}

/** "View proof": a text button inside the row's label (a press opens the files, never ticks), 28 / 44 px to hit. */
function ViewProofButton({ isMobile, onPress }: { isMobile: boolean; onPress: () => void }) {
  const pad = isMobile ? 12 : 4;
  return (
    <button type="button" onClick={e => { e.preventDefault(); onPress(); }} style={{
      display: 'inline', padding: `${pad}px 4px`, margin: `-${pad}px -4px`, border: 'none', background: 'none', cursor: 'pointer',
      fontSize: 13, fontWeight: 600, color: HR.accentText, fontFamily: 'inherit',
    }}>View proof</button>
  );
}

/**
 * "Training allowance, RM 100 a semester: 2 of 3 met · In progress" from the saved record — only with pay, and only when
 * something is required. With no allowance amount (RM 0): "Training allowance: 2 of 2 met · All met".
 */
function AllowanceLine({ d, done }: { d: TrainingRecord; done: Set<string> }) {
  if (d.allowanceSen === undefined) return <span />;
  const counted = d.courses.filter(c => c.countsToAllowance).map(c => ({ ...c, removed: !!c.removed }));
  const progress = trainingProgress({ courses: counted, completedCourseIds: [...done], minOptional: d.minOptional ?? 0 });
  if (progress.nothingRequired) return <span />;
  return (
    <p style={{ margin: 0, fontSize: 13, color: HR.text, fontVariantNumeric: 'tabular-nums' }}>
      {d.allowanceSen > 0 ? `Training allowance, ${moneyText(d.allowanceSen)} a semester: ` : 'Training allowance: '}
      <span style={{ whiteSpace: 'nowrap' }}>
        {progress.met} of {progress.total} met ·{' '}<strong style={{ color: progress.eligible ? GREEN : HR.text }}>{!progress.eligible ? 'In progress' : d.allowanceSen > 0 ? 'Eligible' : 'All met'}</strong>
      </span>
    </p>
  );
}
