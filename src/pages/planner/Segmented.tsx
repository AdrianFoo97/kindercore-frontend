import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { C } from './plannerStyle.js';
import { DAYS } from './timeline.js';

// Operations Planner pop-ups → one row of equal choices (the one copy — task
// editor, Details). One choice, or several with `multi`: the chosen ones are
// raised white with bold text, plus a ✓ when several can be on — never colour
// alone.

export default function Segmented<K extends string | number>({ label, options, isOn, onPick, multi }: {
  label: string; options: { key: K; text: string; dot?: string }[]; isOn: (k: K) => boolean; onPick: (k: K) => void; multi?: boolean;
}) {
  return (
    <div role={multi ? 'group' : 'radiogroup'} aria-label={label} style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 10, background: '#f1f5f9' }}>
      {options.map(o => {
        const on = isOn(o.key);
        return (
          <button key={String(o.key)} type="button" role={multi ? undefined : 'radio'} aria-checked={multi ? undefined : on} aria-pressed={multi ? on : undefined} onClick={() => onPick(o.key)}
            style={{
              flex: 1, minWidth: 0, minHeight: 32, padding: '0 6px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, border: 'none', borderRadius: 8,
              background: on ? '#fff' : 'transparent', boxShadow: on ? '0 1px 2px rgba(15,23,42,0.12)' : 'none', color: on ? C.text : C.muted,
              fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
            }}>
            {o.dot && <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: o.dot, flexShrink: 0 }} />}
            {multi && on && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 10, color: C.primary }} />}
            {o.text}
          </button>
        );
      })}
    </div>
  );
}

/** Mon–Fri, several can be on. */
export function DaysPicker({ label, days, onChange }: { label: string; days: number[]; onChange: (days: number[]) => void }) {
  return (
    <Segmented label={label} multi options={DAYS.map((d, i) => ({ key: i, text: d.slice(0, 3) }))} isOn={i => days.includes(i)}
      onPick={i => onChange(days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort())} />
  );
}
