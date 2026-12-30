import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { wasRefused } from '../../api/client.js';
import { invalidateMedical } from '../../api/medicalClaims.js';
import { createTeacher, updateTeacher, PLAN_TIMETABLE_VIEW } from '../../api/planner.js';
import { saveStaffShadowing } from '../../api/staffTimetable.js';
import { fetchSettings } from '../../api/settings.js';
import { useToast } from '../../components/common/Toast.js';
import { MODULES } from '../../constants/authModules.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import type { Department, Position, Teacher } from '../../types/index.js';
import { defaultLunch, lunchProblem } from '../../utils/lunchBreak.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { useBranch } from '../branches/useBranch.js';
import { untilScreenHasSaved } from '../planner/keepOpen.js';
import { WHOLE_SCHOOL_HR } from '../teachers/staffAccess.js';
import ShadowingField, { invalidateShadowing, useStaffShadowing } from '../timetable/ShadowingField.js';
import { halfSavedText, samePeople, shadowersOf, shadowingOptions, shadowsOf } from '../timetable/shadowing.js';
import MedicalLimitField, { useMedicalLimit } from './MedicalLimitField.js';
import ReportsToField from './ReportsToField.js';
import { NOBODY, directReportsOf, inManagement, leftBy, managementFrom, reportsToAnswer, reportsToProblem, type LinePerson } from './orgStructure.js';
import { confirmationProblem } from './staffDates.js';
import { EmploymentGroup, PayGroup, PersonalGroup, ScheduleGroup, type ChangeDraft } from './StaffEditGroups.js';
import { EC, EDIT_FORM_CSS, Field, Group, ROW_GAP_VAR } from './StaffEditParts.js';
import { draftOf, formulaWeight, staffPayload, weightProblem, type CareerStep, type StaffDraft } from './staffRecordForm.js';

// The staff record's Edit page (staff-records.md): Personal, Employment, Reporting, Schedule and — with "See pay &
// salaries" — Pay, on one card with one Save. Two columns on a computer (three with Pay), one on a phone. Save stays off
// until the form can be saved, with the first reason beside it; a record this reader may not change shows every field,
// greyed, with the server's reason.

/** A record this reader may see in full but not change (not their HR) — said before Save, as the server would refuse it. */
const NOT_THEIR_HR_REASON = 'Only their HR can change this record.';

/** `?focus=` targets: the field a computer focuses, and the group a phone scrolls to. */
const FOCUS_TARGETS: Record<string, { field: string; group: string }> = {
  hours: { field: 'et-start', group: 'et-g-schedule' },
  'reports-to': { field: 'et-reports-to', group: 'et-g-reporting' },
  'medical-limit': { field: 'et-medical-limit', group: 'et-g-pay' },
};

type Block = { tone: 'missing' | 'wrong'; text: string } | { tone: 'reportsTo' };

export interface StaffEditFormProps {
  id: string | undefined;
  isNew: boolean;
  /** The saved record (null when new). */
  teacher: Teacher | null;
  teachers: Teacher[];
  form: StaffDraft;
  change: ChangeDraft;
  /** The person has changed something since the page opened. */
  touched: boolean;
  seesPay: boolean;
  careerHistory: CareerStep[];
  positions: Position[];
  departments: Department[];
  saveAllowances: (teacherId: string) => Promise<void>;
  /** Allowances typed on Salary and not saved yet — Edit's Save sends them too, so they aren't "nothing changed". */
  allowancesChanged: boolean;
  goBack: () => void;
  /** Drop the typed copy: the form takes the saved record as its starting point (after a half-save, ADR 0079). */
  resetDraft: () => void;
}

export default function StaffEditForm(p: StaffEditFormProps) {
  const { id, isNew, teacher, teachers, form, seesPay } = p;
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { branches } = useBranch();
  const { hasModule, hasView } = usePermissions();
  // Subjects, classes and the lunch split are the Planner's (FB-123, FB-126; ADR 0051, 0053): only planners are pointed there.
  const canPlan = hasModule(MODULES.OPERATION) && hasView(PLAN_TIMETABLE_VIEW);
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const schoolLunch = defaultLunch(settings as Record<string, unknown> | undefined);
  const me = useSignedInUser();
  const ownRecord = !isNew && !!me?.teacherId && me.teacherId === id;
  const today = todayInMalaysia();
  const [saveError, setSaveError] = useState<string | null>(null);
  const change: ChangeDraft = (k, v) => { setSaveError(null); p.change(k, v); };

  // Who they report to (staff-records.md Part B; ADR 0027): the one rule (orgStructure — the server's twin). Current staff
  // only; who has left is worked out by the Malaysian day, as at sign-in.
  const management = managementFrom(p.departments as { departmentId: string; isManagement?: boolean }[]);
  const ranked = p.positions as unknown as { positionId: string; departmentId: string | null; titleWeight: number; reportsToPositionId?: string | null; name?: string }[];
  const linePeople: LinePerson[] = teachers.map(t => ({
    id: t.id, name: t.name, positionId: t.positionId ?? null, reportsToTeacherId: t.reportsToTeacherId ?? null, left: t.isActive === false || leftBy(t.resignedAt, today),
  }));
  const self = { id: isNew ? null : (id ?? null), positionId: form.positionId || null };
  const savedNoManager = !isNew && !!teacher && !teacher.reportsToTeacherId;
  // A Management person saved with no manager opens on "Nobody"; anyone else with none opens unanswered (and flagged).
  const reportsValueOf = (d: StaffDraft) =>
    d.reportsToTeacherId === '' && savedNoManager && inManagement(d.positionId || null, ranked, management) ? NOBODY : d.reportsToTeacherId;
  const reportsValue = reportsValueOf(form);
  const reportsToIssue = reportsToProblem(self, reportsToAnswer(reportsValue), linePeople, ranked, management);

  // Who may change their work terms and the rest of the record — the server's answer; a new record is HR's to add.
  const readOnly = !isNew && teacher?.canEditRecord === false;
  const confirmProblem = confirmationProblem(form.confirmedAt || null, form.joinedAt || null, form.resignedAt || null, today);
  const hoursMissing = form.workStartMinute === '' || form.workEndMinute === '';
  const lunchIssue = !readOnly && form.ownLunch ? lunchProblem(form.lunchText) : null;
  const formula = formulaWeight({ positionId: form.positionId, level: form.level, employmentType: form.employmentType, history: p.careerHistory, positions: p.positions, now: new Date() });
  const weightIssue = seesPay && !form.excludeFromProfitShare && form.ownWeight ? weightProblem(form.weightText) : null;
  const limit = useMedicalLimit({ teacherId: id, enabled: seesPay && !isNew && !ownRecord && !readOnly });
  // Leaving with people under them: said before the save (BR-STAFF-16) — nothing is moved for you.
  const leaverReports = !isNew && id && form.resignedAt ? directReportsOf(linePeople, id) : [];
  // The server's answer (ADR 0042); a new record is whole-school HR's to add, so theirs to tick. No field at all (an
  // older server) = the safe reading, view only.
  const tickRefusal = isNew || !teacher ? null : teacher.onLeaderboardRefusal === undefined ? 'notWholeSchool' : teacher.onLeaderboardRefusal;

  // Shadowing (ADR 0079; BR-PLAN-131, 132): only whoever may set it — planners, whole-school HR, admins — sees it at all.
  // It has its own request, sent after the record and only when it changed.
  const canShadow = !isNew && !!id && (hasView(WHOLE_SCHOOL_HR) || hasView(PLAN_TIMETABLE_VIEW));
  const shadowingQ = useStaffShadowing(canShadow);
  const savedShadows = id ? shadowsOf(shadowingQ.data, id) : [];
  const [shadowDraft, setShadowDraft] = useState<string[] | null>(null);
  const shadows = shadowDraft ?? savedShadows;
  const shadowChanged = shadowDraft !== null && !samePeople(shadowDraft, savedShadows);
  /** The record part of this Save went through and shadowing didn't: later errors say what was kept. */
  const [recordKept, setRecordKept] = useState(false);
  const nameById = new Map(teachers.map(t => [t.id, t.name]));
  const shadowOptions = shadowingOptions(teachers.filter(t => !t.isPlaceholder && t.isActive !== false).map(t => ({
    id: t.id, name: t.name, position: p.positions.find(x => x.positionId === t.positionId)?.name ?? null,
    leftOn: leftBy(t.resignedAt, today) ? t.resignedAt : null,
  })), id ?? '', today);

  const payloadOf = (d: StaffDraft) => staffPayload(d, {
    reportsTo: reportsToAnswer(reportsValueOf(d)), sendTerms: !readOnly, sendTick: !tickRefusal, seesPay,
  });

  const firstName = (teacher?.name ?? form.name).trim().split(/\s+/)[0] ?? '';
  const readOnlyReason = teacher?.outsideTeam ? `${firstName || 'This person'} isn’t in your team, so you can’t change this record.` : NOT_THEIR_HR_REASON;
  const blocks: (Block | null)[] = [
    readOnly ? { tone: 'missing', text: readOnlyReason } : null,
    !form.name.trim() ? { tone: 'missing', text: 'Enter their name.' } : null,
    confirmProblem ? { tone: 'wrong', text: confirmProblem } : null,
    reportsToIssue ? { tone: 'reportsTo' } : null,
    hoursMissing ? { tone: 'missing', text: 'Set their working hours (Start and End).' } : null,
    lunchIssue ? { tone: 'wrong', text: `Lunch break: ${lunchIssue}` } : null,
    weightIssue ? { tone: 'wrong', text: `Profit-share weight: ${weightIssue}` } : null,
    limit.problem ? { tone: limit.unfinished ? 'missing' : 'wrong', text: `Medical claim limit: ${limit.problem}` } : null,
  ];
  const block = blocks.find((b): b is Block => b !== null) ?? null;

  const failText = (e: unknown) => (wasRefused(e) ? e.message
    : isNew ? 'No answer from the server — check the staff list before adding them again.' : 'No answer from the server. Try again.');
  const afterSave = () => {
    void qc.invalidateQueries({ queryKey: ['planner-teachers'] });
    void qc.invalidateQueries({ queryKey: ['salary-teachers'] });
  };
  const createMut = useMutation({
    mutationFn: createTeacher,
    onSuccess: async (created: Teacher | undefined) => {
      if (created?.id) await p.saveAllowances(created.id);
      afterSave();
      showToast(`${form.name.trim()} added`);
      p.goBack();
    },
    onError: e => {
      setSaveError(failText(e));
      // No answer: they may have been added after all — the staff list shows whether they were.
      if (!wasRefused(e)) void qc.invalidateQueries({ queryKey: ['planner-teachers'] });
    },
  });
  const who = (teacher?.name ?? form.name).trim();
  /** Shadowing's own request (ADR 0079): true when saved; else the reason is on screen and the page stays open. */
  const sendShadowing = async (teacherId: string, recordSaved: boolean): Promise<boolean> => {
    try {
      await saveStaffShadowing(teacherId, shadows);
      invalidateShadowing(qc);
      return true;
    } catch (e) {
      const reason = wasRefused(e) ? e.message : recordSaved ? 'no answer from the server. Try again.' : 'No answer from the server. Try again.';
      setSaveError(recordSaved ? halfSavedText(who, reason) : reason);
      // A refusal may come from a list that changed meanwhile: read it again (what's picked stays as picked).
      void qc.invalidateQueries({ queryKey: ['staff-shadowing'] });
      return false;
    }
  };
  const updateMut = useMutation({
    mutationFn: ({ teacherId, data }: { teacherId: string; data: Record<string, unknown> }) => updateTeacher(teacherId, data),
    onSuccess: async (_saved, { teacherId, data }) => {
      await p.saveAllowances(teacherId);
      void qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      void qc.invalidateQueries({ queryKey: ['teacher-allowances', teacherId] });
      // The join date moves every onboarding due date (ADR 0043).
      void qc.invalidateQueries({ queryKey: ['staff-onboarding'] });
      void qc.invalidateQueries({ queryKey: ['my-onboarding', teacherId] });
      if ('medicalOwnLimitSen' in data) void invalidateMedical(qc);
      // The record first, then shadowing only if it changed (ADR 0079). Refused: the page stays, on the saved record.
      if (shadowChanged && !(await sendShadowing(teacherId, true))) {
        setRecordKept(true);
        // Re-seed from the saved record only once it has arrived — offline the refetch pauses, and Save would stay on "Saving…".
        if (await untilScreenHasSaved(qc.invalidateQueries({ queryKey: ['planner-teachers'] }))) p.resetDraft();
        return;
      }
      void qc.invalidateQueries({ queryKey: ['planner-teachers'] });
      showToast(`${form.name.trim()} updated`);
      p.goBack();
    },
    onError: e => setSaveError(failText(e)),
  });
  // Only shadowing differs (it alone changed, or the record already went through on an earlier press).
  const shadowMut = useMutation({
    mutationFn: async (teacherId: string) => { if (!(await sendShadowing(teacherId, recordKept))) throw new Error('refused'); },
    onSuccess: () => { showToast(`${form.name.trim()} updated`); p.goBack(); },
  });
  const saving = createMut.isPending || updateMut.isPending || shadowMut.isPending;

  const save = () => {
    if (readOnly || block || saving) return;
    setSaveError(null);
    const body = { ...payloadOf(form), ...(limit.sendSen !== undefined ? { medicalOwnLimitSen: limit.sendSen } : {}) };
    if (isNew) { createMut.mutate(body as Parameters<typeof createTeacher>[0]); return; }
    // Nothing that would be sent has changed: just go back.
    const unchanged = teacher && limit.sendSen === undefined && !p.allowancesChanged && JSON.stringify(payloadOf(form)) === JSON.stringify(payloadOf(draftOf(teacher)));
    if (unchanged && shadowChanged) { shadowMut.mutate(id!); return; }
    if (unchanged) { p.goBack(); return; }
    updateMut.mutate({ teacherId: id!, data: body });
  };

  // `?focus=`: once per entry to the page — a computer focuses the field, a phone scrolls its group into view.
  const [params] = useSearchParams();
  const { key: entry } = useLocation();
  const focusAsked = params.get('focus');
  const handled = useRef<string | null>(null);
  const limitSettled = !limit.q.isLoading;
  useEffect(() => {
    const target = focusAsked ? FOCUS_TARGETS[focusAsked] : undefined;
    if (!target || handled.current === entry) return;
    if (focusAsked === 'medical-limit' && !limitSettled) return;
    handled.current = entry;
    const heading = document.getElementById(target.group);
    const field = document.getElementById(target.field);
    if (!isMobile && field) {
      field.focus();
      if (document.activeElement === field) return;
    }
    // The app scrolls in its own container, not the window; the heading's scroll margin leaves 16 px above it.
    heading?.scrollIntoView({ block: 'start' });
  }, [entry, focusAsked, isMobile, limitSettled]);

  const groups = {
    personal: (
      <PersonalGroup form={form} change={change} isMobile={isMobile} autoFocusName={!isMobile && !focusAsked}
        otherColours={teachers.filter(t => t.id !== id).map(t => t.color)} />
    ),
    employment: (
      <EmploymentGroup form={form} change={change} isMobile={isMobile} today={today} confirmProblem={confirmProblem}
        leaverReports={leaverReports} tickRefusal={tickRefusal} />
    ),
    reporting: (
      // On new staff too (BR-STAFF-4): answered before they can be added.
      <Group id="et-g-reporting" title="Reporting">
        <ReportsToField value={reportsValue} onChange={v => change('reportsToTeacherId', v)} self={self} staff={linePeople}
          positions={ranked as never} management={management} mobile={isMobile} />
      </Group>
    ),
    schedule: (
      <ScheduleGroup form={form} change={change} isMobile={isMobile} showHoursMissing={p.touched && hoursMissing} schoolLunch={schoolLunch}
        lunchIssue={lunchIssue} termsLocked={readOnly} branchOptions={branches.map(b => ({ value: b.id, label: b.name }))} canPlan={canPlan}
        shadowingSlot={canShadow ? (
          <Field id="et-shadowing" label="Shadowing" isMobile={isMobile}>
            <ShadowingField id="et-shadowing" options={shadowOptions} values={shadows} compact={!isMobile}
              onChange={v => { setSaveError(null); setShadowDraft(v); }} disabled={shadowingQ.isPending}
              failed={shadowingQ.isError && !shadowingQ.data} retrying={shadowingQ.isFetching} onRetry={() => void shadowingQ.refetch()}
              shadowedBy={id ? shadowersOf(shadowingQ.data, id).map(x => nameById.get(x) ?? '').filter(Boolean).sort((a, b) => a.localeCompare(b)) : []} />
          </Field>
        ) : undefined} />
    ),
    pay: seesPay ? (
      <PayGroup form={form} change={change} isMobile={isMobile} formula={formula} weightIssue={weightIssue}
        limitSlot={isNew ? undefined : <MedicalLimitField limit={limit} ownRecord={ownRecord} firstName={firstName} isMobile={isMobile} />} />
    ) : null,
  };
  // Personal, Employment | Reporting, Schedule | Pay (the phone reads them in that order).
  const columns: ReactNode[][] = [[groups.personal, groups.employment], [groups.reporting, groups.schedule], ...(groups.pay ? [[groups.pay]] : [])];
  // Three columns are the tallest form: rows a step closer (12, not 16) and a shorter footer gap, so Save stays on a 13"
  // laptop's screen (1280 × 800) with Reports to's suggestions and a last working day showing.
  const threeColumns = !isMobile && columns.length === 3;

  const reason = block && block.tone === 'reportsTo' ? (
    // Save waits on Reports to — a short pointer that takes you there (the reason sits under the field).
    <button type="button" onClick={() => document.getElementById('et-reports-to')?.focus()}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 32, padding: '4px 12px', border: 'none', borderRadius: 8, background: EC.amberBg, color: EC.amberText, fontFamily: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
      <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 12 }} /> Choose who they report to
    </button>
  ) : block && block.tone !== 'reportsTo' ? (
    <p id="et-save-reason" role="status" style={{ margin: 0, fontSize: 12, lineHeight: 1.4, color: block.tone === 'wrong' ? EC.red : EC.muted }}>{block.text}</p>
  ) : saveError ? (
    <p id="et-save-reason" role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.4, color: EC.red }}>{saveError}</p>
  ) : null;

  const btnHeight = isMobile ? 44 : 36;
  const saveOff = saving || (!!block && !readOnly);
  const buttons = (
    <div style={{ display: 'flex', gap: 8, flexShrink: 0, ...(isMobile ? { width: '100%' } : {}) }}>
      <button type="button" onClick={p.goBack}
        style={{ height: btnHeight, padding: '0 16px', flex: isMobile ? 1 : undefined, fontSize: isMobile ? 16 : 13, fontWeight: 600, borderRadius: 8, border: `1px solid ${EC.border}`, background: '#fff', color: EC.text, fontFamily: 'inherit', cursor: 'pointer' }}>
        {readOnly ? 'Back' : 'Cancel'}
      </button>
      <button type="button" onClick={save} disabled={saveOff} aria-disabled={readOnly || undefined} aria-describedby={readOnly ? 'et-save-reason' : undefined}
        style={{
          height: btnHeight, padding: '0 24px', flex: isMobile ? 2 : undefined, fontSize: isMobile ? 16 : 13, fontWeight: 600, borderRadius: 8, border: 'none',
          background: EC.accent, color: '#fff', fontFamily: 'inherit', opacity: saveOff || readOnly ? 0.55 : 1, cursor: saveOff || readOnly ? 'default' : 'pointer',
        }}>
        {saving ? (isNew ? 'Adding…' : 'Saving…') : isNew ? 'Add staff member' : 'Save'}
      </button>
    </div>
  );

  return (
    <div className={readOnly ? 'et-form et-readonly' : 'et-form'} aria-busy={saving || undefined}
      style={{ background: '#fff', borderRadius: 14, border: '1px solid #eef0f4', padding: isMobile ? 16 : 24, ...(threeColumns ? { [ROW_GAP_VAR]: '12px' } : {}) }}>
      <style>{EDIT_FORM_CSS}</style>
      <fieldset disabled={readOnly || saving} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        {isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {columns.flat().map((g, i) => (
              <div key={i} style={i ? { borderTop: `1px solid ${EC.border}`, marginTop: 24, paddingTop: 24 } : undefined}>{g}</div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`, columnGap: 32 }}>
            {columns.map((col, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 }}>
                {col.map((g, j) => <div key={j}>{g}</div>)}
              </div>
            ))}
          </div>
        )}
      </fieldset>
      <div style={{
        marginTop: threeColumns ? 16 : 24, paddingTop: 16, borderTop: `1px solid ${EC.border}`, display: 'flex', gap: isMobile ? 12 : 16,
        flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', justifyContent: 'space-between',
      }}>
        <div style={{ flex: 1, minWidth: 0 }}>{reason}</div>
        {buttons}
      </div>
    </div>
  );
}
