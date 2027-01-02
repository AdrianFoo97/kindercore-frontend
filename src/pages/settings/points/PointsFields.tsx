import { useId, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCaretDown } from '@fortawesome/free-solid-svg-icons';
import IconChoices from '../../../components/common/IconChoices.js';
import type { PointsIconOption } from '../../../constants/pointsMeta.js';
import { C } from './pointsSettings.js';

// The parts the earning rule and reward form is made of: a labelled box with what's said about it, and the icon button.

/**
 * A label, its box, then what's wrong with it, then a fact about it (UI-CONVENTIONS §5 "The earning rule and reward form,
 * redesigned"). The problem and the hint describe the box (`a11y`) rather than naming it.
 */
export function Field({ label, hint, problem, children }: {
  label: string; hint?: string; problem?: ReactNode; children: (a11y: { id: string; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const describedBy = [problem && `${id}-problem`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div style={stack}>
      <label htmlFor={id} style={fieldLabel}>{label}</label>
      {children({ id, 'aria-describedby': describedBy })}
      {problem && <div id={`${id}-problem`} style={{ display: 'flex' }}>{problem}</div>}
      {hint && <span id={`${id}-hint`} style={{ fontSize: 12, color: C.muted, lineHeight: 1.4 }}>{hint}</span>}
    </div>
  );
}

/** Icons in a row of the picker (9 icons: 5 + 4). */
const ICONS_PER_ROW = 5;
/** The icon button leading the name's box: the icon and its caret. */
const ICON_BUTTON_WIDTH = 48;
const ICON_COLOR = '#5a67d8';

/**
 * The item's icon, leading the name's box: the list's tile look, opening the icon picker (IconChoices). A pick shows at
 * once and is saved with the form.
 */
export function ItemIconButton({ options, fallback, value, onChange, mobile, sheetTitle }: {
  options: PointsIconOption[]; value: string; onChange: (name: string) => void; mobile: boolean;
  /** The option shown for a missing or unknown icon: the one resolveRuleIcon / resolveRewardIcon draw ("excellence" / "gift"). */
  fallback: string;
  /** "Icon for this rule" / "Icon for this reward". */
  sheetTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const choices = useMemo(() => options.map(o => ({ key: o.name, icon: o.icon, label: o.label })), [options]);
  const shown = choices.find(o => o.key === value) ?? choices.find(o => o.key === fallback) ?? choices[0];
  const height = mobile ? 44 : 36;
  const close = (refocus: boolean) => { setOpen(false); if (refocus) btn.current?.focus(); };
  return (
    <>
      <button ref={btn} type="button" className="pts-icon-btn" aria-label={`Icon: ${shown.label}`} title="Change icon"
        aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? close(false) : setOpen(true))}
        style={{
          // Fused to the name's box on its left (UI-CONVENTIONS §5 "Rule form, v2"): no right border, square right corners.
          width: ICON_BUTTON_WIDTH, minHeight: height, flexShrink: 0, padding: 0, borderRadius: '8px 0 0 8px',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          background: '#f8fafc', border: `1px solid ${C.border}`, borderRight: 'none', cursor: 'pointer',
        }}>
        <FontAwesomeIcon icon={shown.icon} aria-hidden style={{ fontSize: 14, color: ICON_COLOR }} />
        <FontAwesomeIcon icon={faCaretDown} aria-hidden style={{ fontSize: 9, color: C.muted }} />
      </button>
      {open && (
        <IconChoices anchor={btn} options={choices} perRow={ICONS_PER_ROW} chosen={shown.key} title={sheetTitle} phone={mobile}
          onChoose={key => { close(true); if (key !== value) onChange(key); }} onClose={close} />
      )}
    </>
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
