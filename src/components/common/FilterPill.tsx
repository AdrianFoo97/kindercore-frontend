import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faChevronDown, faCircleXmark } from '@fortawesome/free-solid-svg-icons';
import { useRef } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile.js';

const C = {
  card: '#fff', text: '#1e293b', muted: '#64748b', faint: '#94a3b8', border: '#e2e8f0', primary: '#5a67d8', applied: '#4338ca',
};

export const PILL_HEIGHT = 36;
const PILL_SHADOW = '0 1px 2px rgba(15, 23, 42, 0.04)';

// Shared hover/focus styles for all pill filter controls. Consumers should
// include <FilterPillStyles /> once at the top of their page. Hover tints the
// background and border only — never a growing shadow (house rule).
export function FilterPillStyles() {
  return (
    <style>{`
      .pill-select:not(.pill-select--disabled):hover { background: #f8fafc; border-color: #cbd5e1; }
      .pill-select:not(.pill-select--disabled):has(:focus-visible) { border-color: ${C.primary}; box-shadow: 0 0 0 3px rgba(90, 103, 216, 0.15) !important; }
    `}</style>
  );
}

export interface PillOption {
  value: string;
  label: string;
  /** PillSelect with a `prefix`: the closed text when shorter than the list's ("All" for "All branches"). */
  short?: string;
  /** PillSelect: options in a row with the same group show under one <optgroup> heading (e.g. "One month"). */
  group?: string;
  /** Shown but not pickable — e.g. a last line saying why the list is short. */
  disabled?: boolean;
}

/** Options in runs: ungrouped ones alone, consecutive ones with the same group together. */
function runsOf(options: PillOption[]): { group?: string; options: PillOption[] }[] {
  const out: { group?: string; options: PillOption[] }[] = [];
  for (const o of options) {
    const last = out[out.length - 1];
    if (o.group && last?.group === o.group) last.options.push(o); else out.push({ group: o.group, options: [o] });
  }
  return out;
}

/**
 * A one-of filter pill: an invisible native select over the closed look, so the system menu / iOS picker opens.
 * `height`: 44 on a phone; `grow`: takes the room left in a one-line toolbar; `label`: its accessible name.
 * `prefix` (a filter bar, UI-CONVENTIONS §4): "Branch  All" — says what the pill is, so no icon; with `clearValue`, a
 * pick other than it is "applied": accent value and a leading ✕ that puts it back. Disabled: greyed but readable, with
 * `title` (on the wrapper — a disabled select gets no mouse events) and `describedBy` pointing at the visible reason.
 */
export function PillSelect({ icon, value, onChange, options, disabled, height, grow = false, label, title, describedBy, prefix, clearValue }: {
  icon?: IconDefinition; value: string; onChange: (v: string) => void; options: PillOption[]; disabled?: boolean; height?: number; grow?: boolean; label?: string;
  title?: string; describedBy?: string; prefix?: string; clearValue?: string;
}) {
  const { isMobile } = useIsMobile();
  const select = useRef<HTMLSelectElement>(null);
  const h = height ?? (prefix && isMobile ? 44 : PILL_HEIGHT);
  const selected = options.find(o => o.value === value);
  const shown = selected?.short ?? selected?.label ?? value;
  const applied = clearValue !== undefined && value !== clearValue && !disabled;
  const fontSize = prefix && isMobile ? 15 : 13;
  const clearSize = isMobile ? 44 : 28;
  return (
    <div
      className={disabled ? 'pill-select pill-select--disabled' : 'pill-select'}
      title={disabled ? title : prefix ? selected?.label : undefined}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        height: h,
        ...(grow ? { flex: 1, minWidth: 0 } : {}),
        maxWidth: '100%',
        boxSizing: 'border-box',
        background: disabled ? '#f8fafc' : C.card,
        border: `1px solid ${C.border}`,
        borderRadius: 9,
        padding: applied ? '0 10px 0 4px' : prefix ? `0 10px 0 ${isMobile ? 14 : 12}px` : '0 12px',
        boxShadow: disabled ? 'none' : PILL_SHADOW,
        gap: prefix ? 6 : 8,
        cursor: disabled ? 'default' : 'pointer',
        transition: 'background 0.15s, border-color 0.15s, box-shadow 0.15s',
        ...(grow || prefix ? {} : { minWidth: icon ? 104 : 128 }),
      }}
    >
      {applied && (
        <button type="button" aria-label={`Clear ${(prefix ?? label ?? 'this').toLowerCase()} filter`} title="Clear" onClick={() => { onChange(clearValue!); select.current?.focus(); }}
          style={{ position: 'relative', zIndex: 1, width: clearSize, height: clearSize, margin: isMobile ? '0 -8px' : 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'none', color: C.muted, cursor: 'pointer', borderRadius: 6, flexShrink: 0 }}>
          <FontAwesomeIcon icon={faCircleXmark} style={{ fontSize: 12 }} />
        </button>
      )}
      {icon && !prefix && <FontAwesomeIcon icon={icon} style={{ fontSize: 12, color: disabled ? C.faint : C.muted }} />}
      {prefix && <span style={{ fontSize, fontWeight: 500, color: C.muted, whiteSpace: 'nowrap', userSelect: 'none' }}>{prefix}</span>}
      <span style={{
        fontSize,
        fontWeight: applied ? 600 : 500,
        color: disabled ? C.muted : applied ? C.applied : C.text,
        ...(prefix ? { maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' } : { flex: 1 }),
        userSelect: 'none',
        whiteSpace: 'nowrap',
      }}>
        {shown}
      </span>
      <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 10, color: disabled ? C.faint : C.muted, marginLeft: prefix ? 0 : 2, flexShrink: 0 }} />
      <select
        ref={select}
        value={value}
        aria-label={prefix ?? label}
        aria-describedby={disabled ? describedBy : undefined}
        onChange={e => onChange(e.target.value)}
        disabled={disabled}
        style={{
          position: 'absolute',
          inset: 0,
          ...(applied ? { left: clearSize } : {}),
          width: applied ? `calc(100% - ${clearSize}px)` : '100%',
          height: '100%',
          opacity: 0,
          cursor: disabled ? 'default' : 'pointer',
          border: 'none',
          fontFamily: 'inherit',
          // 16 px: iOS zooms the page when a smaller select is tapped.
          fontSize: 16,
        }}
      >
        {runsOf(options).map(r => r.group
          ? <optgroup key={`g-${r.options[0].value}`} label={r.group}>{r.options.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}</optgroup>
          : <option key={r.options[0].value} value={r.options[0].value} disabled={r.options[0].disabled}>{r.options[0].label}</option>)}
      </select>
    </div>
  );
}

/** One of a few views of the same list. */
export function PillToggle({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: PillOption[] }) {
  return (
    <div style={{
      display: 'inline-flex',
      alignItems: 'center',
      height: PILL_HEIGHT,
      background: C.card,
      border: `1px solid ${C.border}`,
      borderRadius: 8,
      padding: 3,
      boxShadow: PILL_SHADOW,
    }}>
      {options.map(o => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            style={{
              border: 'none',
              background: active ? '#eef2ff' : 'transparent',
              color: active ? C.primary : C.muted,
              padding: '0 14px',
              height: '100%',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'inherit',
              transition: 'background 0.15s, color 0.15s',
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
