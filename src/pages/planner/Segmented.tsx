import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { C } from './plannerStyle.js';
import { DAYS } from './timeline.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// Operations Planner pop-ups → one row of equal choices (the one copy — task editor, Details), for ONE choice: the
// chosen one is raised white with bold text. Several on at once is a different look — toggle pills (DaysPicker) — so
// "one of" and "any of" never look alike (UI-CONVENTIONS §4).

export default function Segmented<K extends string | number>({ label, options, isOn, onPick, fit }: {
  label: string; options: { key: K; text: string }[]; isOn: (k: K) => boolean; onPick: (k: K) => void;
  /** As wide as its choices (in a label-left row), not the whole width. */
  fit?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 10, background: '#f1f5f9', width: fit ? 'fit-content' : undefined }}>
      {options.map(o => {
        const on = isOn(o.key);
        return (
          <button key={String(o.key)} type="button" role="radio" aria-checked={on} onClick={() => onPick(o.key)}
            style={{
              flex: fit ? 'none' : 1, minWidth: 0, minHeight: 32, padding: fit ? '0 12px' : '0 6px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, border: 'none', borderRadius: 8,
              background: on ? '#fff' : 'transparent', boxShadow: on ? '0 1px 2px rgba(15,23,42,0.12)' : 'none', color: on ? C.text : C.muted,
              fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
            }}>
            {o.text}
          </button>
        );
      })}
    </div>
  );
}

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
