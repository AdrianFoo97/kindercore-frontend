import React, { memo } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTriangleExclamation, faCakeCandles, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { TP_C, TP_RADIUS } from './tokens.js';
import {
  minutesToTime, fmtRM, computeDailyHours, formatResignedDate, hexAlpha,
} from './helpers.js';
import { ActionMenu, type RecordSection } from './ActionMenu.js';

// Loose teacher shape — the planner Teacher type is used broadly as `any` in
// this module. Row-specific fields are documented here.
interface TeacherLike {
  id: string;
  name: string;
  color: string;
  /** Set by the server for HR (BR-STAFF-15, 16): no manager, or the manager has left. */
  managerIssue?: { kind: 'NONE' } | { kind: 'LEFT'; managerId: string; managerName: string } | null;
  isActive: boolean;
  resignedAt?: string | null;
  createdAt?: string | null;
  onboardingCompleted?: boolean;
  positionId?: string | null;
  level?: number | null;
  dob?: string | null;
  isFixedSalary?: boolean;
  salaryType?: 'hourly' | 'fixed' | string;
  hourlyRate?: number | null;
  workStartMinute?: number | null;
  workEndMinute?: number | null;
  workDays?: number[] | null;
}

interface PositionLike {
  positionId: string;
  name: string;
  maxLevel: number;
  /** False for non-career-progression roles (e.g. Staff). Drives the
   *  disabled state on Career / Appraisal / Compensation menu items. */
  inCareerProgression?: boolean;
}

interface SalaryLike {
  calculatedSalary: number;
  isFixedSalary: boolean;
}

interface TeacherRowProps {
  teacher: TeacherLike;
  position: PositionLike | null | undefined;
  salary: SalaryLike | undefined;
  onEdit: () => void;
  onResign: () => void;
  /** Staff page → ⋯ → Create Onboarding Tasks. Omit to hide. */
  onStartOnboarding?: () => void;
  /** False for people who can’t see pay: no salary shown, and a blank salary isn’t “incomplete”. */
  showPay?: boolean;
  /** ⋯ → Training, for whoever records staff training. */
  showTraining?: boolean;
  /** Staff list ⋯ → a section of the staff record (Operations, Career History, Salary, Appraisals). */
  onSection?: (section: RecordSection) => void;
  /** Admins: ⋯ → View Staff App. Omit to hide. */
  onViewStaffApp?: () => void;
}

/**
 * Everything a row/card shows that's derived from the teacher — one place,
 * so the desktop table row and the phone card can't disagree.
 */
function deriveRow(t: TeacherLike, pos: PositionLike | null | undefined, sal: SalaryLike | undefined, showPay: boolean) {
  const initial = (t.name ?? '?').trim().charAt(0).toUpperCase();
  const hasSalary = !!sal && sal.calculatedSalary > 0;
  // Currently active = no resignedAt, or resignedAt is still in the future.
  // A teacher with isActive=false but a future resignedAt is "scheduled to
  // resign" and should still render as active until that date arrives.
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const resignedDate = t.resignedAt ? new Date(t.resignedAt) : null;
  const isFutureResign = !!resignedDate && resignedDate > todayStart;
  const isCurrentlyActive = !resignedDate || isFutureResign;
  // A future join date (e.g. hired today, starts next month) is why salary
  // is blank — payroll correctly excludes them until they've actually
  // started. That's a distinct, expected state from "Incomplete" (position
  // or salary genuinely not configured), so it's carved out here rather
  // than flagged as a data-entry problem.
  const joinDate = t.createdAt ? new Date(t.createdAt) : null;
  const hasNotStartedYet = !!joinDate && joinDate > todayStart;
  const incomplete = isCurrentlyActive && !hasNotStartedYet && (!pos || (showPay && !hasSalary));
  const workDaysCount = Array.isArray(t.workDays) ? t.workDays.length : 0;
  const dailyHours = (t.workStartMinute != null && t.workEndMinute != null)
    ? computeDailyHours(t.workStartMinute, t.workEndMinute)
    : null;
  const weeklyHours = dailyHours != null ? dailyHours * workDaysCount : 0;
  const isPartTime = weeklyHours > 0 && weeklyHours < 35;
  // Birth YEAR is irrelevant here — only whether the birth MONTH matches the
  // current month, regardless of which day (so the icon shows all month,
  // not just on the exact date).
  const dobDate = t.dob ? new Date(t.dob) : null;
  const isBirthdayMonth = !!dobDate && dobDate.getMonth() === new Date().getMonth();
  return {
    initial, hasSalary, resignedDate, isFutureResign, isCurrentlyActive, hasNotStartedYet, incomplete,
    workDaysCount, dailyHours, isPartTime, isBirthdayMonth,
  };
}

export const TeacherRow = memo(function TeacherRow({
  teacher: t, position: pos, salary: sal,
  onEdit, onSection, onResign, onStartOnboarding, onViewStaffApp, showPay = true, showTraining = false,
}: TeacherRowProps) {
  const {
    initial, hasSalary, resignedDate, isFutureResign, isCurrentlyActive, hasNotStartedYet, incomplete,
    workDaysCount, dailyHours, isPartTime, isBirthdayMonth,
  } = deriveRow(t, pos, sal, showPay);

  return (
    <tr className="tp-row">
      {/* Teacher */}
      <td style={styles.td}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <Avatar color={t.color} initial={initial} muted={!isCurrentlyActive} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <div style={{
                ...styles.name,
                color: isCurrentlyActive ? TP_C.text : TP_C.muted,
              }}>{t.name}</div>
              {isBirthdayMonth && <BirthdayIcon date={t.dob!} />}
              {incomplete && <IncompleteChip />}
              {hasNotStartedYet && <StartsChip date={t.createdAt!} />}
              {resignedDate && <ResignedChip date={t.resignedAt!} isFuture={isFutureResign} />}
              {t.managerIssue && <ManagerChip issue={t.managerIssue} />}
            </div>
          </div>
        </div>
      </td>

      {/* Role */}
      <td style={styles.td}>
        {pos ? (
          <RoleCell
            position={pos}
            level={t.level ?? 0}
            showLevel={!t.isFixedSalary}
          />
        ) : (
          <span style={styles.dash}>Not assigned</span>
        )}
      </td>

      {/* Schedule */}
      <td style={styles.td}>
        {t.workStartMinute != null && t.workEndMinute != null ? (
          <ScheduleCell
            start={t.workStartMinute}
            end={t.workEndMinute}
            dailyHours={dailyHours}
            days={workDaysCount}
            isPartTime={isPartTime}
          />
        ) : (
          <span style={styles.dash}>—</span>
        )}
      </td>

      {/* Salary — only for people who can see pay */}
      {showPay && (
        <td style={{ ...styles.td, textAlign: 'right' }}>
          {hasSalary && sal ? (
            <SalaryCell
              amount={sal.calculatedSalary}
              type={t.salaryType}
              hourlyRate={t.hourlyRate ?? null}
            />
          ) : (
            <span style={styles.dash}>—</span>
          )}
        </td>
      )}

      {/* Actions */}
      <td style={{ ...styles.td, padding: '0 12px 0 0', textAlign: 'right' }}>
        <div
          className="tp-actions"
          onClick={e => e.stopPropagation()}
          style={{ display: 'inline-flex', gap: 2 }}
        >
          <ActionMenu name={t.name}
            onEdit={onEdit}
            onResign={isCurrentlyActive ? onResign : undefined}
            onStartOnboarding={isCurrentlyActive ? onStartOnboarding : undefined}
            onboardingInProgress={t.onboardingCompleted === false}
            onSection={onSection}
            onViewStaffApp={onViewStaffApp}
            showPay={showPay}
            showTraining={showTraining}
          />
        </div>
      </td>
    </tr>
  );
});

/**
 * The phone layout of a row: a card (the 5-column table can't fit a phone
 * — columns overlapped). Same data and actions as TeacherRow; tapping the
 * card opens the teacher, like clicking a row's Edit.
 */
export const TeacherCard = memo(function TeacherCard({
  teacher: t, position: pos, salary: sal,
  onEdit, onSection, onResign, onStartOnboarding, onViewStaffApp, showPay = true, showTraining = false,
}: TeacherRowProps) {
  const {
    initial, hasSalary, resignedDate, isFutureResign, isCurrentlyActive, hasNotStartedYet, incomplete,
    workDaysCount, dailyHours, isPartTime, isBirthdayMonth,
  } = deriveRow(t, pos, sal, showPay);
  const hoursLabel = dailyHours != null ? dailyHours.toFixed(1).replace(/\.0$/, '') : null;

  return (
    <div className="tp-row" style={styles.card} onClick={onEdit} role="button" tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter') onEdit(); }}>
      <Avatar color={t.color} initial={initial} muted={!isCurrentlyActive} />
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Name + salary on one line */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <div style={{ ...styles.name, flex: 1, color: isCurrentlyActive ? TP_C.text : TP_C.muted }}>{t.name}</div>
          {showPay && hasSalary && sal && (
            <div style={{ fontSize: 14, fontWeight: 800, color: TP_C.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {fmtRM(sal.calculatedSalary)}
            </div>
          )}
        </div>
        {/* Role */}
        <div style={styles.cardLine}>
          {pos ? (
            <>
              <span style={{ fontWeight: 600, color: TP_C.textSub }}>{pos.name}</span>
              {!t.isFixedSalary && pos.maxLevel > 0 && <span> · L{t.level ?? 0}</span>}
              {t.salaryType === 'hourly' && t.hourlyRate ? <span> · {fmtRM(t.hourlyRate)}/hr</span> : null}
            </>
          ) : <span style={styles.dash}>No position</span>}
        </div>
        {/* Schedule */}
        {t.workStartMinute != null && t.workEndMinute != null && (
          <div style={{ ...styles.cardLine, fontVariantNumeric: 'tabular-nums' }}>
            {minutesToTime(t.workStartMinute)} – {minutesToTime(t.workEndMinute)}
            {hoursLabel != null && <span> · {hoursLabel}h · {workDaysCount}d</span>}
          </div>
        )}
        {/* Flags */}
        {(isBirthdayMonth || incomplete || hasNotStartedYet || resignedDate || isPartTime || t.managerIssue) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {isPartTime && <span style={styles.partTimeChip}>Part-time</span>}
            {isBirthdayMonth && <BirthdayIcon date={t.dob!} />}
            {incomplete && <IncompleteChip />}
            {hasNotStartedYet && <StartsChip date={t.createdAt!} />}
            {resignedDate && <ResignedChip date={t.resignedAt!} isFuture={isFutureResign} />}
            {t.managerIssue && <ManagerChip issue={t.managerIssue} />}
          </div>
        )}
      </div>
      {/* Actions menu — its clicks don't open the teacher. */}
      <div onClick={e => e.stopPropagation()} style={{ flexShrink: 0, marginRight: -6, position: 'relative', zIndex: 1 }}>
        <ActionMenu name={t.name}
          onEdit={onEdit}
          onResign={isCurrentlyActive ? onResign : undefined}
          onStartOnboarding={isCurrentlyActive ? onStartOnboarding : undefined}
          onboardingInProgress={t.onboardingCompleted === false}
          onSection={onSection}
          onViewStaffApp={onViewStaffApp}
          showPay={showPay}
          showTraining={showTraining}
        />
      </div>
    </div>
  );
});

// ── Avatar ───────────────────────────────────────────────────────────────────

function Avatar({ color, initial, muted }: { color: string; initial: string; muted: boolean }) {
  const bg = muted ? TP_C.subtle : hexAlpha(color, 0.14);
  const fg = muted ? TP_C.mutedMore : color;
  const ring = muted ? TP_C.borderSoft : hexAlpha(color, 0.28);
  return (
    <span style={{
      width: 38,
      height: 38,
      borderRadius: '50%',
      background: bg,
      color: fg,
      border: `1px solid ${ring}`,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 14,
      fontWeight: 700,
      flexShrink: 0,
      letterSpacing: '0.01em',
      boxSizing: 'border-box',
    }}>{initial}</span>
  );
}

// ── Chips ────────────────────────────────────────────────────────────────────

function BirthdayIcon({ date }: { date: string }) {
  return (
    <span
      title={`Birthday this month — ${formatResignedDate(date)}`}
      style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
    >
      <FontAwesomeIcon icon={faCakeCandles} style={{ fontSize: 13, color: '#ec4899' }} />
    </span>
  );
}

function IncompleteChip() {
  return (
    <span
      title="Position or salary missing"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 7px',
        fontSize: 11,
        fontWeight: 700,
        borderRadius: TP_RADIUS.chip,
        background: TP_C.amberBg,
        color: TP_C.amber,
        textTransform: 'uppercase' as const,
        letterSpacing: '0.04em',
        whiteSpace: 'nowrap',
      }}
    >
      <FontAwesomeIcon icon={faTriangleExclamation} style={{ fontSize: 9 }} />
      Incomplete
    </span>
  );
}

/** "Needs a manager" / "Manager has left" (staff-records.md BR-STAFF-15, 16) — amber, with an icon and words. */
function ManagerChip({ issue }: { issue: { kind: 'NONE' } | { kind: 'LEFT'; managerName: string } }) {
  return (
    <span title={issue.kind === 'LEFT' ? `${issue.managerName} has left — choose a current manager` : 'Choose who they report to'} style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: TP_RADIUS.chip,
      background: '#fffbeb', color: '#b45309', textTransform: 'uppercase' as const, letterSpacing: '0.04em', whiteSpace: 'nowrap',
    }}>
      <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 10 }} />
      {issue.kind === 'LEFT' ? 'Manager has left' : 'Needs a manager'}
    </span>
  );
}

function StartsChip({ date }: { date: string }) {
  return (
    <span
      title="Excluded from this month's payroll until they join"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 8px',
        fontSize: 11,
        fontWeight: 700,
        borderRadius: TP_RADIUS.chip,
        background: TP_C.primaryLight,
        color: TP_C.primary,
        textTransform: 'uppercase' as const,
        letterSpacing: '0.04em',
        whiteSpace: 'nowrap',
      }}
    >
      Starts · {formatResignedDate(date)}
    </span>
  );
}

function ResignedChip({ date, isFuture }: { date: string; isFuture: boolean }) {
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      padding: '2px 8px',
      fontSize: 11,
      fontWeight: 700,
      borderRadius: TP_RADIUS.chip,
      background: isFuture ? TP_C.amberBg : TP_C.subtle,
      color: isFuture ? TP_C.amber : TP_C.muted,
      textTransform: 'uppercase' as const,
      letterSpacing: '0.04em',
      whiteSpace: 'nowrap',
    }}>
      {isFuture ? 'Resigning' : 'Resigned'} · {formatResignedDate(date)}
    </span>
  );
}

// ── RoleCell ─────────────────────────────────────────────────────────────────

function RoleCell({ position: pos, level, showLevel }: {
  position: PositionLike;
  level: number;
  showLevel: boolean;
}) {
  const atMax = showLevel && pos.maxLevel > 0 && level === pos.maxLevel;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{
        fontSize: 13,
        fontWeight: 600,
        color: TP_C.text,
        letterSpacing: '-0.005em',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}>{pos.name}</div>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        marginTop: 3,
        fontSize: 11,
        color: TP_C.mutedMore,
        fontWeight: 500,
      }}>
        <span style={{
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontWeight: 600,
          letterSpacing: '0.02em',
          color: TP_C.muted,
        }}>{pos.positionId}</span>
        {showLevel && pos.maxLevel > 0 && (
          <>
            <span style={{ color: TP_C.dim }}>·</span>
            <span style={{
              color: atMax ? TP_C.primary : TP_C.mutedMore,
              fontWeight: atMax ? 700 : 500,
            }}>L{level}</span>
          </>
        )}
      </div>
    </div>
  );
}

// ── ScheduleCell ─────────────────────────────────────────────────────────────

function ScheduleCell({ start, end, dailyHours, days, isPartTime }: {
  start: number;
  end: number;
  dailyHours: number | null;
  days: number;
  isPartTime: boolean;
}) {
  const hoursLabel = dailyHours != null
    ? dailyHours.toFixed(1).replace(/\.0$/, '')
    : null;

  return (
    <div>
      <div style={{
        fontSize: 13,
        color: TP_C.textSub,
        fontWeight: 500,
        fontVariantNumeric: 'tabular-nums',
        letterSpacing: '-0.005em',
      }}>
        {minutesToTime(start)} – {minutesToTime(end)}
      </div>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 7,
        marginTop: 3,
        fontSize: 11,
        color: TP_C.mutedMore,
        fontVariantNumeric: 'tabular-nums',
      }}>
        {hoursLabel != null && (
          <span>{hoursLabel}h · {days}d</span>
        )}
        {isPartTime && <span style={styles.partTimeChip}>Part-time</span>}
      </div>
    </div>
  );
}

// ── SalaryCell ───────────────────────────────────────────────────────────────

function SalaryCell({ amount, type, hourlyRate }: {
  amount: number;
  type?: string;
  hourlyRate?: number | null;
}) {
  const isHourly = type === 'hourly';
  return (
    <div>
      <div style={{
        fontSize: 14,
        fontWeight: 800,
        color: TP_C.text,
        fontVariantNumeric: 'tabular-nums',
        letterSpacing: '-0.015em',
      }}>{fmtRM(amount)}</div>
      {isHourly && hourlyRate != null && hourlyRate > 0 && (
        <div style={{
          fontSize: 11,
          fontWeight: 600,
          color: TP_C.mutedMore,
          marginTop: 3,
          fontVariantNumeric: 'tabular-nums',
        }}>
          {fmtRM(hourlyRate)}<span style={{ letterSpacing: '-0.005em' }}>/hr</span>
        </div>
      )}
      {!isHourly && type === 'fixed' && (
        <div style={{
          fontSize: 11,
          fontWeight: 700,
          color: TP_C.mutedMore,
          marginTop: 3,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
        }}>Fixed</div>
      )}
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  td: {
    padding: '16px 16px',
    borderBottom: `1px solid ${TP_C.divider}`,
    fontSize: 13,
    color: TP_C.text,
    verticalAlign: 'middle' as const,
  },
  name: {
    fontSize: 14,
    fontWeight: 700,
    color: TP_C.text,
    letterSpacing: '-0.01em',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: '100%',
  },
  dash: { color: TP_C.dim, fontSize: 12, fontStyle: 'italic' as const },
  card: {
    display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 14px 14px 16px',
    borderBottom: `1px solid ${TP_C.divider}`, cursor: 'pointer',
  },
  cardLine: { marginTop: 3, fontSize: 12.5, color: TP_C.mutedMore, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  partTimeChip: {
    padding: '1px 6px',
    borderRadius: 4,
    background: TP_C.primaryLight,
    color: TP_C.primary,
    fontSize: 11,
    fontWeight: 700,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  },
};
