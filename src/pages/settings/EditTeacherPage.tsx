import { useState, useEffect, useMemo, Fragment } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrash, faPen, faStar, faArrowUp, faChevronLeft, faRoad, faCircleExclamation, faCheck, faArrowsUpDown } from '@fortawesome/free-solid-svg-icons';
import {
  fetchTeachers, createTeacher, updateTeacher,
  fetchClassrooms, fetchSubjects,
} from '../../api/planner.js';
import { fetchPositions, fetchLevelIncentives, fetchDepartments } from '../../api/salary.js';
import { NOBODY, directReportsOf, inManagement, leftBy, managementFrom, reportsToAnswer, reportsToProblem, type LinePerson } from './orgStructure.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import LeaderboardTickCard from './LeaderboardTickCard.js';
import ReportsToField from './ReportsToField.js';
import { fetchCareerRecords, createCareerRecord, updateCareerRecord, deleteCareerRecord } from '../../api/career.js';
import { useStaffAccess } from '../teachers/staffAccess.js';
import { fetchAllowanceTypes, fetchTeacherAllowances, upsertTeacherAllowances } from '../../api/allowance.js';
import { useToast } from '../../components/common/Toast.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { AppraisalTab } from '../appraisals/AppraisalTab.js';
import { useBranch } from '../branches/useBranch.js';
import { allowedToSave, choiceOn, subjectChoices, toggleChoice } from './teacherPlanning.js';
import { defaultLunch, lunchProblem } from '../../utils/lunchBreak.js';
import { fetchSettings } from '../../api/settings.js';
import { TIME_CHOICES } from '../../utils/timeChoices.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { confirmationProblem, durationLabel, soFarLabel } from './staffDates.js';
import SeniorityWagesCard from './SeniorityWagesCard.js';
import { fetchSeniority, seniorityKey } from '../../api/seniority.js';

const C = {
  primary: '#5a67d8', primaryLight: '#eef0fa', card: '#fff', text: '#1e293b',
  muted: '#94a3b8', sub: '#475569', border: '#e2e8f0', green: '#059669',
};
const PRESET_COLORS = ['#ef4444','#f97316','#eab308','#22c55e','#06b6d4','#3b82f6','#8b5cf6','#ec4899','#6b7280','#0ea5e9','#14b8a6','#a855f7'];

function randomHexColor(): string {
  // HSL-based random for nicer, more saturated colors
  const h = Math.floor(Math.random() * 360);
  const s = 55 + Math.floor(Math.random() * 25); // 55-80%
  const l = 45 + Math.floor(Math.random() * 15); // 45-60%
  // Convert HSL to hex
  const a = s * Math.min(l, 100 - l) / 10000;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function pickUnusedColor(usedColors: string[]): string {
  const used = new Set(usedColors.map(c => c?.toLowerCase()));
  const available = PRESET_COLORS.filter(c => !used.has(c.toLowerCase()));
  if (available.length > 0) return available[0];
  return randomUnusedHexColor(usedColors);
}

function randomUnusedHexColor(usedColors: string[]): string {
  const used = new Set(usedColors.filter(Boolean).map(c => c.toLowerCase()));
  for (let i = 0; i < 50; i++) {
    const c = randomHexColor();
    if (!used.has(c.toLowerCase())) return c;
  }
  return randomHexColor();
}
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
type Tab = 'personal' | 'operations' | 'career' | 'salary' | 'appraisals';
const SECTION_LABELS: Record<Tab, string> = { personal: 'Personal', operations: 'Operations', career: 'Career History', salary: 'Salary', appraisals: 'Appraisals' };

/** 450 → "7 h 30 min". */
const hoursLabel = (m: number) => { const h = Math.floor(Math.max(0, m) / 60), r = Math.max(0, m) % 60; return [h ? `${h} h` : '', r ? `${r} min` : '', !h && !r ? '0 h' : ''].filter(Boolean).join(' '); };

function minutesToTime(m: number): string {
  const h = Math.floor(m / 60), mm = m % 60, p = h >= 12 ? 'PM' : 'AM';
  return `${h === 0 ? 12 : h > 12 ? h - 12 : h}:${String(mm).padStart(2, '0')} ${p}`;
}

// Detect the system-managed Level Allowance row by name. The amount
// for this row is auto-derived from the position+level matrix, not
// editable per teacher.
function isLevelAllowance(name: string): boolean {
  return name.trim().toLowerCase() === 'level allowance';
}

export default function EditTeacherPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { confirm: confirmDeleteRecord } = useDeleteDialog();
  // /teachers/new has no :id.
  const isNew = !id || id === 'new';
  // Without “See pay & salaries”: no Salary tab, no pay fields, no position/level
  // changes (they set the salary) — the server refuses them too.
  const { seesPay, wholeSchool } = useStaffAccess();

  const { data: teachers = [] } = useQuery({ queryKey: ['planner-teachers'], queryFn: fetchTeachers });
  const { data: classrooms = [] } = useQuery({ queryKey: ['planner-classrooms'], queryFn: fetchClassrooms });
  const { data: subjects = [] } = useQuery({ queryKey: ['planner-subjects'], queryFn: fetchSubjects });
  // Classes and subjects of every branch — named with their branch so N1 at two branches can be told apart.
  const { labelOf, branches } = useBranch();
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
  const { data: teacherAllowanceData = [] } = useQuery({
    queryKey: ['teacher-allowances', id],
    queryFn: () => fetchTeacherAllowances(id!),
    enabled: !isNew && !!id && seesPay,
  });
  const activeClasses = classrooms.filter((c: any) => c.isActive);

  const teacher = useMemo(() => isNew ? null : teachers.find((t: any) => t.id === id), [teachers, id, isNew]);

  // Opens on the tab the address names (a "Needs a manager" row opens Operations, where Reports to is).
  // One section at a time, picked from the Staff list's ⋯ menu (?tab=); no tab strip. Personal is the default.
  // A new staff member gets Personal and Operations together — both are needed to add someone (Reports to is on
  // Operations). Switching section keeps unsaved edits: it's the same page, only the address changes.
  const [searchParams, setSearchParams] = useSearchParams();
  const asked = searchParams.get('tab') as Tab | null;
  const tab: Tab = asked && asked in SECTION_LABELS && !(asked === 'salary' && !seesPay) && !(asked === 'appraisals' && isNew) ? asked : 'personal';
  const setTab = (t: Tab) => setSearchParams(t === 'personal' ? {} : { tab: t });
  const show = (t: Tab) => (isNew ? t === 'personal' || t === 'operations' : tab === t);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [resignedAt, setResignedAt] = useState('');
  const [joinedAt, setJoinedAt] = useState('');
  // The confirmation date — the end of probation (staff-records.md §14); optional.
  const [confirmedAt, setConfirmedAt] = useState('');
  const [employmentType, setEmploymentType] = useState('full-time');
  const [allowedSubjectIds, setAllowedSubjectIds] = useState<string[]>([]);
  // Branches they work at — the Planner offers them only there (null = not loaded yet, keep as saved).
  const [branchIds, setBranchIds] = useState<string[] | null>(null);
  // What they may teach comes from the branches they work at: subjects once by name, classes at those branches.
  const theirBranches = branchIds ?? [];
  const subjectList = subjectChoices(subjects as any[], theirBranches);
  const classList = activeClasses.filter((c: any) => !theirBranches.length || !c.branchId || theirBranches.includes(c.branchId));
  const [allowedClassroomIds, setAllowedClassroomIds] = useState<string[]>([]);
  const [workStartMinute, setWorkStartMinute] = useState<number | ''>('');
  const [workEndMinute, setWorkEndMinute] = useState<number | ''>('');
  // Lunch break: the default from Settings unless "their own" is ticked.
  const { data: settingsData } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const lunchDefault = defaultLunch(settingsData as Record<string, unknown> | undefined);
  const [ownLunch, setOwnLunch] = useState(false);
  const [lunchText, setLunchText] = useState('');
  const [workDays, setWorkDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [reportsToTeacherId, setReportsToTeacherId] = useState('');
  /** The record was saved with no manager — for a Management person that's "Nobody" (BR-STAFF-7), shown as such. */
  const [savedNoManager, setSavedNoManager] = useState(false);
  const [positionId, setPositionId] = useState<string>('');
  const [level, setLevel] = useState(0);
  const [allowanceDrafts, setAllowanceDrafts] = useState<Record<string, number>>({});
  const [allowanceSaving, setAllowanceSaving] = useState(false);
  const [salaryType, setSalaryType] = useState<'formula' | 'fixed' | 'hourly'>('formula');
  const [fixedSalaryAmount, setFixedSalaryAmount] = useState(0);
  const [hourlyRate, setHourlyRate] = useState(0);
  const [excludeFromProfitShare, setExcludeFromProfitShare] = useState(false);
  const [excludeFromStaffCost, setExcludeFromStaffCost] = useState(false);
  // On the Leaderboard (ADR 0042): new staff are on.
  const [onLeaderboard, setOnLeaderboard] = useState(true);
  const [overrideProfitShareWeight, setOverrideProfitShareWeight] = useState(false);
  const [customProfitShareWeight, setCustomProfitShareWeight] = useState<number>(0);
  const [hasEpf, setHasEpf] = useState(true);
  const [hasSocso, setHasSocso] = useState(true);
  const [hasEis, setHasEis] = useState(true);
  const isFixedSalary = salaryType === 'fixed';
  const isHourly = salaryType === 'hourly';
  const [loaded, setLoaded] = useState(false);
  const [showCareerForm, setShowCareerForm] = useState(false);
  const [careerPosId, setCareerPosId] = useState('');
  const [careerLevel, setCareerLevel] = useState(0);
  const [careerDate, setCareerDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [careerNotes, setCareerNotes] = useState('');
  const [careerSaving, setCareerSaving] = useState(false);
  const [editingCareerRecId, setEditingCareerRecId] = useState<string | null>(null);
  const [editCareerPosId, setEditCareerPosId] = useState('');
  const [editCareerLevel, setEditCareerLevel] = useState(0);
  const [editCareerDate, setEditCareerDate] = useState('');

  useEffect(() => {
    if (isNew) {
      if (!loaded && teachers.length > 0) {
        setColor(pickUnusedColor(teachers.map((t: any) => t.color)));
      }
      setLoaded(true);
      return;
    }
    if (teacher && !loaded) {
      setName(teacher.name);
      setPhone(teacher.phone ?? '');
      setDob(teacher.dob ? teacher.dob.split('T')[0] : '');
      setColor(teacher.color || PRESET_COLORS[0]);
      setResignedAt(teacher.resignedAt ? teacher.resignedAt.slice(0, 10) : '');
      setJoinedAt(teacher.createdAt ? teacher.createdAt.slice(0, 10) : '');
      setConfirmedAt(teacher.confirmedAt ? teacher.confirmedAt.slice(0, 10) : '');
      setEmploymentType(teacher.employmentType ?? 'full-time');
      setAllowedSubjectIds(teacher.allowedSubjectIds || []);
      setBranchIds(teacher.branchIds ?? []);
      setAllowedClassroomIds(teacher.allowedClassroomIds || []);
      setWorkStartMinute(teacher.workStartMinute ?? '');
      setWorkEndMinute(teacher.workEndMinute ?? '');
      setOwnLunch(teacher.lunchBreakMinutes != null);
      setLunchText(teacher.lunchBreakMinutes != null ? String(teacher.lunchBreakMinutes) : '');
      setWorkDays(teacher.workDays || [0, 1, 2, 3, 4]);
      setReportsToTeacherId(teacher.reportsToTeacherId ?? '');
      setSavedNoManager(!teacher.reportsToTeacherId);
      setPositionId(teacher.positionId ?? '');
      setLevel(teacher.level ?? 0);
      setSalaryType((teacher.salaryType as any) ?? (teacher.isFixedSalary ? 'fixed' : 'formula'));
      setFixedSalaryAmount(teacher.fixedSalaryAmount ?? 0);
      setHourlyRate(teacher.hourlyRate ?? 0);
      setExcludeFromProfitShare(teacher.excludeFromProfitShare ?? false);
      setExcludeFromStaffCost(teacher.excludeFromStaffCost ?? false);
      setOnLeaderboard(teacher.onLeaderboard ?? true);
      setOverrideProfitShareWeight(teacher.overrideProfitShareWeight ?? false);
      setCustomProfitShareWeight(teacher.customProfitShareWeight ?? 0);
      setHasEpf(teacher.hasEpf ?? true);
      setHasSocso(teacher.hasSocso ?? true);
      setHasEis(teacher.hasEis ?? true);
      setLoaded(true);
    }
  }, [teacher, isNew, loaded]);

  // Load teacher allowances into draft state
  useEffect(() => {
    if (teacherAllowanceData.length > 0) {
      const m: Record<string, number> = {};
      for (const a of teacherAllowanceData) {
        m[a.allowanceTypeId] = a.amount;
      }
      setAllowanceDrafts(m);
    }
  }, [teacherAllowanceData]);

  const getAmt = (typeId: string) => allowanceDrafts[typeId] ?? 0;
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

  const timeSlots = TIME_CHOICES;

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

  const saveAllowances = async (teacherId: string) => {
    // Exclude Level Allowance — its value is derived from the level
    // incentive matrix and isn't stored as a TeacherAllowance row.
    // Also skip the synthetic placeholder if the DB row doesn't exist
    // yet (seed hasn't run).
    const entries = visibleAllowTypes
      .filter(at => !isLevelAllowance(at.name) && !String(at.id).startsWith('__virtual'))
      .map(at => ({ allowanceTypeId: at.id, amount: getAmt(at.id) }));
    await upsertTeacherAllowances(teacherId, entries);
  };

  const createMut = useMutation({
    mutationFn: createTeacher,
    onSuccess: async (data: any) => {
      if (data?.id) await saveAllowances(data.id);
      qc.invalidateQueries({ queryKey: ['planner-teachers'] }); qc.invalidateQueries({ queryKey: ['salary-teachers'] }); showToast(`${name.trim()} added`); navigate('/teachers');
    },
  });
  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updateTeacher(id, data),
    onSuccess: async () => {
      await saveAllowances(id!);
      qc.invalidateQueries({ queryKey: ['planner-teachers'] }); qc.invalidateQueries({ queryKey: ['salary-teachers'] }); qc.invalidateQueries({ queryKey: ['teacher-allowances', id] }); showToast(`${name.trim()} updated`); navigate('/teachers');
    },
  });

  // Possible managers: current staff (not this person, not someone who's left), A–Z.
  // The person already chosen stays listed even if they've since left.
  const { isMobile } = useIsMobile();
  const todayMy = todayInMalaysia();
  const confirmProblem = confirmationProblem(confirmedAt || null, joinedAt || null, resignedAt || null, todayMy);
  // Who they report to (staff-records.md Part B; ADR 0027): the one rule (orgStructure — the server's twin), on new staff
  // and edits alike. Current staff only; who has left is worked out by the Malaysian day, as at sign-in.
  const management = managementFrom(departmentList as { departmentId: string; isManagement?: boolean }[]);
  const ranked = allPositions as { positionId: string; departmentId: string | null; titleWeight: number; reportsToPositionId?: string | null; name?: string }[];
  const linePeople: LinePerson[] = (teachers as { id: string; name: string; positionId?: string | null; reportsToTeacherId?: string | null; resignedAt?: string | null; isActive?: boolean }[])
    .map(t => ({ id: t.id, name: t.name, positionId: t.positionId ?? null, reportsToTeacherId: t.reportsToTeacherId ?? null, left: t.isActive === false || leftBy(t.resignedAt, todayMy) }));
  const self = { id: isNew ? null : (id ?? null), positionId: positionId || null };
  // A Management person saved with no manager opens on "Nobody"; anyone else with none opens unanswered (and flagged).
  const reportsValue = reportsToTeacherId === '' && !isNew && savedNoManager && inManagement(self.positionId, ranked, management) ? NOBODY : reportsToTeacherId;
  const reportsToIssue = reportsToProblem(self, reportsToAnswer(reportsValue), linePeople, ranked, management);
  // Everyone has working hours — the planner and time-left figures depend on them.
  const hoursIssue = workStartMinute === '' || workEndMinute === '' ? 'Set their working hours (Schedule → Start and End).'
    : ownLunch && lunchProblem(lunchText) ? `Lunch break: ${lunchProblem(lunchText)}` : null;
  // Leaving with people under them: say so before the save (BR-STAFF-16) — nothing is moved for you.
  const leaverReports = !isNew && id && resignedAt ? directReportsOf(linePeople, id) : [];

  /** Open the Operations tab and put the cursor on Reports to. */
  const goToReportsTo = () => {
    setTab('operations');
    requestAnimationFrame(() => document.getElementById('et-reports-to')?.focus());
  };

  // The server's answer (ADR 0042); a new record is whole-school HR's to add, so theirs to tick.
  // Not loaded yet: no reason (nothing can be saved before the record loads). null from the server = may change it;
  // no field at all (an older server) = the safe reading, view only.
  const tickRefusal = isNew || !teacher ? null
    : teacher.onLeaderboardRefusal === undefined ? 'notWholeSchool' : teacher.onLeaderboardRefusal;

  const handleSave = () => {
    if (!name.trim()) return;
    const d = {
      name: name.trim(), color, phone: phone.trim() || null,
      dob: dob || null,
      employmentType,
      // isActive is reserved for soft-delete. Active/inactive status is
      // derived from resignedAt vs today.
      resignedAt: resignedAt || null,
      createdAt: joinedAt || null,
      confirmedAt: confirmedAt || null,
      allowedSubjectIds: allowedSubjectIds.length > 0 ? allowedToSave(allowedSubjectIds, subjects as any[], branchIds ?? []) : undefined,
      ...(branchIds !== null ? { branchIds } : {}),
      allowedClassroomIds: allowedClassroomIds.length > 0 ? allowedClassroomIds : undefined,
      workStartMinute: workStartMinute !== '' ? workStartMinute : undefined,
      workEndMinute: workEndMinute !== '' ? workEndMinute : undefined,
      workDays: workDays.length > 0 ? workDays : undefined,
      lunchBreakMinutes: ownLunch ? Number(lunchText) : null,
      // New staff: left out (the record doesn't exist yet to point a manager at).
      // '' isn't sent (not answered — the button waits); Nobody goes as null.
      ...(reportsValue === '' ? {} : { reportsToTeacherId: reportsToAnswer(reportsValue) }),
      // Only whole-school HR changes the Leaderboard tick, never their own (BR-PTS-125) — anyone else leaves it out.
      ...(tickRefusal ? {} : { onLeaderboard }),
      // Pay is only sent by people who can see it (the record they loaded has none).
      ...(seesPay ? {
        positionId: positionId || null, level,
        salaryType,
        isFixedSalary: salaryType === 'fixed',
        fixedSalaryAmount: salaryType === 'fixed' ? fixedSalaryAmount : null,
        hourlyRate: salaryType === 'hourly' ? hourlyRate : null,
        excludeFromProfitShare,
        excludeFromStaffCost,
        overrideProfitShareWeight,
        customProfitShareWeight: overrideProfitShareWeight ? customProfitShareWeight : null,
        hasEpf, hasSocso, hasEis,
      } : {}),
    };
    if (isNew) createMut.mutate(d as any);
    else updateMut.mutate({ id: id!, data: d });
  };

  const saving = createMut.isPending || updateMut.isPending;

  const handleAddCareer = async () => {
    if (!careerPosId || !careerDate || !id) return;
    setCareerSaving(true);
    try {
      await createCareerRecord(id, { positionId: careerPosId, level: careerLevel, effectiveDate: careerDate, notes: careerNotes.trim() || null });
      qc.invalidateQueries({ queryKey: ['career-records', id] });
      qc.invalidateQueries({ queryKey: ['planner-teachers'] });
      qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      // Update local state to reflect the new current position/level
      setPositionId(careerPosId);
      setLevel(careerLevel);
      showToast('Career record added');
      setShowCareerForm(false);
      setCareerPosId(''); setCareerLevel(0); setCareerNotes('');
    } catch (e: any) {
      showToast(e?.message ?? 'Failed to add', 'error');
    }
    setCareerSaving(false);
  };

  const startEditCareer = (rec: any) => {
    setEditingCareerRecId(rec.id);
    setEditCareerPosId(rec.positionId);
    setEditCareerLevel(rec.level);
    setEditCareerDate(rec.effectiveDate.slice(0, 10));
  };

  const handleSaveCareerEdit = async () => {
    if (!editingCareerRecId || !editCareerPosId || !editCareerDate) return;
    setCareerSaving(true);
    try {
      await updateCareerRecord(editingCareerRecId, { positionId: editCareerPosId, level: editCareerLevel, effectiveDate: editCareerDate });
      qc.invalidateQueries({ queryKey: ['career-records', id] });
      qc.invalidateQueries({ queryKey: ['planner-teachers'] });
      qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      // Update local state if this was the latest record
      const updated = careerHistory.find((r: any) => r.id === editingCareerRecId);
      if (updated && careerHistory.indexOf(updated) === 0) {
        setPositionId(editCareerPosId);
        setLevel(editCareerLevel);
      }
      showToast('Career record updated');
      setEditingCareerRecId(null);
    } catch (e: any) {
      showToast(e?.message ?? 'Failed to update', 'error');
    }
    setCareerSaving(false);
  };

  const handleDeleteCareer = async (record: any) => {
    const ok = await confirmDeleteRecord({
      entityType: 'career record',
      entityName: `${record.positionId} Level ${record.level}`,
      title: 'Delete this career record?',
      consequence: <>This career entry will be removed. The teacher's current position will update to the next most recent record.</>,
      onConfirm: async () => {
        await deleteCareerRecord(record.id);
        qc.invalidateQueries({ queryKey: ['career-records', id] });
        qc.invalidateQueries({ queryKey: ['planner-teachers'] });
        qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      },
    });
    if (ok) {
      // Update local state from next most recent record
      const remaining = careerHistory.filter((r: any) => r.id !== record.id);
      if (remaining.length > 0) {
        setPositionId(remaining[0].positionId);
        setLevel(remaining[0].level);
      } else {
        setPositionId('');
        setLevel(0);
      }
      showToast('Career record deleted');
    }
  };

  // Salary breakdown — from the career record in effect today, the same rule payroll and My Pay use, so this page
  // can't show a different salary from what's paid. No record yet (or none started) → the staff row's position/level.
  const payCareer = [...careerHistory]
    .sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime())
    .find(r => new Date(r.effectiveDate) <= new Date());
  const payPositionId = payCareer?.positionId ?? positionId;
  const payLevel = payCareer?.level ?? level;
  const pos = allPositions.find(p => p.positionId === payPositionId);
  const basic = pos?.basicSalary ?? 0;
  const inc = allIncentives.find(i => i.positionId === payPositionId && i.level === payLevel);
  const levelInc = inc?.amount ?? 0;
  // Hourly calculation: hourlyRate × net hours/day (minus 1h lunch if 6+h) × days/week × 4.33
  const rawHoursPerDay = (workStartMinute !== '' && workEndMinute !== '') ? (Number(workEndMinute) - Number(workStartMinute)) / 60 : 0;
  const hoursPerDay = rawHoursPerDay >= 6 ? rawHoursPerDay - 1 : rawHoursPerDay;
  const monthlyHours = hoursPerDay * workDays.length * 4.33;
  const hourlyBasic = hourlyRate * monthlyHours;

  // Seniority wages this month (an allowance — basic never changes; staff-records.md §15).
  const seniorityNow = seniority?.monthlyNow ?? 0;
  const totalSalary = salaryType === 'hourly'
    ? hourlyBasic + totalAllowances + seniorityNow
    : salaryType === 'fixed'
    ? fixedSalaryAmount + totalAllowances + seniorityNow
    : (payPositionId ? basic + levelInc + totalAllowances + seniorityNow : 0);

  // Computed profit-share weight from current career record or position
  const calculatedWeight = useMemo(() => {
    if (excludeFromProfitShare) return null;
    // Use latest career record effective as of today if available
    const now = new Date();
    const effectiveRecord = [...careerHistory]
      .sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime())
      .find(r => new Date(r.effectiveDate) <= now);
    const effPosId = effectiveRecord?.positionId ?? positionId;
    const effLevel = effectiveRecord?.level ?? level;
    const effPos = allPositions.find(p => p.positionId === effPosId);
    if (!effPos || effPos.titleWeight === 0) return 0;
    const sortedPos = [...allPositions].sort((a, b) => a.titleWeight - b.titleWeight);
    const nextPos = sortedPos.find(p => p.titleWeight > effPos.titleWeight);
    const gap = nextPos ? nextPos.titleWeight - effPos.titleWeight : 1;
    const levelWeight = effPos.maxLevel > 0 ? (effLevel / effPos.maxLevel) * gap : 0;
    let w = effPos.titleWeight + levelWeight;
    if (employmentType === 'part-time') w = w / 2;
    return w;
  }, [excludeFromProfitShare, careerHistory, positionId, level, allPositions, employmentType]);

  // Positions grouped by department for the two career-history position
  // pickers below — a flat list would get unwieldy once a second
  // department exists alongside Academic.
  const positionOptionGroups = useMemo(() => {
    const byDept = new Map<string, typeof allPositions>();
    for (const p of allPositions) {
      const key = p.departmentId ?? '__none';
      if (!byDept.has(key)) byDept.set(key, []);
      byDept.get(key)!.push(p);
    }
    const groups = departmentList
      .filter(d => byDept.has(d.departmentId))
      .map(d => ({ label: d.name, items: byDept.get(d.departmentId)! }));
    if (byDept.has('__none')) groups.push({ label: 'Other', items: byDept.get('__none')! });
    return groups;
  }, [allPositions, departmentList]);

  // After every hook, so the hook order never changes between renders.
  if (!isNew && !teacher && teachers.length > 0) {
    return <div className="m-pad" style={s.page}><div style={s.inner}><p style={{ color: C.muted, textAlign: 'center', marginTop: 60 }}>Teacher not found.</p></div></div>;
  }

  return (
    <div className="m-pad" style={s.page}>
      <style>{`.et-del-career:hover { color: #ef4444 !important; background: #fef2f2 !important; } .et-fix-btn:hover { background: #fef3c7 !important; } .et-back-btn:hover { background: #f1f5f9 !important; color: ${C.text} !important; border-color: #cbd5e1 !important; }`}</style>
      <div style={s.inner}>
        {/* Back + breadcrumb */}
        <div style={s.breadcrumb}>
          <button onClick={() => navigate('/teachers')} className="et-back-btn back-btn" style={s.backBtn} title="Back">
            <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 11 }} />
          </button>
          <span onClick={() => navigate('/teachers')} style={s.breadcrumbLink}>Teachers</span>
          <span style={{ color: C.muted, fontSize: 11 }}>/</span>
          {!isNew && tab !== 'personal' ? (
            <>
              <span onClick={() => setTab('personal')} style={s.breadcrumbLink}>{teacher?.name ?? '...'}</span>
              <span style={{ color: C.muted, fontSize: 11 }}>/</span>
              <span style={{ fontSize: 13, color: C.sub, fontWeight: 500 }}>{SECTION_LABELS[tab]}</span>
            </>
          ) : (
            <span style={{ fontSize: 13, color: C.sub, fontWeight: 500 }}>{isNew ? 'New' : teacher?.name ?? '...'}</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <span style={{ width: 14, height: 14, borderRadius: '50%', background: color, flexShrink: 0 }} />
          <h1 style={s.heading}>{isNew ? 'New Teacher' : teacher?.name ?? 'Teacher'}</h1>
        </div>

        <div style={s.layout}>
          {/* Content */}
          <div style={s.content}>
            {/* ── Personal ── */}
            {show('personal') && (
              <>
                <div style={s.card}>
                  <h2 style={s.sectionTitle}>Basic Information</h2>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <label style={s.label}>Name</label>
                      <input style={s.input} value={name} onChange={e => setName(e.target.value)} placeholder="Enter teacher name" autoFocus />
                    </div>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <label style={s.label}>Phone Number</label>
                      <input style={s.input} value={phone} onChange={e => setPhone(e.target.value)} placeholder="e.g. 012-345 6789" />
                    </div>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <label style={s.label}>Date of Birth</label>
                      <input
                        style={s.input}
                        type="date"
                        value={dob}
                        onChange={e => setDob(e.target.value)}
                        max={new Date().toISOString().split('T')[0]}
                      />
                    </div>
                  </div>
                  <div>
                    <label style={s.label}>Color</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ width: 34, height: 34, borderRadius: 8, background: /^#[0-9a-f]{6}$/i.test(color) ? color : '#e2e8f0', flexShrink: 0, border: `1px solid ${C.border}` }} />
                      <input
                        style={{ ...s.input, width: 130, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', textTransform: 'lowercase' }}
                        value={color}
                        onChange={e => {
                          let v = e.target.value.toLowerCase();
                          if (v && !v.startsWith('#')) v = '#' + v;
                          setColor(v);
                        }}
                        placeholder="#5a67d8"
                        maxLength={7}
                      />
                      <button type="button"
                        onClick={() => {
                          const otherColors = teachers.filter((t: any) => t.id !== id).map((t: any) => t.color);
                          setColor(randomUnusedHexColor(otherColors));
                        }}
                        style={{ padding: '8px 14px', fontSize: 12, fontWeight: 600, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, cursor: 'pointer' }}>
                        Randomize
                      </button>
                    </div>
                  </div>
                </div>

                <div style={s.card}>
                  <h2 style={s.sectionTitle}>Employment</h2>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 16 }}>
                    {(() => {
                      // Status is derived from Last Working Day, not set by the
                      // user. Empty / future date = Active or Resigning;
                      // past / today = Resigned.
                      const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
                      const d = resignedAt ? new Date(resignedAt) : null;
                      const status: 'active' | 'resigning' | 'resigned' = !d
                        ? 'active'
                        : d > todayStart ? 'resigning' : 'resigned';
                      const palette = status === 'active'
                        ? { bg: '#ecfdf5', fg: '#059669', dot: '#10b981', border: '#a7f3d0', label: 'Active' }
                        : status === 'resigning'
                          ? { bg: '#fffbeb', fg: '#b45309', dot: '#d97706', border: '#fde68a', label: 'Resigning' }
                          : { bg: '#f1f5f9', fg: '#64748b', dot: '#94a3b8', border: '#e2e8f0', label: 'Resigned' };
                      return (
                        <div style={{ width: 130 }}>
                          <label style={s.label}>Status</label>
                          <div
                            title={
                              status === 'active' ? 'Currently working — no resignation set'
                                : status === 'resigning' ? `Scheduled to resign on ${resignedAt}`
                                : `Resigned on ${resignedAt}`
                            }
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 8,
                              height: 38,
                              padding: '0 14px',
                              borderRadius: 999,
                              background: palette.bg,
                              color: palette.fg,
                              border: `1px solid ${palette.border}`,
                              fontSize: 12,
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              letterSpacing: '0.06em',
                              cursor: 'default',
                              boxSizing: 'border-box' as const,
                            }}
                          >
                            <span style={{
                              width: 7, height: 7, borderRadius: '50%',
                              background: palette.dot,
                              flexShrink: 0,
                            }} />
                            {palette.label}
                          </div>
                        </div>
                      );
                    })()}
                    <div style={{ width: 130 }}>
                      <label style={s.label}>Type</label>
                      <select style={s.input} value={employmentType} onChange={e => setEmploymentType(e.target.value)}>
                        <option value="full-time">Full Time</option>
                        <option value="part-time">Part Time</option>
                      </select>
                    </div>
                    <div style={{ width: 150 }}>
                      <label style={s.label}>Join Date</label>
                      <input style={s.input} type="date" value={joinedAt} onChange={e => setJoinedAt(e.target.value)} />
                    </div>
                    <div style={{ width: 150 }}>
                      <label style={s.label} htmlFor="et-confirmed">Confirmation Date</label>
                      <input id="et-confirmed" style={s.input} type="date" max={todayMy} value={confirmedAt} onChange={e => setConfirmedAt(e.target.value)} />
                      {/* Optional; never before the join date, after the last working day or in the future (BR-STAFF-21, 22). */}
                      {confirmProblem && <div role="status" style={{ fontSize: 12, color: '#b91c1c', marginTop: 4, maxWidth: 220, lineHeight: 1.4 }}>{confirmProblem}</div>}
                    </div>
                    <div style={{ width: 150 }}>
                      <label style={s.label}>Last Working Day</label>
                      <input style={s.input} type="date" value={resignedAt} onChange={e => setResignedAt(e.target.value)} />
                      {resignedAt && (
                        <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4, maxWidth: 220, lineHeight: 1.4 }}>
                          They can sign in until the end of this day, then not at all.
                        </div>
                      )}
                      {leaverReports.length > 0 && (
                        <div role="status" style={{ marginTop: 8, maxWidth: 300, padding: '8px 10px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 12, color: '#78350f', lineHeight: 1.5 }}>
                          <FontAwesomeIcon icon={faCircleExclamation} style={{ color: '#b45309', marginRight: 6 }} />
                          <strong>{leaverReports.length} staff report to {name || 'them'}:</strong> {leaverReports.length <= 3 ? leaverReports.join(', ') : `${leaverReports.slice(0, 3).join(', ')} and ${leaverReports.length - 3} more`}.
                          {' '}Once {name || 'they'} {name ? 'has' : 'have'} left they’ll show Needs changing — choose their new manager on their records.
                        </div>
                      )}
                    </div>
                  </div>

                  {seesPay && (
                  <div style={{ borderTop: `1px solid #f1f5f9`, paddingTop: 16 }}>
                    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <div style={{ width: 140 }}>
                        <label style={s.label}>Salary Type</label>
                        <select style={s.input} value={salaryType} onChange={e => setSalaryType(e.target.value as any)}>
                          <option value="formula">Formula</option>
                          <option value="fixed">Fixed</option>
                          <option value="hourly">Hourly Rate</option>
                        </select>
                      </div>
                      {salaryType === 'fixed' && (
                        <div style={{ width: 160 }}>
                          <label style={s.label}>Fixed Amount (RM)</label>
                          <input style={s.input} type="text" inputMode="numeric" value={fixedSalaryAmount} onChange={e => setFixedSalaryAmount(Number(e.target.value.replace(/[^\d.]/g, '')))} />
                        </div>
                      )}
                      {salaryType === 'hourly' && (
                        <div style={{ width: 160 }}>
                          <label style={s.label}>Hourly Rate (RM)</label>
                          <input style={s.input} type="text" inputMode="numeric" value={hourlyRate} onChange={e => setHourlyRate(Number(e.target.value.replace(/[^\d.]/g, '')))} />
                        </div>
                      )}
                      {salaryType === 'formula' && (
                        <div style={{ fontSize: 12, color: C.muted, paddingBottom: 8 }}>
                          Salary = Basic + Level Incentive + Allowances
                        </div>
                      )}
                      {salaryType === 'hourly' && (
                        <div style={{ fontSize: 12, color: C.muted, paddingBottom: 8 }}>
                          ~{monthlyHours.toFixed(0)} hrs/month based on schedule
                        </div>
                      )}
                    </div>

                    <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid #f1f5f9` }}>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: C.muted, letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 8 }}>Statutory Contributions</label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        {([['EPF', hasEpf, setHasEpf], ['SOCSO', hasSocso, setHasSocso], ['EIS', hasEis, setHasEis]] as const).map(([label, val, setter]) => (
                          <button key={label} type="button"
                            onClick={() => setter(!val)}
                            style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, borderRadius: 8, border: 'none', cursor: 'pointer', background: val ? C.primary : '#f1f5f9', color: val ? '#fff' : C.muted, transition: 'all 0.15s' }}>
                            {label}
                          </button>
                        ))}
                      </div>
                      <p style={{ fontSize: 11, color: C.muted, margin: '6px 0 0' }}>Highlighted = employer must contribute. Toggle off for exempt staff.</p>
                    </div>

                    <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid #f1f5f9` }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                        <input type="checkbox" checked={excludeFromProfitShare} onChange={e => setExcludeFromProfitShare(e.target.checked)} />
                        <span style={{ fontWeight: 600, color: C.text }}>Exclude from profit share</span>
                        <span style={{ fontSize: 11, color: C.muted }}>(not counted in the profit share weight analysis)</span>
                      </label>
                    </div>

                    <div style={{ marginTop: 10 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                        <input type="checkbox" checked={excludeFromStaffCost} onChange={e => setExcludeFromStaffCost(e.target.checked)} />
                        <span style={{ fontWeight: 600, color: C.text }}>Exclude from staff cost</span>
                        <span style={{ fontSize: 11, color: C.muted }}>(salary won't count toward Finance's Staff Cost / profit — e.g. a grant-funded role)</span>
                      </label>
                    </div>

                    {!excludeFromProfitShare && (
                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid #f1f5f9` }}>
                        <label style={s.label}>Profit-Share Weight</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={!overrideProfitShareWeight}
                            value={overrideProfitShareWeight ? customProfitShareWeight : (calculatedWeight ?? 0)}
                            onChange={e => setCustomProfitShareWeight(parseFloat(e.target.value) || 0)}
                            style={{
                              ...s.input, width: 100,
                              background: overrideProfitShareWeight ? '#fff' : '#f8fafc',
                              color: overrideProfitShareWeight ? C.text : C.muted,
                              cursor: overrideProfitShareWeight ? 'text' : 'default',
                            }}
                          />
                          {!overrideProfitShareWeight && calculatedWeight !== null && (
                            <span style={{ fontSize: 11, color: C.muted }}>
                              {calculatedWeight === 0 ? 'No position assigned' : `Formula: ${calculatedWeight.toFixed(2)}`}
                            </span>
                          )}
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, marginLeft: 'auto' }}>
                            <input
                              type="checkbox"
                              checked={overrideProfitShareWeight}
                              onChange={e => {
                                setOverrideProfitShareWeight(e.target.checked);
                                if (e.target.checked && calculatedWeight != null) {
                                  setCustomProfitShareWeight(parseFloat((calculatedWeight).toFixed(2)));
                                }
                              }}
                            />
                            <span style={{ fontWeight: 600, color: C.text }}>Override</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                </div>
                <LeaderboardTickCard on={onLeaderboard} onChange={setOnLeaderboard} refusal={tickRefusal} isMobile={isMobile} card={s.card} title={s.sectionTitle} />
              </>
            )}

            {/* ── Operations ── */}
            {show('operations') && (
              <>
                {/* Reporting — on new staff too (BR-STAFF-4): answered before they can be added. */}
                <div style={s.card}>
                  <h2 style={s.sectionTitle}>Reporting</h2>
                  <ReportsToField value={reportsValue} onChange={setReportsToTeacherId} self={self} staff={linePeople}
                    positions={ranked as never} management={management} mobile={isMobile} />
                  <div style={{ fontSize: 12, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>
                    Appraisal steps set to “their own team” go to the people they report to.
                  </div>
                </div>

                <div style={s.card}>
                  <h2 style={s.sectionTitle}>Schedule</h2>
                  {hoursIssue && (
                    <p role="alert" style={{ margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#b45309' }}>
                      <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 12 }} /> Working hours are required — choose a Start and End time.
                    </p>
                  )}
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div style={{ width: 140 }}>
                      <label style={s.label}>Start</label>
                      <select
                        style={s.input}
                        value={workStartMinute}
                        onChange={e => {
                          const v = e.target.value ? Number(e.target.value) : '';
                          setWorkStartMinute(v);
                          // An End that's no longer after the new Start is
                          // meaningless (would compute negative hours) —
                          // clear it rather than leave a stale invalid pair.
                          if (v !== '' && workEndMinute !== '' && workEndMinute <= v) setWorkEndMinute('');
                        }}
                      >
                        <option value="">--</option>
                        {timeSlots.map(m => <option key={m} value={m}>{minutesToTime(m)}</option>)}
                      </select>
                    </div>
                    <div style={{ width: 140 }}>
                      <label style={s.label}>End</label>
                      <select style={s.input} value={workEndMinute} onChange={e => setWorkEndMinute(e.target.value ? Number(e.target.value) : '')}>
                        <option value="">--</option>
                        {/* Only times after Start — an End before/equal to Start
                            isn't a valid same-day shift, so it's just not offered. */}
                        {timeSlots.filter(m => workStartMinute === '' || m > workStartMinute).map(m => <option key={m} value={m}>{minutesToTime(m)}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={s.label}>Days</label>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {DAYS.map((d, i) => (
                          <button key={i} onClick={() => setWorkDays(p => p.includes(i) ? p.filter(x => x !== i) : [...p, i])}
                            style={{ width: 38, height: 32, fontSize: 11, fontWeight: 700, borderRadius: 6, border: 'none', cursor: 'pointer', background: workDays.includes(i) ? C.primary : '#f1f5f9', color: workDays.includes(i) ? '#fff' : C.muted }}>
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div style={{ marginTop: 16 }}>
                    <label htmlFor="lunch-break" style={s.label}>Lunch break</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input id="lunch-break" inputMode="numeric" disabled={!ownLunch} aria-invalid={ownLunch && !!lunchProblem(lunchText)}
                        value={ownLunch ? lunchText : String(lunchDefault)} onChange={e => setLunchText(e.target.value)}
                        style={{ ...s.input, width: 96, background: ownLunch ? '#fff' : '#f1f5f9', color: ownLunch ? C.text : C.muted, cursor: ownLunch ? 'text' : 'default' }} />
                      <span style={{ fontSize: 13, color: C.muted }}>minutes{ownLunch ? '' : ' (the default)'}</span>
                    </div>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 13, color: C.text, cursor: 'pointer' }}>
                      <input type="checkbox" checked={ownLunch} style={{ width: 16, height: 16, accentColor: C.primary }}
                        onChange={e => { setOwnLunch(e.target.checked); if (e.target.checked && lunchText === '') setLunchText(String(lunchDefault)); }} />
                      Use a different lunch break for this teacher
                    </label>
                    {ownLunch && lunchProblem(lunchText) && <p role="alert" style={{ margin: '6px 0 0', fontSize: 12, color: '#b91c1c' }}>{lunchProblem(lunchText)}</p>}
                    {workStartMinute !== '' && workEndMinute !== '' && (
                      <p style={{ margin: '8px 0 0', fontSize: 12, color: C.muted }}>
                        Time to plan each day: {hoursLabel(Number(workEndMinute) - Number(workStartMinute) - (ownLunch && !lunchProblem(lunchText) ? Number(lunchText) : lunchDefault))}
                      </p>
                    )}
                  </div>
                </div>

                {branches.length > 1 && (
                  <div style={s.card}>
                    <h2 style={s.sectionTitle}>Branches</h2>
                    <p style={{ margin: '0 0 10px', fontSize: 12, color: C.muted }}>The Operations Planner offers them only at these branches.</p>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {branches.map(b => {
                        const on = (branchIds ?? []).includes(b.id);
                        return (
                          <button key={b.id} type="button" aria-pressed={on} onClick={() => setBranchIds(p => (p ?? []).includes(b.id) ? (p ?? []).filter(x => x !== b.id) : [...(p ?? []), b.id])}
                            style={{ padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 14, border: 'none', cursor: 'pointer', background: on ? C.primary : '#f1f5f9', color: on ? '#fff' : C.muted, transition: 'background 0.1s' }}>
                            {on ? '✓ ' : ''}{b.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div style={s.card}>
                  <h2 style={s.sectionTitle}>Subjects</h2>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {subjectList.map(sub => {
                      const on = choiceOn(sub, allowedSubjectIds);
                      return (
                        <button key={sub.name} type="button" aria-pressed={on} onClick={() => setAllowedSubjectIds(p => toggleChoice(sub, p))}
                          style={{ padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 14, border: 'none', cursor: 'pointer', background: on ? sub.color : '#f1f5f9', color: on ? '#fff' : C.muted, transition: 'background 0.1s' }}>
                          {sub.name}
                        </button>
                      );
                    })}
                    {subjectList.length === 0 && <span style={{ fontSize: 12, color: C.muted, fontStyle: 'italic' }}>No subjects configured</span>}
                  </div>
                </div>

                <div style={s.card}>
                  <h2 style={s.sectionTitle}>Classes</h2>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {classList.map((cls: any) => (
                      <button key={cls.id} onClick={() => setAllowedClassroomIds(p => p.includes(cls.id) ? p.filter(x => x !== cls.id) : [...p, cls.id])}
                        style={{ padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 14, border: 'none', cursor: 'pointer', background: allowedClassroomIds.includes(cls.id) ? C.primary : '#f1f5f9', color: allowedClassroomIds.includes(cls.id) ? '#fff' : C.muted, transition: 'all 0.1s' }}>
                        {labelOf(cls.name, cls.branchId)}
                      </button>
                    ))}
                    {classList.length === 0 && <span style={{ fontSize: 12, color: C.muted, fontStyle: 'italic' }}>No classes at their branches</span>}
                  </div>
                </div>
              </>
            )}

            {/* ── Career & Salary ── */}
            {show('career') && (
              <>
                {isFixedSalary ? (
                  <div style={s.card}>
                    <h2 style={{ ...s.sectionTitle, margin: 0, marginBottom: 8 }}>Career History</h2>
                    <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>Career progression is not tracked for fixed salary employees.</p>
                  </div>
                ) : <div style={s.card}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 8, flexWrap: 'wrap' }}>
                    <h2 style={{ ...s.sectionTitle, margin: 0 }}>Career History</h2>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!isNew && (
                        <button onClick={() => navigate(`/teachers/${id}/career`)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: `1px solid ${C.primary}`, background: '#fff', color: C.primary, cursor: 'pointer' }}>
                          <FontAwesomeIcon icon={faRoad} style={{ fontSize: 10 }} /> View Progression
                        </button>
                      )}
                      {!isNew && !showCareerForm && seesPay && (
                        <button onClick={() => {
                          setShowCareerForm(true);
                          // First career record → use join date; otherwise use today
                          setCareerDate(careerHistory.length === 0 && joinedAt ? joinedAt : new Date().toISOString().slice(0, 10));
                          setCareerPosId(positionId || (allPositions[0]?.positionId ?? ''));
                          setCareerLevel(0);
                        }}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: 'none', background: C.primary, color: '#fff', cursor: 'pointer' }}>
                          <FontAwesomeIcon icon={faPlus} style={{ fontSize: 10 }} /> Record Progression
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Timeline */}
                  {isNew ? (
                    <p style={{ fontSize: 12, color: C.muted, margin: 0 }}>Save the teacher first, then add career records.</p>
                  ) : careerHistory.length === 0 && !showCareerForm ? (
                    <div style={{ textAlign: 'center', padding: '24px 0' }}>
                      <p style={{ fontSize: 13, color: C.muted, margin: '0 0 8px' }}>No career records yet</p>
                      <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>{seesPay ? 'Click “Record Progression” to start tracking.' : 'HR records position changes here.'}</p>
                    </div>
                  ) : (
                    <div>
                      {/* Inline add form — appears as first timeline entry */}
                      {showCareerForm && (
                        <div style={{ display: 'flex', gap: 0 }}>
                          <div style={{ width: 80, flexShrink: 0, textAlign: 'right', paddingRight: 14, paddingTop: 2 }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: C.primary }}>New</div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 24, flexShrink: 0 }}>
                            <div style={{ width: 12, height: 12, borderRadius: '50%', background: C.primary, border: `2px solid ${C.primary}`, boxShadow: '0 0 0 3px rgba(90, 103, 216, 0.15)', flexShrink: 0, marginTop: 3 }} />
                            <div style={{ width: 2, flex: 1, background: '#f1f5f9', minHeight: 16 }} />
                          </div>
                          <div style={{ flex: 1, paddingLeft: 14, paddingBottom: 20 }}>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                              <select style={{ ...s.input, width: 'auto', flex: 1, minWidth: 120, fontSize: 12, padding: '6px 8px' }} value={careerPosId} onChange={e => setCareerPosId(e.target.value)}>
                                {positionOptionGroups.map(g => (
                                  <optgroup key={g.label} label={g.label}>
                                    {g.items.map(p => <option key={p.positionId} value={p.positionId}>{p.name}</option>)}
                                  </optgroup>
                                ))}
                              </select>
                              <select style={{ ...s.input, width: 80, fontSize: 12, padding: '6px 8px' }} value={careerLevel} onChange={e => setCareerLevel(Number(e.target.value))}>
                                {Array.from({ length: (allPositions.find(p => p.positionId === careerPosId)?.maxLevel ?? 5) + 1 }, (_, i) => (
                                  <option key={i} value={i}>Lvl {i}</option>
                                ))}
                              </select>
                              <input style={{ ...s.input, width: 130, fontSize: 12, padding: '6px 8px' }} type="date" value={careerDate} onChange={e => setCareerDate(e.target.value)} />
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button onClick={handleAddCareer} disabled={careerSaving || !careerPosId || !careerDate}
                                style={{ padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none', background: C.primary, color: '#fff', cursor: 'pointer', opacity: careerSaving ? 0.5 : 1 }}>
                                {careerSaving ? 'Saving...' : 'Save'}
                              </button>
                              <button onClick={() => setShowCareerForm(false)}
                                style={{ padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: `1px solid ${C.border}`, background: C.card, color: C.muted, cursor: 'pointer' }}>
                                Cancel
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                      {(() => {
                        // Every dot, newest first: the career records, and the confirmation date's own "Confirmed" dot placed
                        // by date — above a record on the same day (BR-STAFF-24). Between each two dots, the time from the
                        // older to the newer (BR-STAFF-25, 26); the newest also says how long so far (BR-STAFF-27).
                        const recDays: string[] = careerHistory.map((r: any) => String(r.effectiveDate).slice(0, 10));
                        const confirmedDay = confirmedAt && !confirmProblem ? confirmedAt : null;
                        const at = confirmedDay ? recDays.findIndex(d => d <= confirmedDay) : -1;
                        const confirmedPos = confirmedDay ? (at === -1 ? recDays.length : at) : -1;
                        const dotDays = confirmedDay ? [...recDays.slice(0, confirmedPos), confirmedDay, ...recDays.slice(confirmedPos)] : recDays;
                        const posOf = (i: number) => (confirmedPos !== -1 && i >= confirmedPos ? i + 1 : i);
                        const gap = (pos: number) => (pos < dotDays.length - 1 ? (
                          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#64748b' }}>
                            <FontAwesomeIcon icon={faArrowsUpDown} style={{ fontSize: 10 }} />{durationLabel(dotDays[pos + 1], dotDays[pos])}
                          </div>
                        ) : null);
                        const soFar = soFarLabel(dotDays[0] ?? todayMy, todayMy, resignedAt || null);
                        const confirmedRow = confirmedDay && (() => {
                          const cd = new Date(confirmedDay);
                          return (
                            <div style={{ display: 'flex', gap: 0 }}>
                              <div style={{ width: 80, flexShrink: 0, textAlign: 'right', paddingRight: 14, paddingTop: 2 }}>
                                <div style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{cd.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })}</div>
                                <div style={{ fontSize: 10, color: C.muted }}>{cd.getFullYear()}</div>
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 24, flexShrink: 0 }}>
                                <div aria-hidden style={{ width: 14, height: 14, borderRadius: '50%', flexShrink: 0, marginTop: 2, background: '#047857', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <FontAwesomeIcon icon={faCheck} style={{ fontSize: 8, color: '#fff' }} />
                                </div>
                                {confirmedPos < dotDays.length - 1 && <div style={{ width: 2, flex: 1, background: '#f1f5f9', minHeight: 32 }} />}
                              </div>
                              <div style={{ flex: 1, paddingLeft: 14, paddingBottom: 28 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 13, fontWeight: 600, color: '#047857' }}>Confirmed</span>
                                  <span style={{ fontSize: 12, color: '#64748b' }}>End of probation</span>
                                  {confirmedPos === 0 && <span style={{ fontSize: 11.5, color: '#64748b' }}>· {soFar}</span>}
                                </div>
                                {gap(confirmedPos)}
                              </div>
                            </div>
                          );
                        })();
                        return <>{careerHistory.map((rec: any, idx: number) => {
                        const recPos = allPositions.find(p => p.positionId === rec.positionId);
                        const isCurrent = idx === 0 && !showCareerForm;
                        const prevRec = careerHistory[idx + 1];
                        const isTitlePromotion = prevRec && rec.positionId !== prevRec.positionId;
                        const isLevelUp = prevRec && !isTitlePromotion && rec.level > prevRec.level;
                        const d = new Date(rec.effectiveDate);
                        const isEditingThis = editingCareerRecId === rec.id;
                        return (
                          <Fragment key={rec.id}>
                          {idx === confirmedPos && confirmedRow}
                          <div style={{ display: 'flex', gap: 0 }}>
                            {/* Date — left side */}
                            <div style={{ width: 80, flexShrink: 0, textAlign: 'right', paddingRight: 14, paddingTop: 2 }}>
                              <div style={{ fontSize: 12, fontWeight: 600, color: isCurrent ? C.text : C.muted }}>{d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })}</div>
                              <div style={{ fontSize: 10, color: C.muted }}>{d.getFullYear()}</div>
                            </div>
                            {/* Dot + line */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 24, flexShrink: 0 }}>
                              <div style={{
                                width: isCurrent ? 12 : isTitlePromotion ? 11 : 10,
                                height: isCurrent ? 12 : isTitlePromotion ? 11 : 10,
                                borderRadius: '50%', flexShrink: 0, marginTop: 3,
                                background: isCurrent ? C.primary : isTitlePromotion ? '#f59e0b' : '#fff',
                                border: isCurrent ? `2px solid ${C.primary}` : isTitlePromotion ? `2px solid #f59e0b` : `2px solid ${C.border}`,
                                boxShadow: isCurrent ? '0 0 0 3px rgba(90, 103, 216, 0.15)' : isTitlePromotion ? '0 0 0 3px rgba(245, 158, 11, 0.15)' : 'none',
                              }} />
                              {posOf(idx) < dotDays.length - 1 && <div style={{ width: 2, flex: 1, background: '#f1f5f9', minHeight: 32 }} />}
                            </div>
                            {/* Content — right side */}
                            <div style={{ flex: 1, paddingLeft: 14, paddingBottom: 28 }}>
                              {isEditingThis ? (
                                <>
                                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                                    <select style={{ ...s.input, width: 'auto', flex: 1, minWidth: 120, fontSize: 12, padding: '6px 8px' }} value={editCareerPosId} onChange={e => setEditCareerPosId(e.target.value)}>
                                      {positionOptionGroups.map(g => (
                                        <optgroup key={g.label} label={g.label}>
                                          {g.items.map(p => <option key={p.positionId} value={p.positionId}>{p.name}</option>)}
                                        </optgroup>
                                      ))}
                                    </select>
                                    <select style={{ ...s.input, width: 80, fontSize: 12, padding: '6px 8px' }} value={editCareerLevel} onChange={e => setEditCareerLevel(Number(e.target.value))}>
                                      {Array.from({ length: (allPositions.find(p => p.positionId === editCareerPosId)?.maxLevel ?? 5) + 1 }, (_, i) => (
                                        <option key={i} value={i}>Lvl {i}</option>
                                      ))}
                                    </select>
                                    <input style={{ ...s.input, width: 130, fontSize: 12, padding: '6px 8px' }} type="date" value={editCareerDate} onChange={e => setEditCareerDate(e.target.value)} />
                                  </div>
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    <button onClick={handleSaveCareerEdit} disabled={careerSaving}
                                      style={{ padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none', background: C.primary, color: '#fff', cursor: 'pointer', opacity: careerSaving ? 0.5 : 1 }}>
                                      {careerSaving ? 'Saving...' : 'Save'}
                                    </button>
                                    <button onClick={() => setEditingCareerRecId(null)}
                                      style={{ padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: `1px solid ${C.border}`, background: C.card, color: C.muted, cursor: 'pointer' }}>
                                      Cancel
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: 13, fontWeight: 600, color: isCurrent ? C.text : C.sub }}>
                                      {recPos?.name ?? rec.positionId}{rec.level > 0 ? ` — Level ${rec.level}` : ''}
                                    </span>
                                    {isTitlePromotion && (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, color: '#92400e', background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)', padding: '3px 9px', borderRadius: 10, textTransform: 'uppercase', letterSpacing: '0.04em', border: '1px solid #fcd34d', boxShadow: '0 1px 3px rgba(251, 191, 36, 0.2)' }}>
                                        <FontAwesomeIcon icon={faStar} style={{ fontSize: 8 }} /> Promoted
                                      </span>
                                    )}
                                    {isLevelUp && (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, color: C.green, background: '#dcfce7', padding: '2px 7px', borderRadius: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                        <FontAwesomeIcon icon={faArrowUp} style={{ fontSize: 7 }} /> Level Up
                                      </span>
                                    )}
                                    {isCurrent && <span style={{ fontSize: 10, fontWeight: 700, color: C.primary, background: C.primaryLight, padding: '2px 7px', borderRadius: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Current</span>}
                                    {posOf(idx) === 0 && <span style={{ fontSize: 11.5, color: '#64748b' }}>· {soFar}</span>}
                                  </div>
                                  {seesPay && <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <button onClick={() => startEditCareer(rec)} className="et-del-career" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px 6px', fontSize: 11, borderRadius: 4 }} title="Edit">
                                      <FontAwesomeIcon icon={faPen} />
                                    </button>
                                    <button onClick={() => handleDeleteCareer(rec)} className="et-del-career" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px 6px', fontSize: 11, borderRadius: 4 }} title="Delete">
                                      <FontAwesomeIcon icon={faTrash} />
                                    </button>
                                  </div>}
                                </div>
                              )}
                              {!isEditingThis && gap(posOf(idx))}
                            </div>
                          </div>
                          </Fragment>
                        );
                      })}{confirmedPos === careerHistory.length && confirmedRow}</>;
                      })()}
                    </div>
                  )}
                </div>}

              </>
            )}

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
                                disabled={isLevelAllowance(parent.name) || children.length > 0}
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
                                    disabled={false}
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

            {show('appraisals') && id && <AppraisalTab teacherId={id} />}

            {/* Actions per tab */}
            {(show('personal') || show('operations')) && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button onClick={() => navigate('/teachers')} style={s.cancelBtn}>Cancel</button>
                {/* Save waits on Reports to — a short pointer that takes you there (the reason sits under the field). */}
                {reportsToIssue && (
                  <button type="button" onClick={goToReportsTo} className="et-fix-btn"
                    style={{ alignSelf: 'center', display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '4px 10px', border: 'none', borderRadius: 8, background: '#fffbeb', color: '#92400e', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                    <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 12 }} />
                    Choose who they report to
                  </button>
                )}
                <button onClick={handleSave} disabled={saving || !name.trim() || !!reportsToIssue || !!hoursIssue || !!confirmProblem} title={confirmProblem ?? reportsToIssue ?? hoursIssue ?? undefined}
                  style={{ ...s.saveBtn, opacity: saving || !name.trim() || reportsToIssue || hoursIssue || confirmProblem ? 0.6 : 1, cursor: saving || !name.trim() || reportsToIssue || hoursIssue || confirmProblem ? 'default' : 'pointer' }}>
                  {saving ? 'Saving…' : isNew ? 'Add staff member' : 'Save Changes'}
                </button>
              </div>
            )}
            {show('salary') && !isNew && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button onClick={handleSaveAllowancesOnly} disabled={allowanceSaving} style={{ ...s.saveBtn, opacity: allowanceSaving ? 0.6 : 1 }}>
                  {allowanceSaving ? 'Saving…' : 'Save Allowances'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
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
  at, amount, disabled, isLevel, level, onChange,
}: {
  at: { id: string; name: string };
  amount: number;
  disabled: boolean;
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
            Sum of sub-types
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
  inner: { maxWidth: 860, margin: '0 auto' },
  breadcrumb: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 },
  backBtn: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 7, border: `1px solid ${C.border}`, background: C.card, color: C.muted, cursor: 'pointer', transition: 'all 0.1s' },
  breadcrumbLink: { fontSize: 13, fontWeight: 600, color: C.primary, cursor: 'pointer' },
  heading: { fontSize: 22, fontWeight: 800, color: C.text, margin: 0 },

  // Layout
  layout: { display: 'flex', flexDirection: 'column' as const, gap: 20 },
  content: { flex: 1, minWidth: 0 },

  // Cards
  card: {
    background: C.card, borderRadius: 14, padding: '22px 26px', border: '1px solid #eef0f4', marginBottom: 16,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
  },
  sectionTitle: { fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase' as const, letterSpacing: '0.06em', margin: '0 0 14px' },
  label: { fontSize: 12, fontWeight: 600, color: C.muted, marginBottom: 4, display: 'block' },
  input: { width: '100%', padding: '9px 12px', fontSize: 13, border: `1px solid ${C.border}`, borderRadius: 8, outline: 'none', boxSizing: 'border-box' as const, fontFamily: 'inherit' },

  // Actions
  cancelBtn: { padding: '10px 22px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, cursor: 'pointer' },
  saveBtn: { padding: '10px 28px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', background: C.primary, color: '#fff', cursor: 'pointer' },
};
