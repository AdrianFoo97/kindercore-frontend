import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import ReactDOM from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faEllipsisVertical, faRightFromBracket, faPenToSquare, faListCheck, faCalendarDays, faBriefcase, faCoins, faStar, faHeart,
  faNotesMedical,
} from '@fortawesome/free-solid-svg-icons';
import { TP_C } from './tokens.js';

/** The staff record's sections besides Personal (Edit) — each opens the record on that section. */
export type RecordSection = 'operations' | 'career' | 'strengths' | 'salary' | 'medical' | 'appraisals';

interface ActionMenuProps {
  onEdit: () => void;
  /** Opens the staff record on one section. Omit to hide those entries. */
  onSection?: (section: RecordSection) => void;
  /** False hides Salary (people who can’t see pay). */
  showPay?: boolean;
  /** Omit to hide the Resign entry (e.g. for already-resigned teachers). */
  onResign?: () => void;
  /** "Create Onboarding Tasks" — omit to hide (e.g. resigned staff). */
  onStartOnboarding?: () => void;
  /** Shown greyed out while they're already on HR → Onboarding. */
  onboardingInProgress?: boolean;
}

const MENU_WIDTH = 180;
const MENU_GAP = 4;
const VIEWPORT_MARGIN = 8;

export function ActionMenu({
  onEdit, onSection, showPay = true, onResign,
  onStartOnboarding, onboardingInProgress,
}: ActionMenuProps) {
  const sections: { key: RecordSection; label: string; icon: typeof faStar }[] = [
    { key: 'operations', label: 'Operations', icon: faCalendarDays },
    { key: 'career', label: 'Career History', icon: faBriefcase },
    { key: 'strengths', label: 'Strengths', icon: faHeart },
    ...(showPay ? [{ key: 'salary' as RecordSection, label: 'Salary', icon: faCoins }] : []),
    // Medical claims come with "See pay & salaries" (BR-MED-20).
    ...(showPay ? [{ key: 'medical' as RecordSection, label: 'Medical claims', icon: faNotesMedical }] : []),
    { key: 'appraisals', label: 'Appraisals', icon: faStar },
  ];
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  // Opens below the ⋯ button, or above it when the row is near the bottom of
  // the screen — measured after render so the flip uses the real menu height.
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const menuHeight = menuRef.current?.offsetHeight ?? 0;
    const fitsBelow = rect.bottom + MENU_GAP + menuHeight <= window.innerHeight - VIEWPORT_MARGIN;
    const top = fitsBelow ? rect.bottom + MENU_GAP : Math.max(VIEWPORT_MARGIN, rect.top - MENU_GAP - menuHeight);
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - VIEWPORT_MARGIN));
    setPos({ top, left });
  }, [open]);

  // The menu is fixed-position; close it rather than leave it floating when the page scrolls.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      if (btnRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
        className="tp-more"
        style={styles.moreBtn}
        aria-label="More actions" title="More actions"
      >
        <FontAwesomeIcon icon={faEllipsisVertical} style={{ fontSize: 14 }} />
      </button>
      {open && ReactDOM.createPortal(
        <div ref={menuRef} style={{ ...styles.menu, top: pos.top, left: pos.left, visibility: pos.top ? 'visible' : 'hidden' }}>
          <button
            className="tp-menu-item"
            style={styles.menuItem}
            onClick={(e) => { e.stopPropagation(); setOpen(false); onEdit(); }}
          >
            <FontAwesomeIcon icon={faPenToSquare} style={{ fontSize: 11, width: 14 }} /> Edit
          </button>
          {onSection && (
            <>
              {sections.map(x => (
                <MenuItem key={x.key} icon={x.icon} label={x.label} onClick={() => { setOpen(false); onSection(x.key); }} />
              ))}
              <div style={styles.divider} />
            </>
          )}
          {onStartOnboarding && (
            <>
              <div style={styles.divider} />
              <MenuItem
                icon={faListCheck}
                label="Create Onboarding Tasks"
                disabledReason={onboardingInProgress ? 'Onboarding already in progress — see HR → Onboarding' : undefined}
                onClick={() => { setOpen(false); onStartOnboarding(); }}
              />
            </>
          )}
          {onResign && (
            <>
              <div style={styles.divider} />
              <button
                className="tp-menu-item tp-menu-danger"
                style={{ ...styles.menuItem, color: TP_C.red }}
                onClick={(e) => { e.stopPropagation(); setOpen(false); onResign(); }}
              >
                <FontAwesomeIcon icon={faRightFromBracket} style={{ fontSize: 11, width: 14 }} /> Resign
              </button>
            </>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

// Shared row renderer for the record sections and Create Onboarding Tasks.
// Renders disabled (greyed, non-clickable) when `disabledReason` is set
// and exposes the reason as a native title tooltip on hover.
function MenuItem({
  icon, label, disabledReason, onClick,
}: {
  icon: any;
  label: string;
  disabledReason?: string;
  onClick: () => void;
}) {
  const disabled = !!disabledReason;
  return (
    <button
      type="button"
      className="tp-menu-item"
      style={{
        ...styles.menuItem,
        ...(disabled ? styles.menuItemDisabled : null),
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (disabled) return;
        onClick();
      }}
      disabled={disabled}
      aria-disabled={disabled}
      title={disabledReason}
    >
      <FontAwesomeIcon icon={icon} style={{ fontSize: 11, width: 14 }} /> {label}
    </button>
  );
}

const styles: Record<string, React.CSSProperties> = {
  moreBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: TP_C.muted,
    padding: '6px 8px',
    borderRadius: 6,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background 120ms ease, color 120ms ease',
  },
  menu: {
    position: 'fixed' as const,
    zIndex: 9999,
    background: TP_C.card,
    border: `1px solid ${TP_C.border}`,
    borderRadius: 10,
    boxShadow: '0 12px 32px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.06)',
    width: 180,
    overflow: 'hidden',
    padding: '4px 0',
  },
  menuItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    padding: '8px 14px',
    fontSize: 13,
    fontWeight: 500,
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    textAlign: 'left' as const,
    fontFamily: 'inherit',
  },
  menuItemDisabled: {
    color: TP_C.mutedMore,
    cursor: 'default',
    opacity: 0.55,
  },
  divider: {
    height: 1,
    background: TP_C.divider,
    margin: '4px 0',
  },
};
