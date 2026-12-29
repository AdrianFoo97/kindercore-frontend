import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck, faClock, faMinus, faPaperclip } from '@fortawesome/free-solid-svg-icons';
import { ApiError } from '../../api/client.js';
import type { ClaimStatus } from '../../api/medicalClaims.js';
import { HR, fieldStyle } from '../hr/points/pointsHrUi.js';
import { HR_STATUS } from './claimWords.js';

// HR's medical-claims look (UI-CONVENTIONS §5 "Medical claims"): the stacked field, the RM money box, the status pill,
// the receipt button and the empty / failed states. The admin tokens are HR's (pointsHrUi).

export { HR, fieldStyle };

const STATUS_ICON = { TO_PAY: faClock, PAID: faCircleCheck, NOTHING_TO_PAY: faMinus } as const;

/** "To pay" amber · "Paid 10 Oct" green · "Nothing to pay" grey — 12 / 700, 24 high, icon + word. */
export function StatusPill({ status, text }: { status: ClaimStatus; text: string }) {
  const s = HR_STATUS[status];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, height: 24, padding: '0 8px', borderRadius: 999, background: s.bg,
      color: s.color, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
    }}>
      <FontAwesomeIcon icon={STATUS_ICON[status]} style={{ fontSize: 10 }} />{text}
    </span>
  );
}

/** A label over its control (the claim form's fields). */
export function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <label htmlFor={htmlFor} style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: HR.text }}>{label}</label>
      {children}
    </div>
  );
}

/** The money box: "RM" inside on the left, tabular, decimal keypad. Keeps exactly what's typed. */
export function MoneyBox({ id, value, onChange, isMobile, width, invalid, describedBy, ariaLabel, onEnter, readOnly }: {
  id: string; value: string; onChange: (v: string) => void; isMobile: boolean; width?: number; invalid?: boolean;
  describedBy?: string; ariaLabel?: string; onEnter?: () => void;
  /** Shown, not typed in (grey): e.g. a missed month's RM 0.00. */
  readOnly?: boolean;
}) {
  return (
    <div style={{ position: 'relative', width: width ?? '100%', maxWidth: '100%' }}>
      <span aria-hidden style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontSize: isMobile ? 16 : 14, fontWeight: 600, color: HR.muted }}>RM</span>
      <input id={id} inputMode="decimal" autoComplete="off" value={value} placeholder="0.00" aria-invalid={invalid || undefined} readOnly={readOnly} aria-readonly={readOnly || undefined}
        aria-describedby={describedBy} aria-label={ariaLabel}
        onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } }}
        style={{ ...fieldStyle(isMobile), width: '100%', paddingLeft: 44, fontVariantNumeric: 'tabular-nums', ...(invalid ? { borderColor: HR.red } : {}), ...(readOnly ? { background: '#f1f5f9', color: '#64748b', cursor: 'default' } : {}) }} />
    </div>
  );
}

/** The receipt button in a row: a paperclip, + the count when more than one; nothing when there's none. */
export function ReceiptButton({ count, label, onClick, isMobile }: { count: number; label: string; onClick: () => void; isMobile: boolean }) {
  if (!count) return null;
  const size = isMobile ? 44 : 28;
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, minWidth: size, height: size, padding: '0 6px',
      border: 'none', borderRadius: 6, background: 'none', color: HR.muted, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
    }}>
      <FontAwesomeIcon icon={faPaperclip} style={{ fontSize: 13 }} />{count > 1 && <span style={{ fontVariantNumeric: 'tabular-nums' }}>{count}</span>}
    </button>
  );
}

/** An empty or failed list: one line and, maybe, one way on. */
export function Empty({ title, action, mobile, alert = false }: { title: string; action?: { label: string; onClick: () => void }; mobile: boolean; alert?: boolean }) {
  return (
    <div role={alert ? 'alert' : undefined} style={{ padding: 24, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: HR.text }}>{title}</p>
      {action && (
        <button type="button" onClick={action.onClick} style={{
          marginTop: 8, minHeight: mobile ? 44 : 32, padding: '0 8px', border: 'none', background: 'none', color: HR.accent, fontSize: 13,
          fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>{action.label}</button>
      )}
    </div>
  );
}

/** The outline button ("Record claim" on a record, where the page's filled button is its Save). Off = `aria-disabled` with its reason. */
export function OutlineButton({ label, icon, onClick, off, isMobile }: {
  label: string; icon?: React.ComponentProps<typeof FontAwesomeIcon>['icon']; onClick: () => void; off?: string | null; isMobile: boolean;
}) {
  return (
    <button type="button" aria-disabled={off ? true : undefined} title={off ?? undefined} onClick={() => { if (!off) onClick(); }} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: isMobile ? 44 : 36, padding: '0 14px',
      borderRadius: 8, border: `1px solid ${off ? HR.border : '#c7d2fe'}`, background: '#fff', color: off ? HR.muted : HR.accentText,
      fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer', whiteSpace: 'nowrap',
    }}>
      {icon && <FontAwesomeIcon icon={icon} style={{ fontSize: 12 }} />}{label}
    </button>
  );
}

/** The filled button (the HR list's "+ Record claim"). Off = `aria-disabled` with its reason. */
export function FilledButton({ label, icon, onClick, off, isMobile }: {
  label: string; icon?: React.ComponentProps<typeof FontAwesomeIcon>['icon']; onClick: () => void; off?: string | null; isMobile: boolean;
}) {
  return (
    <button type="button" aria-disabled={off ? true : undefined} title={off ?? undefined} onClick={() => { if (!off) onClick(); }} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: isMobile ? 44 : 36, padding: '0 16px',
      borderRadius: 8, border: 'none', background: off ? '#f1f5f9' : HR.accent, color: off ? HR.muted : '#fff',
      fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer', whiteSpace: 'nowrap',
    }}>
      {icon && <FontAwesomeIcon icon={icon} style={{ fontSize: 12 }} />}{label}
    </button>
  );
}

/** The server's words when it said no; otherwise the fallback (no answer may still have gone through — never "try again"). */
export const failText = (e: unknown, fallback: string): string => (e instanceof ApiError && e.status > 0 && e.status < 500 ? e.message : fallback);

/** What was on screen was out of date (changed, paid or gone meanwhile): refresh and say why. */
export const isStale = (e: unknown): boolean => e instanceof ApiError && (e.status === 404 || e.status === 409);
