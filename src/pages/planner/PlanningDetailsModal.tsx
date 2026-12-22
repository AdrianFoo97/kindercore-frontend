import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import FormModal from '../../components/common/FormModal.js';
import { useToast } from '../../components/common/Toast.js';
import { updateClassroom, updateSubject, updateTeacher } from '../../api/planner.js';
import type { Classroom, PlannerSubject, Teacher } from '../../types/index.js';
import { choiceOn, subjectChoices, toggleChoice } from './teacherPlanning.js';
import { inBranch, useBranch } from '../branches/useBranch.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { hoursLabel, lunchProblem } from '../../utils/lunchBreak.js';
import { C, DURATION_OPTIONS, selectStyle, inputStyle } from './plannerStyle.js';
import { clock } from './timeline.js';
import Segmented, { DaysPicker } from './Segmented.js';
import TitlePicker from './TitlePicker.js';
import ClassLessonsRows from './ClassLessonsRows.js';
import {
  MAX_LESSONS_A_WEEK, MAX_PER_DAY, classDetails, classIssue, classPatch, subjectDetails, subjectIssue, subjectPatch, teacherDetails, teacherIssue, teacherPatch, timeChoices, weeklyTotal,
  type ClassDetails, type DetailsKind, type SubjectDetails, type TeacherDetails,
} from './planningDetails.js';
import { lastDayLine } from './plannerStaff.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';

// Operations Planner → Details menu: a teacher's, subject's or class's planning
// details, edited in place. The picker IS the title ("Subject / Maths ⌄"); while
// there are unsaved changes it waits, saying so. A problem shows under the
// field it's about, and Save stays off until it's fixed.

const label: React.CSSProperties = { display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600, color: '#334155' };
const hint: React.CSSProperties = { fontSize: 12, color: C.muted };
const DESKTOP_H = 36; // control height (desktop); 44 on a phone
/** A subject row that isn't one of their branch's choices (ticked by id, not by name). */
const STRAY = 'stray:';
const NOUN: Record<DetailsKind, string> = { teacher: 'teacher', subject: 'subject', class: 'class' };
const TITLE: Record<DetailsKind, string> = { teacher: 'Teacher details', subject: 'Subject details', class: 'Class details' };
const KEY: Record<DetailsKind, string> = { teacher: 'planner-teachers', subject: 'planner-subjects', class: 'planner-classrooms' };

export default function PlanningDetailsModal({ kind, teachers, subjects, classes, allSubjects, allClasses, lunchDefault, canOpenStaffRecord, onClose, onOpenStaffToPlan, lastDays = {} }: {
  kind: DetailsKind;
  /** May open the staff record (Edit teacher needs the HR module) — for the working-hours note's link. */
  canOpenStaffRecord: boolean;
  /** This branch's teachers (real people — placeholders have their own pop-up), subjects and classes. */
  teachers: Teacher[]; subjects: PlannerSubject[]; classes: Classroom[];
  /** Every branch's — a teacher's subjects and classes span the branches they work at. */
  allSubjects: PlannerSubject[]; allClasses: Classroom[];
  lunchDefault: number;
  onClose: () => void;
  /** Close this and open Details → Staff to plan (one pop-up at a time). */
  onOpenStaffToPlan: () => void;
  /** Planned staff leaving soon: id → Last Working Day (Malaysian date), shown at the top of their details (BR-PLAN-71). */
  lastDays?: Record<string, string>;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const H = isMobile ? 44 : DESKTOP_H;
  const { labelOf } = useBranch();
  const list = useMemo(() => {
    const items: { id: string; name: string }[] = kind === 'teacher' ? teachers.filter(t => !t.isPlaceholder) : kind === 'subject' ? subjects : classes;
    return [...items].sort((a, b) => a.name.localeCompare(b.name));
  }, [kind, teachers, subjects, classes]);
  const [id, setId] = useState(list[0]?.id ?? '');
  const teacher = kind === 'teacher' ? teachers.find(t => t.id === id) : undefined;
  const subject = kind === 'subject' ? subjects.find(s => s.id === id) : undefined;
  const cls = kind === 'class' ? classes.find(c => c.id === id) : undefined;

  const [td, setTd] = useState<TeacherDetails | null>(() => (teacher ? teacherDetails(teacher) : null));
  const [sd, setSd] = useState<SubjectDetails | null>(() => (subject ? subjectDetails(subject) : null));
  const [cd, setCd] = useState<ClassDetails | null>(() => (cls ? classDetails(cls) : null));
  const pick = (next: string) => {
    setId(next);
    if (kind === 'teacher') { const t = teachers.find(x => x.id === next); setTd(t ? teacherDetails(t) : null); }
    if (kind === 'subject') { const s = subjects.find(x => x.id === next); setSd(s ? subjectDetails(s) : null); }
    if (kind === 'class') { const c = classes.find(x => x.id === next); setCd(c ? classDetails(c) : null); }
  };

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
  // Their hours less this lunch, live as it's edited — not while their hours aren't set or the lunch has a problem.
  const planTime = teacher && td && teacher.workStartMinute != null && teacher.workEndMinute != null && !(td.lunch != null && lunchProblem(td.lunch))
    ? teacher.workEndMinute - teacher.workStartMinute - (td.lunch != null ? Number(td.lunch) : lunchDefault) : null;

  const patch = teacher && td ? teacherPatch(teacher, td, allSubjects) : subject && sd ? subjectPatch(subject, sd) : cls && cd ? classPatch(cls, cd) : {};
  // "At least one" counts only what's still listed — an id whose subject or class is gone doesn't count.
  const issue = kind === 'teacher' && td ? teacherIssue({ ...td, subjectIds: td.subjectIds.filter(x => allSubjects.some(s => s.id === x)), classIds: td.classIds.filter(x => allClasses.some(c => c.id === x)) }) : kind === 'subject' && sd ? subjectIssue(sd, classes) : kind === 'class' && cd ? classIssue(cd) : null;
  // Switching Any ↔ Only these counts as a change even before anything is ticked (so its problem shows, and the picker waits).
  const scopeChanged = !!(teacher && td) && (td!.anySubject !== teacherDetails(teacher!).anySubject || td!.anyClass !== teacherDetails(teacher!).anyClass);
  const dirty = Object.keys(patch).length > 0 || scopeChanged;
  /** The problem, shown under its field once something has been changed. */
  const errorFor = (field: string) => (dirty && issue?.field === field ? <div role="alert" style={{ marginTop: 6, fontSize: 12, color: '#b91c1c' }}>{issue.message}</div> : null);

  const save = useMutation({
    mutationFn: () => (kind === 'teacher' ? updateTeacher(id, patch) : kind === 'subject' ? updateSubject(id, patch) : updateClassroom(id, patch)) as Promise<unknown>,
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: [KEY[kind]] }); showToast('Saved'); onClose(); },
    onError: e => showToast(e instanceof Error && e.message ? e.message : 'Couldn’t save that. Try again.', 'error'),
  });

  const noun = NOUN[kind];
  // The picker is the title (TitlePicker — the one copy for the Planner's edit pop-ups).
  const header = <TitlePicker noun={noun} value={id} options={list} onPick={pick} locked={dirty} />;

  return (
    <FormModal title={TITLE[kind]} header={list.length ? header : undefined} onClose={onClose} width={480}
      primary={{ label: save.isPending ? 'Saving…' : 'Save', busy: save.isPending, onClick: () => (dirty ? save.mutate() : onClose()), disabled: dirty && !!issue, hint: dirty ? issue?.message : undefined }}>
      {!list.length ? (
        <p style={{ margin: 0, fontSize: 14, color: C.muted }}>No {noun === 'class' ? 'classes' : `${noun}s`} at this branch yet — add them in Settings → Timetable.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {kind === 'teacher' && td && (
            <>
              {lastDays[id] && <p style={{ margin: 0, fontSize: 12, color: C.muted }}>{lastDayLine(lastDays[id], todayInMalaysia())}.</p>}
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
              <div>
                <span style={label}>Lunch break</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <select aria-label="Lunch break" value={td.lunch == null ? 'default' : 'own'} onChange={e => setTd({ ...td, lunch: e.target.value === 'default' ? null : String(lunchDefault) })} style={{ ...selectStyle, width: 'auto', height: H }}>
                    <option value="default">Default ({lunchDefault} min)</option>
                    <option value="own">Their own</option>
                  </select>
                  {td.lunch != null && (
                    <>
                      <input aria-label="Lunch minutes" inputMode="numeric" value={td.lunch} onChange={e => setTd({ ...td, lunch: e.target.value })} style={{ ...inputStyle, width: 72, height: H, padding: '0 8px', textAlign: 'center' }} />
                      <span style={hint}>minutes</span>
                    </>
                  )}
                </div>
                {errorFor('lunch')}
                {planTime != null && <p style={{ margin: '8px 0 0', fontSize: 12, color: '#64748b' }}>Time to plan each day: {hoursLabel(planTime)}</p>}
              </div>
              {/* Working days and hours aren't edited in the Planner (HR's, on the staff record) — say where they are, only to
                  people who can edit the staff record (user, 2026-11-30). */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p style={{ margin: 0, fontSize: 12, color: C.muted }}>
                Only planned staff who haven’t left are listed.
                {/* Only with nothing unsaved here — opening Staff to plan closes this pop-up. */}
                {!dirty && <>{' '}<button type="button" onClick={onOpenStaffToPlan} style={{ border: 'none', background: 'none', padding: 0, color: C.primary, fontWeight: 600, fontSize: 12, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit' }}>Choose who’s planned</button></>}
              </p>
              {canOpenStaffRecord && (
                <p style={{ margin: 0, fontSize: 12, color: C.muted }}>
                  Working days and hours are on their staff record{!dirty
                    ? <>. <Link to={`/teachers/${id}?tab=operations`} style={{ fontWeight: 600, color: C.primary }}>Edit teacher</Link></> : '.'}
                </p>
              )}
              </div>
            </>
          )}

          {kind === 'subject' && sd && (
            <>
              <div style={{ display: 'flex', gap: 16 }}>
                <label style={{ flex: 1 }}>
                  <span style={label}>Lesson length</span>
                  <select value={sd.length ?? ''} onChange={e => setSd({ ...sd, length: e.target.value ? Number(e.target.value) : null })} style={{ ...selectStyle, height: H }}>
                    <option value="">Not set</option>
                    {DURATION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
                <label style={{ flex: 1 }}>
                  <span style={label}>Daily limit</span>
                  <select value={sd.maxPerDay} onChange={e => setSd({ ...sd, maxPerDay: Number(e.target.value) })} style={{ ...selectStyle, height: H }}>
                    {Array.from({ length: MAX_PER_DAY }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} per class</option>)}
                  </select>
                </label>
              </div>
              <ClassLessonsRows classes={classes} perClass={sd.perClass} max={MAX_LESSONS_A_WEEK} total={weeklyTotal(sd, classes)} errorFor={errorFor}
                onLessons={(cid, v) => setSd({ ...sd, perClass: { ...sd.perClass, [cid]: v } })}
                preferred={sd.preferred} onPreferred={preferred => setSd({ ...sd, preferred })} />
            </>
          )}

          {kind === 'class' && cd && (
            <>
              <div><span style={label}>Days</span><DaysPicker label="Days" days={cd.days} onChange={days => setCd({ ...cd, days })} />{errorFor('days')}</div>
              <div><Hours label="Hours" start={cd.start} end={cd.end} onChange={(start, end) => setCd({ ...cd, start, end })} />{errorFor('hours')}</div>
            </>
          )}
        </div>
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
