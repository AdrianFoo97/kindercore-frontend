import { useId, type ReactNode } from 'react';
import Segmented from '../../../components/common/Segmented.js';
import { pointsInput } from './PointsFields.js';

// How often one person may nominate under an earning rule, a month (BR-PTS-223, 244; UI-CONVENTIONS §5 "The earning rule
// and reward form, redesigned" → The limit row). Shown only while its switch is on: the form leaves it out when off, and
// keeps what was typed. Also the rule's own "Limit per person" (BR-PTS-286; → Limit per person): how often one person
// may be given it — no switch over it, so it's its own group, labelled at its left.

export type LimitMode = 'set' | 'none';

const WORDS = {
  colleague: { group: 'Limit for nominating a colleague', box: 'Times a month for each colleague', unitEnd: ' for each colleague' },
  self: { group: 'Limit for nominating themselves', box: 'Times a month for themselves', unitEnd: '' },
  person: { group: 'Limit per person', box: 'Times a month for each person', unitEnd: ' for each person' },
} as const;
/** The row starts under the switch's title on a desktop: the track 36 + its gap 12. */
const UNDER_TITLE = 48;
const BOX_WIDTH = 64;
const LABEL_COLOR = '#475569';
/** A group's own label ("Limit per person", as "Nominations"). */
const GROUP_COLOR = '#334155';

/**
 * "Limit · A set number | No limit · [3] times a month for each colleague". "No limit" takes the box and the unit away;
 * the number typed comes back with "A set number". `id`: the row's, for its switch's `aria-controls`.
 */
export default function RequestLimitField({ id, mobile, forWhom, mode, limit, problem, onMode, onLimit }: {
  id: string; mobile: boolean; forWhom: keyof typeof WORDS; mode: LimitMode; limit: string; problem: ReactNode;
  onMode: (mode: LimitMode) => void; onLimit: (limit: string) => void;
}) {
  const problemId = useId();
  const words = WORDS[forWhom];
  const showsProblem = mode === 'set' && !!problem;
  // The unit follows the number as typed: "time a month" at 1, "times a month" otherwise.
  const unit = `${limit.trim() === '1' ? 'time' : 'times'} a month${words.unitEnd}`;
  const choice = (
    <Segmented<LimitMode> label={words.group} fit={!mobile} height={mobile ? 44 : 32} isOn={k => k === mode} onPick={onMode}
      options={[{ key: 'set', text: 'A set number' }, { key: 'none', text: 'No limit' }]} />
  );
  const amount = mode === 'set' && (
    <>
      <input className="pts-input" type="text" inputMode="numeric" value={limit} onChange={e => onLimit(e.target.value)}
        aria-label={words.box} aria-invalid={showsProblem} aria-describedby={showsProblem ? problemId : undefined}
        style={{ ...pointsInput(mobile), width: BOX_WIDTH, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }} />
      <span style={{ fontSize: mobile ? 15 : 13, color: LABEL_COLOR }}>{unit}</span>
    </>
  );
  const problemLine = showsProblem && <div id={problemId} style={{ display: 'flex', marginTop: 4 }}>{problem}</div>;

  // The rule's own limit is a group of its own, labelled like "Nominations"; a nomination's sits under its switch.
  const own = forWhom === 'person';
  const label = own ? words.group : 'Limit';
  if (mobile) {
    return (
      <div id={id}>
        <span aria-hidden style={{ display: 'block', fontSize: 13, fontWeight: 600, color: own ? GROUP_COLOR : LABEL_COLOR }}>{label}</span>
        <div style={{ marginTop: 4 }}>{choice}</div>
        {amount && <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>{amount}</div>}
        {problemLine}
      </div>
    );
  }
  // Two lines, both under the switch's title: "Limit" and the choice, then the number (only for "A set number").
  return (
    <div id={id} style={{ paddingLeft: own ? 0 : UNDER_TITLE }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: own ? 12 : 8 }}>
        <span aria-hidden style={{ fontSize: 13, fontWeight: own ? 600 : 500, color: own ? GROUP_COLOR : LABEL_COLOR }}>{label}</span>
        {choice}
      </div>
      {amount && <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>{amount}</div>}
      {problemLine}
    </div>
  );
}
