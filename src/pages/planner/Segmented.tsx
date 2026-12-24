import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faMinus } from '@fortawesome/free-solid-svg-icons';
import { C } from './plannerStyle.js';
import { DAYS } from './timeline.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// The one-choice row moved to components/common/Segmented (shared); re-exported here for the Planner.
export { default } from '../../components/common/Segmented.js';

/** Mon–Fri, several can be on: toggle pills (like the toolbar filters) — the ✓ and colour both say "on". */
export function DaysPicker({ label, days, onChange }: { label: string; days: number[]; onChange: (days: number[]) => void }) {
  const { isMobile } = useIsMobile();
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', gap: isMobile ? 4 : 6, flexWrap: isMobile ? 'nowrap' : 'wrap' }}>
      {DAYS.map((d, i) => {
        const on = days.includes(i);
        return (
          <button key={d} type="button" aria-pressed={on} onClick={() => onChange(on ? days.filter(x => x !== i) : [...days, i].sort())}
            style={{
              flex: isMobile ? 1 : 'none', minWidth: 0, minHeight: isMobile ? 44 : 32, padding: isMobile ? '0 4px' : '0 12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              borderRadius: 999, border: `1px solid ${on ? '#5a67d8' : '#e2e8f0'}`, background: on ? '#eef2ff' : '#fff', color: on ? '#4338ca' : '#475569',
              fontSize: 13, fontWeight: on ? 600 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
            }}>
            {on && <FontAwesomeIcon icon={faCheck} aria-hidden style={{ fontSize: 10 }} />}
            {d.slice(0, 3)}
          </button>
        );
      })}
    </div>
  );
}

export type DayState = 'on' | 'off' | 'mixed';

/**
 * The per-row form of DaysPicker on a phone, for a list of classes (a subject's preferred days, UI-CONVENTIONS §5): five
 * buttons across the row, 44 tall, "Mon"…"Fri", filled with a tick when on. `mixed` (a dash) only on an "All classes"
 * row. `off` (a reason): shown and dimmed, never hidden — a day kept from before still shows as kept. The desktop
 * draws a table of boxes instead.
 */
export function DayStrip({ label, stateOf, onToggle, off, describedBy }: {
  label: string; stateOf: (day: number) => DayState; onToggle: (day: number) => void;
  /** Why it can't be changed now (its tooltip), e.g. "Give N1 lessons first". */
  off?: string | null;
  /** While off: the visible line that says why (read out with the strip). */
  describedBy?: string;
}) {
  return (
    <div role="group" aria-label={label} title={off ?? undefined} aria-describedby={off ? describedBy : undefined} style={{ display: 'flex', gap: 4, width: '100%' }}>
      {DAYS.map((d, i) => {
        const state = stateOf(i);
        const look = off
          ? (state === 'off' ? { background: '#f8fafc', border: C.border, color: C.muted } : { background: '#cbd5e1', border: '#cbd5e1', color: '#334155' })
          : state === 'on' ? { background: C.primary, border: C.primary, color: '#fff' }
          : state === 'mixed' ? { background: C.primaryLight, border: C.primary, color: '#4338ca' }
          : { background: '#fff', border: C.border, color: '#475569' };
        return (
          <button key={d} type="button" aria-label={d} aria-pressed={state === 'mixed' ? 'mixed' : state === 'on'} aria-disabled={off ? true : undefined}
            onClick={() => { if (!off) onToggle(i); }}
            style={{
              flex: 1, minWidth: 0, height: 44, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4,
              border: `1px solid ${look.border}`, background: look.background, color: look.color,
              fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer',
            }}>
            {state !== 'off' && <FontAwesomeIcon icon={state === 'mixed' ? faMinus : faCheck} aria-hidden style={{ fontSize: 10 }} />}
            {d.slice(0, 3)}
          </button>
        );
      })}
    </div>
  );
}
