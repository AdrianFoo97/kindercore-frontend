import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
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
