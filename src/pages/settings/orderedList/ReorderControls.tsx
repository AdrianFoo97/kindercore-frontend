import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faGripVertical } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import { LIST_C, listCard } from './orderedListStyles.js';

// The reorder controls of an ordered settings list (UI-CONVENTIONS §5), used with useListReorder.

/** Desktop: drag it onto another row, or focus it and press ↑ / ↓. */
export function DragHandle({ name, onStart, onMove }: { name: string; onStart: () => void; onMove: (by: -1 | 1) => void }) {
  return (
    <button type="button" draggable aria-label={`Move ${name} — drag, or use the arrow keys`} title="Drag to reorder"
      onDragStart={e => { onStart(); e.dataTransfer.effectAllowed = 'move'; }}
      // A click on the handle isn't a click on the row (which opens the editor).
      onClick={e => e.stopPropagation()}
      onKeyDown={e => {
        if (e.key === 'ArrowUp') { e.preventDefault(); onMove(-1); }
        if (e.key === 'ArrowDown') { e.preventDefault(); onMove(1); }
      }}
      // #64748b: a control needs 3:1 on white (#94a3b8 is 2.6:1).
      style={{ width: 28, height: 28, flexShrink: 0, border: 'none', borderRadius: 6, background: 'none', color: LIST_C.muted, cursor: 'grab' }}>
      <FontAwesomeIcon icon={faGripVertical} />
    </button>
  );
}

/** Phone, in Reorder mode: ↑ and ↓, 44 px each; off at the ends. */
export function ReorderArrows({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (by: -1 | 1) => void }) {
  return (
    <span style={{ display: 'flex', gap: 4 }}>
      <ArrowBtn icon={faArrowUp} label={`Move ${name} up`} disabled={first} onClick={() => onMove(-1)} />
      <ArrowBtn icon={faArrowDown} label={`Move ${name} down`} disabled={last} onClick={() => onMove(1)} />
    </span>
  );
}

function ArrowBtn({ icon, label, disabled, onClick }: { icon: typeof faArrowUp; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={e => { e.stopPropagation(); onClick(); }}
      style={{ width: 44, height: 44, border: `1px solid ${LIST_C.border}`, borderRadius: 8, background: '#fff', color: disabled ? '#cbd5e1' : LIST_C.text, cursor: disabled ? 'default' : 'pointer' }}>
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

/** The loading card — about the height of a short list, so the page doesn't jump when it arrives. */
export function ListLoading({ label }: { label: string }) {
  return (
    <div style={{ ...listCard, minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <LoadingSpinner inline label={label} />
    </div>
  );
}

/** Where a move is read out ("Events moved to 3 of 8"). */
export function ReorderAnnouncer({ text }: { text: string }) {
  return <div aria-live="polite" style={SR_ONLY}>{text}</div>;
}
