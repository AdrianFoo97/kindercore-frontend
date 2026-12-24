import type { ReactNode } from 'react';

// The pieces the staff record's Edit page is built from (StaffEditForm): one look for its groups, labels, boxes and
// ticks — 36 px boxes on a computer, 44 px with 16 px text on a phone (no zoom on focus).

export const EC = {
  text: '#0f172a', label: '#475569', heading: '#64748b', muted: '#64748b', border: '#e2e8f0', accent: '#5a67d8',
  off: '#f1f5f9', red: '#b91c1c', amberBg: '#fffbeb', amberText: '#92400e', amberLine: '#fde68a',
};

/** Box heights: a computer's, and a phone's 44 px touch target. */
const BOX_DESKTOP = 36;
const BOX_PHONE = 44;

export function editStyles(isMobile: boolean) {
  const box = isMobile ? BOX_PHONE : BOX_DESKTOP;
  return {
    box,
    input: {
      width: '100%', height: box, padding: '0 10px', fontSize: isMobile ? 16 : 13, border: `1px solid ${EC.border}`, borderRadius: 8,
      boxSizing: 'border-box', fontFamily: 'inherit', color: EC.text, background: '#fff',
    } as React.CSSProperties,
    label: { display: 'block', fontSize: 12, fontWeight: 600, color: EC.label, marginBottom: 4 } as React.CSSProperties,
    note: { margin: '4px 0 0', fontSize: 12, color: EC.muted, lineHeight: 1.4 } as React.CSSProperties,
    problem: { margin: '4px 0 0', fontSize: 12, color: EC.red, lineHeight: 1.4 } as React.CSSProperties,
  };
}

/**
 * A read-only record greys every box; while saving they are only locked (no grey flash). A default not ticked is grey
 * by its own style (DefaultUnlessTicked). A focused tick shows a ring (a `?focus=` target). Scoped to the form.
 */
export const EDIT_FORM_CSS = `
.et-form.et-readonly input:disabled, .et-form.et-readonly select:disabled { background: ${EC.off} !important; color: ${EC.muted} !important; opacity: 1; }
.et-form input:disabled, .et-form select:disabled { cursor: default !important; }
.et-form fieldset:disabled label, .et-form fieldset:disabled button { cursor: default !important; }
.et-form input[type=checkbox]:focus { outline: 2px solid ${EC.accent}; outline-offset: 2px; }
`;

/** A box showing a default it doesn't let you change: grey, the plain pointer. */
export const DEFAULT_BOX: React.CSSProperties = { background: EC.off, color: EC.muted, cursor: 'default' };

/** The space between a group's rows — 16, unless the form sets this property closer (the three-column layout). */
export const ROW_GAP_VAR = '--et-row-gap';

/** One group of the form: an 11 px capitals heading, then its rows 16 apart (12 in three columns). */
export function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} style={{ display: 'flex', flexDirection: 'column', gap: `var(${ROW_GAP_VAR}, 16px)`, minWidth: 0 }}>
      <h2 id={id} style={{ margin: 0, fontSize: 11, fontWeight: 700, color: EC.heading, textTransform: 'uppercase', letterSpacing: '0.06em', scrollMarginTop: 16 }}>{title}</h2>
      {children}
    </section>
  );
}

/** Two short fields side by side (dates, times). */
export function Pair({ children }: { children: ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}>{children}</div>;
}

/** A labelled box. */
export function Field({ id, label, isMobile, children }: { id: string; label: string; isMobile: boolean; children: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <label htmlFor={id} style={editStyles(isMobile).label}>{label}</label>
      {children}
    </div>
  );
}

/** A tick with its words; the whole line is the target (44 px high on a phone). */
export function CheckRow({ id, checked, onChange, label, isMobile, disabled }: {
  id?: string; checked: boolean; onChange: (v: boolean) => void; label: string; isMobile: boolean; disabled?: boolean;
}) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: isMobile ? BOX_PHONE : 28, fontSize: 13, color: '#334155', cursor: disabled ? 'default' : 'pointer' }}>
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)}
        style={{ width: 16, height: 16, margin: 0, accentColor: EC.accent, cursor: 'inherit', flexShrink: 0 }} />
      {label}
    </label>
  );
}

/**
 * "The default unless ticked": the box shows the default, greyed, with words beside it, and a tick under it to use a value
 * of their own (lunch break, profit-share weight; the medical claim limit later). What's typed is kept as typed.
 */
export function DefaultUnlessTicked({ id, tickId, label, isMobile, own, onOwn, text, onText, defaultText, ownWords, defaultWords, tickLabel, problem, locked, prefix, width = 96, inputMode = 'numeric' }: {
  id: string;
  /** The tick's id (a `?focus=` target). */
  tickId?: string;
  label: string; isMobile: boolean;
  own: boolean; onOwn: (v: boolean) => void;
  text: string; onText: (v: string) => void;
  /** Shown, greyed, while their own isn't ticked. */
  defaultText: string;
  ownWords: string; defaultWords: string; tickLabel: string;
  problem?: string | null;
  /** Can't be changed by this reader at all. */
  locked?: boolean;
  /** A unit before the box ("RM"). */
  prefix?: string;
  width?: number;
  inputMode?: 'numeric' | 'decimal';
}) {
  const st = editStyles(isMobile);
  const problemId = `${id}-problem`;
  return (
    <div>
      <label htmlFor={id} style={st.label}>{label}</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {prefix && <span style={{ fontSize: 13, color: EC.muted }}>{prefix}</span>}
        <input id={id} inputMode={inputMode} disabled={!own || locked} aria-invalid={!!problem} aria-describedby={problem ? problemId : undefined}
          value={own ? text : defaultText} onChange={e => onText(e.target.value)}
          style={{ ...st.input, width, borderColor: problem ? EC.red : EC.border, ...(own ? {} : DEFAULT_BOX) }} />
        <span style={{ fontSize: 13, color: EC.muted }}>{own ? ownWords : defaultWords}</span>
      </div>
      {/* The reason sits under the box it's about, above the tick. */}
      {problem && <p id={problemId} role="alert" style={st.problem}>{problem}</p>}
      <CheckRow id={tickId} checked={own} onChange={onOwn} label={tickLabel} isMobile={isMobile} disabled={locked} />
    </div>
  );
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const DAY_WIDTH = 44;

/** Their working days, Monday to Friday: one toggle each. */
export function DayToggles({ days, onChange, isMobile }: { days: number[]; onChange: (days: number[]) => void; isMobile: boolean }) {
  const toggle = (i: number) => onChange(days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort((a, b) => a - b));
  return (
    <div>
      <span id="et-days-label" style={editStyles(isMobile).label}>Days</span>
      <div role="group" aria-labelledby="et-days-label" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {DAY_NAMES.map((d, i) => {
          const on = days.includes(i);
          return (
            <button key={d} type="button" aria-pressed={on} onClick={() => toggle(i)}
              style={{
                width: DAY_WIDTH, height: isMobile ? BOX_PHONE : BOX_DESKTOP, fontSize: isMobile ? 14 : 12, fontWeight: 700, borderRadius: 8,
                border: 'none', fontFamily: 'inherit', cursor: 'pointer', background: on ? EC.accent : EC.off, color: on ? '#fff' : EC.label,
              }}>
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}
