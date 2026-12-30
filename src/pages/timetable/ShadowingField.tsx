import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserGroup } from '@fortawesome/free-solid-svg-icons';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import MultiSearchSelect from '../../components/common/MultiSearchSelect.js';
import type { SearchOption } from '../../components/common/SearchSelect.js';
import { MAX_SHADOWED, STAFF_SHADOWING_KEY, fetchStaffShadowing } from '../../api/staffTimetable.js';
import { MAX_SHADOWED_NOTE, shadowedByLine } from './shadowing.js';

// "Shadowing" (ADR 0079; UI-CONVENTIONS §5 "Shadowing"): the one field planners (Planner → Details → Teachers) and
// whole-school HR (the staff record's Edit page) set whom someone shadows with — at most 3 — and, read-only under it, who
// shadows them. The caller gives the label and saves it with its own Save (the record first, then this, only if changed).

/** Who shadows whom, for those who may set it. Off for everyone else — they never see a trace of it. */
export const useStaffShadowing = (enabled: boolean) =>
  useQuery({ queryKey: STAFF_SHADOWING_KEY, queryFn: fetchStaffShadowing, enabled, retry: false });

/** After a shadowing save: the setters' list and everyone's Timetable read (their shadowing sits under it). */
export function invalidateShadowing(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: STAFF_SHADOWING_KEY });
  void qc.invalidateQueries({ queryKey: ['staff-timetable'] });
}

export default function ShadowingField({ id, options, values, onChange, shadowedBy, accent, compact, failed, onRetry, retrying, disabled }: {
  id: string;
  options: SearchOption[];
  values: string[];
  onChange: (ids: string[]) => void;
  /** Who shadows this person, by name — a quiet read-only line under the field (BR-PLAN-132). */
  shadowedBy: string[];
  accent?: string;
  compact?: boolean;
  /** The list couldn't be read: the field waits, with Retry. */
  failed?: boolean;
  onRetry?: () => void;
  /** The list is being read again: Retry waits, saying so. */
  retrying?: boolean;
  disabled?: boolean;
}) {
  const line = shadowedByLine(shadowedBy);
  return (
    <>
      <MultiSearchSelect id={id} options={options} values={values} onChange={onChange} placeholder="Choose staff" accent={accent} compact={compact}
        max={MAX_SHADOWED} maxNote={MAX_SHADOWED_NOTE} disabled={disabled || failed} noMatches="No staff match." />
      {failed && (
        <p role="alert" style={{ margin: '6px 0 0', fontSize: 12, color: '#b91c1c' }}>
          Couldn’t load who they shadow.{' '}
          {onRetry && (
            <button type="button" onClick={onRetry} disabled={retrying}
              style={{ border: 'none', background: 'none', padding: 0, color: retrying ? '#94a3b8' : accent ?? '#5a67d8', fontWeight: 600, fontSize: 12, cursor: retrying ? 'default' : 'pointer', fontFamily: 'inherit' }}>
              {retrying ? 'Trying again…' : 'Retry'}
            </button>
          )}
        </p>
      )}
      {line && (
        <p style={{ margin: '6px 0 0', display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>
          <FontAwesomeIcon icon={faUserGroup} aria-hidden style={{ fontSize: 11 }} />{line}
        </p>
      )}
    </>
  );
}
