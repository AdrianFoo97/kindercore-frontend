import { useId } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { clock } from '../planner/timeline.js';
import { DAY_SHORT, NO_HOURS_TEXT, hoursDraftProblem, timeOptionsFor, type HoursDraft } from './branchHours.js';

// A branch's opening hours inside the Add / Edit branch pop-up (BR-BRANCH-3..8). Controlled: the pop-up keeps the
// draft. Nothing is changed silently — turning hours off and on again brings back what was picked, and the problem
// (if any) is shown in words while Add / Done stays off.

const C = { text: '#0f172a', label: '#334155', muted: '#64748b', border: '#e2e8f0', accent: '#5a67d8', accentLight: '#eef2ff', red: '#b91c1c' };
const WEEKEND = [5, 6];

export default function OpeningHoursFields({ value, onChange }: { value: HoursDraft; onChange: (next: HoursDraft) => void }) {
  const { isMobile } = useIsMobile();
  const id = useId();
  const set = (patch: Partial<HoursDraft>) => onChange({ ...value, ...patch });
  const problem = hoursDraftProblem(value);
  const target = isMobile ? 44 : 32;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: C.text, cursor: 'pointer', minHeight: isMobile ? 44 : 28 }}>
        <input type="checkbox" checked={value.on} onChange={e => set({ on: e.target.checked })} style={{ width: 16, height: 16, margin: 0 }} />
        Set opening hours
      </label>
      {!value.on ? (
        <p style={{ margin: '-8px 0 0 24px', fontSize: 12, color: C.muted }}>{NO_HOURS_TEXT}</p>
      ) : (
        <>
          <div>
            <span id={`${id}-days`} style={labelStyle}>Days</span>
            <div role="group" aria-labelledby={`${id}-days`} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))', gap: 8 }}>
              {DAY_SHORT.map((d, day) => {
                const on = value.days.includes(day);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => set({ days: on ? value.days.filter(x => x !== day) : [...value.days, day] })}
                    style={{ minHeight: target, padding: '0 8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 8, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
                      border: `1px solid ${on ? C.accent : C.border}`, background: on ? C.accentLight : '#fff', color: on ? C.accent : C.muted }}>
                    {on && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 10 }} />}{d}
                  </button>
                );
              })}
            </div>
            {value.days.some(d => WEEKEND.includes(d)) && (
              <p style={{ margin: '8px 0 0', fontSize: 12, color: C.muted }}>Saturday and Sunday are saved, but the planner covers Monday to Friday only.</p>
            )}
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <TimeField id={`${id}-open`} label="Opens" value={value.open} height={target} onChange={open => set({ open })} />
            <TimeField id={`${id}-close`} label="Closes" value={value.close} height={target} onChange={close => set({ close })} />
          </div>
          <p style={{ margin: 0, fontSize: 12, color: C.muted }}>Include early drop-off and day care — nothing is planned outside these hours.</p>
          {problem && <p role="alert" style={{ margin: 0, fontSize: 12, color: C.red }}>{problem}</p>}
        </>
      )}
    </div>
  );
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: C.label, marginBottom: 4 };

function TimeField({ id, label, value, height, onChange }: { id: string; label: string; value: number; height: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label htmlFor={id} style={labelStyle}>{label}</label>
      <select id={id} value={value} onChange={e => onChange(Number(e.target.value))}
        style={{ minHeight: height, minWidth: 120, padding: '0 8px', fontSize: 13, border: '1px solid #cbd5e1', borderRadius: 8, fontFamily: 'inherit', background: '#fff', color: C.text }}>
        {timeOptionsFor(value).map(t => <option key={t} value={t}>{clock(t)}</option>)}
      </select>
    </div>
  );
}
