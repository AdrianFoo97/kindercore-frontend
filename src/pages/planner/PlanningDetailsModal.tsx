import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import { fetchStaffToPlan, updateClassroom, updateSubject, updateTeacher } from '../../api/planner.js';
import { saveStaffShadowing } from '../../api/staffTimetable.js';
import ShadowingField, { invalidateShadowing, useStaffShadowing } from '../timetable/ShadowingField.js';
import { halfSavedText, samePeople, shadowersOf, shadowingOptions, shadowsOf } from '../timetable/shadowing.js';
import { STAFF_TO_PLAN_QUERY } from './StaffToPlanModal.js';
import type { Classroom, PlannerSubject, Teacher } from '../../types/index.js';
import { choiceOn, subjectChoices, toggleChoice } from './teacherPlanning.js';
import { inBranch, useBranch } from '../branches/useBranch.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { hoursLabel, lunchOf } from '../../utils/lunchBreak.js';
import { ApiError, wasRefused } from '../../api/client.js';
import { C, lengthChoicesWith, lengthLabel, selectStyle } from './plannerStyle.js';
import SubjectPeriodFields, { OutsideNotice, useOutsideCount } from './SubjectPeriodFields.js';
import { classesTaking, saveAnyway, type SubjectPeriod } from './subjectPeriod.js';
import { clock } from './timeline.js';
import Segmented, { DaysPicker } from './Segmented.js';
import TitlePicker from './TitlePicker.js';
import ClassLessonsRows from './ClassLessonsRows.js';
import { untilScreenHasSaved } from './keepOpen.js';
import { LOCK_WHILE_SAVING, useKeepOpenSave } from './useKeepOpenSave.js';
import {
  MAX_LESSONS_A_WEEK, PER_DAY_CHOICES, classDetails, classIssue, classPatch, lessonsRowProblem, perDayLabel, subjectDetails, subjectIssue, subjectPatch, teacherDetails, teacherIssue, teacherPatch, timeChoices, weeklyTotal,
  type ClassDetails, type DetailsKind, type SubjectDetails, type TeacherDetails, workingHoursValue, lunchChoice, lunchLengthValue, splitLabel } from './planningDetails.js';
import { lastDayLine } from './plannerStaff.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';

// Operations Planner → Details menu: a teacher's, subject's or class's planning
// details, edited in place. The picker IS the title ("Subject / Maths ⌄"); while
// there are unsaved changes it waits, saying so. A problem shows under the
// field it's about, and Save stays off until it's fixed. Save keeps the pop-up
// open on the same item (BR-PLAN-125); Close asks first while something is unsaved.

const label: React.CSSProperties = { display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600, color: '#334155' };
const hint: React.CSSProperties = { fontSize: 12, color: C.muted };
const DESKTOP_H = 36; // control height (desktop); 44 on a phone
// Pop-up widths: Subject and Teacher are two columns on a computer (the left one LEFT_COLUMN_W); Class, and every phone, one.
const WIDE_W = 880;
const NARROW_W = 480;
const LEFT_COLUMN_W = 240;
const COLUMN_GAP = 32;
/** No subject open (Teachers / Classes): nothing to count outside. */
const NO_PERIOD: SubjectPeriod = { only: false, start: null, end: null };
/** A subject row that isn't one of their branch's choices (ticked by id, not by name). */
const STRAY = 'stray:';
const NOUN: Record<DetailsKind, string> = { teacher: 'teacher', subject: 'subject', class: 'class' };
const TITLE: Record<DetailsKind, string> = { teacher: 'Teacher details', subject: 'Subject details', class: 'Class details' };
const KEY: Record<DetailsKind, string> = { teacher: 'planner-teachers', subject: 'planner-subjects', class: 'planner-classrooms' };

/** The record went through and shadowing didn't (ADR 0079): `recordSaved` says whether the record part was sent first. */
class ShadowingNotSaved extends Error {
  constructor(readonly reason: unknown, readonly recordSaved: boolean) { super('Shadowing wasn’t saved'); }
}

export default function PlanningDetailsModal({ kind, teachers, subjects, classes, allSubjects, allClasses, lunchDefault, onClose, lastDays = {}, lunchTaskMarked, onOpenTasks }: {
  kind: DetailsKind;
  /** This branch's teachers (real people — placeholders have their own pop-up), subjects and classes. */
  teachers: Teacher[]; subjects: PlannerSubject[]; classes: Classroom[];
  /** Every branch's — a teacher's subjects and classes span the branches they work at. */
  allSubjects: PlannerSubject[]; allClasses: Classroom[];
  lunchDefault: number;
  onClose: () => void;
  /** Planned staff leaving soon: id → Last Working Day (Malaysian date), shown at the top of their details (BR-PLAN-71). */
  lastDays?: Record<string, string>;
  /** Some task is marked as the lunch break (FB-126). False → lunch is kept free but not placed, and the note says so. */
  lunchTaskMarked?: boolean;
  /** Close this and open Details → Tasks, to mark the lunch task (one pop-up at a time). */
  onOpenTasks?: () => void;
}) {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { labelOf } = useBranch();
  const list = useMemo(() => {
    const items: { id: string; name: string }[] = kind === 'teacher' ? teachers.filter(t => !t.isPlaceholder) : kind === 'subject' ? subjects : classes;
    return [...items].sort((a, b) => a.name.localeCompare(b.name));
  }, [kind, teachers, subjects, classes]);
  // Subject and Teacher: two columns on a computer. Class (two fields) and "nothing here yet" stay narrow.
  const wide = kind !== 'class' && list.length > 0 && !isMobile;
  const [id, setId] = useState(list[0]?.id ?? '');
  const teacher = kind === 'teacher' ? teachers.find(t => t.id === id) : undefined;
  const subject = kind === 'subject' ? subjects.find(s => s.id === id) : undefined;
  const cls = kind === 'class' ? classes.find(c => c.id === id) : undefined;

  // Only the planner's own changes are kept (null = none): the form otherwise shows the saved copy, so after a Save it
  // shows what the server stored (it tidies values, e.g. preferred days), never the draft that was sent.
  const [tdDraft, setTdDraft] = useState<TeacherDetails | null>(null);
  const [sdDraft, setSdDraft] = useState<SubjectDetails | null>(null);
  const [cdDraft, setCdDraft] = useState<ClassDetails | null>(null);
  const td = tdDraft ?? (teacher ? teacherDetails(teacher) : null);
  const sd = sdDraft ?? (subject ? subjectDetails(subject) : null);
  const cd = cdDraft ?? (cls ? classDetails(cls) : null);
  // Whom this teacher shadows (ADR 0079; BR-PLAN-132): its own list and request, sent after the record, only if changed.
  const [shadowDraft, setShadowDraft] = useState<string[] | null>(null);
  const dropDrafts = () => { setTdDraft(null); setSdDraft(null); setCdDraft(null); setShadowDraft(null); };
  // The save's refusal (e.g. HR changed the lunch length while this was open, or the save failed) — said above the
  // footer, cleared by the next edit or pick.
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const setTd = (d: TeacherDetails) => { setSaveProblem(null); setTdDraft(d); };
  const setSd = (d: SubjectDetails) => { setSaveProblem(null); setSdDraft(d); };
  const setCd = (d: ClassDetails) => { setSaveProblem(null); setCdDraft(d); };

  // The teacher's choices: subjects by name and classes at the branches they work at.
  const theirBranches = useMemo(() => teacher?.branchIds ?? [], [teacher]);
  const subjectOptions = useMemo(() => subjectChoices(allSubjects, theirBranches), [allSubjects, theirBranches]);
  const classOptions = useMemo(() => allClasses.filter(c => c.isActive && (!theirBranches.length || theirBranches.some(b => inBranch(c, b)))).sort((a, b) => a.name.localeCompare(b.name)), [allClasses, theirBranches]);
  // Still allowed but no longer offered to them: listed last, ticked, with the real reason, so a planner can untick them.
  const strayClasses = useMemo(() => {
    const here = new Set(classOptions.map(c => c.id));
    return (teacher?.allowedClassroomIds ?? []).filter(cid => !here.has(cid)).map(cid => allClasses.find(c => c.id === cid)).filter((c): c is Classroom => !!c)
      .map(c => ({ c, note: c.isActive ? '(not at their branches)' : '(no longer used)' }));
  }, [teacher, classOptions, allClasses]);
  const straySubjects = useMemo(() => {
    const here = new Set(subjectOptions.flatMap(o => o.ids));
    return allSubjects.filter(s => (teacher?.allowedSubjectIds ?? []).includes(s.id) && !here.has(s.id));
  }, [teacher, subjectOptions, allSubjects]);
  // "N1 · Skudai" only when the list spans more than one branch.
  const manyBranches = new Set(classOptions.map(c => c.branchId ?? null)).size > 1;
  const classLabel = (c: Classroom) => (manyBranches ? labelOf(c.name, c.branchId) : c.name);
  // Their lunch, from HR's length (FB-126): the length used, and the split the planner picks.
  const lunch = teacher ? teacher.lunchPlan ?? { minutes: lunchOf(teacher, lunchDefault), usesDefault: teacher.lunchBreakMinutes == null } : null;
  const choice = teacher && td && lunch ? lunchChoice(lunch.minutes, teacher.lunchParts, td.lunchParts) : null;
  // Their hours less HR's lunch — not while their hours aren't set.
  const planTime = teacher && lunch && teacher.workStartMinute != null && teacher.workEndMinute != null
    ? teacher.workEndMinute - teacher.workStartMinute - lunch.minutes : null;

  const patch = teacher && td ? teacherPatch(teacher, td, allSubjects) : subject && sd ? subjectPatch(subject, sd) : cls && cd ? classPatch(cls, cd) : {};
  // "At least one" counts only what's still listed — an id whose subject or class is gone doesn't count.
  const issue = kind === 'teacher' && td ? teacherIssue({ ...td, subjectIds: td.subjectIds.filter(x => allSubjects.some(s => s.id === x)), classIds: td.classIds.filter(x => allClasses.some(c => c.id === x)) }) : kind === 'subject' && sd ? subjectIssue(sd, classes) : kind === 'class' && cd ? classIssue(cd) : null;
  // Switching Any ↔ Only these counts as a change even before anything is ticked (so its problem shows, and the picker waits).
  const scopeChanged = !!(teacher && td) && (td!.anySubject !== teacherDetails(teacher!).anySubject || td!.anyClass !== teacherDetails(teacher!).anyClass);
  const shadowingQ = useStaffShadowing(kind === 'teacher');
  // Everyone who can be picked, whole school (BR-PLAN-134) — Staff to plan's list: current staff with their position.
  const staffQ = useQuery({ queryKey: STAFF_TO_PLAN_QUERY, queryFn: fetchStaffToPlan, enabled: kind === 'teacher' });
  const savedShadows = teacher ? shadowsOf(shadowingQ.data, teacher.id) : [];
  const shadows = shadowDraft ?? savedShadows;
  const shadowChanged = shadowDraft !== null && !samePeople(shadowDraft, savedShadows);
  const staffName = new Map((staffQ.data?.people ?? []).map(x => [x.id, x.name]));
  const dirty = Object.keys(patch).length > 0 || scopeChanged || shadowChanged;
  /** The problem, shown under its field once something has been changed. */
  const errorFor = (field: string) => (dirty && issue?.field === field ? <div role="alert" style={{ marginTop: 6, fontSize: 12, color: '#b91c1c' }}>{issue.message}</div> : null);

  // The item shown now — a save's answer drops only the draft of the item it saved.
  const shownId = useRef(id);
  useEffect(() => { shownId.current = id; }, [id]);
  const recordChanged = Object.keys(patch).length > 0;
  const saveTeacher = async (savedId: string) => {
    if (recordChanged) await updateTeacher(savedId, patch);
    if (!shadowChanged) return;
    try { await saveStaffShadowing(savedId, shadows); } catch (e) { throw new ShadowingNotSaved(e, recordChanged); }
    invalidateShadowing(qc);
  };
  const save = useMutation({
    mutationFn: (savedId: string) => (kind === 'teacher' ? saveTeacher(savedId) : kind === 'subject' ? updateSubject(savedId, patch) : updateClassroom(savedId, patch)) as Promise<unknown>,
    // Stays open (BR-PLAN-125): once the list has the server's copy, the form shows it and says "Saved". If the list
    // didn't come in time, the draft (what was saved) stays until it does.
    onSuccess: async (_answer, savedId) => {
      const caughtUp = await untilScreenHasSaved(Promise.all([qc.invalidateQueries({ queryKey: [KEY[kind]] }), ...(kind === 'teacher' ? [qc.invalidateQueries({ queryKey: ['staff-shadowing'] })] : [])]));
      if (savedId !== shownId.current) return;
      if (caughtUp) dropDrafts();
      setSaveProblem(null);
      keep.done();
    },
    onError: async (e, savedId) => {
      keep.failed();
      // The record saved, shadowing refused: the form takes the saved record, shadowing keeps what was picked, and Save
      // now sends only shadowing (ADR 0079).
      if (e instanceof ShadowingNotSaved) {
        const why = wasRefused(e.reason) ? e.reason.message : null;
        const name = list.find(o => o.id === savedId)?.name ?? 'This teacher';
        setSaveProblem(e.recordSaved ? halfSavedText(name, why ?? 'no answer from the server. Try again.') : why ?? `Couldn’t save ${name}. Try again.`);
        void qc.invalidateQueries({ queryKey: ['staff-shadowing'] });
        if (e.recordSaved && (await untilScreenHasSaved(qc.invalidateQueries({ queryKey: [KEY.teacher] }))) && savedId === shownId.current) setTdDraft(null);
        return;
      }
      // A refused split: the server's words above the footer, and the options redraw from the fresh length.
      if (e instanceof ApiError && e.status === 400 && 'lunchParts' in patch) { setSaveProblem(e.message); void qc.invalidateQueries({ queryKey: [KEY.teacher] }); return; }
      // A refusal the server explains (4xx): its own words, and a gone or changed item refreshes the list.
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
        setSaveProblem(e.message);
        if (e.status === 404 || e.status === 409) void qc.invalidateQueries({ queryKey: [KEY[kind]] });
        return;
      }
      // No answer (offline, 5xx): said in the pop-up, above the Save to press again — the draft stays.
      setSaveProblem(`Couldn’t save ${list.find(o => o.id === savedId)?.name ?? `this ${NOUN[kind]}`}. Try again.`);
    },
  });

  // A changed allowed time: how many planned lessons it puts outside (BR-PLAN-121 (1)) — said above the footer, and Save
  // then reads "Save anyway" (it still saves and stays open). Until the count answers, Save reads "Checking…" and is off.
  const outside = useOutsideCount(kind === 'subject' ? subject : null, sd?.period ?? NO_PERIOD, sd?.length ?? null);
  const outsideAfterSave = kind === 'subject' && !!subject && !!sd && saveAnyway(outside);

  // Nothing changed: nothing is sent, and it's saved all the same.
  const startSave = () => { if (dirty) save.mutate(id); else keep.done(); };
  const keep = useKeepOpenSave({ dirty, name: list.find(o => o.id === id)?.name ?? '', onClose, save: startSave, canSave: !(dirty && issue) && !outside.checking, busy: save.isPending });
  const pick = (next: string) => { setId(next); dropDrafts(); setSaveProblem(null); keep.clearNote(); };
  const discard = () => { dropDrafts(); setSaveProblem(null); };


  const noun = NOUN[kind];
  // The picker is the title (TitlePicker — the one copy for the Planner's edit pop-ups).
  const header = <TitlePicker noun={noun} value={id} options={list} onPick={pick} locked={dirty || save.isPending} onDiscard={dirty ? discard : undefined} saving={save.isPending} />;

  return (
    <FormModal title={TITLE[kind]} header={list.length ? header : undefined} onClose={keep.requestClose} cancelLabel="Close" width={wide ? WIDE_W : NARROW_W} problemText={saveProblem ?? undefined}
      notice={keep.notice} footer={keep.footer}
      noticeAbove={outsideAfterSave ? <OutsideNotice {...outside} subjectName={subject!.name} period={sd!.period} /> : undefined}
      // Nothing to edit at this branch: Close only.
      primary={list.length ? { label: save.isPending ? 'Saving…' : outside.checking ? 'Checking…' : outsideAfterSave ? 'Save anyway' : 'Save', busy: save.isPending, onClick: keep.primaryClick, disabled: (dirty && !!issue) || outside.checking, hint: dirty ? issue?.message : undefined } : undefined}>
      {!list.length ? (
        <p style={{ margin: 0, fontSize: 14, color: C.muted }}>No {noun === 'class' ? 'classes' : `${noun}s`} at this branch yet — add them in Settings → Timetable.</p>
      ) : (
        // Locked while saving: an edit made then would be lost when the saved copy replaces the draft.
        <fieldset disabled={save.isPending} style={LOCK_WHILE_SAVING}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {kind === 'teacher' && td && (
            <TwoColumn left={
              <>
                {lastDays[id] && <p style={{ margin: 0, fontSize: 12, color: C.muted }}>{lastDayLine(lastDays[id], todayInMalaysia())}.</p>}
                {/* Working days, hours and the lunch length: shown, never set — they're HR's, on the staff record (BR-PLAN-96, 97, 100). */}
                <StaffRecordFacts works={workingHoursValue(teacher!, clock)} lunch={lunch ? lunchLengthValue(lunch) : null}
                  toPlan={planTime != null ? `${hoursLabel(planTime)} a day` : null}
                  editTo={teacher!.canEditRecord ? `/teachers/${id}?focus=hours` : null} onLeave={keep.requestLeave} />
                {/* How the lunch is split — the planner's (FB-126; BR-PLAN-101 to 103). No lunch break → nothing to split. */}
                {lunch && choice && lunch.minutes > 0 && (
                  <div>
                    <span style={label}>Plan lunch as</span>
                    {choice.onlyOne
                      ? <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>{choice.onlyOne}</p>
                      : (
                        <Segmented label="Plan lunch as" height={isMobile ? 44 : undefined}
                          options={choice.offered.map(n => ({ key: n, text: splitLabel(lunch.minutes, n) }))}
                          isOn={n => n === choice.chosen} onPick={n => setTd({ ...td, lunchParts: n })} />
                      )}
                    {choice.fellBack && !choice.onlyOne && (
                      <p style={{ margin: '8px 0 0', display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 12, color: '#475569' }}>
                        <FontAwesomeIcon icon={faCircleInfo} aria-hidden style={{ marginTop: 2 }} />
                        Planned as one break: HR changed the lunch break to {lunch.minutes} min.
                      </p>
                    )}
                    {lunchTaskMarked === false && (
                      <p style={{ margin: '8px 0 0', display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 12, color: C.muted }}>
                        <FontAwesomeIcon icon={faCircleInfo} aria-hidden style={{ marginTop: 2 }} />
                        <span>
                          Lunch is kept free but not placed: no task is marked as the lunch break.
                          {/* Opening Tasks closes this pop-up: with unsaved changes it asks first. */}
                          {onOpenTasks && <>{' '}<button type="button" onClick={() => keep.requestLeave(onOpenTasks)} style={{ border: 'none', background: 'none', padding: 0, color: C.primary, fontWeight: 600, fontSize: 12, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit' }}>Mark one in Tasks…</button></>}
                        </span>
                      </p>
                    )}
                  </div>
                )}
                {/* Whom they shadow (ADR 0079): 24 under Plan lunch as; never on a placeholder (they have their own pop-up). */}
                <div>
                  <label htmlFor="pd-shadowing" style={label}>Shadowing</label>
                  <ShadowingField id="pd-shadowing" values={shadows} compact={!isMobile}
                    options={shadowingOptions((staffQ.data?.people ?? []).map(x => ({ id: x.id, name: x.name, position: x.positionName })), id, todayInMalaysia())}
                    onChange={v => { setSaveProblem(null); setShadowDraft(v); }} disabled={shadowingQ.isPending || staffQ.isPending}
                    failed={(shadowingQ.isError && !shadowingQ.data) || (staffQ.isError && !staffQ.data)} retrying={shadowingQ.isFetching || staffQ.isFetching} onRetry={() => { void shadowingQ.refetch(); void staffQ.refetch(); }}
                    shadowedBy={shadowersOf(shadowingQ.data, id).map(x => staffName.get(x) ?? '').filter(Boolean).sort((a, b) => a.localeCompare(b))} />
                </div>
              </>
            } right={
              <div style={isMobile ? { display: 'flex', flexDirection: 'column', gap: 24 } : { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', columnGap: COLUMN_GAP, alignItems: 'start' }}>
              <div>
                <span style={label}>Subjects they can teach</span>
                <AnyOrSome noun="subject" height={isMobile ? 44 : undefined} any={td.anySubject} onChange={any => setTd({ ...td, anySubject: any })} />
                {!td.anySubject && (
                  <CheckList rowHeight={isMobile ? 44 : 32} empty="No subjects at their branches yet." options={[...subjectOptions.map(o => ({ id: o.name, name: o.name, color: o.color, on: choiceOn(o, td.subjectIds) })),
                      ...straySubjects.map(s => ({ id: STRAY + s.id, name: labelOf(s.name, s.branchId), color: s.color, on: td.subjectIds.includes(s.id), note: '(not at their branches)' }))]}
                    onToggle={key => {
                      if (key.startsWith(STRAY)) { const sid = key.slice(STRAY.length); setTd({ ...td, subjectIds: td.subjectIds.includes(sid) ? td.subjectIds.filter(x => x !== sid) : [...td.subjectIds, sid] }); return; }
                      const o = subjectOptions.find(x => x.name === key); if (o) setTd({ ...td, subjectIds: toggleChoice(o, td.subjectIds) });
                    }} />
                )}
                {errorFor('subjects')}
              </div>
              <div>
                <span style={label}>Classes they can teach</span>
                <AnyOrSome noun="class" height={isMobile ? 44 : undefined} any={td.anyClass} onChange={any => setTd({ ...td, anyClass: any })} />
                {!td.anyClass && (
                  <CheckList rowHeight={isMobile ? 44 : 32} empty="No classes at their branches yet."
                    options={[...classOptions.map(c => ({ id: c.id, name: classLabel(c), on: td.classIds.includes(c.id) })),
                      ...strayClasses.map(({ c, note }) => ({ id: c.id, name: labelOf(c.name, c.branchId), on: td.classIds.includes(c.id), note }))]}
                    onToggle={cid => setTd({ ...td, classIds: td.classIds.includes(cid) ? td.classIds.filter(x => x !== cid) : [...td.classIds, cid] })} />
                )}
                {errorFor('classes')}
              </div>
              </div>
            } />
          )}

          {kind === 'subject' && sd && (
            <TwoColumn left={
              <>
                <LengthAndLimit sd={sd} onChange={setSd} />
                <SubjectPeriodFields value={sd.period} onChange={period => setSd({ ...sd, period })} lessonMinutes={sd.length} subjectName={subject!.name}
                  branchClasses={classes} subjectClasses={classesTaking(classes, sd.perClass)} fill={!isMobile} />
              </>
            } right={
              <ClassLessonsRows classes={classes} perClass={sd.perClass} max={MAX_LESSONS_A_WEEK} total={weeklyTotal(sd, classes)}
                problemFor={cid => (dirty && issue?.field === cid ? lessonsRowProblem(sd.perClass[cid]) : null)}
                onLessons={(cid, v) => setSd({ ...sd, perClass: { ...sd.perClass, [cid]: v } })}
                preferred={sd.preferred} onPreferred={preferred => setSd({ ...sd, preferred })} />
            } />
          )}

          {kind === 'class' && cd && (
            <>
              <div><span style={label}>Days</span><DaysPicker label="Days" days={cd.days} onChange={days => setCd({ ...cd, days })} />{errorFor('days')}</div>
              <div><Hours label="Hours" start={cd.start} end={cd.end} onChange={(start, end) => setCd({ ...cd, start, end })} />{errorFor('hours')}</div>
            </>
          )}
        </div>
        </fieldset>
      )}
    </FormModal>
  );
}

function Hours({ start, end, onChange, label: text }: { start: number | null; end: number | null; onChange: (start: number | null, end: number | null) => void; label: string }) {
  const H = useIsMobile().isMobile ? 44 : DESKTOP_H;
  return (
    <div>
      <span style={label}>{text}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <select aria-label={`${text}: from`} value={start ?? ''} onChange={e => onChange(e.target.value ? Number(e.target.value) : null, end)} style={{ ...selectStyle, flex: 1, height: H }}>
          {start == null && <option value="">Not set</option>}
          {timeChoices(start).map(m => <option key={m} value={m}>{clock(m)}</option>)}
        </select>
        <span style={hint}>to</span>
        <select aria-label={`${text}: to`} value={end ?? ''} onChange={e => onChange(start, e.target.value ? Number(e.target.value) : null)} style={{ ...selectStyle, flex: 1, height: H }}>
          {end == null && <option value="">Not set</option>}
          {timeChoices(end).map(m => <option key={m} value={m}>{clock(m)}</option>)}
        </select>
      </div>
    </div>
  );
}

/** "Any subject | Only these" — an empty list means any, so it's said outright, not implied. */
function AnyOrSome({ noun, any, onChange, height }: { noun: string; any: boolean; onChange: (any: boolean) => void; height?: number }) {
  return (
    <div style={{ marginBottom: any ? 0 : 8 }}>
      <Segmented label={`Which ${noun === 'class' ? 'classes' : `${noun}s`}`} options={[{ key: 'any', text: `Any ${noun}` }, { key: 'some', text: 'Only these' }]}
        isOn={k => (k === 'any') === any} onPick={k => onChange(k === 'any')} height={height} />
    </div>
  );
}

/** The ticked list under "Only these": hairline rows, no inner scroll. */
function CheckList({ empty, options, onToggle, rowHeight = 32 }: { empty: string; options: { id: string; name: string; color?: string; on: boolean; note?: string }[]; onToggle: (id: string) => void; rowHeight?: number }) {
  if (!options.length) return <span style={hint}>{empty}</span>;
  return (
    <div>
      {options.map((o, i) => (
        <label key={o.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, rowGap: 2, minHeight: rowHeight, borderTop: i ? `1px solid ${C.border}` : 'none', cursor: 'pointer', fontSize: 13, color: C.text }}>
          <input type="checkbox" checked={o.on} onChange={() => onToggle(o.id)} style={{ width: 16, height: 16, accentColor: C.primary }} />
          {o.color && <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: o.color }} />}
          {o.name}
          {o.note && <span style={{ fontSize: 12, color: '#64748b' }}>{o.note}</span>}
        </label>
      ))}
    </div>
  );
}

/**
 * Desktop: the settings on the left (240 px), the lists on the right — the Subject and Teacher pop-ups share this, so
 * both stay alike. Phone: one column, left first (the items join the form's own 24 px stack).
 */
function TwoColumn({ left, right }: { left: ReactNode; right: ReactNode }) {
  const { isMobile } = useIsMobile();
  if (isMobile) return <>{left}{right}</>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `${LEFT_COLUMN_W}px minmax(0, 1fr)`, columnGap: COLUMN_GAP, alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 }}>{left}</div>
      <div style={{ minWidth: 0 }}>{right}</div>
    </div>
  );
}

/** A subject's lesson length and daily limit: stacked in the left column; side by side on a phone, as they're short. */
function LengthAndLimit({ sd, onChange }: { sd: SubjectDetails; onChange: (d: SubjectDetails) => void }) {
  const { isMobile } = useIsMobile();
  const H = isMobile ? 44 : DESKTOP_H;
  const fields = (
    <>
      <label style={{ flex: 1 }}>
        <span style={label}>Lesson length</span>
        <select value={sd.length ?? ''} onChange={e => onChange({ ...sd, length: e.target.value ? Number(e.target.value) : null })} style={{ ...selectStyle, height: H }}>
          <option value="">Not set</option>
          {lengthChoicesWith(sd.length).map(m => <option key={m} value={m}>{lengthLabel(m)}</option>)}
        </select>
      </label>
      <label style={{ flex: 1 }}>
        <span style={label}>Daily limit per class</span>
        <select value={sd.maxPerDay} onChange={e => onChange({ ...sd, maxPerDay: Number(e.target.value) })} style={{ ...selectStyle, height: H }}>
          {PER_DAY_CHOICES.map(n => <option key={n} value={n}>{perDayLabel(n)}</option>)}
        </select>
      </label>
    </>
  );
  return isMobile ? <div style={{ display: 'flex', gap: 16 }}>{fields}</div> : fields;
}

/**
 * A teacher's working days, hours and lunch length, read-only, with where they're set (UI-CONVENTIONS §5 "Working days
 * and hours, shown not set"; FB-126), and the time left to plan. "Edit" (only for someone who may change their record)
 * leaves the pop-up — asking first while something is unsaved.
 */
function StaffRecordFacts({ works, lunch, toPlan, editTo, onLeave }: {
  works: string | null; lunch: string | null; toPlan: string | null; editTo: string | null;
  /** Goes on with `then` straight away, or after the unsaved-changes question. */
  onLeave: (then: () => void) => void;
}) {
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const key: React.CSSProperties = { fontSize: 12, color: '#64748b' };
  const value: React.CSSProperties = { margin: 0, fontSize: 13, color: '#0f172a' };
  const onEdit = (e: React.MouseEvent, to: string) => {
    // Ctrl / Cmd-click opens their record in a new tab — nothing here is lost, so no question.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onLeave(() => navigate(to));
  };
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>From their staff record</span>
        {editTo && (
          // Desktop: the 28 px hit area spills over the row (negative margin), so this label lines up with the lists'.
          <Link to={editTo} onClick={e => onEdit(e, editTo)}
            style={{ display: 'inline-flex', alignItems: 'center', minHeight: isMobile ? 44 : 28, padding: '0 4px', margin: isMobile ? '0 -4px 0 0' : '-6px -4px -6px 0', fontSize: 13, fontWeight: 600, color: C.primary, textDecoration: 'none' }}>Edit</Link>
        )}
      </div>
      <dl style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr)', alignItems: 'baseline', rowGap: 4, columnGap: 8, margin: 0 }}>
        <dt style={key}>Works</dt>
        {works
          ? <dd style={value}>{works}</dd>
          : (
            <dd style={{ ...value, display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#b45309' }}>
              <FontAwesomeIcon icon={faCircleExclamation} aria-hidden /> No working hours yet
            </dd>
          )}
        {lunch && <><dt style={key}>Lunch</dt><dd style={value}>{lunch}</dd></>}
        {works && toPlan && <><dt style={key}>To plan</dt><dd style={value}>{toPlan}</dd></>}
      </dl>
    </div>
  );
}
