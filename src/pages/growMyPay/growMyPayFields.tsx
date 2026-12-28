import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import RowSwitch from '../../components/common/RowSwitch.js';
import { GROW_LIMITS } from '../../api/growMyPay.js';
import { fieldStyle } from '../medicalClaims/claimUi.js';
import { HR, IconButton, labelStyle } from '../payIncentives/payIncentivesUi.js';
import {
  conditionTooLong, descriptionProblem, noteProblem, tierFlags, type LineDraft, type TextDraft, type TierDraft,
} from './growWords.js';

// Settings → Grow my pay's parts: one card's frame (title + "Show on staff app"), its words (description and note, each
// with "Use default text"), the conditions list and the commission tiers. Nothing typed is ever cut — it's flagged.

const RED_BORDER: CSSProperties = { borderColor: HR.red };

let nextKey = 0;
export const newKey = () => `grow-${++nextKey}`;

/** One card: its title (read-only — staff's own words), the switch, the fields and its own Save (the switch saves with it). */
export function GrowCard({ title, enabled, onEnabled, isMobile, onSubmit, children }: {
  title: string; enabled: boolean; onEnabled: (on: boolean) => void; isMobile: boolean; onSubmit: () => void; children: ReactNode;
}) {
  const ids = useId();
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(); }} aria-labelledby={`${ids}-title`} style={{
      maxWidth: 760, padding: isMobile ? 16 : 24, background: '#fff', border: `1px solid ${HR.border}`, borderRadius: 12,
      display: 'grid', gap: 16, marginBottom: 16,
    }}>
      <div style={isMobile ? { display: 'grid', gap: 4 } : { display: 'flex', alignItems: 'center', gap: 16 }}>
        <h2 id={`${ids}-title`} style={{ margin: 0, flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, color: HR.strong }}>{title}</h2>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'space-between' : 'flex-end', gap: 8, minHeight: isMobile ? 44 : 28 }}>
          {/* The words toggle it too — a bigger target than the switch alone. */}
          <span aria-hidden onClick={() => onEnabled(!enabled)} style={{ fontSize: 13, fontWeight: 600, color: HR.text, cursor: 'pointer', userSelect: 'none' }}>
            Show on staff app
          </span>
          <RowSwitch on={enabled} label={`Show ${title} on the staff app`} onChange={onEnabled} />
        </div>
      </div>
      {children}
    </form>
  );
}

/** "Use default text": on the field's label row, only while the box differs from the default. Saved with Save. */
function DefaultButton({ onClick, isMobile }: { onClick: () => void; isMobile: boolean }) {
  return (
    <button type="button" onClick={onClick} style={{
      minHeight: isMobile ? 44 : 28, padding: 0, border: 'none', background: 'none', color: HR.accentText,
      fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
    }}>Use default text</button>
  );
}

function LabelRow({ htmlFor, label, end }: { htmlFor: string; label: string; end?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 6, minHeight: 20 }}>
      <label htmlFor={htmlFor} style={{ ...labelStyle, marginBottom: 0 }}>{label}</label>
      {end}
    </div>
  );
}

/** A textarea 3 rows high that grows with what's typed, up to 6, then scrolls. */
function GrowingText({ id, value, onChange, isMobile, invalid }: { id: string; value: string; onChange: (v: string) => void; isMobile: boolean; invalid: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const line = isMobile ? 24 : 21;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const padding = 16;
    const max = line * 6 + padding + 2;
    el.style.height = `${Math.min(Math.max(el.scrollHeight + 2, line * 3 + padding + 2), max)}px`;
    el.style.overflowY = el.scrollHeight + 2 > max ? 'auto' : 'hidden';
  }, [value, line]);
  return (
    <textarea ref={ref} id={id} rows={3} value={value} aria-invalid={invalid || undefined} onChange={e => onChange(e.target.value)} style={{
      ...fieldStyle(isMobile), width: '100%', padding: '8px 12px', lineHeight: `${line}px`, resize: 'none', display: 'block',
      ...(invalid ? RED_BORDER : {}),
    }} />
  );
}

/** The card's description (required) and note (blank = none), each with "Use default text". */
export function WordsFields({ value, defaults, onChange, isMobile }: {
  value: TextDraft; defaults: { description: string; note: string }; onChange: (next: TextDraft) => void; isMobile: boolean;
}) {
  const ids = useId();
  const descriptionWrong = !!descriptionProblem(value.description) && value.description.trim() !== '';
  const noteWrong = !!noteProblem(value.note);
  return (
    <>
      <div>
        <LabelRow htmlFor={`${ids}-description`} label="Description"
          end={value.description.trim() !== defaults.description && <DefaultButton isMobile={isMobile} onClick={() => onChange({ ...value, description: defaults.description })} />} />
        <GrowingText id={`${ids}-description`} value={value.description} isMobile={isMobile} invalid={descriptionWrong}
          onChange={description => onChange({ ...value, description })} />
      </div>
      <div>
        <LabelRow htmlFor={`${ids}-note`} label="Note"
          end={value.note.trim() !== defaults.note && <DefaultButton isMobile={isMobile} onClick={() => onChange({ ...value, note: defaults.note })} />} />
        <input id={`${ids}-note`} value={value.note} autoComplete="off" aria-invalid={noteWrong || undefined}
          onChange={e => onChange({ ...value, note: e.target.value })}
          style={{ ...fieldStyle(isMobile), width: '100%', ...(noteWrong ? RED_BORDER : {}) }} />
      </div>
    </>
  );
}

export function AddButton({ text, onClick, isMobile, off, reason }: { text: string; onClick: () => void; isMobile: boolean; off?: boolean; reason?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" aria-disabled={off || undefined} onClick={() => { if (!off) onClick(); }} style={{
        display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 32, padding: 0, border: 'none', background: 'none',
        color: off ? HR.faint : HR.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer',
      }}>
        <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} />{text}
      </button>
      {off && reason && <span style={{ fontSize: 12, color: HR.muted }}>{reason}</span>}
    </div>
  );
}

/** The condition lines staff see under the card (e.g. "Full payment received"): up to 10, each removable. */
export function ConditionsList({ lines, onChange, isMobile }: { lines: LineDraft[]; onChange: (next: LineDraft[]) => void; isMobile: boolean }) {
  const full = lines.length >= GROW_LIMITS.conditions;
  return (
    <div>
      <span style={labelStyle}>Conditions</span>
      {lines.length === 0 ? (
        <p style={{ margin: '0 0 8px', fontSize: 13, color: HR.muted }}>No conditions.</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: '0 0 8px', padding: 0, display: 'grid', gap: 8 }}>
          {lines.map((l, i) => {
            const long = conditionTooLong(l.text);
            return (
              <li key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <input aria-label={`Condition ${i + 1}`} value={l.text} autoComplete="off" aria-invalid={long || undefined}
                  onChange={e => onChange(lines.map(x => (x.key === l.key ? { ...x, text: e.target.value } : x)))}
                  style={{ ...fieldStyle(isMobile), flex: '1 1 auto', minWidth: 0, ...(long ? RED_BORDER : {}) }} />
                <IconButton icon={faTrash} label={`Remove condition ${i + 1}`} danger isMobile={isMobile} onClick={() => onChange(lines.filter(x => x.key !== l.key))} />
              </li>
            );
          })}
        </ul>
      )}
      <AddButton text="Add condition" isMobile={isMobile} off={full} reason={`Up to ${GROW_LIMITS.conditions} conditions.`}
        onClick={() => onChange([...lines, { key: newKey(), text: '' }])} />
    </div>
  );
}

/** Commission tiers: enrolments a month → % of the monthly fees, top to bottom as HR puts them (never re-sorted). */
export function TiersEditor({ tiers, onChange, isMobile }: { tiers: TierDraft[]; onChange: (next: TierDraft[]) => void; isMobile: boolean }) {
  const set = (key: string, patch: Partial<TierDraft>) => onChange(tiers.map(t => (t.key === key ? { ...t, ...patch } : t)));
  const full = tiers.length >= GROW_LIMITS.tiers;
  const box = (wrong: boolean): CSSProperties => ({
    ...fieldStyle(isMobile), width: '100%', textAlign: 'right', fontVariantNumeric: 'tabular-nums', ...(wrong ? RED_BORDER : {}),
  });
  // Enrolments, "or more", the % box, the bin — narrower on a phone so the row fits 390 px.
  const columns = isMobile ? '88px 56px 88px 44px' : '96px 72px 96px auto';
  return (
    <div>
      <span style={labelStyle}>Commission tiers</span>
      {tiers.length === 0 ? (
        <p style={{ margin: '0 0 8px', fontSize: 13, color: HR.muted }}>No tiers yet.</p>
      ) : (
        <div style={{ display: 'grid', gap: 8, marginBottom: 8 }}>
          <div aria-hidden style={{ display: 'grid', gridTemplateColumns: columns, gap: 8, fontSize: 12, fontWeight: 600, color: HR.muted }}>
            <span style={{ gridColumn: 'span 2' }}>Enrolments a month</span>
            <span>Commission</span>
          </div>
          {tiers.map((t, i) => {
            const flags = tierFlags(tiers, i);
            const last = i === tiers.length - 1;
            return (
              <div key={t.key} style={{ display: 'grid', gridTemplateColumns: columns, gap: 8, alignItems: 'center' }}>
                <input aria-label={`Tier ${i + 1} enrolments a month`} inputMode="numeric" autoComplete="off" value={t.enrolments}
                  aria-invalid={flags.enrolments || undefined} onChange={e => set(t.key, { enrolments: e.target.value })} style={box(flags.enrolments)} />
                <span style={{ fontSize: 13, color: HR.muted }}>{last ? 'or more' : ''}</span>
                <div style={{ position: 'relative' }}>
                  <input aria-label={`Tier ${i + 1} commission`} inputMode="decimal" autoComplete="off" value={t.rate}
                    aria-invalid={flags.rate || undefined} onChange={e => set(t.key, { rate: e.target.value })}
                    style={{ ...box(flags.rate), paddingRight: 28 }} />
                  <span aria-hidden style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: isMobile ? 16 : 14, color: HR.muted }}>%</span>
                </div>
                <IconButton icon={faTrash} label={`Remove tier ${i + 1}`} danger isMobile={isMobile} onClick={() => onChange(tiers.filter(x => x.key !== t.key))} />
              </div>
            );
          })}
        </div>
      )}
      <AddButton text="Add tier" isMobile={isMobile} off={full} reason={`Up to ${GROW_LIMITS.tiers} tiers.`}
        onClick={() => onChange([...tiers, { key: newKey(), enrolments: '', rate: '' }])} />
    </div>
  );
}

/** "Salaries come from Payroll…": where the rest of the card's figures are set. */
export function FromLine({ children }: { children: ReactNode }) {
  return <p style={{ margin: 0, fontSize: 13, color: HR.muted, lineHeight: 1.5 }}>{children}</p>;
}
