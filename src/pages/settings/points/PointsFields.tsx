import { useId, type ComponentProps, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { PointsIconOption } from '../../../constants/pointsMeta.js';
import { C } from './pointsSettings.js';

// The parts the earning rule and reward form is made of: a labelled box with what's said about it, and the icon picker.

/** A label, its box, and what's said about it. The hint and the problem describe the box (`a11y`) rather than naming it. */
export function Field({ label, hint, problem, children }: {
  label: string; hint?: string; problem?: ReactNode; children: (a11y: { id: string; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, problem && `${id}-problem`].filter(Boolean).join(' ') || undefined;
  return (
    <div style={stack}>
      <label htmlFor={id} style={fieldLabel}>{label}</label>
      {hint && <span id={`${id}-hint`} style={{ fontSize: 12, color: C.muted, lineHeight: 1.4 }}>{hint}</span>}
      {children({ id, 'aria-describedby': describedBy })}
      {problem && <div id={`${id}-problem`} style={{ display: 'flex' }}>{problem}</div>}
    </div>
  );
}

export function IconPicker({ options, value, onChange }: { options: PointsIconOption[]; value: string; onChange: (name: string) => void }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} style={stack}>
      <span id={id} style={fieldLabel}>Icon</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {options.map(o => {
          const picked = o.name === value;
          return (
            <button key={o.name} type="button" className="pts-icon" onClick={() => onChange(o.name)} aria-pressed={picked} aria-label={o.label} title={o.label}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, padding: 0, borderRadius: 8, fontSize: 18, cursor: 'pointer',
                background: picked ? C.accentSoft : '#fff', color: picked ? C.accent : C.muted, border: `1px solid ${picked ? C.accent : C.border}`,
              }}>
              <FontAwesomeIcon icon={o.icon} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A settings form's box: 36 / 13 px on a desktop, 44 / 16 px on a phone. */
export const pointsInput = (mobile: boolean): React.CSSProperties => ({
  width: '100%', minWidth: 0, boxSizing: 'border-box', minHeight: mobile ? 44 : 36, padding: '8px 12px', borderRadius: 8,
  border: `1px solid ${C.border}`, background: '#fff', color: C.text, fontSize: mobile ? 16 : 13, fontFamily: 'inherit',
});
/** A box for an amount in ringgit: "RM" inside it, at the left. */
export function RmBox({ mobile, ...input }: { mobile: boolean } & Omit<ComponentProps<'input'>, 'style' | 'type'>) {
  return (
    <span style={{ position: 'relative', display: 'block' }}>
      <span aria-hidden style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 13, fontWeight: 600, color: C.muted, pointerEvents: 'none' }}>RM</span>
      <input {...input} className="pts-input" type="text" inputMode="decimal" placeholder="0.00"
        style={{ ...pointsInput(mobile), paddingLeft: 40, fontVariantNumeric: 'tabular-nums' }} />
    </span>
  );
}
export const problemLine = (color: string): React.CSSProperties => ({ fontSize: 12, fontWeight: 600, lineHeight: 1.4, color });
/** Still to fill in or half typed: nothing is wrong yet. */
export const quietLine: React.CSSProperties = { ...problemLine(C.muted), fontWeight: 400 };
const stack: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 };
const fieldLabel: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: C.text };
