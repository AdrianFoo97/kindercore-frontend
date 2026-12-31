import { forwardRef, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_RADIUS } from './staffTheme.js';

// The staff app's search field, one copy for every staff search (UI-CONVENTIONS §5 "Fields and pickers"; AUDIT S1,
// 2026-12-31). On the wash: a white capsule, 48 high, no edge — one family with the white filter circle beside it. Inside
// a white card or pop-up (`inCard`): a lilacSoft capsule, 44 high (white on white would vanish). The magnifier is always
// there, so it reads as a search; the violet focus ring and the dusk placeholder are main.tsx's `.kc-search`. While it
// has text, a × clears it; Escape clears it too.

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'placeholder' | 'style' | 'className' | 'type'>;

export interface StaffSearchFieldProps extends InputProps {
  value: string;
  onChange: (value: string) => void;
  /** "Search <what>" — also its accessible name. */
  placeholder: string;
  /** Inside a white card or pop-up: the lilacSoft capsule, 44 high. */
  inCard?: boolean;
  /** Instead of clearing on Escape / ×: e.g. clear and close a search that was opened. */
  onClear?: () => void;
  /** The ×'s name ("Clear search" unless the clear also closes it). */
  clearLabel?: string;
  /** Show the × even with no text (a search that the × closes). */
  alwaysClearable?: boolean;
  /** Space under the field. */
  marginBottom?: number;
}

const StaffSearchField = forwardRef<HTMLInputElement, StaffSearchFieldProps>(function StaffSearchField(
  { value, onChange, placeholder, inCard = false, onClear, clearLabel = 'Clear search', alwaysClearable = false, marginBottom = 0, onKeyDown, ...rest },
  ref,
) {
  const height = inCard ? 44 : 48;
  const clear = onClear ?? (() => onChange(''));
  const keyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    // Escape clears first (a pop-up around it closes on the next Escape, once it's empty).
    if (!e.defaultPrevented && e.key === 'Escape' && (value || onClear)) { e.preventDefault(); e.stopPropagation(); clear(); }
  };
  const clearable = alwaysClearable || value !== '';
  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 0, marginBottom }}>
      <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden style={{
        position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', fontSize: 16, color: STAFF.dusk, pointerEvents: 'none',
      }} />
      <input ref={ref} type="search" value={value} onChange={e => onChange(e.target.value)} onKeyDown={keyDown}
        placeholder={placeholder} aria-label={rest['aria-label'] ?? placeholder} autoComplete="off" {...rest}
        // in-frame: main.tsx's field edges stay off; kc-search: its violet focus ring and dusk placeholder.
        className="kc-search in-frame"
        style={{
          width: '100%', height, padding: `0 ${clearable ? 44 : 16}px 0 44px`, fontSize: 16, fontFamily: 'inherit', boxSizing: 'border-box',
          border: 'none', borderRadius: STAFF_RADIUS.pill, color: STAFF.plum, background: inCard ? STAFF.lilacSoft : STAFF.card,
          WebkitAppearance: 'none', appearance: 'none',
        }} />
      {clearable && (
        <button type="button" aria-label={clearLabel} title={clearLabel} onClick={clear} className="kc-press-text" style={{
          position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', width: 44, height: 44, border: 'none',
          background: 'none', color: STAFF.dusk, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15,
        }}>
          <FontAwesomeIcon icon={faXmark} />
        </button>
      )}
    </div>
  );
});

export default StaffSearchField;
