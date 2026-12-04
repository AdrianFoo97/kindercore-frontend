// An event's preparation stage (BR-EV-40; design: stage meter): one short bar per stage, filled up to the current one,
// then its name — how far along, scannable down a column. Each stage has its own colour, by its place in the school's
// list (user, 2026-12-03: "every stage should have different color", "just like previous design"), on the filled bars
// only — the name is plain text, so a stage never reads as a warning next to a clash mark (user, 2026-12-03: redesign Q3).
// "Completed" (past) is green, no bars. More than six stages: "3/8" instead of bars. The name stays on one line — cut
// with "…", the whole name on hover and for screen readers.

import { SR_ONLY } from '../../utils/srOnly.js';

/** One colour per place in the list (AA on white); past the end it starts again. */
const STAGE_COLOURS = ['#1d4ed8', '#6d28d9', '#c2410c', '#be185d', '#0e7490', '#a16207'] as const;
const COMPLETED = '#047857';
const MAX_SEGMENTS = 6;

/** The colour of the stage at place `at` (1 = first) in the list. */
export const stageColour = (at: number) => STAGE_COLOURS[(at - 1) % STAGE_COLOURS.length];

/**
 * The bars alone: one 10×4 segment per stage, filled up to `at` in that stage's colour — what Settings → Event stages
 * shows beside each stage, so the list carries the colours seen on the events pages. More than six: "3/8".
 */
export function StageBars({ at, of }: { at: number; of: number }) {
  if (of > MAX_SEGMENTS) return <span aria-hidden style={{ fontSize: 12, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>{at}/{of}</span>;
  const colour = stageColour(at);
  return (
    <span aria-hidden style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }}>
      {Array.from({ length: of }, (_, i) => <span key={i} style={{ width: 10, height: 4, borderRadius: 2, background: i < at ? colour : '#e2e8f0' }} />)}
    </span>
  );
}

export default function StageMeter({ stage, position }: {
  stage: string;
  /** Where it is in the list — null once past ("Completed") or when it isn't in the list any more. */
  position: { at: number; of: number } | null;
}) {
  const completed = !position && stage === 'Completed';
  const colour = completed ? COMPLETED : position ? stageColour(position.at) : '#334155';
  const segments = position && position.of <= MAX_SEGMENTS ? position.of : 0;
  const spoken = position ? `Stage ${position.at} of ${position.of}: ${stage}` : stage;
  return (
    <span title={stage} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, maxWidth: '100%' }}>
      <span style={SR_ONLY}>{spoken}</span>
      {position && segments > 0 && (
        <span aria-hidden style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }}>
          {Array.from({ length: segments }, (_, i) => (
            <span key={i} style={{ width: 10, height: 4, borderRadius: 2, background: i < position.at ? colour : '#e2e8f0' }} />
          ))}
        </span>
      )}
      {position && segments === 0 && <span aria-hidden style={{ fontSize: 12, color: '#64748b', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{position.at}/{position.of}</span>}
      <span aria-hidden style={{
        fontSize: 13, fontWeight: 600, color: completed ? COMPLETED : '#334155',
        minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      }}>{stage}</span>
    </span>
  );
}
