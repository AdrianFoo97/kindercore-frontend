import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrash, faXmark } from '@fortawesome/free-solid-svg-icons';
import { clock } from './timeline.js';
import { C, DURATION_OPTIONS, TASK_CATS_GLOBAL, TASK_COLORS_GLOBAL, inputStyle, selectStyle } from './plannerStyle.js';
import { howOftenText, taskFormProblem, type TaskForm } from './taskRules.js';
import { DEFAULT_TASK_ICON, TASK_ICONS } from './taskIcons.js';

// Operations Planner → add a task, or edit one: what it is (name, length,
// category) and how it's planned — how many times a week, on which days,
// whether every teacher needs it, whether it counts as working time, and
// whether Auto-plan plans it.

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
/** Time-window choices: 6 AM – 9 PM, every half hour. */
const WINDOW_TIMES = Array.from({ length: 31 }, (_, i) => 6 * 60 + i * 30);
/** At most this many windows (the server allows the same). */
const MAX_WINDOWS = 5;
const label: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: C.muted, marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: 0.5 };

export default function EditTaskModal({ task, onClose, onSave, onDelete }: {
  /** No id → a new task. */
  task: { id?: string } & TaskForm;
  onClose: () => void;
  onSave: (data: TaskForm & { color: string; timesPerWeek: number | null }) => void;
  onDelete?: () => void;
}) {
  const isNew = !task.id;
  const [f, setF] = useState<TaskForm>(task);
  const [perDayText, setPerDayText] = useState(String(task.timesPerDay ?? 1));
  // A new break doesn't count as working time — until the box is changed by hand.
  const [workTouched, setWorkTouched] = useState(!isNew);
  const problem = taskFormProblem(f, perDayText);
  const save = () => {
    if (problem) return;
    onSave({ ...f, name: f.name.trim(), timesPerDay: f.counted ? Number(perDayText) : null, timesPerWeek: f.counted && f.daysAWeek ? f.daysAWeek : null, color: TASK_COLORS_GLOBAL[f.category] || '#6b7280' });
  };
  const set = (patch: Partial<TaskForm>) => setF(prev => ({ ...prev, ...patch }));

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.35)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={isNew ? 'New task' : 'Edit task'} style={{ width: 440, maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', background: C.card, borderRadius: 14, boxShadow: '0 12px 40px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{isNew ? 'New task' : 'Edit task'}</span>
          <button aria-label="Close" title="Close" onClick={onClose} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', color: C.muted, width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FontAwesomeIcon icon={faXmark} style={{ fontSize: 12 }} />
          </button>
        </div>

        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label htmlFor="task-name" style={label}>Name</label>
              <input id="task-name" autoFocus placeholder="e.g. Lunch break" style={{ ...inputStyle, padding: '10px 12px', fontSize: 14 }} value={f.name} onChange={e => set({ name: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') onClose(); }} />
            </div>
            <div style={{ width: 120 }}>
              <label htmlFor="task-length" style={label}>Duration</label>
              <select id="task-length" style={{ ...selectStyle, height: 42 }} value={f.defaultDuration} onChange={e => set({ defaultDuration: Number(e.target.value) })}>
                {DURATION_OPTIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
          </div>

          <div>
            <span style={label}>Category</span>
            <div style={{ display: 'flex', gap: 6 }}>
              {TASK_CATS_GLOBAL.map(c => (
                <button key={c} type="button" aria-pressed={f.category === c}
                  onClick={() => set({ category: c, ...(workTouched ? {} : { usesWorkTime: c !== 'BREAK' }) })}
                  style={{
                    flex: 1, padding: '8px 4px', fontSize: 11, fontWeight: 600, borderRadius: 8, border: f.category === c ? 'none' : `1.5px solid ${C.border}`,
                    cursor: 'pointer', textTransform: 'capitalize', background: f.category === c ? (TASK_COLORS_GLOBAL[c] || C.primary) : C.card, color: f.category === c ? '#fff' : C.muted,
                  }}>{c.toLowerCase()}</button>
              ))}
            </div>
          </div>

          <div>
            <span style={label}>Days</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {DAY_SHORT.map((d, i) => {
                const on = f.days.includes(i);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => set({ days: on ? f.days.filter(x => x !== i) : [...f.days, i].sort() })}
                    style={{ flex: 1, minHeight: 36, fontSize: 12, fontWeight: 700, borderRadius: 8, border: on ? 'none' : `1.5px solid ${C.border}`, background: on ? C.primary : C.card, color: on ? '#fff' : C.muted, cursor: 'pointer' }}>
                    {d}
                  </button>
                );
              })}
            </div>
          </div>

          {/* When in the day — one or more windows (e.g. lunch 11 AM–3 PM). None = any time. */}
          <div>
            <span style={label}>Allowed times</span>
            {f.timeWindows.length === 0 && <span style={{ display: 'block', fontSize: 13, color: C.muted, marginBottom: 6 }}>Any time of the working day.</span>}
            {f.timeWindows.map((w, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <select aria-label="From" value={w.start} onChange={e => set({ timeWindows: f.timeWindows.map((x, j) => (j === i ? { ...x, start: Number(e.target.value) } : x)) })} style={{ ...selectStyle, width: 120, height: 36 }}>
                  {WINDOW_TIMES.map(t => <option key={t} value={t}>{clock(t)}</option>)}
                </select>
                <span style={{ color: C.muted }}>to</span>
                <select aria-label="To" value={w.end} onChange={e => set({ timeWindows: f.timeWindows.map((x, j) => (j === i ? { ...x, end: Number(e.target.value) } : x)) })} style={{ ...selectStyle, width: 120, height: 36 }}>
                  {WINDOW_TIMES.map(t => <option key={t} value={t}>{clock(t)}</option>)}
                </select>
                <button type="button" aria-label="Remove this time window" title="Remove" onClick={() => set({ timeWindows: f.timeWindows.filter((_, j) => j !== i) })}
                  style={{ width: 32, height: 32, border: 'none', background: 'none', color: C.muted, cursor: 'pointer', borderRadius: 6 }}><FontAwesomeIcon icon={faXmark} /></button>
              </div>
            ))}
            {f.timeWindows.length < MAX_WINDOWS && (
              <button type="button" onClick={() => set({ timeWindows: [...f.timeWindows, { start: 11 * 60, end: 15 * 60 }] })}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', padding: '4px 0', color: C.primary, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> Add a time window
              </button>
            )}
          </div>

          {/* At the same time: e.g. only 2 teachers on lunch at once. Blank = no limit. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 14, color: C.text }}>
            <span style={{ ...label, marginBottom: 0 }}>At the same time</span>
            <span>at most</span>
            <select aria-label="At most this many at the same time" value={f.maxAtOnce ?? ''} onChange={e => set({ maxAtOnce: e.target.value ? Number(e.target.value) : null })} style={{ ...selectStyle, width: 'auto', minWidth: 120, height: 34 }}>
              <option value="">no limit</option>
              {Array.from({ length: 10 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} {n === 1 ? 'teacher' : 'teachers'}</option>)}
            </select>
          </div>

          {/* How often, as one sentence: “2 times a day, on 5 of the ticked days = 10 a week, for each teacher”. */}
          <div style={{ padding: 12, borderRadius: 10, border: `1px solid ${C.border}`, background: '#f8fafc' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: C.text, cursor: 'pointer' }}>
              <input type="checkbox" checked={f.counted} onChange={e => set({ counted: e.target.checked })} style={{ width: 16, height: 16, accentColor: C.primary }} />
              Set how often
              {!f.counted && <span style={{ fontWeight: 400, color: C.muted }}>— off: any number, on the ticked days</span>}
            </label>
            {f.counted && (
              <>
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 14, color: C.text }}>
                  <input aria-label="Times a day" inputMode="numeric" value={perDayText} onChange={e => setPerDayText(e.target.value)}
                    style={{ ...inputStyle, width: 56, padding: '6px 8px', fontSize: 14, textAlign: 'center' }} />
                  <span>{Number(perDayText) === 1 ? 'time' : 'times'} a day, on</span>
                  <select aria-label="Days a week" value={f.daysAWeek} onChange={e => set({ daysAWeek: Number(e.target.value) })} style={{ ...selectStyle, width: 'auto', minWidth: 150, height: 34 }}>
                    <option value={0}>every ticked day</option>
                    {Array.from({ length: Math.max(f.days.length, f.daysAWeek) }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} {n === 1 ? 'day' : 'days'} a week</option>)}
                  </select>
                </div>
                {!problem && (
                  <div style={{ marginTop: 8, fontSize: 13, color: C.muted }}>
                    = <b style={{ color: C.text }}>{howOftenText(Number(perDayText), f.daysAWeek || f.days.length, f.requiredForAll)}</b>{!f.daysAWeek && ' — every ticked day'}
                  </div>
                )}
              </>
            )}
          </div>

          <div>
            <span style={label}>Icon</span>
            <div role="radiogroup" aria-label="Icon" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <IconChoice label="Default (pin)" icon={DEFAULT_TASK_ICON} on={!f.icon} onPick={() => set({ icon: null })} />
              {TASK_ICONS.map(i => <IconChoice key={i.key} label={i.label} icon={i.icon} on={f.icon === i.key} onPick={() => set({ icon: i.key })} />)}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Check checked={f.requiredForAll} onChange={v => set({ requiredForAll: v })} title="Every teacher needs it"
              hint="Each teacher gets their own — e.g. a lunch break. How often then counts per teacher." />
            <Check checked={f.usesWorkTime} onChange={v => { setWorkTouched(true); set({ usesWorkTime: v }); }} title="Counts as working time"
              hint="Off for a lunch break: it doesn’t use up the teacher’s remaining hours (they’re still busy then)." />
            <Check checked={f.autoPlanned} onChange={v => set({ autoPlanned: v })} title="Auto-plan plans it"
              hint="Off = only planned by hand. Its days and how often still apply." />
          </div>

          {problem && <p role="alert" style={{ margin: 0, fontSize: 12, color: '#b91c1c' }}>{problem}</p>}
        </div>

        <div style={{ padding: '14px 24px', borderTop: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 8 }}>
          {onDelete && (
            <button type="button" onClick={onDelete} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.danger, fontSize: 12, fontWeight: 600, padding: '8px 12px', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <FontAwesomeIcon icon={faTrash} /> Delete
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" onClick={onClose} style={{ padding: '9px 18px', fontSize: 12, fontWeight: 600, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, cursor: 'pointer' }}>Cancel</button>
          <button type="button" onClick={save} disabled={!!problem} title={problem ?? undefined} style={{
            padding: '9px 20px', fontSize: 12, fontWeight: 600, borderRadius: 8, border: 'none',
            background: problem ? '#cbd5e1' : C.primary, color: '#fff', cursor: problem ? 'default' : 'pointer',
          }}>{isNew ? 'Add' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}

function IconChoice({ label: name, icon, on, onPick }: { label: string; icon: typeof DEFAULT_TASK_ICON; on: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={onPick}
      style={{ width: 36, height: 36, borderRadius: 8, border: on ? `2px solid ${C.primary}` : `1px solid ${C.border}`, background: on ? '#eef0fd' : C.card, color: on ? C.primary : C.muted, cursor: 'pointer' }}>
      <FontAwesomeIcon icon={icon} style={{ fontSize: 13 }} />
    </button>
  );
}

function Check({ checked, onChange, title, hint }: { checked: boolean; onChange: (v: boolean) => void; title: string; hint: string }) {
  return (
    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} style={{ width: 16, height: 16, marginTop: 2, accentColor: C.primary, flexShrink: 0 }} />
      <span>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: C.text }}>{title}</span>
        <span style={{ display: 'block', fontSize: 12, color: C.muted }}>{hint}</span>
      </span>
    </label>
  );
}

