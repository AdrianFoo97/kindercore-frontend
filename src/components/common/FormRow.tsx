import { useId, useState } from 'react';
import StaffSwitchTrack from './StaffSwitchTrack.js';
import { STAFF } from './staffTheme.js';

// Settings-style pop-ups made of one-control rows (UI-CONVENTIONS §5): the label left of the control on desktop
// (120 px column) or above it on a phone, and an on / off switch with its explanation. The one copy — the task editor
// and Settings → Task categories use them.

const TEXT = '#0f172a', MUTED = '#64748b', ACCENT = '#5a67d8';

/** One setting: its label left of the control (desktop, 120 px column), or above it (phone). An empty label keeps the column (switches, sentences). */
export function FormRow({ label: text, htmlFor, isMobile, children }: { label: string; htmlFor?: string; isMobile: boolean; children: React.ReactNode }) {
  const style: React.CSSProperties = isMobile
    ? { display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 500, color: '#475569' }
    : { fontSize: 13, fontWeight: 500, color: '#475569', lineHeight: '36px' };
  const name = text ? (htmlFor ? <label htmlFor={htmlFor} style={style}>{text}</label> : <span style={style}>{text}</span>) : null;
  if (isMobile) return <div>{name}{children}</div>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr)', columnGap: 16, alignItems: 'start' }}>
      {name ?? <span />}
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}

/**
 * An on / off setting with its explanation — a switch, not a checkbox. `trailing` (phone): title left, switch right
 * (iOS). `disabled`: shown in its state, not changeable — still reached by Tab, with the hint read as why (aria-disabled).
 */
export function FormSwitch({ on, onChange, title, hint, trailing, disabled, accent = ACCENT, controls, look }: {
  on: boolean; onChange: (v: boolean) => void; title: string; hint?: string; trailing?: boolean; disabled?: boolean;
  /** The surface's accent (staff app: violet). */
  accent?: string;
  /** The id of what this switch shows while it's on (`aria-controls`), only while that is shown. */
  controls?: string;
  /** The staff app's switch (StaffSwitchTrack) and words, at the row's right at every width. */
  look?: 'staff';
}) {
  const [focused, setFocused] = useState(false);
  const ids = useId();
  const titleId = `${ids}-title`, hintId = `${ids}-hint`;
  const staff = look === 'staff';
  const trail = trailing || staff;
  const track = disabled ? (on ? `color-mix(in srgb, ${accent} 40%, white)` : '#e2e8f0') : on ? accent : '#cbd5e1';
  return (
    // A trailing switch with no hint sits level with its one-line title; with a hint it stays at the top.
    <label style={{ position: 'relative', display: 'flex', gap: 12, alignItems: trail && !hint ? 'center' : 'flex-start', cursor: disabled ? 'default' : 'pointer', ...(trail ? { flexDirection: 'row-reverse', justifyContent: 'space-between', minHeight: 44 } : {}) }}>
      <input type="checkbox" role="switch" checked={on} aria-disabled={disabled || undefined} aria-labelledby={titleId} aria-describedby={hint ? hintId : undefined} aria-controls={controls}
        onChange={e => { if (!disabled) onChange(e.target.checked); }} onFocus={e => setFocused(e.currentTarget.matches(':focus-visible'))} onBlur={() => setFocused(false)}
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      {/* The real checkbox is invisible, so keyboard focus is drawn on the track. */}
      {staff ? <StaffSwitchTrack on={on} disabled={disabled} focused={focused} /> : <span aria-hidden style={{ position: 'relative', width: 36, height: 20, borderRadius: 999, flexShrink: 0, marginTop: 1, background: track, transition: 'background 0.15s', boxShadow: focused ? `0 0 0 2px #fff, 0 0 0 4px ${accent}` : 'none' }}>
        <span style={{ position: 'absolute', top: 2, left: on ? 18 : 2, width: 16, height: 16, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 2px rgba(15,23,42,0.2)', transition: 'left 0.15s' }} />
      </span>}
      <span>
        <span id={titleId} style={staff
          ? { display: 'block', fontSize: 15, fontWeight: 700, lineHeight: 1.3, color: disabled ? STAFF.dusk : STAFF.plum }
          : { display: 'block', fontSize: 13, fontWeight: 600, color: disabled ? MUTED : TEXT }}>{title}</span>
        {hint && <span id={hintId} style={staff
          ? { display: 'block', marginTop: 2, fontSize: 13, lineHeight: 1.35, color: STAFF.dusk }
          : { display: 'block', marginTop: 2, fontSize: 12, color: MUTED }}>{hint}</span>}
      </span>
    </label>
  );
}
