import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDownWideShort, faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { STAFF } from '../../components/common/staffTheme.js';

// How-To Guides → the "sort" dropdown, used for both the guide list and the
// label list. A native <select>, so phones show their own picker.

export default function SopSortSelect<K extends string>({ options, value, onChange, label, grow, quiet }: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  /** What's being sorted, for screen readers and the tooltip ("Sort guides"). */
  label: string;
  /** Take the remaining width (phone toolbars). */
  grow?: boolean;
  /** The staff app: plain text with a chevron ("Name (A–Z) ⌄"), no box — the native picker still opens on a tap. */
  quiet?: boolean;
}) {
  if (quiet) {
    const current = options.find(o => o.key === value)?.label ?? '';
    return (
      // kc-select-pill: the violet keyboard ring (main.tsx); in-frame: the select draws no edge of its own.
      <label className="kc-select-pill" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, flexShrink: 0, color: STAFF.ink, fontSize: 14, fontWeight: 700 }}>
        <span aria-hidden>{current}</span>
        <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 11, color: STAFF.dusk }} />
        {/* Over the words, invisible: a tap opens the phone's own picker. */}
        <select className="in-frame" value={value} onChange={e => onChange(e.target.value as K)} aria-label={label} title={label} style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', fontSize: 16, border: 'none',
        }}>
          {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </label>
    );
  }
  return (
    <label style={{ position: 'relative', display: 'flex', alignItems: 'center', flexShrink: 0, ...(grow ? { flex: 1, minWidth: 0 } : null) }}>
      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{label}</span>
      <FontAwesomeIcon icon={faArrowDownWideShort} style={{ position: 'absolute', left: 12, fontSize: 12, color: '#64748b', pointerEvents: 'none' }} />
      <select value={value} onChange={e => onChange(e.target.value as K)} title={label} style={{
        width: '100%', minHeight: 36, padding: '0 12px 0 32px', borderRadius: 10, border: '1px solid #eef0f4',
        background: '#fff', color: '#0f172a', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
      }}>
        {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </label>
  );
}
