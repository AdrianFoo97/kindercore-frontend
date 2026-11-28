import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBookOpen, faClock, faLock, faLockOpen, faTrash, faUserMinus } from '@fortawesome/free-solid-svg-icons';
import type { ScheduleBlock } from '../../types/index.js';
import { menuFor, withCount, type BulkAction } from './bulkActions.js';
import { C } from './plannerStyle.js';

// Operations Planner → right-click on a block (or on any of the selected
// blocks): the same items every time — ones that don't apply are disabled,
// not hidden — acting on every selected block at once.

export default function BlockMenu({ blocks, x, y, inTeacherView, onClose, onAction, onEditDuration }: {
  blocks: ScheduleBlock[]; x: number; y: number;
  /** Teacher view: each row IS a teacher — taking the teacher off would leave the block nowhere, so it’s disabled. */
  inTeacherView?: boolean;
  onClose: () => void;
  onAction: (action: BulkAction) => void;
  /** The selected blocks whose length can change (those without a subject). */
  onEditDuration: (blocks: ScheduleBlock[]) => void;
}) {
  const m = menuFor(blocks);
  const act = (a: BulkAction) => () => { onAction(a); onClose(); };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 900 }} onClick={onClose} onContextMenu={e => { e.preventDefault(); onClose(); }}>
      <div role="menu" style={{ position: 'absolute', left: x, top: y, minWidth: 190, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(15,23,42,0.14)', padding: 4 }}>
        <Item icon={faClock} label={`${withCount('Edit duration', m.durationTargets.length)}…`} disabled={!m.durationTargets.length}
          hint={!m.durationTargets.length ? 'A subject’s lessons use its set length (Settings → Subjects)'
            : m.durationTargets.length < m.count ? 'Blocks with a subject keep their subject’s set length' : undefined}
          onClick={() => { onEditDuration(m.durationTargets); onClose(); }} />
        <Item icon={m.allLocked ? faLockOpen : faLock} label={withCount(m.allLocked ? 'Unlock' : 'Lock', m.count)}
          hint={m.allLocked ? 'Auto-plan may change them again' : 'Auto-plan keeps them exactly as they are'}
          onClick={act(m.allLocked ? 'unlock' : 'lock')} />
        <Item icon={faUserMinus} label={withCount('Remove teacher', m.count)} disabled={!m.anyTeacher || inTeacherView}
          hint={inTeacherView ? 'In the Teacher view each row is a teacher — switch to the Class view to take the teacher off' : undefined} onClick={act('removeTeacher')} />
        <Item icon={faBookOpen} label={withCount('Remove subject', m.count)} disabled={!m.anySubject} onClick={act('removeSubject')} />
        <Item icon={faTrash} label={withCount('Delete', m.count)} danger onClick={act('delete')} />
      </div>
    </div>
  );
}

function Item({ icon, label, danger, disabled, hint, onClick }: { icon: typeof faTrash; label: string; danger?: boolean; disabled?: boolean; hint?: string; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <button type="button" role="menuitem" aria-disabled={disabled} title={hint}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}
      onClick={e => { if (disabled) { e.stopPropagation(); return; } onClick(); }}
      style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 32, padding: '0 10px', border: 'none', background: menuTint(hover, disabled, danger), borderRadius: 6, fontSize: 13, color: disabled ? '#94a3b8' : danger ? '#b91c1c' : C.text, cursor: 'default', fontFamily: 'inherit', textAlign: 'left' }}>
      <FontAwesomeIcon icon={icon} style={{ fontSize: 11, width: 12 }} /> {label}
    </button>
  );
}

/** The row under the pointer is tinted (red-tinted for Delete); disabled rows stay plain. */
export const menuTint = (hover: boolean, disabled?: boolean, danger?: boolean) => (!hover || disabled ? 'none' : danger ? '#fef2f2' : '#f1f5f9');
