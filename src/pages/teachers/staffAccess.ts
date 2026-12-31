import { usePermissions } from '../../hooks/usePermissions.js';

// HRMS access functions (backend: constants/accessRoles.ts). The HR module
// alone = the people below you in the reporting line, without pay.

/** Every staff member, plus recruitment, new staff, onboarding and the reward workbench. */
export const WHOLE_SCHOOL_HR = 'HR_SEE_ALL_STAFF';
/** Salaries, allowances, pay settings and payroll. */
export const SEE_PAY = 'HR_SEE_PAY';
/** Tick the training done by the staff in their scope (ADR 0095 §5) — no pay needed. */
export const RECORD_TRAINING = 'HR_TRAINING_RECORD';
/** Change the external-training course list. */
export const MANAGE_TRAINING_LIST = 'HR_TRAINING_LIST_MANAGE';

/** What this person may do across HRMS staff records (admins: everything). */
export function useStaffAccess() {
  const { hasView, loading } = usePermissions();
  return {
    wholeSchool: hasView(WHOLE_SCHOOL_HR), seesPay: hasView(SEE_PAY), recordsTraining: hasView(RECORD_TRAINING),
    /** May open Settings → External training (the list function or pay). */
    opensTrainingSettings: hasView(MANAGE_TRAINING_LIST) || hasView(SEE_PAY), loading,
  };
}
