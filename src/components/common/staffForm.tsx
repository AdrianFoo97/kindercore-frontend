import { useId, type CSSProperties, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { PickedBadge } from './PickedBadge.js';
import { offStyle, primaryButton } from './staffButtons.js';
import { STAFF, STAFF_RADIUS } from './staffTheme.js';

// The staff app's form look (SPEC-forms, 2026-12-31): Report an incident, Report a facility issue and Request an item read
// as one family with Nominate's step 2. The shared field components (also drawn in admin pop-ups) take this look only
// when their teacher theme says `staff`; the admin look is untouched.

/** Between fields, and from the last field to the button area. */
export const STAFF_FIELD_GAP = 24;
/** Said when a send failed with no answer from the server. */
export const SEND_FAILED = 'Couldn’t send it. Check your connection and try again.';

export interface StaffFormLook {
  label: CSSProperties;
  input: CSSProperties;
  textarea: CSSProperties;
}

/** Fields: 48 high, 16 px type on a phone (iOS zooms below 16); 40 high, 15 px wider. The edge's hover / focus / red come from main.tsx. */
export function staffFormLook(phone: boolean): StaffFormLook {
  const input: CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: phone ? 48 : 40, padding: phone ? '12px 16px' : '8px 12px',
    fontSize: phone ? 16 : 15, borderRadius: STAFF_RADIUS.block, background: STAFF.card, color: STAFF.plum,
    border: `1px solid ${STAFF.chevron}`, fontFamily: 'inherit', outline: 'none',
  };
  return {
    label: { display: 'block', fontSize: 15, fontWeight: 700, color: STAFF.plum, marginBottom: 8, lineHeight: 1.3 },
    input,
    // Grows as it's typed into (as Nominate's), and can still be pulled taller.
    textarea: { ...input, minHeight: phone ? 96 : 72, resize: 'vertical', lineHeight: 1.45, fieldSizing: 'content' } as CSSProperties,
  };
}

export function useStaffFormLook(): StaffFormLook {
  const { isMobile } = useIsMobile();
  return staffFormLook(isMobile);
}

/** After a label: " Optional", 13/400 dusk. */
export function OptionalMark() {
  return <> <span style={{ fontSize: 13, fontWeight: 400, color: STAFF.dusk }}>Optional</span></>;
}

/** After a label that's easy to miss: " Required", 13/700 amber (as Nominate's Evidence). */
export function RequiredMark() {
  return <> <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.amberText }}>Required</span></>;
}

/**
 * The fields in one column — or, with `split` (1200 px and wider), two columns 48 apart, aligned at the top. Each column
 * spaces its fields by `gap`.
 */
export function FormColumns({ split, gap, left, right }: { split: boolean; gap: number; left: ReactNode; right: ReactNode }) {
  const column: CSSProperties = { display: 'flex', flexDirection: 'column', gap, minWidth: 0 };
  if (!split) return <div style={column}>{left}{right}</div>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 48, alignItems: 'start' }}>
      <div style={column}>{left}</div>
      <div style={column}>{right}</div>
    </div>
  );
}

/**
 * One choice in a small fixed set (Kind of problem, Who's buying it) — looks like Nominate's value tiles: white, a glyph
 * in a circle, the words; picked: a violet edge (padding 11 so nothing moves), a violet glyph and the tick badge, so the
 * choice isn't shown by colour alone.
 */
export function StaffChoiceTile({ on, disabled, icon, label, hint, onClick }: {
  on: boolean; disabled?: boolean; icon: IconDefinition; label: string; hint?: string; onClick: () => void;
}) {
  const { isMobile } = useIsMobile();
  return (
    <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={onClick} className="kc-press kc-hover-tint" style={{
      position: 'relative', display: 'flex', alignItems: 'center', gap: 12, minHeight: isMobile ? 56 : 48, padding: on ? 11 : 12,
      boxSizing: 'border-box', minWidth: 0, borderRadius: STAFF_RADIUS.block, background: STAFF.card, textAlign: 'left',
      border: on ? `2px solid ${STAFF.violet}` : `1px solid ${STAFF.hairline}`, fontFamily: 'inherit',
      cursor: disabled ? 'default' : 'pointer',
    }}>
      <span aria-hidden style={{
        width: 32, height: 32, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: STAFF.lilacSoft, color: on ? STAFF.violet : STAFF.dusk, fontSize: 14,
      }}>
        <FontAwesomeIcon icon={icon} />
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: STAFF.plum, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{label}</span>
        {hint && <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: STAFF.dusk, lineHeight: 1.35 }}>{hint}</span>}
      </span>
      {on && <PickedBadge color={STAFF.violet} style={{ top: -8, right: -8 }} />}
    </button>
  );
}

/**
 * The button area (Nominate's pattern): the button stays off until the form can be sent, with why just above it (the
 * button points at it); a failed send says so there instead, in red. A phone: the full-width 48 pill; wider: its own
 * width, 40 high.
 */
export function StaffSendArea({ why, failed, sending, label, onSend }: {
  /** What still stops it being sent, or null. */
  why: string | null;
  /** Why the last send failed, until the next change. */
  failed: string | null;
  sending: boolean;
  /** Its words: idle or under way. */
  label: string;
  onSend: () => void;
}) {
  const { isMobile } = useIsMobile();
  const whyId = useId();
  const shownWhy = !failed && !sending ? why : null;
  const off = !!why || sending;
  return (
    <div style={{ marginTop: STAFF_FIELD_GAP }}>
      {failed ? (
        <p role="alert" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: STAFF.errorText, lineHeight: 1.45 }}>{failed}</p>
      ) : shownWhy && (
        <p id={whyId} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 13, color: STAFF.dusk, lineHeight: 1.45 }}>
          <FontAwesomeIcon icon={faCircleInfo} aria-hidden style={{ fontSize: 12, flexShrink: 0 }} /> {shownWhy}
        </p>
      )}
      <button type="button" onClick={onSend} disabled={off} aria-describedby={shownWhy ? whyId : undefined} style={{
        ...primaryButton, ...(isMobile ? {} : { width: 'auto', minHeight: 40, padding: '0 24px' }),
        ...(!off ? {} : sending ? { cursor: 'default' } : offStyle),
      }}>
        {label}
      </button>
    </div>
  );
}
