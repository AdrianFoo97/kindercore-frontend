import { useState, useEffect, useMemo, useRef, Fragment, type ReactNode } from 'react';
import { Link, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons';
import { fetchTeachers } from '../../api/planner.js';
import { fetchPositions, fetchLevelIncentives, fetchDepartments } from '../../api/salary.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { FIRST_ENTRY_STATE, hasInAppHistory, useGoBack } from '../../hooks/useGoBack.js';
import { fetchCareerRecords } from '../../api/career.js';
import { useStaffAccess } from '../teachers/staffAccess.js';
import { fetchAllowanceTypes, fetchTeacherAllowances, upsertTeacherAllowances } from '../../api/allowance.js';
import { useToast } from '../../components/common/Toast.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { AppraisalTab } from '../appraisals/AppraisalTab.js';
import { StaffStrengthsSection } from '../strengths/StaffStrengthsSection.js';
import StaffMedicalClaimsSection from '../medicalClaims/StaffMedicalClaimsSection.js';
import StaffIncentivesSection from '../payIncentives/StaffIncentivesSection.js';
import StaffTrainingSection from '../externalTraining/StaffTrainingSection.js';
import { QUALIFICATION_ALLOWANCE, fetchPersonIncentives, personIncentivesKey } from '../../api/payIncentives.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import type { Teacher } from '../../types/index.js';
import SeniorityWagesCard from './SeniorityWagesCard.js';
import { fetchSeniority, seniorityKey } from '../../api/seniority.js';
import { pickUnusedColor } from './staffColours.js';
import { careerInEffect, draftOf, leavingChip, newStaffDraft, type StaffDraft } from './staffRecordForm.js';
import type { ChangeDraft } from './StaffEditGroups.js';
import StaffEditForm from './StaffEditForm.js';
import StaffCareerSection, { useCareerDrafts } from './StaffCareerSection.js';

const C = {
  primary: '#5a67d8', primaryLight: '#eef0fa', card: '#fff', text: '#1e293b',
  muted: '#94a3b8', sub: '#475569', border: '#e2e8f0', green: '#059669',
};
/** The Edit page's card: two columns, or three with Pay — whole on a 13" laptop (feedback_form_fits_laptop). */
const EDIT_WIDTH = 960;
const EDIT_WIDTH_WITH_PAY = 1120;
/** Every other section (Career History, Salary…). */
const SECTION_WIDTH = 860;

type Tab = 'personal' | 'career' | 'strengths' | 'training' | 'salary' | 'medical' | 'appraisals';
const SECTION_LABELS: Record<Tab, string> = { personal: 'Edit', career: 'Career History', strengths: 'Strengths', training: 'Training', salary: 'Salary', medical: 'Medical claims', appraisals: 'Appraisals' };
/** The retired Operations section's address — now part of Edit. */
const OLD_OPERATIONS_TAB = 'operations';

// Detect the system-managed Level Allowance row by name. The amount
// for this row is auto-derived from the position+level matrix, not
// editable per teacher.
function isLevelAllowance(name: string): boolean {
  return name.trim().toLowerCase() === 'level allowance';
}

/** Keyed by the record: going from one staff member to another remounts, so one record's typing never lands on the next. */
export default function EditTeacherPage() {
  const { id } = useParams<{ id: string }>();
  return <StaffRecordPage key={id ?? 'new'} />;
}

function StaffRecordPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { showToast } = useToast();
  // /teachers/new has no :id.
  const isNew = !id || id === 'new';
  // Without “See pay & salaries”: no Salary tab, no pay fields, no position/level
  // changes (they set the salary) — the server refuses them too.
  const { seesPay, wholeSchool, recordsTraining } = useStaffAccess();
  const { isMobile } = useIsMobile();

  const teachersQ = useQuery({ queryKey: ['planner-teachers'], queryFn: fetchTeachers });
  const teachers: Teacher[] = useMemo(() => teachersQ.data ?? [], [teachersQ.data]);
  const { data: allPositions = [] } = useQuery({ queryKey: ['salary-positions'], queryFn: fetchPositions });
  const { data: departmentList = [] } = useQuery({ queryKey: ['departments'], queryFn: fetchDepartments });
  const { data: allIncentives = [] } = useQuery({ queryKey: ['salary-incentives'], queryFn: fetchLevelIncentives });
  const { data: seniority } = useQuery({ queryKey: seniorityKey(id ?? ''), queryFn: () => fetchSeniority(id!), enabled: !!id && !isNew && seesPay });
  const { data: careerHistory = [] } = useQuery({
    queryKey: ['career-records', id],
    queryFn: () => fetchCareerRecords(id!),
    enabled: !isNew && !!id,
  });
  const { data: allowTypes = [] } = useQuery({ queryKey: ['allowance-types'], queryFn: fetchAllowanceTypes });
  const { data: loadedAllowances } = useQuery({
    queryKey: ['teacher-allowances', id],
    queryFn: () => fetchTeacherAllowances(id!),
    enabled: !isNew && !!id && seesPay,
  });

  // A qualification tier sets their Qualification Allowance: shown here, changed only through the tier.
  const { data: incentives } = useQuery({
    queryKey: personIncentivesKey(id ?? ''),
    queryFn: () => fetchPersonIncentives(id!),
    enabled: !isNew && !!id && seesPay,
  });
  const isTierSet = (name: string) => !!incentives?.tierId && name === QUALIFICATION_ALLOWANCE;
  const tierSetTypeId = incentives?.tierId ? allowTypes.find(t => t.name === QUALIFICATION_ALLOWANCE)?.id ?? null : null;

  const teacherAllowanceData = useMemo(() => loadedAllowances ?? [], [loadedAllowances]);

  const teacher = useMemo(() => (isNew ? null : teachers.find(t => t.id === id) ?? null), [teachers, id, isNew]);

  // One section at a time, picked from the Staff list's ⋯ menu (?tab=); no tab strip. Edit is the default, and the only
  // section of a new staff member. Switching section keeps unsaved edits: it's the same page, only the address changes.
  const [searchParams, setSearchParams] = useSearchParams();
  const asked = searchParams.get('tab') as Tab | null;
  // Training: whoever records staff training (read-only on their own record) — never needs pay.
  const tab: Tab = asked && asked in SECTION_LABELS && !((asked === 'salary' || asked === 'medical') && !seesPay) && !(asked === 'training' && !recordsTraining)
    && !((asked === 'appraisals' || asked === 'strengths' || asked === 'medical' || asked === 'training') && isNew) ? asked : 'personal';
  const setTab = (t: Tab) => setSearchParams(t === 'personal' ? {} : { tab: t });
  const show = (t: Tab) => (isNew ? t === 'personal' : tab === t);
  // Old links to the Operations section (bookmarks, other screens) open Edit; the address drops the old name. The
  // replace gives the entry a new key, so a first entry (a bookmark) says so in its state — Back then goes to the list.
  const { key: entryKey, state: entryState } = useLocation();
  useEffect(() => {
    if (searchParams.get('tab') !== OLD_OPERATIONS_TAB) return;
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    setSearchParams(next, { replace: true, state: hasInAppHistory(entryKey, entryState) ? entryState : FIRST_ENTRY_STATE });
  }, [searchParams, setSearchParams, entryKey, entryState]);
  // Cancel, Back and Save go back to where they came from.
  const goBack = useGoBack('/teachers');

  // The form: the saved record (or a new person) until the first change, then this person's own copy.
  const saved = useMemo<StaffDraft | null>(() => {
    if (isNew) return teachersQ.data ? newStaffDraft(pickUnusedColor(teachers.map(t => t.color))) : null;
    return teacher ? draftOf(teacher) : null;
  }, [isNew, teachersQ.data, teachers, teacher]);
  const [draft, setDraft] = useState<StaffDraft | null>(null);
  const form = draft ?? saved;
  const change: ChangeDraft = (key, value) => setDraft(d => {
    const base = d ?? saved;
    return base ? { ...base, [key]: value } : d;
  });

  const [allowanceDrafts, setAllowanceDrafts] = useState<Record<string, number>>({});
  const [allowanceSaving, setAllowanceSaving] = useState(false);
  // Career History's half-filled forms live here, so going to another section and back keeps them.
  const careerDrafts = useCareerDrafts();

  // Load teacher allowances into draft state
  // Every fresh copy, even an empty one (a qualification tier set to None removes that allowance, and a stale amount left
  // here would be saved back as pay): an amount still as it was saved takes the fresh one, and so does the tier-set
  // allowance; one typed and not saved yet is kept.
  const lastSaved = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!loadedAllowances) return;
    const fresh: Record<string, number> = {};
    for (const a of loadedAllowances) fresh[a.allowanceTypeId] = a.amount;
    const before = lastSaved.current;
    lastSaved.current = fresh;
    setAllowanceDrafts(drafts => {
      const next: Record<string, number> = {};
      for (const typeId of new Set([...Object.keys(drafts), ...Object.keys(fresh)])) {
        const untouched = typeId === tierSetTypeId || (drafts[typeId] ?? 0) === (before[typeId] ?? 0);
        const amount = untouched ? fresh[typeId] : drafts[typeId];
        if (amount !== undefined) next[typeId] = amount;
      }
      return next;
    });
  }, [loadedAllowances, tierSetTypeId]);

  const editing = show('personal');
  const width = editing ? (seesPay ? EDIT_WIDTH_WITH_PAY : EDIT_WIDTH) : SECTION_WIDTH;
  // The three-column Edit is the tallest page: a tighter top so Save stays on a 13" laptop's screen.
  const compact = editing && seesPay && !isMobile;
  const slow = useDelayedFlag(!teachersQ.data && !teachersQ.isError);
  const todayMy = todayInMalaysia();

  // After every hook, so the hook order never changes between renders: the four states before the record.
  if (!form) {
    const state = teachersQ.data ? (
      <StateLine text="Staff member not found." action="Back to staff" onAction={goBack} />
    ) : teachersQ.isError ? (
      <StateLine text="Couldn’t load this staff record." action="Retry" onAction={() => void teachersQ.refetch()} />
    ) : slow ? (
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 48 }}><LoadingSpinner /></div>
    ) : null;
    return <RecordFrame width={width} compact={compact} title="Staff member" color={null} chip={null} onBack={goBack}>{state}</RecordFrame>;
  }

  const { resignedAt, positionId, salaryType, fixedSalaryAmount, hourlyRate } = form;
  const isFixedSalary = salaryType === 'fixed';
  const isHourly = salaryType === 'hourly';

  const getAmt = (typeId: string) => allowanceDrafts[typeId] ?? 0;
  // Allowances typed on Salary and not saved there yet: Edit's Save sends them too, so it never "just goes back" over them.
  const savedAllowance = new Map(teacherAllowanceData.map(a => [a.allowanceTypeId, a.amount]));
  const allowancesChanged = Object.entries(allowanceDrafts).some(([typeId, amount]) => amount !== (savedAllowance.get(typeId) ?? 0));
  const setAmt = (typeId: string, v: number) => setAllowanceDrafts(prev => ({ ...prev, [typeId]: v }));

  // Show every allowance type — admins can rename them but the set
  // is fixed system-wide. Each row carries its own enable checkbox so
  // a teacher with 0 KPI Allowance is explicitly opted out, not just
  // a default-zero accident. If the DB doesn't yet have a Level
  // Allowance row (server seed hasn't run), we synthesize one so the
  // UI is consistent regardless of seed state. The "Level Allowance"
  // row is skipped from totalAllowances because the level incentive
  // is added separately in totalSalary (avoid double-counting).
  const visibleAllowTypes = (() => {
    const list: any[] = [...allowTypes];
    const hasLevel = list.some(at => isLevelAllowance(at.name));
    if (!hasLevel) {
      list.push({
        id: '__virtual_level_allowance__',
        name: 'Level Allowance',
        isDefault: true,
        sortOrder: 99,
        parentId: null,
      });
    }
    return list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  })();
  const totalAllowances = visibleAllowTypes.reduce((sum, at) => {
    if (isLevelAllowance(at.name)) return sum;
    return sum + getAmt(at.id);
  }, 0);

  const saveAllowances = async (teacherId: string) => {
    // Exclude Level Allowance — its value is derived from the level
    // incentive matrix and isn't stored as a TeacherAllowance row.
    // Also skip the synthetic placeholder if the DB row doesn't exist
    // yet (seed hasn't run).
    const entries = visibleAllowTypes
      .filter(at => !isLevelAllowance(at.name) && !isTierSet(at.name) && !String(at.id).startsWith('__virtual'))
      .map(at => ({ allowanceTypeId: at.id, amount: getAmt(at.id) }));
    await upsertTeacherAllowances(teacherId, entries);
  };

  const handleSaveAllowancesOnly = async () => {
    if (!id) return;
    setAllowanceSaving(true);
    try {
      await saveAllowances(id);
      qc.invalidateQueries({ queryKey: ['teacher-allowances', id] });
      qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      showToast('Allowances saved');
    } catch (e: any) {
      showToast(e?.message ?? 'Failed to save', 'error');
    }
    setAllowanceSaving(false);
  };

  // Salary breakdown — from the career record in effect today, the same rule payroll and My Pay use, so this page
  // can't show a different salary from what's paid. No record yet (or none started) → the staff row's position/level.
  const payCareer = careerInEffect(careerHistory, new Date());
  const payPositionId = payCareer?.positionId ?? positionId;
  const payLevel = payCareer?.level ?? form.level;
  const pos = allPositions.find(p => p.positionId === payPositionId);
  const basic = pos?.basicSalary ?? 0;
  const inc = allIncentives.find(i => i.positionId === payPositionId && i.level === payLevel);
  const levelInc = inc?.amount ?? 0;
  // Hourly calculation: hourlyRate × net hours/day (minus 1h lunch if 6+h) × days/week × 4.33
  const rawHoursPerDay = (form.workStartMinute !== '' && form.workEndMinute !== '') ? (Number(form.workEndMinute) - Number(form.workStartMinute)) / 60 : 0;
  const hoursPerDay = rawHoursPerDay >= 6 ? rawHoursPerDay - 1 : rawHoursPerDay;
  const monthlyHours = hoursPerDay * form.workDays.length * 4.33;
  const hourlyBasic = hourlyRate * monthlyHours;

  // Seniority wages this month (an allowance — basic never changes; staff-records.md §15).
  const seniorityNow = seniority?.monthlyNow ?? 0;
  const totalSalary = salaryType === 'hourly'
    ? hourlyBasic + totalAllowances + seniorityNow
    : salaryType === 'fixed'
    ? fixedSalaryAmount + totalAllowances + seniorityNow
    : (payPositionId ? basic + levelInc + totalAllowances + seniorityNow : 0);

  const crumb = !isNew && tab !== 'personal' ? (
    <>
      <button type="button" onClick={() => setTab('personal')} style={s.crumbLink}>{teacher?.name ?? '…'}</button>
      <span aria-hidden style={s.crumbSep}>/</span>
      <span style={s.crumbHere}>{SECTION_LABELS[tab]}</span>
    </>
  ) : <span style={s.crumbHere}>{isNew ? 'New' : teacher?.name ?? '…'}</span>;

  return (
    <RecordFrame width={width} compact={compact} title={isNew ? 'New staff member' : teacher?.name ?? 'Staff member'} color={form.color}
      chip={leavingChip(resignedAt, todayMy)} crumb={crumb} onBack={goBack}>
      {editing && (
        <StaffEditForm id={id} isNew={isNew} teacher={teacher} teachers={teachers} form={form} change={change} touched={draft !== null}
          seesPay={seesPay} careerHistory={careerHistory} positions={allPositions} departments={departmentList}
          saveAllowances={saveAllowances} allowancesChanged={allowancesChanged} goBack={goBack} resetDraft={() => setDraft(null)} />
      )}

      {show('career') && <StaffCareerSection id={id} isNew={isNew} seesPay={seesPay} form={form} change={change} careerHistory={careerHistory} allPositions={allPositions} departmentList={departmentList}
        drafts={careerDrafts} />}

      {/* ── Salary ── */}
      {show('salary') && (
        <>
          {/* Salary hero */}
          {totalSalary > 0 && (
            <div style={{ ...s.card, background: 'linear-gradient(135deg, #f8fafc 0%, #eef0fa 100%)', borderColor: '#c7d2fe' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>Current Monthly Salary</div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: C.green, lineHeight: 1 }}>RM {totalSalary.toLocaleString()}</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: 12, color: C.sub }}>
                  {isHourly ? (
                    <>
                      <div style={{ fontWeight: 600 }}>Hourly Rate</div>
                      <div style={{ color: C.muted, fontSize: 11, marginTop: 2 }}>RM {hourlyRate} × {monthlyHours.toFixed(0)} hrs</div>
                    </>
                  ) : isFixedSalary ? (
                    <>
                      <div style={{ fontWeight: 600 }}>Fixed Salary</div>
                      {totalAllowances > 0 && <div style={{ color: C.muted, fontSize: 11, marginTop: 2 }}>{fixedSalaryAmount.toLocaleString()} + {totalAllowances.toLocaleString()} allowances</div>}
                    </>
                  ) : payPositionId ? (
                    <>
                      <div>{pos?.name} — Level {payLevel}</div>
                      <div style={{ color: C.muted, fontSize: 11, marginTop: 2 }}>Basic + Incentive + Allowances</div>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          {/* Allowances — render top-level types as flat rows.
              Types that have children (e.g. Other Allowance) act
              as category sums: their input shows the total of
              all child amounts and is disabled. Children render
              indented under their parent. */}
          <div style={s.card}>
            <h2 style={s.sectionTitle}>Allowances</h2>
            {visibleAllowTypes.length === 0 ? (
              <p style={{ fontSize: 12, color: C.muted, margin: 0 }}>No allowance types configured. Add them in Settings &gt; Payroll.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {visibleAllowTypes
                  .filter(at => !at.parentId)
                  .map(parent => {
                    const children = visibleAllowTypes.filter(c => c.parentId === parent.id);
                    const childrenSum = children.reduce((sum, c) => sum + getAmt(c.id), 0);
                    return (
                      <Fragment key={parent.id}>
                        <AllowanceRow
                          at={parent}
                          amount={isLevelAllowance(parent.name) ? levelInc : (children.length > 0 ? childrenSum : getAmt(parent.id))}
                          disabled={isLevelAllowance(parent.name) || children.length > 0 || isTierSet(parent.name)}
                          setByTier={isTierSet(parent.name)}
                          isLevel={isLevelAllowance(parent.name)}
                          level={payLevel}
                          onChange={v => setAmt(parent.id, v)}
                        />
                        {children.map(child => (
                          <div key={child.id} style={{
                            paddingLeft: 24,
                            borderLeft: `2px solid ${C.border}`,
                            marginLeft: 8,
                          }}>
                            <AllowanceRow
                              at={child}
                              amount={getAmt(child.id)}
                              disabled={isTierSet(child.name)}
                              setByTier={isTierSet(child.name)}
                              isLevel={false}
                              level={payLevel}
                              onChange={v => setAmt(child.id, v)}
                            />
                          </div>
                        ))}
                      </Fragment>
                    );
                  })}
              </div>
            )}
          </div>
          {!isNew && id && <SeniorityWagesCard teacherId={id} data={seniority} canAdd={seesPay} canCorrect={seesPay && wholeSchool} mobile={isMobile} />}
          {/* Salary Breakdown */}
          {totalSalary > 0 && (
            <div style={s.card}>
              <h2 style={s.sectionTitle}>Salary Breakdown</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                {isHourly ? (
                  <Row label={`Hourly (RM ${hourlyRate} × ${monthlyHours.toFixed(0)} hrs)`} value={hourlyBasic} />
                ) : isFixedSalary ? (
                  <Row label="Fixed Salary" value={fixedSalaryAmount} />
                ) : payPositionId ? (
                  <>
                    <Row label={`Basic Salary (${pos?.positionId})`} value={basic} />
                    <Row label={`Level ${payLevel} Incentive`} value={levelInc} />
                  </>
                ) : null}
                {visibleAllowTypes.map(at => (
                  getAmt(at.id) > 0 ? <Row key={at.id} label={at.name} value={getAmt(at.id)} /> : null
                ))}
                {seniorityNow > 0 && <Row label="Seniority Wages" value={Math.round(seniorityNow * 100) / 100} />}
                <div style={{ borderTop: `2px solid ${C.border}`, paddingTop: 10, marginTop: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, color: C.text, fontSize: 14 }}>Total</span>
                  <span style={{ fontWeight: 800, fontSize: 18, color: C.green }}>RM {totalSalary.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {show('strengths') && id && <StaffStrengthsSection teacherId={id} />}
      {show('training') && id && <StaffTrainingSection teacherId={id} />}
      {show('medical') && id && <StaffMedicalClaimsSection teacherId={id} />}

      {show('appraisals') && id && <AppraisalTab teacherId={id} />}
      {show('salary') && !isNew && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
          <button onClick={handleSaveAllowancesOnly} disabled={allowanceSaving} style={{ ...s.saveBtn, opacity: allowanceSaving ? 0.6 : 1 }}>
            {allowanceSaving ? 'Saving…' : 'Save Allowances'}
          </button>
        </div>
      )}
      {/* Below the allowances: required training this semester and the qualification tier (each saves on its own). */}
      {show('salary') && !isNew && id && <StaffIncentivesSection teacherId={id} />}
    </RecordFrame>
  );
}

/** The record's page: back, "Staff / name / section", the title with their colour and leaving chip, then the section. */
function RecordFrame({ width, compact, title, color, chip, crumb, onBack, children }: {
  width: number; compact: boolean; title: string; color: string | null; chip: ReturnType<typeof leavingChip>; crumb?: ReactNode; onBack: () => void; children: ReactNode;
}) {
  return (
    <div className="m-pad" style={compact ? { ...s.page, paddingTop: 24 } : s.page}>
      <style>{`@media (hover: hover) { .et-back-btn:hover { background: #f1f5f9 !important; color: ${C.text} !important; border-color: #cbd5e1 !important; } }`}</style>
      <div style={{ maxWidth: width, margin: '0 auto' }}>
        <div style={compact ? { ...s.breadcrumb, marginBottom: 8 } : s.breadcrumb}>
          <button type="button" onClick={onBack} className="et-back-btn back-btn" style={s.backBtn} title="Back" aria-label="Back">
            <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 11 }} />
          </button>
          <Link to="/teachers" style={s.crumbLink}>Staff</Link>
          {crumb && <><span aria-hidden style={s.crumbSep}>/</span>{crumb}</>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: compact ? 12 : 16 }}>
          {color && <span aria-hidden style={{ width: 14, height: 14, borderRadius: '50%', background: color, flexShrink: 0 }} />}
          <h1 style={s.heading}>{title}</h1>
          {chip && (
            <span style={{
              padding: '2px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600,
              ...(chip.tone === 'leaving' ? { background: '#fffbeb', color: '#92400e', border: '1px solid #fde68a' } : { background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' }),
            }}>{chip.label}</span>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Not found / couldn't load: one line and the way on. */
function StateLine({ text, action, onAction }: { text: string; action: string; onAction: () => void }) {
  return (
    <div role="status" style={{ marginTop: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>{text}</p>
      <button type="button" onClick={onAction} style={s.cancelBtn}>{action}</button>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span style={{ color: '#64748b' }}>{label}</span>
      <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>RM {value.toLocaleString()}</span>
    </div>
  );
}

// One row in the EditTeacher allowances list. Shared between top-level
// and nested children. `disabled` covers two cases: the Level Allowance
// (auto from level matrix) and parent rows that show the sum of their
// children (and therefore aren't directly editable).
function AllowanceRow({
  at, amount, disabled, isLevel, level, onChange, setByTier = false,
}: {
  at: { id: string; name: string };
  amount: number;
  disabled: boolean;
  /** The Qualification Allowance of someone with a qualification tier: the tier's amount, read-only. */
  setByTier?: boolean;
  isLevel: boolean;
  level: number;
  onChange: (v: number) => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ fontSize: 13, color: C.sub, flex: 1 }}>
        {at.name}
        {isLevel && (
          <span style={{
            marginLeft: 8, fontSize: 10, fontWeight: 600,
            color: C.muted, textTransform: 'uppercase', letterSpacing: '0.05em',
          }}>
            Auto · Level {level}
          </span>
        )}
        {disabled && !isLevel && (
          <span style={{
            marginLeft: 8, fontSize: 10, fontWeight: 600,
            color: C.muted, textTransform: 'uppercase', letterSpacing: '0.05em',
          }}>
            {setByTier ? 'Auto · Tier' : 'Sum of sub-types'}
          </span>
        )}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, width: 140 }}>
        <span style={{ fontSize: 12, color: C.muted }}>RM</span>
        <input
          style={{
            ...s.input,
            textAlign: 'right', fontWeight: 600,
            background: disabled ? '#f1f5f9' : '#fff',
            color: disabled ? C.muted : C.text,
            cursor: disabled ? 'default' : 'text',
          }}
          type="text" inputMode="numeric"
          disabled={disabled}
          value={amount}
          onChange={e => {
            if (disabled) return;
            onChange(Number(e.target.value.replace(/[^\d.]/g, '')));
          }}
        />
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: { padding: '28px 32px', background: '#f8fafc', minHeight: '100vh', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#1e293b' },
  breadcrumb: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 },
  backBtn: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 7, border: `1px solid ${C.border}`, background: C.card, color: '#64748b', cursor: 'pointer', transition: 'all 0.1s' },
  crumbLink: { fontSize: 13, fontWeight: 600, color: C.primary, cursor: 'pointer', textDecoration: 'none', background: 'none', border: 'none', padding: 0, fontFamily: 'inherit' },
  crumbSep: { color: C.muted, fontSize: 11 },
  crumbHere: { fontSize: 13, color: C.sub, fontWeight: 500 },
  heading: { fontSize: 22, fontWeight: 800, color: C.text, margin: 0 },

  // Cards
  card: {
    background: C.card, borderRadius: 14, padding: '22px 26px', border: '1px solid #eef0f4', marginBottom: 16,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
  },
  sectionTitle: { fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase' as const, letterSpacing: '0.06em', margin: '0 0 14px' },
  input: { width: '100%', padding: '9px 12px', fontSize: 13, border: `1px solid ${C.border}`, borderRadius: 8, outline: 'none', boxSizing: 'border-box' as const, fontFamily: 'inherit' },

  // Actions
  cancelBtn: { padding: '10px 22px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, cursor: 'pointer', fontFamily: 'inherit' },
  saveBtn: { padding: '10px 28px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', background: C.primary, color: '#fff', cursor: 'pointer' },
};
