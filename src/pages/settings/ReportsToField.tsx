import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  NOBODY, inManagement, managerAllowed, positionsAbove, reportsToAnswer, reportsToProblem, suggestedManagers,
  type LinePerson, type OrgPosition, type RankedPosition,
} from './orgStructure.js';

// "Reports to" — one field on the staff record, Add staff and Hire / Approve (staff-records.md Part B; UI-CONVENTIONS §4).
// Three values: '' not answered (the placeholder — never pre-filled), NOBODY (Management only, on purpose), or a person.
// Only people the rules allow are offered; one chosen before that no longer fits stays, marked, with its reason — never
// cleared by itself. A last, disabled option says why others aren't listed. Suggestions from the position's line are a
// click away, never applied for you.

export default function ReportsToField({ value, onChange, self, staff, positions, management, mobile, variant = 'page', serverProblem, canOpenDepartments = true }: {
  value: string;
  onChange: (v: string) => void;
  /** The person (id null when new) and their position as it will be saved. */
  self: { id: string | null; positionId: string | null };
  staff: LinePerson[];
  positions: (RankedPosition & OrgPosition)[];
  management: Set<string>;
  mobile: boolean;
  variant?: 'page' | 'modal';
  /** The server's refusal, shown in place of the field's own reason. */
  serverProblem?: string | null;
  canOpenDepartments?: boolean;
}) {
  const problem = serverProblem ?? (value === '' ? null : reportsToProblem(self, reportsToAnswer(value), staff, positions, management));
  const allowed = staff.filter(p => managerAllowed(self, p, staff, positions, management)).sort((a, b) => a.name.localeCompare(b.name));
  const chosen = value && value !== NOBODY ? staff.find(p => p.id === value) : undefined;
  const keepChosen = chosen && !allowed.some(p => p.id === chosen.id) ? chosen : null;
  const nobodyOffered = management.size > 0 && inManagement(self.positionId, positions, management);
  const line = positionsAbove(self.positionId, positions);
  const ruleNote = !self.positionId
    ? 'Any current staff member, until a position is chosen'
    : line.length ? `Only people above in its line: ${line.map(p => p.name ?? p.positionId).join(', ')}`
    : 'Only higher-ranked people in its department, or anyone in Management';
  // Nobody can be chosen at the top until a department is marked Management.
  const noTopYet = management.size === 0 && line.length === 0 && allowed.length === 0;
  const { position: above, people: suggested } = suggestedManagers(self.positionId, positions, allowed.map(p => ({ ...p })), self.id ?? undefined);
  const disabled = variant === 'modal' && !self.positionId;
  const field: React.CSSProperties = {
    width: '100%', maxWidth: variant === 'page' ? 320 : undefined, boxSizing: 'border-box', height: mobile ? 44 : 36, padding: '0 10px',
    border: `1px solid ${problem ? '#fca5a5' : '#e2e8f0'}`, borderRadius: 8, background: disabled ? '#f8fafc' : '#fff', fontSize: mobile ? 16 : 14,
    fontFamily: 'inherit', color: value ? '#0f172a' : '#64748b',
  };

  return (
    <div>
      <label htmlFor="et-reports-to" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Reports to{variant === 'modal' ? ' *' : ''}</label>
      <select id="et-reports-to" style={field} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} aria-invalid={!!problem}>
        <option value="" disabled>{disabled ? 'Choose a position first' : 'Choose who they report to'}</option>
        {nobodyOffered && <option value={NOBODY}>Nobody — top of the organisation</option>}
        {keepChosen && <option value={keepChosen.id}>{keepChosen.name} ({keepChosen.left ? 'has left' : 'needs changing'})</option>}
        {allowed.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        <option disabled value="__rule">{ruleNote}</option>
      </select>
      {problem && <div role="status" style={{ fontSize: 13, color: '#b91c1c', marginTop: 6 }}>{problem}</div>}
      {/* From their position's reporting line — a click away, never set for you (hidden once one is chosen). */}
      {above && suggested.length > 0 && !suggested.some(x => x.id === value) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 13, color: '#0f172a' }}>
          <span>Their position reports to {above.name}:</span>
          {suggested.map(x => (
            <button key={x.id} type="button" onClick={() => onChange(x.id)}
              style={{ minHeight: mobile ? 44 : 32, padding: '0 10px', borderRadius: 8, border: '1px solid #c7d2fe', background: '#eef2ff', color: '#5a67d8', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
              Use {x.name}
            </button>
          ))}
        </div>
      )}
      {noTopYet && (
        <div style={{ marginTop: 8, padding: '10px 12px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 13, color: '#78350f', lineHeight: 1.5 }}>
          <FontAwesomeIcon icon={faCircleExclamation} style={{ color: '#b45309', marginRight: 6 }} />
          No department is marked Management, so nobody can be at the top.
          {canOpenDepartments && <> <Link to="/settings/departments" target="_blank" style={{ color: '#92400e', fontWeight: 600 }}>Mark one in Departments <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 10 }} /></Link></>}
        </div>
      )}
    </div>
  );
}
