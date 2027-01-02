import { useId, type ReactNode } from 'react';
import Segmented from '../../../components/common/Segmented.js';
import { pointsInput } from './PointsFields.js';

// How often one person may nominate under an earning rule, a month (BR-PTS-223, 244; UI-CONVENTIONS §5 "Rule form, v2" →
// Limit row). Shown only while its switch is on: the form leaves it out when off, and keeps what was typed. Also the
// rule's own "Limit per person" (BR-PTS-286): how often one person may be given it — no switch over it, so it keeps its
// own field label above the row.

export type LimitMode = 'set' | 'none';

const WORDS = {
  colleague: { group: 'Limit for nominating a colleague', box: 'Times a month for each colleague', unit: 'a month per colleague' },
  self: { group: 'Limit for nominating themselves', box: 'Times a month for themselves', unit: 'a month' },
  person: { group: 'Limit per person', box: 'Times a month for each person', unit: 'a month' },
} as const;
/** A nomination's row starts under its switch's title on a desktop: the track 36 + its gap 12. */
const UNDER_TITLE = 48;
const BOX_WIDTH = 64;
const UNIT_COLOR = '#475569';
/** "Limit per person"'s field label, as the form's other labels. */
const LABEL_COLOR = '#334155';

/**
 * One line, read as a sentence: "Up to · No limit  [3]  a month per colleague". "No limit" takes the box and the unit away;
 * the number typed comes back with "Up to". `id`: the row's, for its switch's `aria-controls`.
 */
export default function RequestLimitField({ id, mobile, forWhom, mode, limit, problem, onMode, onLimit }: {
  id: string; mobile: boolean; forWhom: keyof typeof WORDS; mode: LimitMode; limit: string; problem: ReactNode;
  onMode: (mode: LimitMode) => void; onLimit: (limit: string) => void;
}) {
  const problemId = useId();
  const words = WORDS[forWhom];
  const showsProblem = mode === 'set' && !!problem;
  const own = forWhom === 'person';
  const choice = (
    <Segmented<LimitMode> label={words.group} fit={!mobile} height={mobile ? 44 : 32} isOn={k => k === mode} onPick={onMode}
      options={[{ key: 'set', text: 'Up to' }, { key: 'none', text: 'No limit' }]} />
  );
  const amount = mode === 'set' && (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <input className="pts-input" type="text" inputMode="numeric" value={limit} onChange={e => onLimit(e.target.value)}
        aria-label={words.box} aria-invalid={showsProblem} aria-describedby={showsProblem ? problemId : undefined}
        style={{ ...pointsInput(mobile), width: BOX_WIDTH, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }} />
      <span style={{ fontSize: mobile ? 15 : 13, color: UNIT_COLOR, whiteSpace: 'nowrap' }}>{words.unit}</span>
    </span>
  );
  const problemLine = showsProblem && <div id={problemId} style={{ display: 'flex', marginTop: 4 }}>{problem}</div>;
  const label = own && (
    <span aria-hidden style={{ display: 'block', marginBottom: mobile ? 4 : 8, fontSize: 13, fontWeight: 600, color: LABEL_COLOR }}>{words.group}</span>
  );

  if (mobile) {
    return (
      <div id={id}>
        {label}
        {choice}
        {amount && <div style={{ marginTop: 8 }}>{amount}</div>}
        {problemLine}
      </div>
    );
  }
  return (
    <div id={id} style={{ paddingLeft: own ? 0 : UNDER_TITLE }}>
      {label}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {choice}
        {amount}
      </div>
      {problemLine}
    </div>
  );
}
