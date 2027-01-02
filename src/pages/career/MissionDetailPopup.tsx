import { PHONE_POPUP_MAX_HEIGHT, PHONE_POPUP_PADDING } from '../../components/common/phonePopup.js';
import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo, faThumbtack, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { MissionStatus, MissionWithProgress } from '../../api/career-missions.js';
import { useCategoryMeta } from '../../utils/missionCategoryIcons.js';
import { FOCUS_FULL_MESSAGE } from '../../utils/focusMissions.js';
import { STAFF, STAFF_PRIMARY_PILL, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { GLASS_CIRCLE } from '../../components/common/glassCircle.js';
import { useScrollLock } from '../../hooks/useScrollLock.js';

// A quest's details in a centred pop-up over a blurred page — opened from the
// quest board and from Home's Current focus, so looking at a quest never
// switches tabs. The staff look (review 2026-12-31): plum title, sentence case,
// violet accents, pills as "Action required", the top bar's round ✕.

const GREEN = { fg: '#047857', bg: '#ECFDF5' } as const;

/** The status pill's words and colours (sentence case; the pill family of "Action required"). */
const STATUS_META: Record<MissionStatus, { label: string; bg: string; color: string }> = {
  PENDING:      { label: 'Not started',     bg: STAFF.tileFill, color: STAFF.dusk },
  IN_PROGRESS:  { label: 'In progress',     bg: STAFF.lilac,    color: STAFF.violetText },
  UNDER_REVIEW: { label: 'Awaiting review', bg: STAFF.amberBg,  color: STAFF.amberText },
  COMPLETED:    { label: 'Completed',       bg: GREEN.bg,       color: GREEN.fg },
};

/** A pill: 12 / 700, 24 high (§5 "Action required"). */
const PILL: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 24, padding: '0 8px', boxSizing: 'border-box',
  borderRadius: STAFF_RADIUS.pill, fontSize: 12, fontWeight: 700, minWidth: 0,
};

/** A block's small heading: 13 / 700, sentence case. */
const BLOCK_LABEL: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, marginBottom: 6 };

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Tab from the last control goes to the first, Shift+Tab from the first (or the box itself) to the last. */
function keepTabInside(e: KeyboardEvent, box: HTMLElement) {
  const controls = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const first = controls[0];
  const last = controls[controls.length - 1];
  const at = document.activeElement;
  if (!first || !last) { e.preventDefault(); box.focus(); return; }
  const outside = !box.contains(at);
  if (e.shiftKey && (outside || at === first || at === box)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (outside || at === last)) { e.preventDefault(); first.focus(); }
}

// ── Teacher mission detail view ──────────────────────────────────────────────
// Read-only viewer for teachers — replaces the editable
// MissionDetailModal (status / evidence count / notes inputs are
// supervisor-only territory). Shows title, category, description, and
// "why this matters" — nothing the teacher can change.
//
// Always a centered popup, mobile included — a bottom-anchored sheet
// (the original shape here) pinned the description at the very bottom
// of the screen, below natural reading position; a page-per-mission
// was tried after that, but a mission is a quick look-up, not a
// destination worth its own URL/back-navigation — a centered popup is
// the right weight for it.

export default function MissionDetailPopup({
  mission, onClose, isTargeted, onToggleTarget, canPinMore = true,
}: {
  /** False once three quests are in focus — pinning another is blocked (with the reason shown). */
  canPinMore?: boolean;
  mission: MissionWithProgress;
  onClose: () => void;
  /** Undefined (not just false) in HR's read-only browse — omits the
   *  pin button entirely there instead of rendering it always-off. */
  isTargeted?: boolean;
  onToggleTarget?: () => void;
}) {
  // On a phone the page behind scrolls, so a pop-up holds it still (UI-CONVENTIONS §5).
  useScrollLock(true);
  const { getMeta } = useCategoryMeta();
  const cat = getMeta(mission.category);
  const status: MissionStatus = mission.progress?.status ?? 'PENDING';
  const sm = STATUS_META[status];
  const evidenceTotal = Math.max(1, mission.progress?.evidenceTotal ?? 1);
  const rawCount = mission.progress?.evidenceCount ?? 0;
  const isCompleted = status === 'COMPLETED';
  const filledCount = isCompleted ? evidenceTotal : rawCount;
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  // A modal dialog: focus moves in on open and back to what had it (the row or card that opened it) on close; Escape
  // closes; Tab and Shift+Tab stay inside the box.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      else if (e.key === 'Tab' && box.current) keepTabInside(e, box.current);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener?.isConnected && opener !== document.body) opener.focus();
    };
  }, []);
  // Only a press that starts AND ends on the backdrop closes — not a drag (e.g. selecting text) out of the box.
  const pressedBackdrop = useRef(false);

  return (
    <div
      role="presentation"
      onPointerDown={e => { pressedBackdrop.current = e.target === e.currentTarget; }}
      onClick={e => {
        if (pressedBackdrop.current && e.target === e.currentTarget) onClose();
        pressedBackdrop.current = false;
      }}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(15,23,42,0.45)',
        backdropFilter: 'blur(2px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: PHONE_POPUP_PADDING, boxSizing: 'border-box' as const,
        animation: 'tmbv-fade 180ms ease',
      }}
    >
      <style>{`
        @keyframes tmbv-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes tmbv-pop-in {
          from { transform: scale(0.96); opacity: 0; }
          to   { transform: scale(1);    opacity: 1; }
        }
      `}</style>
      <div
        ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        style={{
          outline: 'none',
          background: '#fff', color: STAFF.ink,
          width: '100%', maxWidth: 480, maxHeight: PHONE_POPUP_MAX_HEIGHT,
          overflowY: 'auto' as const,
          borderRadius: STAFF_RADIUS.banner,
          padding: '16px 20px 24px',
          boxShadow: '0 12px 40px rgba(46,16,101,0.22)',
          animation: 'tmbv-pop-in 200ms cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        {/* Top row — category pill and status pill (left), the round ✕ (right) */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
            <span style={{ ...PILL, background: cat.bg, color: cat.color }}>
              <FontAwesomeIcon icon={cat.icon} aria-hidden style={{ fontSize: 11 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{cat.label}</span>
            </span>
            <span style={{ ...PILL, background: sm.bg, color: sm.color }}>{sm.label}</span>
          </div>
          {/* The staff top bar's round button: a 32 glass circle in a 44 target. */}
          <button
            type="button" onClick={onClose} aria-label="Close" title="Close"
            style={{
              width: 44, height: 44, marginRight: -6, padding: 0, flexShrink: 0, border: 'none', background: 'none',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: STAFF.plum,
            }}
          >
            <span aria-hidden style={{
              ...GLASS_CIRCLE, width: 32, height: 32, borderRadius: '50%', boxSizing: 'border-box' as const,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 15,
            }}>
              <FontAwesomeIcon icon={faXmark} />
            </span>
          </button>
        </div>

        {/* Mission title */}
        <h2 id={titleId} style={{
          margin: '0 0 12px', fontSize: 20, fontWeight: 800, color: STAFF.plum,
          letterSpacing: '-0.01em', lineHeight: 1.25, overflowWrap: 'anywhere',
        }}>
          {mission.title}
        </h2>

        {/* Description — the "what is this mission" body copy. */}
        {mission.description && (
          <p style={{
            margin: '0 0 16px', fontSize: 15, color: STAFF.ink,
            lineHeight: 1.5, whiteSpace: 'pre-wrap' as const,
          }}>
            {mission.description}
          </p>
        )}

        {/* Why this matters — its own violet-tinted block, so the motivation reads as distinct from the description. */}
        {mission.whyItMatters && (
          <div style={{ padding: '12px 14px', background: STAFF.lilacSoft, borderRadius: STAFF_RADIUS.block }}>
            <div style={{ ...BLOCK_LABEL, color: STAFF.violetText }}>
              <FontAwesomeIcon icon={faCircleInfo} aria-hidden style={{ fontSize: 12 }} />
              Why this matters
            </div>
            <p style={{ margin: 0, fontSize: 14, color: STAFF.ink, lineHeight: 1.5, whiteSpace: 'pre-wrap' as const }}>
              {mission.whyItMatters}
            </p>
          </div>
        )}

        {/* Progress readout — read-only. Bar + count, no inputs.
            Hidden when the mission has no evidence requirements at
            all (some missions complete without logged evidence). */}
        {evidenceTotal > 1 && (
          <div style={{
            marginTop: 16, padding: '12px 14px', borderRadius: STAFF_RADIUS.block,
            background: isCompleted ? GREEN.bg : STAFF.tileFill,
          }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ ...BLOCK_LABEL, color: isCompleted ? GREEN.fg : STAFF.dusk }}>Evidence logged</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: STAFF.plum, fontVariantNumeric: 'tabular-nums' as const }}>
                {filledCount}<span style={{ color: STAFF.dusk, fontWeight: 600 }}> / {evidenceTotal}</span>
              </span>
            </div>
            <div style={{ display: 'flex', gap: 3 }}>
              {Array.from({ length: evidenceTotal }).map((_, i) => (
                <div key={i} style={{
                  flex: 1, height: 5, borderRadius: STAFF_RADIUS.pill,
                  background: i < filledCount ? (isCompleted ? GREEN.fg : STAFF.violet) : STAFF.lilac,
                }} />
              ))}
            </div>
          </div>
        )}

        {/* Pin as focus — the Mission Board's only (Home passes no onToggleTarget). Hidden once completed — nothing left
            to focus on. */}
        {onToggleTarget && !isCompleted && (() => {
          const full = !isTargeted && !canPinMore;
          return (<>
          <button
            type="button"
            onClick={onToggleTarget}
            aria-pressed={isTargeted}
            disabled={full}
            aria-describedby={full ? 'focus-full-note' : undefined}
            style={{
              ...STAFF_PRIMARY_PILL,
              ...(isTargeted ? { background: STAFF.lilac, color: STAFF.violetText } : null),
              ...(full ? { opacity: 0.5, cursor: 'default' } : null),
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              width: '100%', minHeight: 48, marginTop: 16, padding: '0 16px',
            }}
          >
            <FontAwesomeIcon
              icon={faThumbtack} aria-hidden
              style={{ fontSize: 13, transform: isTargeted ? 'rotate(0deg)' : 'rotate(45deg)', transition: 'transform 200ms ease' }}
            />
            {isTargeted ? 'Remove as focus' : 'Pin as focus'}
          </button>
          {full && <p id="focus-full-note" style={{ margin: '8px 0 0', fontSize: 13, color: STAFF.dusk, textAlign: 'center' }}>{FOCUS_FULL_MESSAGE}</p>}
          </>);
        })()}
      </div>
    </div>
  );
}
