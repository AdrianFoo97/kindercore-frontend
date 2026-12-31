import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { useToast } from '../../components/common/Toast.js';
import { HR, failText } from '../medicalClaims/claimUi.js';

// The admin look shared by the pay-incentive forms (Settings → Training & qualification, the staff record's Salary
// section): the card, its title, a small icon button, the Add link, the Save row with why it can't save yet, and the
// one way a card saves (useSaver).

export { HR };

/** `note`: a must-know line under the title (12 px, grey) — e.g. why part of the card can't be changed. */
export function FormCard({ title, isMobile, children, onSubmit, maxWidth = 760, note }: {
  title: string; isMobile: boolean; children: ReactNode; onSubmit: () => void; maxWidth?: number; note?: string;
}) {
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(); }} style={{
      maxWidth, padding: isMobile ? 16 : 24, background: '#fff', border: `1px solid ${HR.border}`, borderRadius: 12,
      display: 'grid', gap: 16, marginBottom: 16,
    }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: HR.strong }}>{title}</h2>
        {note && <p style={{ margin: '4px 0 0', fontSize: 12, color: HR.muted }}>{note}</p>}
      </div>
      {children}
    </form>
  );
}

export const labelStyle: React.CSSProperties = { display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: HR.strong };

/** 44 square on a phone, 32 on a desktop; dimmed and inert when it can't act (it stays in place). */
export function IconButton({ icon, label, onClick, disabled, isMobile, danger }: {
  icon: IconDefinition; label: string; onClick: () => void; disabled?: boolean; isMobile: boolean; danger?: boolean;
}) {
  const size = isMobile ? 44 : 32;
  return (
    <button type="button" aria-label={label} title={label} aria-disabled={disabled || undefined} onClick={() => { if (!disabled) onClick(); }} style={{
      width: size, height: size, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 'none',
      borderRadius: 8, background: 'none', color: disabled ? '#cbd5e1' : danger ? HR.red : HR.muted, fontSize: 13,
      cursor: disabled ? 'default' : 'pointer',
    }}>
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

/**
 * Save, and beside it what's wrong: grey while something is still to fill in, red when what's typed is wrong or it failed.
 * `align: 'end'` puts the button on the right edge (the reason to its left) — the staff record, where every Save is there.
 */
export function SaveRow({ problem, missing, failure, busy, isMobile, label = 'Save', extra, align = 'start' }: {
  problem: string | null; missing: boolean; failure: string | null; busy: boolean; isMobile: boolean; label?: string; extra?: ReactNode;
  align?: 'start' | 'end';
}) {
  const off = !!problem || busy;
  const message = failure ?? problem;
  const red = !!failure || (!!problem && !missing);
  const reason = message && <span role={red ? 'alert' : undefined} style={{ fontSize: 12, color: red ? HR.red : HR.muted }}>{message}</span>;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: align === 'end' ? 'flex-end' : 'flex-start' }}>
      {align === 'end' && reason}
      <button type="submit" aria-disabled={off || undefined} title={problem ?? undefined} style={{
        minHeight: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 8, background: problem ? '#f1f5f9' : HR.accent,
        color: problem ? HR.muted : '#fff', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer',
      }}>{busy ? 'Saving…' : label}</button>
      {extra}
      {align === 'start' && reason}
    </div>
  );
}

/**
 * Saves a card: one save at a time, "Saved" on success, then `refresh` (the queries it changed); a refusal in the
 * server's words (or `fallback`) to show beside Save.
 */
export function useSaver(fallback: string, refresh: (qc: ReturnType<typeof useQueryClient>) => Promise<unknown>) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = async (save: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setFailure(null);
    try {
      await save();
      showToast('Saved');
      await refresh(qc);
    } catch (e) {
      setFailure(failText(e, fallback));
    }
    setBusy(false);
  };
  return { busy, failure, clearFailure: () => setFailure(null), run };
}

/** "+ Add course" — a quiet link-styled button under a list. */
export function AddButton({ text, onClick, isMobile }: { text: string; onClick: () => void; isMobile: boolean }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 32, padding: 0, border: 'none', background: 'none',
      color: HR.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', justifySelf: 'start',
    }}>
      <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} />{text}
    </button>
  );
}

/** A quiet "Couldn't load …  Retry" line. */
export function LoadFailed({ text, onRetry, isMobile }: { text: string; onRetry: () => void; isMobile: boolean }) {
  return (
    <p role="alert" style={{ margin: 0, fontSize: 13, color: HR.text, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {text}
      <button type="button" onClick={onRetry} style={{
        minHeight: isMobile ? 44 : 28, border: 'none', background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: HR.accent, cursor: 'pointer',
      }}>Retry</button>
    </p>
  );
}
