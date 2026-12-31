import { Fragment, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLink, faPlus, faSearch } from '@fortawesome/free-solid-svg-icons';
import { fetchTeachers, updateTeacher } from '../api/planner.js';
import { fetchTeachersWithSalary, fetchPositions, fetchDepartments } from '../api/salary.js';
import { useToast } from '../components/common/Toast.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { TeacherRow, TeacherCard } from './teachers/TeacherRow.js';
import type { RecordSection } from './teachers/ActionMenu.js';
import { TeachersToolbar, TeachersTabKey, TeachersGroupKey } from './teachers/TeachersToolbar.js';
import { ResignDialog } from './teachers/ResignDialog.js';
import { HeaderStats } from './teachers/HeaderStats.js';
import { PendingJoinersNotice } from './teachers/PendingJoinersNotice.js';
import { NeedsManagerNotice } from './teachers/NeedsManagerNotice.js';
import { copyLink } from '../utils/shareLink.js';
import { joinFormUrl } from '../api/staffJoins.js';
import { startStaffOnboarding } from '../api/staffOnboarding.js';
import { TP_C, TP_MOTION, TP_RADIUS } from './teachers/tokens.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { useStaffAccess } from './teachers/staffAccess.js';
import { usePermissions } from '../hooks/usePermissions.js';
import { staffAppWindowName } from '../utils/staffAppWindow.js';

interface SalaryEntry {
  calculatedSalary: number;
  isFixedSalary: boolean;
}

export default function TeachersPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const copyJoinFormLink = async () => {
    const copied = await copyLink(joinFormUrl());
    showToast(copied ? 'New staff form link copied — send it to the new joiner' : 'Could not copy the link', copied ? 'success' : 'error');
  };
  const { isMobile } = useIsMobile();
  // Team Leads see only the people below them, without pay; whole-school HR
  // also adds staff and runs onboarding (staffAccess.ts).
  const { wholeSchool, seesPay, recordsTraining } = useStaffAccess();
  const { isAdmin } = usePermissions();

  const { data: teachers = [], isLoading } = useQuery({
    queryKey: ['planner-teachers'],
    queryFn: fetchTeachers,
    // Colleagues outside your team come back as name/colour only — not listed here.
    select: (rows: any[]) => rows.filter(t => !t.outsideTeam),
  });
  const { data: positions = [] } = useQuery({
    queryKey: ['salary-positions'],
    queryFn: fetchPositions,
  });
  const { data: teachersSalary = [] } = useQuery({
    queryKey: ['salary-teachers'],
    queryFn: fetchTeachersWithSalary,
    enabled: seesPay,
  });
  const { data: departmentList = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: fetchDepartments,
  });

  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TeachersTabKey>('active');
  const [groupBy, setGroupBy] = useState<TeachersGroupKey>('department');
  const [resignTarget, setResignTarget] = useState<any>(null);

  const salaryMap = useMemo(() => {
    const m = new Map<string, SalaryEntry>();
    for (const t of teachersSalary) {
      m.set(t.id, {
        calculatedSalary: t.calculatedSalary,
        isFixedSalary: t.isFixedSalary,
      });
    }
    return m;
  }, [teachersSalary]);

  const posMap = useMemo(
    () => new Map(positions.map(p => [p.positionId, p])),
    [positions],
  );

  // Today, normalized to start-of-day for stable date comparisons.
  // Soft-deleted teachers (isActive=false AND resignedAt=null) are hidden
  // from every filter — they're "never should have existed" rows.
  // Active = visible AND (no resignedAt OR resignedAt is in the future) —
  //         this includes teachers scheduled to resign on a future date.
  // Inactive = visible AND resignedAt is in the past or today.
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let all = 0;
    for (const t of teachers as any[]) {
      const visible = t.isActive || !!t.resignedAt;
      if (!visible) continue;
      all++;
      const stillActive = !t.resignedAt || new Date(t.resignedAt) > today;
      if (stillActive) active++;
      else inactive++;
    }
    return { active, inactive, all };
  }, [teachers, today]);

  const incompleteCount = useMemo(() => {
    let n = 0;
    for (const t of teachers as any[]) {
      const visible = t.isActive || !!t.resignedAt;
      if (!visible) continue;
      const stillActive = !t.resignedAt || new Date(t.resignedAt) > today;
      if (!stillActive) continue;
      // Future join date = not on payroll yet, not a data-entry gap —
      // same carve-out as TeacherRow's own Incomplete-chip logic.
      const hasNotStartedYet = t.createdAt && new Date(t.createdAt) > today;
      if (hasNotStartedYet) continue;
      const pos = t.positionId ? posMap.get(t.positionId) : null;
      const sal = salaryMap.get(t.id);
      if (!pos || (seesPay && (!sal || sal.calculatedSalary <= 0))) n++;
    }
    return n;
  }, [teachers, posMap, salaryMap, today, seesPay]);

  const headerStats = useMemo(() => {
    let partTime = 0;
    let fullTime = 0;
    for (const t of teachers as any[]) {
      const visible = t.isActive || !!t.resignedAt;
      if (!visible) continue;
      const stillActive = !t.resignedAt || new Date(t.resignedAt) > today;
      if (!stillActive) continue;
      const days = Array.isArray(t.workDays) ? t.workDays.length : 0;
      if (t.workStartMinute == null || t.workEndMinute == null || days <= 0) continue;
      const rawHours = (t.workEndMinute - t.workStartMinute) / 60;
      const dailyHours = rawHours >= 6 ? rawHours - 1 : rawHours;
      const weekly = dailyHours * days;
      if (weekly <= 0) continue;
      if (weekly < 35) partTime++;
      else fullTime++;
    }
    return {
      total: counts.active,
      fullTime,
      partTime,
    };
  }, [teachers, counts.active, today]);

  // "Needs a manager" (BR-STAFF-15): the server flags each row it can (HR only); the filter is kept in the address.
  const [params, setParams] = useSearchParams();
  const needsManager = params.get('needs') === 'manager';
  const setNeedsManager = (on: boolean) => { const next = new URLSearchParams(params); if (on) next.set('needs', 'manager'); else next.delete('needs'); setParams(next, { replace: true }); };
  const needingManager = (teachers as any[]).filter(t => !!t.managerIssue).length;
  const filteredTeachers = useMemo(() => {
    let list = (teachers as any[]).filter(t => t.isActive || !!t.resignedAt);
    if (needsManager) return list.filter(t => !!t.managerIssue);
    if (tab === 'active') {
      list = list.filter(t => !t.resignedAt || new Date(t.resignedAt) > today);
    } else if (tab === 'inactive') {
      list = list.filter(t => !!t.resignedAt && new Date(t.resignedAt) <= today);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(t => t.name.toLowerCase().includes(q));
    }
    return list;
  }, [teachers, search, tab, today, needsManager]);

  // Groups teachers by their position's department, in department
  // sortOrder, with unassigned/no-department teachers trailing in their
  // own group. No-op (single group) when groupBy is 'none'.
  const teacherGroups = useMemo(() => {
    if (groupBy !== 'department') return [{ id: 'all', name: null, teachers: filteredTeachers }];
    const byDept = new Map<string, any[]>();
    const unassigned: any[] = [];
    for (const t of filteredTeachers) {
      const pos = t.positionId ? posMap.get(t.positionId) : null;
      const deptId = pos?.departmentId;
      if (!deptId) { unassigned.push(t); continue; }
      if (!byDept.has(deptId)) byDept.set(deptId, []);
      byDept.get(deptId)!.push(t);
    }
    const groups = departmentList
      .map(d => ({ id: d.departmentId, name: d.name, teachers: byDept.get(d.departmentId) ?? [] }))
      .filter(g => g.teachers.length > 0);
    if (unassigned.length > 0) groups.push({ id: 'unassigned', name: 'Unassigned', teachers: unassigned });
    return groups;
  }, [filteredTeachers, groupBy, departmentList, posMap]);

  const handleResignConfirm = async (date: string) => {
    if (!resignTarget) return;
    try {
      // Only set resignedAt — isActive is reserved for soft-delete and
      // shouldn't be flipped on resign. Active/inactive is derived from
      // resignedAt against today (see filter logic above).
      await updateTeacher(resignTarget.id, { resignedAt: date });
      qc.invalidateQueries({ queryKey: ['planner-teachers'] });
      qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      showToast(`${resignTarget.name} marked as resigned`);
    } catch (e: any) {
      showToast(e?.message ?? 'Failed to resign', 'error');
    }
    setResignTarget(null);
  };

  // Same props for the desktop row and the phone card.
  // ⋯ → Create Onboarding Tasks: same as the Students page — copy the
  // checklists onto them and go to HR → Onboarding.
  const startOnboardingFor = async (t: { id: string; name: string }) => {
    try {
      const { hrTasks, ownTasks } = await startStaffOnboarding(t.id);
      qc.invalidateQueries({ queryKey: ['planner-teachers'] });
      qc.invalidateQueries({ queryKey: ['staff-onboarding'] });
      showToast('Onboarding tasks created');
      navigate('/hr/onboarding');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not create onboarding tasks', 'error');
    }
  };

  const rowProps = (t: any) => ({
    position: t.positionId ? posMap.get(t.positionId) : null,
    salary: salaryMap.get(t.id),
    // Flagged rows open Edit on Reports to.
    onEdit: () => navigate(t.managerIssue ? `/teachers/${t.id}?focus=reports-to` : `/teachers/${t.id}`),
    onSection: (section: RecordSection) => navigate(`/teachers/${t.id}?tab=${section}`),
    onResign: () => setResignTarget(t),
    onStartOnboarding: wholeSchool ? () => startOnboardingFor(t) : undefined,
    showPay: seesPay,
    showTraining: recordsTraining,
    // Admins: open this person's staff app (what they see on their phone) in a phone-sized window (user, 2026-12-28).
    onViewStaffApp: isAdmin
      ? () => { window.open(`/teachers/${t.id}/home`, staffAppWindowName(t.id), 'popup,width=420,height=860'); }
      : undefined,
  });

  if (isLoading) {
    return (
      <div style={s.page}>
        <div style={s.inner}>
          <p style={{ color: TP_C.muted, textAlign: 'center', marginTop: 80 }}><LoadingSpinner /></p>
        </div>
      </div>
    );
  }

  return (
    <div style={isMobile ? { ...s.page, padding: '16px 16px 32px' } : s.page}>
      <style>{css}</style>
      <div style={s.inner}>
        {/* Header */}
        <div style={s.header}>
          <div>
            <h1 style={s.heading}>Staff</h1>
            {incompleteCount > 0 && (
              <p style={s.subtitle}>
                <span style={{ color: TP_C.amber, fontWeight: 600 }}>
                  {incompleteCount} profile{incompleteCount === 1 ? '' : 's'} incomplete
                </span>
              </p>
            )}
          </div>
        </div>

        {wholeSchool && <PendingJoinersNotice />}
        <NeedsManagerNotice count={needingManager} filtered={needsManager} onShow={setNeedsManager} />

        {/* Summary */}
        <HeaderStats stats={headerStats} compact={isMobile} />

        {/* Toolbar */}
        <TeachersToolbar
          compact={isMobile}
          tab={tab}
          onTabChange={setTab}
          counts={counts}
          search={search}
          onSearchChange={setSearch}
          groupBy={groupBy}
          onGroupByChange={setGroupBy}
          rightActions={wholeSchool && (
            <>
              {/* Or let the new joiner fill in their own details — HR approves them under New Staff. */}
              <button
                onClick={copyJoinFormLink}
                className="tp-form-link-btn"
                style={s.formLinkBtn}
                title="Copy the New staff form link to send to a new joiner"
              >
                <FontAwesomeIcon icon={faLink} style={{ fontSize: 11 }} /> {isMobile ? 'Form link' : 'Copy new-staff form link'}
              </button>
              <button
                onClick={() => navigate('/teachers/new')}
                className="tp-add-btn"
                style={s.addBtn}
              >
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> Add staff member
              </button>
            </>
          )}
        />

        {/* Table / empty */}
        {filteredTeachers.length === 0 ? (
          <div style={s.emptyState}>
            <div style={s.emptyIcon}>
              <FontAwesomeIcon
                icon={search ? faSearch : faPlus}
                style={{ fontSize: 18, color: TP_C.muted }}
              />
            </div>
            <div style={s.emptyTitle}>
              {needsManager ? 'Everyone has a manager.' : search ? 'No teachers match your search' : 'No teachers yet'}
            </div>
            <div style={s.emptySub}>
              {search ? 'Try a different search term.' : wholeSchool ? 'Add your first teacher to get started.' : 'Nobody reports to you yet.'}
            </div>
          </div>
        ) : isMobile ? (
          // Phone: one card per teacher — the 5-column table can't fit.
          <div style={s.tableWrap}>
            {teacherGroups.map(group => (
              <Fragment key={group.id}>
                {group.name && (
                  <div style={s.groupHeader}>
                    {group.name}
                    <span style={s.groupCount}>{group.teachers.length}</span>
                  </div>
                )}
                {group.teachers.map((t: any) => (
                  <TeacherCard key={t.id} teacher={t} {...rowProps(t)} />
                ))}
              </Fragment>
            ))}
          </div>
        ) : (
          <div style={s.tableWrap}>
            <table style={s.table}>
              <colgroup>
                <col />
                <col style={{ width: '26%' }} />
                <col style={{ width: 180 }} />
                {seesPay && <col style={{ width: 160 }} />}
                <col style={{ width: 56 }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={s.th}>Teacher</th>
                  <th style={s.th}>Role</th>
                  <th style={s.th}>Schedule</th>
                  {seesPay && <th style={{ ...s.th, textAlign: 'right' }}>Salary</th>}
                  <th style={s.th} />
                </tr>
              </thead>
              <tbody>
                {teacherGroups.map(group => (
                  <Fragment key={group.id}>
                    {group.name && (
                      <tr>
                        <td colSpan={seesPay ? 5 : 4} style={s.groupHeader}>
                          {group.name}
                          <span style={s.groupCount}>{group.teachers.length}</span>
                        </td>
                      </tr>
                    )}
                    {group.teachers.map((t: any) => (
                      <TeacherRow key={t.id} teacher={t} {...rowProps(t)} />
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {resignTarget && (
        <ResignDialog
          name={resignTarget.name}
          onConfirm={handleResignConfirm}
          onCancel={() => setResignTarget(null)}
        />
      )}
    </div>
  );
}

const css = `
  .tp-row { transition: background ${TP_MOTION.fast}; }
  .tp-row > td { transition: box-shadow ${TP_MOTION.fast}; }
  .tp-row:hover { background: #f7f9fc; }
  .tp-form-link-btn:hover { background: ${TP_C.hover} !important; border-color: ${TP_C.dim} !important; }
  .tp-joiners-notice:hover { border-color: #fcd34d !important; }
  .tp-row:hover > td:first-child { box-shadow: inset 3px 0 0 ${TP_C.primary}; }
  .tp-more:hover { background: #e2e8f0 !important; color: ${TP_C.text} !important; }
  .tp-menu-item:not(:disabled):hover { background: #f8fafc !important; }
  .tp-menu-danger:hover { background: ${TP_C.redBg} !important; }
  .tp-search:focus-within { border-color: ${TP_C.primary} !important; box-shadow: 0 0 0 3px rgba(90, 103, 216, 0.12) !important; }
  .tp-search:focus-within svg { color: ${TP_C.primary} !important; }
  .tp-tab:hover:not(.tp-tab-active) { color: ${TP_C.textSub} !important; }
  .tp-add-btn:hover { background: ${TP_C.primaryHover} !important; }
`;

const s: Record<string, React.CSSProperties> = {
  page: {
    padding: '32px 40px',
    background: TP_C.bg,
    minHeight: '100vh',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: TP_C.text,
  },
  inner: { maxWidth: 1180, margin: '0 auto' },

  header: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 22,
    gap: 16,
  },
  heading: {
    margin: 0,
    fontSize: 24,
    fontWeight: 800,
    letterSpacing: '-0.02em',
    color: TP_C.text,
  },
  subtitle: {
    margin: '6px 0 0',
    fontSize: 13,
    color: TP_C.muted,
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap' as const,
    gap: 0,
  },
  subtitleSep: { margin: '0 8px', color: TP_C.dim },
  formLinkBtn: {
    padding: '10px 14px',
    fontSize: 13,
    fontWeight: 600,
    borderRadius: TP_RADIUS.control,
    border: `1px solid ${TP_C.border}`,
    background: TP_C.card,
    color: TP_C.textSub,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    whiteSpace: 'nowrap' as const,
    fontFamily: 'inherit',
  },
  addBtn: {
    padding: '10px 18px',
    fontSize: 13,
    fontWeight: 600,
    borderRadius: TP_RADIUS.control,
    border: 'none',
    background: TP_C.primary,
    color: '#fff',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    whiteSpace: 'nowrap' as const,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08), 0 2px 4px rgba(90, 103, 216, 0.18)',
    transition: `all ${TP_MOTION.fast}`,
  },

  emptyState: {
    border: `1px solid ${TP_C.borderSoft}`,
    borderRadius: TP_RADIUS.card,
    padding: '64px 24px',
    textAlign: 'center' as const,
    background: TP_C.card,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: '50%',
    background: '#f1f5f9',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 15, fontWeight: 700, color: TP_C.text, marginBottom: 4 },
  emptySub: { fontSize: 13, color: TP_C.muted },

  tableWrap: {
    border: `1px solid ${TP_C.borderSoft}`,
    borderRadius: TP_RADIUS.card,
    overflow: 'hidden',
    background: TP_C.card,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 6px 24px rgba(15, 23, 42, 0.06)',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontSize: 13,
    tableLayout: 'fixed' as const,
  },
  th: {
    textAlign: 'left' as const,
    padding: '13px 16px',
    fontWeight: 700,
    fontSize: 10,
    color: TP_C.muted,
    letterSpacing: '0.08em',
    textTransform: 'uppercase' as const,
    borderBottom: `1px solid ${TP_C.borderSoft}`,
    whiteSpace: 'nowrap' as const,
    background: '#fafbfc',
  },
  groupHeader: {
    padding: '10px 16px',
    fontSize: 11,
    fontWeight: 700,
    color: TP_C.textSub,
    letterSpacing: '0.04em',
    textTransform: 'uppercase' as const,
    background: TP_C.subtle,
    borderBottom: `1px solid ${TP_C.borderSoft}`,
    borderTop: `1px solid ${TP_C.borderSoft}`,
  },
  groupCount: {
    marginLeft: 8,
    fontWeight: 600,
    color: TP_C.muted,
    textTransform: 'none' as const,
    letterSpacing: 'normal',
  },
};
