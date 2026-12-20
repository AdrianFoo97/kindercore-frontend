import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDoorOpen, faUserSlash } from '@fortawesome/free-solid-svg-icons';
import { lastDayText, leftDayText } from '../../../utils/lastDay.js';
import type { PointsRefusal } from '../../../api/points.js';

// HR's points screens (FB-102 F1): the admin look, the Last Working Day pills, and why a control is off — in the order
// the design gives (your own → left → no "Grant points" → not in your line). The server decides (`changeRefusal`, the one
// rule, ADR 0042); these only word it.

export const HR = {
  strong: '#0f172a', text: '#334155', muted: '#64748b', faint: '#94a3b8', border: '#e2e8f0', bg: '#f8fafc',
  accent: '#5a67d8', accentText: '#4338ca', soft: '#eef2ff', red: '#b91c1c', band: '#f1f5f9', radius: 12,
} as const;

export const NO_GRANT_ACCESS = 'Granting points isn’t part of your access.';
export const OWN_POINTS = 'These are your points. Nobody grants, deducts or corrects their own.';
/** Nobody on the list is below the reader in the reporting line (AC-PTS-138). */
export const NO_ONE_IN_LINE = 'Nobody is in your team, so there’s nobody you can grant points to.';
/** The Grant pop-up's short reasons for someone it shows but won't pick (BR-PTS-122). */
export const SHORT_REFUSAL: Partial<Record<PointsRefusal, string>> = {
  notInLine: 'Not in your team',
  noManager: 'No manager set',
};

/** A text field in HR's points pop-ups: 44 high on a phone (16 px, so iOS doesn't zoom), 36 on a desktop. */
export const fieldStyle = (isMobile: boolean): React.CSSProperties => ({
  boxSizing: 'border-box', minHeight: isMobile ? 44 : 36, padding: '0 12px', border: '1px solid #cbd5e1', borderRadius: 8,
  fontSize: isMobile ? 16 : 14, color: HR.strong, background: '#fff', fontFamily: 'inherit',
});

/** The line under a field: a hint (grey) or what's wrong (red, announced). */
export function FieldHint({ children, tone = 'muted', id }: { children: React.ReactNode; tone?: 'muted' | 'error'; id?: string }) {
  return <p id={id} role={tone === 'error' ? 'alert' : undefined} style={{ margin: '4px 0 0', fontSize: 12, color: tone === 'error' ? HR.red : HR.muted }}>{children}</p>;
}

/** Past a field's limit: what's wrong. What was typed is kept (never cut short); Save stays off until it fits. */
export const tooLongText = (text: string, max: number): string | null =>
  text.length > max ? `Use ${max.toLocaleString('en-MY')} characters or fewer.` : null;
/** A red border on a field past its limit. */
export const limitBorder = (text: string, max: number): React.CSSProperties => (text.length > max ? { borderColor: HR.red } : {});
/** The hint under a limited field — or, once past the limit, what's wrong, in red. */
export function LimitHint({ text, max, children }: { text: string; max: number; children: React.ReactNode }) {
  const wrong = tooLongText(text, max);
  return wrong ? <FieldHint tone="error">{wrong}</FieldHint> : <FieldHint>{children}</FieldHint>;
}

/** "Aisyah", "Aisyah and Siti", "Aisyah, Siti and Hafiz". */
export const listNames = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** "Aisyah binti Rahman" → "Aisyah" — how a sentence names someone. */
export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] || name;

/** Why someone's points can't change because they've left: "Amelia left on 27 Nov, so Amelia’s points can’t change." */
export function leftReason(name: string, lastWorkingDay: string | null, today: string): string {
  const who = firstNameOf(name);
  const when = lastWorkingDay ? leftDayText(lastWorkingDay, today).replace(/^Left /, '') : null;
  return `${who} left${when ? ` on ${when}` : ''}, so ${who}’s points can’t change.`;
}

/** The person's own reasons (their own points, or they've left) — every action on their points is off for these. */
export const isPersonRefusal = (r: PointsRefusal | null): boolean => r === 'own' || r === 'left';

/**
 * The server's refusal in words (BR-PTS-121), or null when the reader may grant, deduct or correct. `p` names the person
 * and dates a leaver.
 */
export function refusalText(r: PointsRefusal | null, p: { name: string; lastWorkingDay: string | null }, today: string): string | null {
  const who = firstNameOf(p.name);
  switch (r) {
    case null: return null;
    case 'own': return OWN_POINTS;
    case 'left': return leftReason(p.name, p.lastWorkingDay, today);
    case 'noGrant': return NO_GRANT_ACCESS;
    case 'noManager': return `Nobody is set above ${who}, so only an admin can change ${who}’s points.`;
    case 'notInLine': return `${who} isn’t in your team. Only ${who}’s managers or an admin can change ${who}’s points.`;
  }
}

/** The neutral Last Working Day pill on HR's points screens: "Last day 31 Dec", or "Left 27 Nov" once it's passed. */
export function LastDayPill({ lastWorkingDay, hasLeft, today }: { lastWorkingDay: string | null; hasLeft: boolean; today: string }) {
  if (!lastWorkingDay && !hasLeft) return null;
  const text = hasLeft ? (lastWorkingDay ? leftDayText(lastWorkingDay, today) : 'Left') : lastDayText(lastWorkingDay!, today);
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, height: 20, padding: '0 8px', borderRadius: 999, background: HR.band,
      color: '#475569', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', verticalAlign: 'middle',
    }}>
      <FontAwesomeIcon icon={hasLeft ? faUserSlash : faDoorOpen} style={{ fontSize: 10 }} />{text}
    </span>
  );
}
