import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import type { ScheduleBlock } from '../../types/index.js';
import { lengthChangeProblem, type CheckCtx } from './dropCheck.js';
import { lengthChoicesWith, lengthLabel } from './plannerStyle.js';

// The block menu's "Edit duration…" (one block or several). The new length keeps every rule, as a drop does: the first
// reason it would break shows under the select, in red, and Save is off. Unchanged is fine — Save just closes.

export default function EditDurationDialog({ blocks, minutes, onMinutes, onSave, onCancel, check }: {
  blocks: ScheduleBlock[]; minutes: number; onMinutes: (m: number) => void;
  onSave: () => void; onCancel: () => void;
  /** The week and the lists the rules read (dropCheck.ts). */
  check: CheckCtx;
}) {
  const problem = lengthChangeProblem(blocks, minutes, check);
  return (
    <ConfirmDialog disabled={!!problem} title={blocks.length > 1 ? `Edit duration of ${blocks.length} blocks` : 'Edit duration'} confirmLabel="Save"
      message={
        <>
          <label htmlFor="block-length" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Duration</label>
          <select id="block-length" autoFocus value={minutes} onChange={e => onMinutes(Number(e.target.value))} aria-invalid={problem ? true : undefined} aria-describedby={problem ? 'block-length-problem' : undefined}
            style={{ width: '100%', minHeight: 36, padding: '6px 10px', fontSize: 14, border: `1px solid ${problem ? '#b91c1c' : '#cbd5e1'}`, borderRadius: 8, fontFamily: 'inherit', background: '#fff' }}>
            {lengthChoicesWith(blocks[0].durationMinutes).map(m => <option key={m} value={m}>{lengthLabel(m)}</option>)}
          </select>
          {problem && <div id="block-length-problem" role="alert" style={{ marginTop: 6, fontSize: 12, color: '#b91c1c' }}>{problem}</div>}
        </>
      }
      onConfirm={onSave} onCancel={onCancel} />
  );
}
