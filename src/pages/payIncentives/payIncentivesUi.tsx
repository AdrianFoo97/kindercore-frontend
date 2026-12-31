import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { Link } from 'react-router-dom';
import { useToast } from '../../components/common/Toast.js';
import { HR, failText } from '../medicalClaims/claimUi.js';

// The admin look shared by the pay-incentive forms (Settings → Training & qualification, the staff record's Salary
// section): the card, its title, a small icon button, the Add link, the Save row with why it can't save yet, and the
// one way a card saves (useSaver).

export { HR };

/**
 * A grey band above a staff record's section: why it can't be changed (own record), or what just happened to it. `live`
 * makes it a status a screen reader reads out: its words are set one frame after it appears, so the change is announced.
 * `id` names the words, for the controls it explains (aria-describedby).
 */
export function RecordBand({ icon, text, id, live = false }: { icon: IconDefinition; text: string; id?: string; live?: boolean }) {
  const [said, setSaid] = useState(live ? '' : text);
  useEffect(() => {
    if (!live) { setSaid(text); return; }
    const frame = requestAnimationFrame(() => setSaid(text));
    return () => cancelAnimationFrame(frame);
  }, [live, text]);
  return (
    <p role={live ? 'status' : undefined} style={{
      display: 'flex', alignItems: 'flex-start', gap: 8, margin: '0 0 16px', padding: '12px 16px', borderRadius: 12,
      background: HR.band, fontSize: 13, color: '#475569',
    }}>
      <FontAwesomeIcon icon={icon} style={{ marginTop: 3, fontSize: 12 }} /><span id={id}>{said}</span>
    </p>
  );
}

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
 * `disabled`: off without changing the label (e.g. while another semester loads). `fullWidth`: a phone's full-width
 * button, the reason above it.
 */
export function SaveRow({ problem, missing, failure, busy, isMobile, label = 'Save', extra, align = 'start', disabled = false, fullWidth = false }: {
  problem: string | null; missing: boolean; failure: string | null; busy: boolean; isMobile: boolean; label?: string; extra?: ReactNode;
  align?: 'start' | 'end'; disabled?: boolean; fullWidth?: boolean;
}) {
  const off = !!problem || busy || disabled;
  const message = failure ?? problem;
  const red = !!failure || (!!problem && !missing);
  const reason = message && <span role={red ? 'alert' : undefined} style={{ fontSize: 12, color: red ? HR.red : HR.muted }}>{message}</span>;
  const before = fullWidth || align === 'end';
  return (
    <div style={fullWidth ? { display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 8 }
      : { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: align === 'end' ? 'flex-end' : 'flex-start' }}>
      {before && reason}
      <button type="submit" aria-disabled={off || undefined} title={problem ?? undefined} style={{
        minHeight: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 8, background: problem ? '#f1f5f9' : HR.accent,
        color: problem ? HR.muted : '#fff', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer',
        opacity: disabled && !problem ? 0.6 : 1, width: fullWidth ? '100%' : undefined,
      }}>{busy ? 'Saving…' : label}</button>
      {extra}
      {!before && reason}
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

// ── The staff record's cards (Salary → Qualification incentive; Training) ─────────────────────────────────────────

/** A card on the staff record. */
export const recordCard = (isMobile: boolean): React.CSSProperties => ({
  background: '#fff', borderRadius: 14, padding: isMobile ? 16 : 24, border: '1px solid #eef0f4', marginBottom: 16,
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
});

/** A card's title on the staff record: 11 px, bold, upper case. */
export const EYEBROW: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: HR.muted, textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0 };

export const TRAINING_SETTINGS_PATH = '/settings/training-qualification';

/** "Nothing set up · Open Settings" — the link only for someone who may open that setting. */
export function SetUpLine({ text, canOpen = true, isMobile = false }: { text: string; canOpen?: boolean; isMobile?: boolean }) {
  // A phone gets a 44 px hit area around the link, without moving the text.
  const hit: React.CSSProperties = isMobile ? { display: 'inline-block', padding: '13px 4px', margin: '-13px -4px' } : {};
  return (
    <p style={{ margin: 0, fontSize: 13, color: HR.text }}>
      {text}
      {canOpen && <>{' · '}<Link to={TRAINING_SETTINGS_PATH} style={{ ...hit, fontWeight: 600, color: HR.accent, textDecoration: 'none' }}>Open Settings</Link></>}
    </p>
  );
}
