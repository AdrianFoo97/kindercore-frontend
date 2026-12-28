import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import IconChoices from '../../components/common/IconChoices.js';
import { CORE_VALUE_ICONS, CORE_VALUE_ICONS_PER_ROW, iconOptionOf } from '../../constants/coreValueIcons.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { ShownCoreValue } from '../../types/index.js';
import { sharedIconLine } from './coreValueIconWords.js';

// A core value's icon on Settings → Company (UI-CONVENTIONS §5 "Core value icons"; BR-PTS-270 to 275): a button that opens
// the 62 icons (IconChoices, searchable). One pick changes the row on screen only; the list's Save stores it. Two values may share an
// icon: the caption says so, nothing stops it.

const STYLE_ID = 'core-value-icon-css';

/** One stylesheet for every button: hover tints only where there's a pointer that hovers. */
function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = `
    @media (hover: hover) { .cv-icon-btn:not(:disabled):hover { background: #f1f5f9; } }
    .cv-icon-btn:focus-visible { outline: 2px solid #5a67d8; outline-offset: 2px; }
  `;
  document.head.appendChild(el);
}

export default function CoreValueIconButton({ icon, valueName, others, disabled, onPick }: {
  /** The key on the row now (as stored, or as picked). */
  icon: string | undefined;
  /** Whose icon; null for the add row's new value. */
  valueName: string | null;
  /** The other values, for "Integrity has this icon too." */
  others: ShownCoreValue[];
  /** While the list saves. */
  disabled: boolean;
  onPick: (key: string) => void;
}) {
  const { isMobile } = useIsMobile();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const shown = iconOptionOf(icon);
  const size = isMobile ? 44 : 28;
  useLayoutEffect(ensureStyles, []);

  const close = (refocus: boolean) => { setOpen(false); if (refocus) btn.current?.focus(); };
  // Icons another value has: a dot on the tile.
  const marked = useMemo(() => new Set(others.map(v => iconOptionOf(v.icon).key)), [others]);
  const sharedWith = (key: string) => sharedIconLine(others.filter(v => iconOptionOf(v.icon).key === key).map(v => v.name));
  return (
    <>
      <button ref={btn} type="button" className="cv-icon-btn" disabled={disabled}
        aria-label={valueName === null ? 'Icon for the new core value' : `Change the icon for ${valueName}`}
        aria-haspopup="dialog" aria-expanded={open} title="Change icon"
        onClick={() => (open ? close(false) : setOpen(true))}
        style={{
          width: size, height: size, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0,
          border: 'none', borderRadius: 6, background: open ? '#f1f5f9' : 'none', color: '#475569', fontSize: 14,
          cursor: disabled ? 'default' : 'pointer',
        }}>
        <FontAwesomeIcon icon={shown.icon} aria-hidden />
      </button>
      {open && (
        <IconChoices anchor={btn} options={CORE_VALUE_ICONS} perRow={CORE_VALUE_ICONS_PER_ROW[isMobile ? 'phone' : 'desktop']} chosen={shown.key}
          searchable marked={marked}
          title={valueName === null ? 'Icon for the new core value' : `Icon for ${valueName}`} noteFor={sharedWith} phone={isMobile}
          onChoose={key => { close(true); if (key !== shown.key) onPick(key); }} onClose={close} />
      )}
    </>
  );
}

/** Not a button for those who can't change it: the icon alone, beside the name. */
export function CoreValueIcon({ icon }: { icon: string | undefined }) {
  return <FontAwesomeIcon icon={iconOptionOf(icon).icon} aria-hidden style={{ fontSize: 14, color: '#475569', width: 16, flexShrink: 0 }} />;
}
