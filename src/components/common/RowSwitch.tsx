import { useIsMobile } from '../../hooks/useIsMobile.js';

/**
 * An on / off switch in a list row: no words of its own, so `label` names what it switches. It has a real box of its own
 * (44 px high on a phone) and never opens the row it sits in. While `busy` it shows the new position and takes no presses.
 */
export default function RowSwitch({ on, label, busy, onChange }: { on: boolean; label: string; busy?: boolean; onChange: (on: boolean) => void }) {
  const { isMobile } = useIsMobile();
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} aria-disabled={busy || undefined}
      onClick={e => { e.stopPropagation(); if (!busy) onChange(!on); }}
      style={{
        width: 44, height: isMobile ? 44 : 28, padding: 0, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        border: 'none', borderRadius: 8, background: 'none', cursor: busy ? 'default' : 'pointer',
      }}>
      <span aria-hidden style={{ position: 'relative', width: 36, height: 20, borderRadius: 999, background: on ? '#5a67d8' : '#cbd5e1', transition: 'background 0.15s' }}>
        <span style={{ position: 'absolute', top: 2, left: on ? 18 : 2, width: 16, height: 16, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 2px rgba(15,23,42,0.2)', transition: 'left 0.15s' }} />
      </span>
    </button>
  );
}
