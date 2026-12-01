import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// The Planner's edit pop-ups (Details → Classes / Subjects / Teachers / Tasks): the item being edited IS the title —
// its name with a ▾ that hugs the name (the real select lies invisibly over both, so a click anywhere on it opens the
// system list and the keyboard works as usual). While the form has changes it's locked and reads as plain text, with
// "Save or cancel to switch …" beside it (desktop — the header never changes height) or under it (phone).
// A "New …" pop-up has a plain title instead (UI-CONVENTIONS §4).

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function TitlePicker({ noun, value, options, onPick, locked }: {
  /** e.g. "task", "teacher". */
  noun: string;
  value: string;
  options: { id: string; name: string }[];
  onPick: (id: string) => void;
  /** The form has unsaved changes — switching waits. */
  locked: boolean;
}) {
  const { isMobile } = useIsMobile();
  const name = options.find(o => o.id === value)?.name ?? '';
  const lockedNote = locked && <span style={{ fontSize: 12, color: '#64748b', whiteSpace: 'nowrap', ...(isMobile ? { display: 'block' } : { marginLeft: 12 }) }}>Save or cancel to switch {noun}</span>;
  return (
    <div style={{ display: isMobile ? 'block' : 'flex', alignItems: 'center', minWidth: 0 }}>
      <span className={locked ? undefined : 'frame frame-quiet'}
        style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', minWidth: 0, height: isMobile ? 44 : 32, margin: '0 0 0 -8px', padding: '0 8px', border: '1px solid transparent', borderRadius: 6, boxSizing: 'border-box' }}>
        <span style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
        {!locked && <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 11, color: '#64748b', flexShrink: 0 }} />}
        {/* fontSize 16: iOS zooms into a focused field under 16 px. */}
        <select className="in-frame" aria-label={cap(noun)} value={value} disabled={locked} onChange={e => onPick(e.target.value)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none', fontSize: 16, cursor: locked ? 'default' : 'pointer' }}>
          {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </span>
      {lockedNote}
    </div>
  );
}
