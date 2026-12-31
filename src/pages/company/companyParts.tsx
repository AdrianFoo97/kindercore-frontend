import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCircleExclamation, faEye } from '@fortawesome/free-solid-svg-icons';
import { iconOptionOf } from '../../constants/coreValueIcons.js';
import { MISSION_NUMBER_TILE, MISSION_TILE, missionNumber } from '../../utils/companyProfile.js';

// What Settings → Company's parts share (UI-CONVENTIONS §5 "Settings → Company"): the page and card styles, the
// secondary button, the pop-ups' fields, the icon tile and the "View only" chip.

export const INDIGO = '#5a67d8';
const BORDER = '#e2e8f0';

/** The secondary button ("Edit vision", "+ Add mission"): white, hairline, indigo text; 32 tall, 44 on a phone. */
export function secondaryButton(phone: boolean, off = false): React.CSSProperties {
  return {
    display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: phone ? 44 : 32, padding: '0 12px', flexShrink: 0,
    background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 8, fontFamily: 'inherit', fontSize: 13, fontWeight: 600,
    color: off ? '#64748b' : INDIGO, cursor: off ? 'default' : 'pointer', whiteSpace: 'nowrap',
  };
}

/** The 32 tile behind a mission's or a value's icon. */
/** What a tile shows: an icon, or a short text — a mission's number (BR-CO-22). */
export type TileLook = ({ icon: IconDefinition; text?: undefined } | { text: string; icon?: undefined }) & { background: string; color: string };

export function IconTile({ icon, text, background, color, size = 32 }: TileLook & { size?: number }) {
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: 8, background, color, fontSize: 14, flexShrink: 0,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    }}>
      {icon ? <FontAwesomeIcon icon={icon} /> : <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{text}</span>}
    </span>
  );
}

/** A mission's tile: its icon, or with none its place in the list (BR-CO-22). */
export const missionTile = (icon: string | null, index: number): TileLook =>
  (icon ? { icon: iconOptionOf(icon).icon, ...MISSION_TILE } : { text: missionNumber(index), ...MISSION_NUMBER_TILE });

/** Beside the title for someone who can't change anything here (not an admin). */
export function ViewOnlyChip() {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, height: 24, padding: '0 10px', borderRadius: 999,
      background: '#f1f5f9', color: '#475569', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      <FontAwesomeIcon icon={faEye} aria-hidden style={{ fontSize: 11 }} />View only
    </span>
  );
}

/** What's wrong with a box, under it. */
export function Problem({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" style={{ margin: '4px 0 0', fontSize: 12, fontWeight: 600, color: '#b91c1c', lineHeight: 1.4, overflowWrap: 'anywhere' }}>
      <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 11, marginRight: 5 }} />{children}
    </p>
  );
}

/** A pop-up's labelled box (input or textarea), with what's wrong with it under it. */
export function TextField({ id, label, value, onChange, problem, rows, zh = false, phone }: {
  id: string; label: string; value: string; onChange: (v: string) => void; problem: string | null;
  /** A textarea of this many rows; a one-line box without. */
  rows?: number;
  /** Chinese text: `lang="zh"`, so it's read and shaped as Chinese. */
  zh?: boolean;
  phone: boolean;
}) {
  const style: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: phone ? 44 : 36, padding: rows ? '8px 10px' : '6px 10px',
    fontSize: phone ? 16 : 14, lineHeight: 1.5, border: `1px solid ${problem ? '#fca5a5' : '#cbd5e1'}`, borderRadius: 8,
    fontFamily: 'inherit', color: '#0f172a', background: '#fff', resize: rows ? 'vertical' : undefined,
  };
  const problemId = problem ? `${id}-problem` : undefined;
  const common = { id, value, lang: zh ? 'zh' : undefined, 'aria-invalid': !!problem, 'aria-describedby': problemId, style };
  return (
    <div style={{ minWidth: 0 }}>
      <label htmlFor={id} style={fieldLabel}>{label}</label>
      {rows
        ? <textarea {...common} rows={rows} onChange={e => onChange(e.target.value)} />
        : <input {...common} onChange={e => onChange(e.target.value)} />}
      {problem && <Problem id={problemId}>{problem}</Problem>}
    </div>
  );
}

export const fieldLabel: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 };

/** English and Chinese side by side on a desktop, stacked on a phone (English first). */
export function FieldPair({ phone, children }: { phone: boolean; children: React.ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: phone ? '1fr' : '1fr 1fr', gap: 16, alignItems: 'start' }}>{children}</div>;
}

/** "Position": where the item sits in its list ("1 of 3"). */
export function PositionField({ id, at, count, onChange, phone }: { id: string; at: number; count: number; onChange: (i: number) => void; phone: boolean }) {
  return (
    <div style={{ maxWidth: phone ? undefined : 200 }}>
      <label htmlFor={id} style={fieldLabel}>Position</label>
      <select id={id} value={at} onChange={e => onChange(Number(e.target.value))} style={{
        width: '100%', minHeight: phone ? 44 : 36, padding: '0 8px', fontSize: phone ? 16 : 14, border: '1px solid #cbd5e1',
        borderRadius: 8, fontFamily: 'inherit', color: '#0f172a', background: '#fff', cursor: 'pointer',
      }}>
        {Array.from({ length: count }, (_, i) => <option key={i} value={i}>{i + 1} of {count}</option>)}
      </select>
    </div>
  );
}

// ── Page and card styles (the Branches view's too) ───────────────────────────

export const st: Record<string, React.CSSProperties> = {
  page: { padding: '28px 32px', background: '#f8fafc', minHeight: '100vh', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#1e293b' },
  inner: { maxWidth: 1120, margin: '0 auto' },
  heading: { fontSize: 22, fontWeight: 800, color: '#1e293b', margin: 0 },

  card: { background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 14, overflow: 'hidden' },
  cardHeader: { padding: '16px 24px', borderBottom: '1px solid #f1f5f9' },
  cardTitle: { margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' },
  cardBody: { padding: '16px 24px' },

  cancelBtn: {
    padding: '7px 16px', background: '#fff', color: '#475569', border: `1px solid ${BORDER}`,
    borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 500, fontFamily: 'inherit',
  },
  saveBtn: {
    padding: '7px 20px', background: INDIGO, color: '#fff', border: 'none',
    borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
  },
};

export const rs: Record<string, React.CSSProperties> = {
  row: {
    display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', background: '#fff',
    borderRadius: 5, border: '1px solid #eef0f3', minHeight: 32,
  },
  handle: { color: '#94a3b8', fontSize: 12, cursor: 'grab', userSelect: 'none', flexShrink: 0, width: 12, textAlign: 'center' },
  actions: { display: 'flex', gap: 4, flexShrink: 0, marginLeft: 'auto' },
  actionBtn: {
    background: 'none', border: 'none', cursor: 'pointer', color: '#64748b',
    fontSize: 12, padding: 0, lineHeight: 1, borderRadius: 6,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  },
  detail: { fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
};
