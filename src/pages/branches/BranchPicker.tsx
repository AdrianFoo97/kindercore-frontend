import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faLocationDot } from '@fortawesome/free-solid-svg-icons';
import type { BranchOption } from './useBranch.js';

// Which branch's classes and subjects you're looking at. Hidden with one branch (nothing to choose).
// Pin · chosen name · chevron. The name is plain text, so the chevron always sits right after it (a native select is
// as wide as its longest option); the real select lies invisibly over the whole pill, so a click / tap anywhere
// opens the system list and the keyboard works as usual. The pill is the box (frame / in-frame, main.tsx).
// `quiet`: no border until hover — for a title row (the Planner editor), like the folder beside a document's name.

export default function BranchPicker({ branches, value, onChange, quiet }: {
  branches: BranchOption[]; value: string | null; onChange: (id: string) => void; quiet?: boolean;
}) {
  if (branches.length < 2) return null;
  const name = branches.find(b => b.id === value)?.name ?? branches[0].name;
  return (
    <label className={quiet ? 'frame frame-quiet' : 'frame'} title="Branch"
      style={{
        position: 'relative', display: 'inline-flex', alignItems: 'center', gap: quiet ? 6 : 8, minWidth: 0,
        minHeight: quiet ? 30 : 36, padding: quiet ? '0 8px' : '0 12px', borderRadius: quiet ? 6 : 8,
        border: `1px solid ${quiet ? 'transparent' : '#e2e8f0'}`, background: quiet ? 'transparent' : '#fff',
        fontSize: 13, fontWeight: 600, color: quiet ? '#475569' : '#0f172a', cursor: 'pointer',
        transition: 'border-color 0.15s, box-shadow 0.15s, background 0.15s',
      }}>
      <FontAwesomeIcon icon={faLocationDot} style={{ fontSize: 12, color: '#64748b' }} />
      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 200 }}>{name}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 10, color: '#64748b' }} />
      {/* fontSize 16: iOS zooms into a focused field under 16 px. */}
      <select className="in-frame" aria-label="Branch" value={value ?? ''} onChange={e => onChange(e.target.value)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer', fontSize: 16 }}>
        {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
    </label>
  );
}
