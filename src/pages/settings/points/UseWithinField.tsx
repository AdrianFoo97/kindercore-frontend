import { useId, type ReactNode } from 'react';
import Segmented from '../../../components/common/Segmented.js';
import { POINTS_LIMITS } from '../../../api/points.js';
import { pointsInput } from './PointsFields.js';

// A reward's "Use within" (points-rewards.md): no limit (the default), or a number of days after it's received —
// delivering copies the last day onto it, so changing this later never moves one already received.

export type UseWithinMode = 'none' | 'set';

const BOX_WIDTH = 80;
const LABEL_COLOR = '#475569';

/** What's wrong with the typed days, or null. Reads what was typed; never changes it. */
export function useWithinProblem(text: string): string | null {
  const t = text.trim();
  if (t === '') return 'Enter the days.';
  if (!/^\d+$/.test(t)) return 'Use a whole number.';
  const n = Number(t);
  return n < POINTS_LIMITS.useWithinMin || n > POINTS_LIMITS.useWithinMax
    ? `Use ${POINTS_LIMITS.useWithinMin} to ${POINTS_LIMITS.useWithinMax.toLocaleString('en-MY')}.` : null;
}

/** "Use within · No limit | A set number · [90] days after it's received". */
export default function UseWithinField({ mobile, mode, days, problem, note, onMode, onDays }: {
  mobile: boolean; mode: UseWithinMode; days: string; problem: ReactNode; onMode: (mode: UseWithinMode) => void; onDays: (days: string) => void;
  /** Grey, under it: why it doesn't apply now (its value is kept). */
  note?: string;
}) {
  const labelId = useId();
  const problemId = useId();
  const showsProblem = mode === 'set' && !!problem;
  return (
    <div role="group" aria-labelledby={labelId}>
      <span id={labelId} style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: '#334155' }}>Use within</span>
      <Segmented<UseWithinMode> label="Use within" fit={!mobile} height={mobile ? 44 : 32} isOn={k => k === mode} onPick={onMode}
        options={[{ key: 'set', text: 'A set number' }, { key: 'none', text: 'No limit' }]} />
      {mode === 'set' && (
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <input className="pts-input" type="text" inputMode="numeric" value={days} onChange={e => onDays(e.target.value)}
            aria-label="Days after it’s received" aria-invalid={showsProblem && days.trim() !== ''} aria-describedby={showsProblem ? problemId : undefined}
            style={{ ...pointsInput(mobile), width: BOX_WIDTH, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }} />
          <span style={{ fontSize: mobile ? 15 : 13, color: LABEL_COLOR }}>{days.trim() === '1' ? 'day' : 'days'} after it’s received</span>
        </div>
      )}
      {showsProblem && <div id={problemId} style={{ display: 'flex', marginTop: 4 }}>{problem}</div>}
      {note && <span style={{ display: 'block', marginTop: 4, fontSize: 12, color: '#64748b' }}>{note}</span>}
    </div>
  );
}
