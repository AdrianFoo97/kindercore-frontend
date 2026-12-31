import type { CSSProperties, ReactNode } from 'react';
import { countChanges, hasChanges, rowLabel, type CompareRow, type CompareStep } from './sopStepCompare.js';
import type { ReviewComment } from '../../api/sop-revisions.js';
import { rowComment } from './reviewComments.js';
import StepFeedback from './StepFeedback.js';
import { StaffNote } from '../../components/common/StaffRowList.js';
import { STAFF, STAFF_STATUS } from '../../components/common/staffTheme.js';

/** The table's words and tags: the admin review's, or the staff app's (`look="staff"`: plum / ink / dusk, staff pills). */
type Palette = {
  text: string; body: string; muted: string; border: string; divider: string;
  removed: string; removedBg: string; changed: string; mark: string;
  tone: Record<string, { fg: string; bg: string }>;
  /** Which look: the admin review's (small-caps labels, amber notes, italics) or the staff app's (labels as typed). */
  look: 'admin' | 'staff';
};
const ADMIN_TONES = {
  added: { fg: '#047857', bg: '#ecfdf5' }, removed: { fg: '#b91c1c', bg: '#fef2f2' }, changed: { fg: '#b45309', bg: '#fffbeb' }, moved: { fg: '#1d4ed8', bg: '#eff6ff' },
};
const ADMIN: Palette = {
  text: '#0f172a', body: '#334155', muted: '#64748b', border: '#e2e8f0', divider: '#f1f5f9',
  removed: ADMIN_TONES.removed.fg, removedBg: ADMIN_TONES.removed.bg, changed: ADMIN_TONES.changed.fg, mark: '#fde68a',
  tone: {
    Added: ADMIN_TONES.added, Removed: ADMIN_TONES.removed, Changed: ADMIN_TONES.changed,
    'Moved to another section': ADMIN_TONES.changed, Moved: ADMIN_TONES.moved,
  },
  look: 'admin',
};
// The staff tags (AUDIT page 10): Added done, Changed / moved moving, Removed off — the words always shown.
const STAFF_LOOK: Palette = {
  text: STAFF.plum, body: STAFF.ink, muted: STAFF.dusk, border: STAFF.hairline, divider: STAFF.hairline,
  removed: STAFF.errorText, removedBg: STAFF.errorBg, changed: STAFF.violetText, mark: STAFF.lilac,
  tone: {
    Added: STAFF_STATUS.done, Removed: STAFF_STATUS.off, Changed: STAFF_STATUS.moving,
    'Moved to another section': STAFF_STATUS.moving, Moved: STAFF_STATUS.moving,
  },
  look: 'staff',
};
const isAdmin = (P: Palette) => P.look === 'admin';
const capsLabel = (P: Palette): CSSProperties => (isAdmin(P)
  ? { fontSize: 11, fontWeight: 700, color: P.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }
  : { fontSize: 13, fontWeight: 700, color: P.muted });

interface Props<A extends CompareStep> {
  rows: CompareRow<A>[];
  beforeLabel?: string;
  afterLabel: string;
  isMobile: boolean;
  /** Buttons for a step in the suggestion (edit, comment, …) — reviewer only. */
  renderActions?: (step: A) => ReactNode;
  /** Something under a step in the suggestion (the reviewer's comment box). */
  renderBelow?: (step: A) => ReactNode;
  /** A supervisor's step comments, each shown under the step it's about. */
  notes?: ReviewComment[] | null;
  notesLabel?: string;
  /** The staff app's look: no box of its own (it sits in the page's card), no caps, staff tags; the summary is the caller's. */
  look?: 'staff';
}

/** "1 changed · 2 added", or that nothing changed — the table's own line, or (staff) beside the section's heading. */
export function compareSummary(rows: CompareRow[]): string {
  const c = countChanges(rows);
  return hasChanges(rows)
    ? [c.changed && `${c.changed} changed`, c.added && `${c.added} added`, c.removed && `${c.removed} removed`, c.moved && `${c.moved} moved`].filter(Boolean).join(' · ')
    : 'No changes to the steps.';
}

/**
 * The current guide and the suggested version side by side, one row per
 * step. Changes are marked in colour AND words; unchanged steps are quiet,
 * so the guide reads in full while the changes stand out. On a phone each
 * row stacks Before above After.
 */
export default function StepCompareTable<A extends CompareStep>({ rows, beforeLabel = 'Current guide', afterLabel, isMobile, renderActions, renderBelow, notes, notesLabel, look }: Props<A>) {
  const staff = look === 'staff';
  const P = staff ? STAFF_LOOK : ADMIN;
  const withActions = !!renderActions;
  let lastSection = '';

  return (
    <div>
      {!staff && <p style={{ margin: '0 0 12px', fontSize: 13, color: P.muted }}>{compareSummary(rows)}</p>}
      <div style={staff ? undefined : { background: '#fff', border: `1px solid ${P.border}`, borderRadius: 14, overflow: 'hidden' }}>
        {!isMobile && (
          <div style={{ ...gridRow(withActions), ...(staff ? { padding: '12px 16px' } : { background: P.divider }), ...capsLabel(P) }}>
            <div>{beforeLabel}</div><div>{afterLabel}</div>{withActions && <div />}
          </div>
        )}
        {rows.map((r, idx) => {
          const section = (r.after ?? r.before)!.section;
          const header = section !== lastSection;
          lastSection = section;
          return (
            <div key={idx}>
              {header && (
                <div style={{ padding: staff ? '16px 16px 8px' : '12px 16px 4px', ...(staff ? capsLabel(P) : { fontSize: 12, fontWeight: 700, color: P.muted, textTransform: 'uppercase', letterSpacing: '0.04em' }), borderTop: idx || (staff && !isMobile) ? `1px solid ${P.border}` : 'none' }}>
                  {section}
                </div>
              )}
              {isMobile
                ? <MobileRow P={P} r={r} beforeLabel={beforeLabel} afterLabel={afterLabel} renderActions={renderActions} renderBelow={renderBelow} note={rowComment(notes ?? null, r)} notesLabel={notesLabel} />
                : <DesktopRow P={P} r={r} withActions={withActions} renderActions={renderActions} renderBelow={renderBelow} note={rowComment(notes ?? null, r)} notesLabel={notesLabel} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function gridRow(withActions: boolean): CSSProperties {
  return { display: 'grid', gridTemplateColumns: `minmax(0, 1fr) minmax(0, 1fr)${withActions ? ' auto' : ''}`, gap: 16, padding: '10px 16px', alignItems: 'start' };
}

interface RowProps<A extends CompareStep> {
  P: Palette;
  r: CompareRow<A>;
  renderActions?: (step: A) => ReactNode;
  renderBelow?: (step: A) => ReactNode;
  note: string | null;
  notesLabel?: string;
}

function DesktopRow<A extends CompareStep>({ P, r, withActions, renderActions, renderBelow, note, notesLabel }: RowProps<A> & { withActions: boolean }) {
  const below = r.after && renderBelow?.(r.after);
  return (
    <div style={{ borderTop: `1px solid ${P.divider}` }}>
      <div style={gridRow(withActions)}>
        <StepCell P={P} r={r} side="before" />
        <StepCell P={P} r={r} side="after" />
        {withActions && <div style={{ display: 'flex', gap: 4 }}>{r.after && renderActions?.(r.after)}</div>}
      </div>
      {note && <div style={{ padding: '0 16px 12px' }}><RowNote P={P} note={note} label={notesLabel} /></div>}
      {below && <div style={{ padding: '0 16px 12px', marginLeft: '50%' }}>{below}</div>}
    </div>
  );
}

function MobileRow<A extends CompareStep>({ P, r, beforeLabel, afterLabel, renderActions, renderBelow, note, notesLabel }: RowProps<A> & { beforeLabel: string; afterLabel: string }) {
  const changed = r.kind !== 'same' || r.moved;
  const sideLabel = (text: string) => <div style={{ ...capsLabel(P), margin: '0 0 4px' }}>{text}</div>;
  return (
    <div style={{ borderTop: `1px solid ${P.divider}`, padding: '12px 16px', display: 'grid', gap: 10 }}>
      {/* An unchanged step is shown once; a change shows both versions. */}
      {changed && r.before && <div>{r.kind !== 'changed' && sideLabel(beforeLabel)}<StepCell P={P} r={r} side="before" /></div>}
      {r.after && <div>{changed && r.kind !== 'changed' && sideLabel(afterLabel)}<StepCell P={P} r={r} side="after" /></div>}
      {note && <RowNote P={P} note={note} label={notesLabel} />}
      {r.after && renderActions && <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>{renderActions(r.after)}</div>}
      {r.after && renderBelow?.(r.after)}
    </div>
  );
}

/** A supervisor's comment under its step: the admin's amber note, or (staff) the lilac row note — no live region, the page is read, not announced. */
function RowNote({ P, note, label = 'To change' }: { P: Palette; note: string; label?: string }) {
  if (isAdmin(P)) return <StepFeedback comment={note} label={label} />;
  return <StaffNote><strong style={{ fontWeight: 700 }}>{label}:</strong> {note}</StaffNote>;
}

/**
 * One version of a step: number, title, details. On a changed row the old
 * wording is struck through in red ("Was") and the new wording highlighted
 * ("Now"), so the reviewer sees what it said before, not only the result.
 */
function StepCell({ P, r, side }: { P: Palette; r: CompareRow; side: 'before' | 'after' }) {
  const step = side === 'before' ? r.before : r.after;
  if (!step) {
    return <div style={{ fontSize: 13, color: P.muted, fontStyle: isAdmin(P) ? 'italic' : 'normal', paddingTop: 2 }}>{side === 'before' ? 'Not in the current guide' : 'Removed in this version'}</div>;
  }
  const was = side === 'before';
  const label = rowLabel(r);
  const tone = label ? P.tone[label] : null;
  const removed = r.kind === 'removed';
  const added = r.kind === 'added';
  const quiet = r.kind === 'same' && !r.moved;
  // Which side carries the coloured box and the label chip.
  const boxed = (added && !was) || (removed && was);
  const showChip = !!tone && (removed ? was : !was);
  const tag = r.kind === 'changed' ? (was ? 'Was' : 'Now') : null;
  const mark = (on: boolean): CSSProperties => (!on ? {} : was
    ? { background: P.removedBg, color: P.removed, textDecoration: 'line-through', borderRadius: 3, padding: '0 2px' }
    : { background: P.mark, borderRadius: 3, padding: '0 2px' });
  const number = was ? r.beforeNumber : r.afterNumber;
  const lines = (step.detail ?? '').split('\n').map(l => l.trim()).filter(Boolean);

  return (
    <div style={{ minWidth: 0, padding: boxed ? '6px 10px' : 0, borderRadius: 8, background: boxed && tone ? tone.bg : 'transparent' }}>
      {(showChip || tag) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          {tag && <span style={isAdmin(P)
            ? { fontSize: 11, fontWeight: 700, color: was ? P.removed : P.changed, textTransform: 'uppercase', letterSpacing: '0.04em' }
            : { fontSize: 13, fontWeight: 700, color: was ? P.removed : P.changed }}>{tag}</span>}
          {showChip && tone && (
            <span style={isAdmin(P)
              ? { padding: '1px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, color: tone.fg, background: boxed ? '#fff' : tone.bg }
              : { padding: '2px 10px', borderRadius: 999, fontSize: 13, fontWeight: 700, color: tone.fg, background: boxed ? '#fff' : tone.bg }}>{label}</span>
          )}
        </div>
      )}
      <div style={{ fontSize: 14, fontWeight: 600, color: quiet ? P.muted : P.text, lineHeight: 1.45, overflowWrap: 'anywhere', textDecoration: removed ? 'line-through' : 'none' }}>
        <span style={{ color: P.muted, fontWeight: 600, marginRight: 6 }}>{number}.</span>
        <span style={mark(r.titleChanged)}>{step.title}</span>
      </div>
      {r.sectionChanged && (
        <div style={{ fontSize: 12, color: was ? P.removed : P.changed, marginTop: 2 }}>Section: {step.section}</div>
      )}
      {lines.length > 0 ? (
        <div style={{ marginTop: 4, fontSize: 13, color: quiet ? P.muted : P.body, lineHeight: 1.5, overflowWrap: 'anywhere', textDecoration: removed ? 'line-through' : 'none' }}>
          <span style={mark(r.detailChanged)}>{lines.join(' · ')}</span>
        </div>
      ) : r.detailChanged && (
        // Details added or removed: say so on the empty side, so the change reads from both.
        <div style={{ marginTop: 4, fontSize: 12.5, color: P.muted, fontStyle: isAdmin(P) ? 'italic' : 'normal' }}>No details</div>
      )}
    </div>
  );
}
