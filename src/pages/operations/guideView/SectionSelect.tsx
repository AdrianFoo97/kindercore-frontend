import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { PillSelect, type PillOption } from '../../../components/common/FilterPill.js';
import { STAFF } from '../../../components/common/staffTheme.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';

// A guide's steps → which section to show, as a dropdown (sections can be many — never a row of pills). Always shown
// (UI-CONVENTIONS §5 "How-To Guide page — reading one guide"): one section stays pickable, with a last line saying so;
// no steps → disabled. Phone: the "select that hugs its text" frame over the phone's own picker. Desktop: the filter-bar
// pill ("Section  All").

export const ALL_SECTIONS = 'ALL';
/** The empty state's line ("No steps yet."), which the disabled dropdown points to as its reason. */
export const EMPTY_STEPS_LINE_ID = 'guide-steps-empty';
const ONLY_ONE = '__only-one';

interface Props {
  sections: string[];
  counts: Map<string, number>;
  total: number;
  value: string;
  onChange: (section: string) => void;
  variant: 'phone' | 'desktop';
  /** The phone's accent (the chosen section's name takes it). */
  accent?: string;
  /** No steps: the id of the empty state's line, read as the reason. */
  describedBy?: string;
  /** 'staff': the staff app's white capsule (the phone reader); the manager view keeps the framed field. */
  tone?: 'staff';
}

export default function SectionSelect({ sections, counts, total, value, onChange, variant, accent = '#7c3aed', describedBy, tone }: Props) {
  const disabled = total === 0;
  // 48 on a phone, 40 from 768: level with the Full / Steps only switch beside it.
  const { isMobile } = useIsMobile();
  const options: PillOption[] = [
    { value: ALL_SECTIONS, label: `All sections · ${total}`, short: 'All' },
    ...sections.map(sec => ({ value: sec, label: `${sec} · ${counts.get(sec) ?? 0}`, short: sec })),
    // One section stays pickable, and a last line says why the list is short (never hidden — §6).
    ...(sections.length === 1 ? [{ value: ONLY_ONE, label: 'Only one section in this guide', disabled: true }] : []),
  ];
  const pick = (v: string) => { if (v !== ONLY_ONE) onChange(v); };

  if (variant === 'desktop') {
    return (
      <PillSelect prefix="Section" value={value} onChange={pick} options={options} clearValue={ALL_SECTIONS}
        disabled={disabled} title={disabled ? 'No steps yet' : undefined} describedBy={describedBy} />
    );
  }

  const picked = value !== ALL_SECTIONS;
  const staff = tone === 'staff';
  // The staff capsule: no border, its keyboard ring from kc-select-pill (main.tsx); the framed field otherwise.
  const frame: React.CSSProperties = staff
    ? { padding: '0 16px', borderRadius: 999, border: 'none', background: disabled ? STAFF.lilacSoft : STAFF.card }
    : { padding: '0 12px 0 14px', borderRadius: 10, border: '1px solid #e2e8f0', background: disabled ? '#f8fafc' : '#fff' };
  const words = staff
    ? (disabled ? STAFF.dusk : picked ? STAFF.violetText : STAFF.ink)
    : (disabled ? '#64748b' : picked ? accent : '#0f172a');
  return (
    <label className={staff ? 'kc-select-pill' : 'frame'} style={{
      position: 'relative', flex: 1, minWidth: 0, minHeight: isMobile ? 48 : 40, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8,
      cursor: disabled ? 'default' : 'pointer', ...frame,
    }}>
      <span aria-hidden style={{
        flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 15, fontWeight: 700, color: words,
      }}>{picked ? value : 'All sections'}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ flexShrink: 0, fontSize: staff ? 11 : 10, color: staff ? STAFF.dusk : '#64748b' }} />
      {/* The real select, invisible over the frame, so the phone's own picker opens; 16 px so iOS doesn't zoom. */}
      <select className="in-frame" aria-label="Section" value={value} onChange={e => pick(e.target.value)} disabled={disabled}
        aria-describedby={disabled ? describedBy : undefined} style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, fontSize: 16, border: 'none',
          cursor: disabled ? 'default' : 'pointer', appearance: 'none', WebkitAppearance: 'none',
        }}>
        {options.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
      </select>
    </label>
  );
}
