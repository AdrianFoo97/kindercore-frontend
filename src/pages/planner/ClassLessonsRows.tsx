import { useId, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMinus, faPlus } from '@fortawesome/free-solid-svg-icons';
import { C } from './plannerStyle.js';
import { DayStrip } from './Segmented.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { allClassesState, toggleAllClasses, toggleDay, type PreferredDays } from './preferredDays.js';

// A subject's "Each class" rows: lessons a week and preferred days for each class (FB-121; UI-CONVENTIONS §5
// "Preferred days for a subject"). One component for both editors: the Planner's Details → Subjects and
// Settings → Timetable → Subjects. "All classes" sets each class; there's no value for the subject as a whole.

const head: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: C.muted };
const hint: React.CSSProperties = { margin: 0, fontSize: 12, color: C.muted };

const hasLessons = (v: string | undefined) => { const n = Number(v ?? ''); return (v ?? '').trim() !== '' && Number.isInteger(n) && n > 0; };

export default function ClassLessonsRows({ classes, perClass, onLessons, preferred, onPreferred, max, total, errorFor }: {
  classes: { id: string; name: string }[];
  /** Lessons a week for each class, as typed ('' = none). */
  perClass: Record<string, string>;
  onLessons: (classId: string, value: string) => void;
  preferred: PreferredDays;
  onPreferred: (next: PreferredDays) => void;
  max: number;
  /** The week's total, e.g. "12 lessons · 6 h a week". */
  total: string;
  /** A problem with a class's row, shown under it. */
  errorFor?: (classId: string) => ReactNode;
}) {
  const { isMobile } = useIsMobile();
  const withLessons = classes.filter(c => hasLessons(perClass[c.id])).map(c => c.id);
  const someWithout = withLessons.length < classes.length;
  const whyOff = useId();

  const row = (key: string, name: ReactNode, stepper: ReactNode, strip: ReactNode, under?: ReactNode, first?: boolean) => (
    <div key={key} style={{ borderTop: first ? 'none' : `1px solid ${C.border}`, padding: isMobile ? '12px 0' : '6px 0' }}>
      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 28 }}>
            <span style={{ flex: 1, fontSize: 13, color: C.text }}>{name}</span>{stepper}
          </div>
          {strip}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 112px auto', alignItems: 'center', columnGap: 16, minHeight: 28 }}>
          <span style={{ fontSize: 13, color: C.text, minWidth: 0 }}>{name}</span>
          <div>{stepper}</div>
          {strip}
        </div>
      )}
      {under}
    </div>
  );

  return (
    <div>
      <span style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: '#334155' }}>Each class</span>
      <p style={{ ...hint, marginBottom: 8 }}>Auto-plan tries a class’s preferred days first. None picked means any day.</p>
      {classes.length === 0 ? <p style={hint}>No classes at this branch yet.</p> : (
        <>
          {!isMobile && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 112px auto', columnGap: 16, paddingBottom: 4 }}>
              <span /><span style={head}>Lessons a week</span><span style={{ ...head, width: 156 }}>Preferred days</span>
            </div>
          )}
          {row('all', <span style={{ fontWeight: 600 }}>All classes</span>, null,
            <DayStrip label="All classes: preferred days" wide={isMobile} describedBy={whyOff} off={withLessons.length ? null : 'Give a class lessons first'}
              stateOf={d => allClassesState(preferred, withLessons, d)} onToggle={d => onPreferred(toggleAllClasses(preferred, withLessons, d))} />,
            undefined, isMobile)}
          {classes.map(c => row(c.id, c.name,
            <Stepper label={`${c.name}: lessons a week`} value={perClass[c.id] ?? '0'} max={max} big={isMobile} onChange={v => onLessons(c.id, v)} />,
            <DayStrip label={`${c.name}: preferred days`} wide={isMobile} describedBy={whyOff} off={hasLessons(perClass[c.id]) ? null : `Give ${c.name} lessons first`}
              stateOf={d => ((preferred[c.id] ?? []).includes(d) ? 'on' : 'off')} onToggle={d => onPreferred(toggleDay(preferred, c.id, d))} />,
            errorFor?.(c.id)))}
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: `1px solid ${C.border}`, fontSize: 13, fontWeight: 600, color: C.text, fontVariantNumeric: 'tabular-nums' }}>
            <span>Total</span><span>{total}</span>
          </div>
          {someWithout && <p id={whyOff} style={{ ...hint, marginTop: 8 }}>Days can be picked for a class with lessons.</p>}
        </>
      )}
    </div>
  );
}

/** [−] n [+] — the number can still be typed; − stops at 0 and + at `max`. Kept as typed (a bad value is refused, never changed). */
export function Stepper({ label: name, value, max, onChange, big }: { label: string; value: string; max: number; onChange: (v: string) => void; /** Phone: 44 tall. */ big?: boolean }) {
  const h = big ? 44 : 28;
  const n = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(n);
  const step = (by: number) => onChange(String(Math.min(max, Math.max(0, (valid ? n : 0) + by))));
  const btn = (disabled: boolean): React.CSSProperties => ({ width: h, height: h, border: 'none', background: 'none', color: C.text, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' });
  return (
    <div role="group" aria-label={name} style={{ display: 'inline-flex', alignItems: 'center', border: `1px solid ${C.border}`, borderRadius: 8 }}>
      <button type="button" aria-label="One fewer" disabled={valid && n <= 0} onClick={() => step(-1)} style={btn(valid && n <= 0)}><FontAwesomeIcon icon={faMinus} style={{ fontSize: 10 }} /></button>
      <input aria-label={name} inputMode="numeric" value={value} onChange={e => onChange(e.target.value)}
        style={{ width: 40, height: h, border: 'none', borderLeft: `1px solid ${C.border}`, borderRight: `1px solid ${C.border}`, textAlign: 'center', fontSize: 13, fontVariantNumeric: 'tabular-nums', fontFamily: 'inherit', color: C.text }} />
      <button type="button" aria-label="One more" disabled={valid && n >= max} onClick={() => step(1)} style={btn(valid && n >= max)}><FontAwesomeIcon icon={faPlus} style={{ fontSize: 10 }} /></button>
    </div>
  );
}
