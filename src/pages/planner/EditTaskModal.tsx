import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import { clock } from './timeline.js';
import { C, DURATION_OPTIONS, TASK_CATS_GLOBAL, TASK_COLORS_GLOBAL, inputStyle, selectStyle } from './plannerStyle.js';
import { howOftenText, taskFormIssue, type TaskForm } from './taskRules.js';
import { DEFAULT_TASK_ICON, TASK_ICONS } from './taskIcons.js';
import Segmented, { DaysPicker } from './Segmented.js';
import { TIME_CHOICES } from '../../utils/timeChoices.js';

// Operations Planner → add a task, or edit one: what it is (icon, name, length,
// category), When (days, allowed times, how many at once), How often, and
// Rules (every teacher needs it, counts as working time, in Auto-plan).
// Built on FormModal: Return saves, Escape cancels, a background click never
// closes it, Save waits with the reason and shows "Saving…" while it saves.

/** At most this many windows (the server allows the same). */
const MAX_WINDOWS = 5;
const label: React.CSSProperties = { display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600, color: '#334155' };
const sectionTitle: React.CSSProperties = { margin: 0, fontSize: 12, fontWeight: 700, color: C.muted, letterSpacing: 0.2 };

export default function EditTaskModal({ task, onClose, onSave, onDelete }: {
  /** No id → a new task. */
  task: { id?: string } & TaskForm;
  onClose: () => void;
  /** Resolves when saved (the pop-up shows "Saving…" until then). */
  onSave: (data: TaskForm & { color: string; timesPerWeek: number | null }) => Promise<unknown>;
  /** Delete — the caller confirms it (DeleteDialog). */
  onDelete?: () => void;
}) {
  const isNew = !task.id;
  const [f, setF] = useState<TaskForm>(task);
  const [perDayText, setPerDayText] = useState(String(task.timesPerDay ?? 1));
  // A new break doesn't count as working time — until the setting is changed by hand.
  const [workTouched, setWorkTouched] = useState(!isNew);
  const [iconsOpen, setIconsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const issue = taskFormIssue(f, perDayText);
  const problem = issue?.message ?? null;
  /** The problem shown under its own field (the name / days one stays the Save tooltip until something's typed). */
  const errorFor = (...fields: string[]) => (issue && fields.includes(issue.field) ? <div role="alert" style={{ marginTop: 6, fontSize: 12, color: '#b91c1c' }}>{issue.message}</div> : null);
  const set = (patch: Partial<TaskForm>) => setF(prev => ({ ...prev, ...patch }));
  const currentIcon = TASK_ICONS.find(i => i.key === f.icon)?.icon ?? DEFAULT_TASK_ICON;
  const save = async () => {
    if (problem || busy) return;
    setBusy(true);
    try {
      await onSave({ ...f, name: f.name.trim(), timesPerDay: f.counted ? Number(perDayText) : null, timesPerWeek: f.counted && f.daysAWeek ? f.daysAWeek : null, color: TASK_COLORS_GLOBAL[f.category] || '#6b7280' });
    } finally { setBusy(false); }
  };

  return (
    <FormModal title={isNew ? 'New task' : 'Edit task'} onClose={onClose} width={480}
      primary={{ label: busy ? 'Saving…' : isNew ? 'Add task' : 'Save', busy, onClick: () => void save(), disabled: !!problem, hint: problem ?? undefined }}
      destructive={onDelete ? { label: 'Delete task', onClick: onDelete } : undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* What it is */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
            <div style={{ position: 'relative' }}>
              <button type="button" aria-label="Choose an icon" aria-haspopup="true" aria-expanded={iconsOpen} title="Choose an icon" onClick={() => setIconsOpen(o => !o)}
                style={{ height: 36, padding: '0 10px', display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: TASK_COLORS_GLOBAL[f.category] || C.primary, cursor: 'pointer' }}>
                <FontAwesomeIcon icon={currentIcon} style={{ fontSize: 14 }} />
                <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 9, color: C.muted }} />
              </button>
              {iconsOpen && (
                <>
                  <div style={{ position: 'fixed', inset: 0, zIndex: 1 }} onClick={() => setIconsOpen(false)} />
                  <div role="radiogroup" aria-label="Icon" style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 2, width: 212, display: 'flex', flexWrap: 'wrap', gap: 4, padding: 8, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(15,23,42,0.14)' }}>
                    <IconChoice label="Default (pin)" icon={DEFAULT_TASK_ICON} on={!f.icon} onPick={() => { set({ icon: null }); setIconsOpen(false); }} />
                    {TASK_ICONS.map(i => <IconChoice key={i.key} label={i.label} icon={i.icon} on={f.icon === i.key} onPick={() => { set({ icon: i.key }); setIconsOpen(false); }} />)}
                  </div>
                </>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label htmlFor="task-name" style={label}>Name</label>
              <input id="task-name" autoFocus placeholder="e.g. Lunch break" style={{ ...inputStyle, height: 36, padding: '0 12px', fontSize: 14 }} value={f.name} onChange={e => set({ name: e.target.value })} />
            </div>
            <div style={{ width: 112 }}>
              <label htmlFor="task-length" style={label}>Length</label>
              <select id="task-length" style={{ ...selectStyle, height: 36 }} value={f.defaultDuration} onChange={e => set({ defaultDuration: Number(e.target.value) })}>
                {DURATION_OPTIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <span style={label}>Category</span>
            <Segmented label="Category" options={TASK_CATS_GLOBAL.map(c => ({ key: c, text: c.charAt(0) + c.slice(1).toLowerCase(), dot: TASK_COLORS_GLOBAL[c] }))}
              isOn={c => f.category === c} onPick={c => set({ category: c, ...(workTouched ? {} : { usesWorkTime: c !== 'BREAK' }) })} />
          </div>
        </section>

        <Divider />

        <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={sectionTitle}>When</h3>
          <div>
            <span style={label}>Days</span>
            <DaysPicker label="Days" days={f.days} onChange={days => set({ days })} />
            {errorFor('days')}
          </div>
          {/* One or more windows (e.g. lunch 11 AM–3 PM). None = any time. */}
          <div>
            <span style={label}>Allowed times</span>
            {f.timeWindows.length === 0 && <span style={{ display: 'block', fontSize: 13, color: C.muted, marginBottom: 4 }}>Any time of the working day.</span>}
            {f.timeWindows.map((w, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <select aria-label="From" value={w.start} onChange={e => set({ timeWindows: f.timeWindows.map((x, j) => (j === i ? { ...x, start: Number(e.target.value) } : x)) })} style={{ ...selectStyle, flex: 1, height: 36 }}>
                  {TIME_CHOICES.map(t => <option key={t} value={t}>{clock(t)}</option>)}
                </select>
                <span style={{ fontSize: 13, color: C.muted }}>to</span>
                <select aria-label="To" value={w.end} onChange={e => set({ timeWindows: f.timeWindows.map((x, j) => (j === i ? { ...x, end: Number(e.target.value) } : x)) })} style={{ ...selectStyle, flex: 1, height: 36 }}>
                  {TIME_CHOICES.map(t => <option key={t} value={t}>{clock(t)}</option>)}
                </select>
                <button type="button" aria-label="Remove this time window" title="Remove" onClick={() => set({ timeWindows: f.timeWindows.filter((_, j) => j !== i) })}
                  style={{ width: 32, height: 32, flexShrink: 0, border: 'none', background: 'none', color: C.muted, cursor: 'pointer', borderRadius: 6 }}><FontAwesomeIcon icon={faXmark} /></button>
              </div>
            ))}
            {f.timeWindows.length < MAX_WINDOWS && (
              <button type="button" onClick={() => set({ timeWindows: [...f.timeWindows, { start: 11 * 60, end: 15 * 60 }] })}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', minHeight: 28, padding: '4px 0', color: C.primary, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> Add a time window
              </button>
            )}
            {errorFor('windows')}
          </div>
          {/* e.g. only 2 teachers on lunch at once */}
          <div>
            <label htmlFor="task-at-once" style={label}>At the same time</label>
            <select id="task-at-once" value={f.maxAtOnce ?? ''} onChange={e => set({ maxAtOnce: e.target.value ? Number(e.target.value) : null })} style={{ ...selectStyle, width: 200, height: 36 }}>
              <option value="">No limit</option>
              {Array.from({ length: 10 }, (_, i) => i + 1).map(n => <option key={n} value={n}>At most {n} {n === 1 ? 'teacher' : 'teachers'}</option>)}
            </select>
          </div>
        </section>

        <Divider />

        {/* "2 times a day, on 5 days a week — that's 10 a week, for each teacher". */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={sectionTitle}>How often</h3>
          <Toggle on={f.counted} onChange={v => set({ counted: v })} title="Limit how often" hint={f.counted ? undefined : 'Off: any number of times, on the days above.'} />
          {f.counted && (
            <div style={{ paddingLeft: 48 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 14, color: C.text }}>
                <input aria-label="Times a day" inputMode="numeric" value={perDayText} onChange={e => setPerDayText(e.target.value)}
                  style={{ ...inputStyle, width: 56, height: 36, padding: '0 8px', fontSize: 14, textAlign: 'center' }} />
                <span>{Number(perDayText) === 1 ? 'time' : 'times'} a day, on</span>
                <select aria-label="Days a week" value={f.daysAWeek} onChange={e => set({ daysAWeek: Number(e.target.value) })} style={{ ...selectStyle, width: 'auto', minWidth: 150, height: 36 }}>
                  <option value={0}>every day above</option>
                  {Array.from({ length: Math.max(f.days.length, f.daysAWeek) }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} {n === 1 ? 'day' : 'days'} a week</option>)}
                </select>
              </div>
              {errorFor('perDay', 'daysAWeek') ?? (!problem && (
                <div style={{ marginTop: 8, fontSize: 13, color: C.muted }}>
                  That’s <b style={{ color: C.text }}>{howOftenText(Number(perDayText), f.daysAWeek || f.days.length, f.requiredForAll)}</b>.
                </div>
              ))}
            </div>
          )}
        </section>

        <Divider />

        <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={sectionTitle}>Rules</h3>
          <Toggle on={f.requiredForAll} onChange={v => set({ requiredForAll: v })} title="Every teacher needs it"
            hint="Each teacher gets their own — e.g. a lunch break. How often then counts per teacher." />
          <Toggle on={f.usesWorkTime} onChange={v => { setWorkTouched(true); set({ usesWorkTime: v }); }} title="Counts as working time"
            hint="Off for a lunch break: it doesn’t use up the teacher’s hours." />
          <Toggle on={f.autoPlanned} onChange={v => set({ autoPlanned: v })} title="Include in Auto-plan"
            hint="Off: only planned by hand. Its days and how often still apply." />
        </section>
      </div>
    </FormModal>
  );
}

const Divider = () => <div role="separator" style={{ height: 1, background: C.border }} />;

function IconChoice({ label: name, icon, on, onPick }: { label: string; icon: typeof DEFAULT_TASK_ICON; on: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={onPick}
      style={{ width: 36, height: 36, borderRadius: 8, border: on ? `2px solid ${C.primary}` : '1px solid transparent', background: on ? C.primaryLight : 'transparent', color: on ? C.primary : C.muted, cursor: 'pointer' }}>
      <FontAwesomeIcon icon={icon} style={{ fontSize: 13 }} />
    </button>
  );
}

/** An on / off setting with its explanation — a switch, not a checkbox. */
function Toggle({ on, onChange, title, hint }: { on: boolean; onChange: (v: boolean) => void; title: string; hint?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <label style={{ position: 'relative', display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer' }}>
      <input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} onFocus={e => setFocused(e.currentTarget.matches(':focus-visible'))} onBlur={() => setFocused(false)}
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      {/* The real checkbox is invisible, so keyboard focus is drawn on the track. */}
      <span aria-hidden style={{ position: 'relative', width: 36, height: 20, borderRadius: 999, flexShrink: 0, marginTop: 1, background: on ? C.primary : '#cbd5e1', transition: 'background 0.15s', boxShadow: focused ? `0 0 0 2px #fff, 0 0 0 4px ${C.primary}` : 'none' }}>
        <span style={{ position: 'absolute', top: 2, left: on ? 18 : 2, width: 16, height: 16, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 2px rgba(15,23,42,0.2)', transition: 'left 0.15s' }} />
      </span>
      <span>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: C.text }}>{title}</span>
        {hint && <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: C.muted }}>{hint}</span>}
      </span>
    </label>
  );
}
