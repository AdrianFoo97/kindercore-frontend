import type { ReactNode } from 'react';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_CARD, STAFF_RADIUS } from './staffTheme.js';

// The staff app's empty / failed card, one copy for every staff page (SHARED-TOKENS "State cards"): white, radius 24,
// centred; a 56 circle icon, a plum title, an optional dusk line, then its pill button(s).

/** The one-button shorthand: a secondary pill. */
export interface StaffStateAction {
  label: string;
  onClick: () => void;
  /** A retry under way: the button says "Trying again…" and does nothing. */
  busy?: boolean;
}

export interface StaffStateCardProps {
  title: ReactNode;
  body?: ReactNode;
  /** The circle's glyph (violet on lilac); left out, no circle unless `tone` is 'error'. */
  icon?: IconDefinition;
  /** Drawn in place of the circle, 56 across (e.g. a notice kind's own tile, in its colours) — `icon` is then not used. */
  iconSlot?: ReactNode;
  /** 'error': a red circle (a warning glyph unless `icon` names another), and the card is announced. */
  tone?: 'error';
  /** How it's announced: 'alert' by default for an error, nothing otherwise. */
  role?: 'alert' | 'status';
  /** The title's id, for a control that points at it as its reason (aria-describedby). */
  titleId?: string;
  /** The action(s): StaffStatePill(s). */
  children?: ReactNode;
  /** Shorthand for one secondary pill — `children` win when both are given. */
  action?: StaffStateAction;
}

export function StaffStateCard({ title, body, icon, iconSlot, tone, role, titleId, children, action }: StaffStateCardProps) {
  const error = tone === 'error';
  const glyph = icon ?? (error ? faTriangleExclamation : undefined);
  const actions = children ?? (action && <StaffStatePill busy={action.busy} onClick={action.onClick}>{action.label}</StaffStatePill>);
  return (
    <div role={role ?? (error ? 'alert' : undefined)} style={{ ...STAFF_CARD, padding: '32px 16px', textAlign: 'center' }}>
      {iconSlot ? (
        <div aria-hidden style={{ display: 'flex', justifyContent: 'center', margin: '0 0 12px' }}>{iconSlot}</div>
      ) : glyph && (
        <span aria-hidden style={{
          width: 56, height: 56, margin: '0 auto 12px', borderRadius: STAFF_RADIUS.pill, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: error ? STAFF.errorBg : STAFF.lilac, color: error ? STAFF.errorText : STAFF.violet, fontSize: 22,
        }}><FontAwesomeIcon icon={glyph} /></span>
      )}
      <p id={titleId} style={{ margin: 0, fontSize: 17, fontWeight: 800, color: STAFF.plum, lineHeight: 1.3 }}>{title}</p>
      {body && <p style={{ margin: '4px 0 0', fontSize: 14, color: STAFF.dusk, lineHeight: 1.5 }}>{body}</p>}
      {actions && <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>{actions}</div>}
    </div>
  );
}

export default StaffStateCard;

const PILL_LOOK = {
  secondary: { border: 'none', background: STAFF.lilac },
  outline: { border: `1.5px solid ${STAFF.violet}`, background: STAFF.card },
} as const;

/**
 * A state card's button: a pill at least 44 high, 16 under the words. `secondary`: lilac; `outline`: white with a violet
 * edge. `busy`: a retry under way — it says `busyLabel`, stays focusable and does nothing (no second ask on a double tap).
 */
export function StaffStatePill({ variant = 'secondary', busy = false, busyLabel = 'Trying again…', icon, onClick, children }: {
  variant?: 'secondary' | 'outline'; busy?: boolean; busyLabel?: string; icon?: IconDefinition; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" onClick={busy ? undefined : onClick} aria-disabled={busy || undefined} className="kc-press" style={{
      ...PILL_LOOK[variant], display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxSizing: 'border-box',
      marginTop: 16, minHeight: 44, padding: '0 16px', borderRadius: STAFF_RADIUS.pill, color: busy ? STAFF.dusk : STAFF.violetText,
      fontSize: 15, fontWeight: 800, fontFamily: 'inherit', cursor: busy ? 'default' : 'pointer',
    }}>
      {icon && !busy && <FontAwesomeIcon icon={icon} aria-hidden style={{ fontSize: 13 }} />}
      {busy ? busyLabel : children}
    </button>
  );
}

/**
 * Over (or under) rows already shown when a refresh fails (UI-CONVENTIONS §4, §6): the rows stay, with this quiet line and
 * a Retry — "Couldn’t refresh your benefits. Retry". Show it when the read failed and there is data; with no data, the
 * error StaffStateCard instead. `what` names it ("your benefits"). `busy`: a retry under way — "Trying again…", focusable,
 * does nothing.
 */
export function RefreshFailedLine({ what, onRetry, busy = false }: { what: string; onRetry: () => void; busy?: boolean }) {
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 8, fontSize: 13, color: STAFF.dusk }}>
      Couldn’t refresh {what}.
      <button type="button" onClick={busy ? undefined : onRetry} aria-disabled={busy || undefined} className="kc-press-text" style={{
        minHeight: 44, padding: '0 8px', margin: '0 -8px', border: 'none', background: 'none', fontFamily: 'inherit',
        fontSize: 14, fontWeight: 800, color: busy ? STAFF.dusk : STAFF.violetText, cursor: busy ? 'default' : 'pointer',
      }}>
        {busy ? 'Trying again…' : 'Retry'}
      </button>
    </div>
  );
}
