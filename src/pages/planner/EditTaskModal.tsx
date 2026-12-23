import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faChevronDown, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import { FormRow, FormSwitch } from '../../components/common/FormRow.js';
import TitlePicker from './TitlePicker.js';
import { LOCK_WHILE_SAVING, useKeepOpenSave } from './useKeepOpenSave.js';
import { clock } from './timeline.js';
import { C, inputStyle, lengthChoicesWith, lengthLabel, selectStyle } from './plannerStyle.js';
import type { TaskCategory } from '../../types/index.js';
import { MAX_TASKS_PER_DAY, taskBody, taskFormIssue, taskTabOf, type TaskBody, type TaskForm, type TaskTab } from './taskRules.js';
import { DEFAULT_TASK_ICON, TASK_ICONS } from './taskIcons.js';
import Segmented, { DaysPicker } from './Segmented.js';
import { timeChoicesWith } from '../../utils/timeChoices.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// Operations Planner → set up a task: Details → Tasks… edits one (its picker is the title), Details → New task… adds one
// — create and edit are separate (user, 2026-11-30; BR-PLAN-45 / UC-PLAN-11).
// Three tabs so it isn't too much at a glance: Basics (what it is), When (days, times, how many at once) and Planning (how often, and whether Auto-plan plans it).
// A new task is valid from Basics alone (any day, any time, any number). Settings that do nothing are hidden: "for
// each teacher / the branch" and "Include in Auto-plan" only matter with a set number (BR-PLAN-46) — kept as they
// are while hidden, never changed. Built on FormModal: Return saves from any tab, Escape closes (or just closes the
// icon list), Save waits with the reason in words (and a red mark on the tab that holds the problem). Editing stays open
// after Save, on the same task (BR-PLAN-125 to 127, `useKeepOpenSave`).

/** At most this many windows (the server allows the same). */
const MAX_WINDOWS = 5;
const TABS: { key: TaskTab; label: string }[] = [{ key: 'basics', label: 'Basics' }, { key: 'when', label: 'When' }, { key: 'often', label: 'Planning' }];
const errorStyle: React.CSSProperties = { marginTop: 6, fontSize: 12, color: '#b91c1c' };

/** The form's values: the task's fields and "times a day" as typed — for the task they belong to (no id = a new task). */
interface TaskDraft { id?: string; f: TaskForm; perDayText: string }
const draftOf = (task: { id?: string } & TaskForm): TaskDraft => ({ id: task.id, f: task, perDayText: String(task.timesPerDay ?? 1) });

export default function EditTaskModal({ task, categories, canManageCategories, onClose, onSave, onDelete, deleteBusy, picker, tab: initialTab = 'basics', onTabChange, lunchTaskName, savedNote = null }: {
  /** No id → a new task. */
  task: { id?: string } & TaskForm;
  onClose: () => void;
  /** The school's task categories (Settings → Task categories), in order. */
  categories: TaskCategory[];
  /** May open Settings → Task categories (the "Manage categories" link shows only then). */
  canManageCategories: boolean;
  /**
   * Sends the request body (named fields only; a task sends no colour — it shows its category's, BR-TCAT-8). The pop-up
   * shows "Saving…" until it settles. Editing: resolves once the task list holds the server's copy — `false` when it
   * didn't come in time (the draft is kept until it does) — and rejects when refused (the caller has said why).
   */
  onSave: (body: TaskBody) => Promise<unknown>;
  /** Delete — the caller confirms it (DeleteDialog). */
  onDelete?: () => void;
  /** While the delete checks where the task is planned: the button says "Checking…" and waits. */
  deleteBusy?: boolean;
  /** Details → Tasks (editing): the task picker is the title. Switching waits until this one is saved or cancelled. */
  picker?: { tasks: { id: string; name: string; isLunch?: boolean }[]; onPick: (id: string) => void };
  /** The task marked as the lunch break now, if any (FB-126) — named when this one takes over. Defaults to the picker's. */
  lunchTaskName?: string | null;
  /** The tab to open on — the caller keeps it, so switching task stays on the same tab (e.g. to compare two tasks' When). */
  tab?: TaskTab;
  onTabChange?: (tab: TaskTab) => void;
  /** Said in the Saved slot on opening — "Task deleted" when a delete moved the pop-up to the next task (BR-PLAN-127). */
  savedNote?: string | null;
}) {
  const { isMobile } = useIsMobile();
  const isNew = !task.id;
  // Editing keeps only the planner's own changes, for the task they were made on (null = none): otherwise the form shows
  // the saved copy, so after a Save — or a switch — it shows the server's values, never the draft that was sent.
  // A new task is all draft.
  const saved = draftOf(task);
  const [draft, setDraft] = useState<TaskDraft | null>(() => (isNew ? saved : null));
  const own = draft && draft.id === task.id ? draft : null;
  const { f, perDayText } = own ?? saved;
  const edit = (change: (d: TaskDraft) => TaskDraft) => setDraft(d => change(d && d.id === task.id ? d : draftOf(task)));
  const setF = (change: (prev: TaskForm) => TaskForm) => edit(d => ({ ...d, f: change(d.f) }));
  const setPerDayText = (text: string) => edit(d => ({ ...d, perDayText: text }));
  const [tab, setTabState] = useState<TaskTab>(initialTab);
  const setTab = (t: TaskTab) => { setTabState(t); onTabChange?.(t); };
  // A new break doesn't count as working time — until the setting is changed by hand.
  const [workTouched, setWorkTouched] = useState(!isNew);
  const [nameTouched, setNameTouched] = useState(false);
  const [iconsOpen, setIconsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // A new task opened before the categories arrived takes the first one when they do (and its working-time default).
  useEffect(() => {
    if (!isNew || f.categoryId || !categories[0]) return;
    const first = categories[0];
    setF(prev => ({ ...prev, categoryId: first.id, ...(workTouched ? {} : { usesWorkTime: first.newTasksUseWorkTime }) }));
  }, [isNew, f.categoryId, categories, workTouched]);
  const dirty = !!own && JSON.stringify(own) !== JSON.stringify(saved);

  const issue = taskFormIssue(f, perDayText);
  const problem = issue?.message ?? null;
  const problemTab = issue ? taskTabOf(issue.field) : null;
  /** The problem under its own field — the name one only once something's been typed there. */
  const errorFor = (...fields: string[]) => (issue && fields.includes(issue.field) && (issue.field !== 'name' || nameTouched) ? <div role="alert" style={errorStyle}>{issue.message}</div> : null);
  // In words under the tabs when it's on another tab — a phone has no tooltip. (On its own tab it shows beside its
  // field; a fresh form stays quiet until the name is typed in.)
  // A brand-new task's empty name isn't a mistake, it's the next step — said calmly in grey, no red mark on Basics.
  const nameNotYet = issue?.field === 'name' && isNew && !nameTouched;
  const problemText = problem && problemTab !== tab ? (nameNotYet ? 'Name the task on Basics to add it.' : problem) : null;
  const set = (patch: Partial<TaskForm>) => setF(prev => ({ ...prev, ...patch }));
  const currentIcon = TASK_ICONS.find(i => i.key === f.icon)?.icon ?? DEFAULT_TASK_ICON;
  // Phone: 44 px to tap, and 16 px text (iOS zooms into a smaller field).
  const field: React.CSSProperties = { height: isMobile ? 44 : 36, fontSize: isMobile ? 16 : 14 };
  const save = async () => {
    if (problem || busy) return;
    // Editing with nothing changed: nothing is sent, and it's saved all the same (BR-PLAN-125).
    if (!isNew && !dirty) { keep.done(); return; }
    const savedId = task.id;
    setBusy(true);
    let ok = false, caughtUp = true;
    try {
      caughtUp = (await onSave(taskBody(f, Number(perDayText)))) !== false;
      ok = true;
    } catch { /* the caller has said why */ } finally { setBusy(false); }
    // A new task's pop-up is closed by the caller ("Add task" still closes, BR-PLAN-128).
    if (isNew) return;
    if (!ok) { keep.failed(); return; }
    // Only the task that was saved (the form is locked while saving, so it's the one shown).
    if (savedId !== shownTaskId.current) return;
    // The task list holds the server's copy: show it, and say "Saved". If it didn't come in time, the draft (what was
    // saved) stays until it does.
    if (caughtUp) setDraft(d => (d && d.id === savedId ? null : d));
    setNameTouched(false);
    keep.done();
  };
  const shownTaskId = useRef(task.id);
  useEffect(() => { shownTaskId.current = task.id; }, [task.id]);
  const keep = useKeepOpenSave({ dirty, name: task.name, onClose, save: () => void save(), canSave: !problem, busy, initialNote: savedNote });
  const pick = (id: string) => { setDraft(null); setNameTouched(false); setIconsOpen(false); keep.clearNote(); picker?.onPick(id); };
  const discard = () => { setDraft(null); setNameTouched(false); };
  const perDay = Number(perDayText);
  // The "That's N a week." summary shows whenever its own sentence is valid (whatever else is still missing).
  const oftenOk = f.days.length > 0 && Number.isInteger(perDay) && perDay >= 1 && perDay <= MAX_TASKS_PER_DAY && (!f.daysAWeek || f.daysAWeek <= f.days.length);
  const weekly = perDay * (f.daysAWeek || f.days.length);

  // Edit: the task picker is the title (TitlePicker). New task: a plain title — creating is its own pop-up (Details → New task…).
  // Locked while unsaved or saving — and while a delete is checking, so the dialog can't open for a task no longer shown.
  const header = picker && !isNew ? <TitlePicker noun="task" value={task.id!} options={picker.tasks} onPick={pick} locked={dirty || busy || !!deleteBusy} onDiscard={dirty ? discard : undefined} saving={busy} /> : undefined;

  // Label-left rows on desktop (UI-CONVENTIONS §5 "a settings pop-up made of one-control rows"); labels above on a phone.
  const selectW: React.CSSProperties = isMobile ? { width: '100%' } : { width: 'auto', minWidth: 120 };
  const category = categories.find(c => c.id === f.categoryId);
  const catColor = category?.color ?? '#6b7280';
  const switchRow: React.CSSProperties = { marginTop: 8 };
  // Only one task is the lunch break (ADR 0053): another marked one stops being it when this one is saved as it.
  const otherLunch = lunchTaskName !== undefined ? lunchTaskName : picker?.tasks.find(t => t.isLunch && t.id !== task.id)?.name ?? null;
  const lunchNotice = f.isLunch && !task.isLunch && otherLunch ? `“${otherLunch}” stops being the lunch break.`
    : !f.isLunch && task.isLunch ? 'No task will be the lunch break: lunch is kept free but not placed.' : undefined;

  const panes: Record<TaskTab, React.ReactNode> = {
    basics: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <FormRow label="Name" htmlFor="task-name" isMobile={isMobile}>
          {/* The icon belongs to the name, so it lives inside the Name field. Escape closes only the icon list. */}
          <div style={{ position: 'relative' }} onKeyDown={e => { if (e.key === 'Escape' && iconsOpen) { e.preventDefault(); setIconsOpen(false); } }}>
            <span className="frame" style={{ display: 'flex', alignItems: 'center', height: field.height, border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', boxSizing: 'border-box' }}>
              <button type="button" aria-label="Choose an icon" aria-haspopup="true" aria-expanded={iconsOpen} title="Choose an icon" onClick={() => setIconsOpen(o => !o)}
                style={{ height: '100%', padding: '0 10px', display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', borderRight: `1px solid ${C.border}`, borderRadius: '8px 0 0 8px', background: 'none', color: catColor, cursor: 'pointer', flexShrink: 0 }}>
                <FontAwesomeIcon icon={currentIcon} style={{ fontSize: 14 }} />
                <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 9, color: C.muted }} />
              </button>
              <input id="task-name" className="in-frame" autoFocus={isNew} placeholder="e.g. Lunch break" value={f.name}
                onChange={e => { setNameTouched(true); set({ name: e.target.value }); }}
                style={{ flex: 1, minWidth: 0, height: '100%', border: 'none', padding: '0 12px', fontSize: field.fontSize, fontFamily: 'inherit', color: C.text, background: 'transparent', outline: 'none', borderRadius: '0 8px 8px 0' }} />
            </span>
            {iconsOpen && (
              <>
                <div style={{ position: 'fixed', inset: 0, zIndex: 1 }} onClick={() => setIconsOpen(false)} />
                <div role="radiogroup" aria-label="Icon" style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 2, width: isMobile ? 248 : 212, display: 'flex', flexWrap: 'wrap', gap: 4, padding: 8, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(15,23,42,0.14)' }}>
                  <IconChoice size={isMobile ? 44 : 36} label="Default (pin)" icon={DEFAULT_TASK_ICON} on={!f.icon} onPick={() => { set({ icon: null }); setIconsOpen(false); }} />
                  {TASK_ICONS.map(i => <IconChoice key={i.key} size={isMobile ? 44 : 36} label={i.label} icon={i.icon} on={f.icon === i.key} onPick={() => { set({ icon: i.key }); setIconsOpen(false); }} />)}
                </div>
              </>
            )}
          </div>
          {errorFor('name')}
        </FormRow>
        <FormRow label="Category" htmlFor="task-category" isMobile={isMobile}>
          {/* A list that can grow → a dropdown (its colour as a dot inside the field). */}
          <span className="frame" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8, height: field.height, width: isMobile ? '100%' : 'fit-content', minWidth: isMobile ? undefined : 160, padding: '0 10px', border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', boxSizing: 'border-box' }}>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: catColor, flexShrink: 0 }} />
            <select id="task-category" className="in-frame" value={f.categoryId} onChange={e => {
              // "Counts as working time" follows the category's starting value until it's set by hand (BR-TCAT-10).
              const c = categories.find(x => x.id === e.target.value);
              set({ categoryId: e.target.value, ...(workTouched || !c ? {} : { usesWorkTime: c.newTasksUseWorkTime }) });
            }}
              style={{ ...selectStyle, fontSize: field.fontSize, flex: 1, minWidth: 0, height: (field.height as number) - 2, border: 'none', padding: 0, background: 'transparent' }}>
              {!f.categoryId && <option value="">Pick a category</option>}
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </span>
          {errorFor('category')}
          {/* A link next to the field, never an option inside it (browsing a closed select would pick it); a new tab keeps this form as it is. */}
          {canManageCategories && (
            <a href="/settings/task-categories" target="_blank" rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 28, marginTop: isMobile ? 4 : 6, fontSize: 13, fontWeight: 600, color: C.primary, textDecoration: 'none' }}>
              Manage categories <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 10 }} />
            </a>
          )}
        </FormRow>
        <FormRow label="Length" htmlFor={f.isLunch ? undefined : 'task-length'} isMobile={isMobile}>
          {/* The lunch break's length is each teacher's (HR's length, the planner's split — FB-126). Its own stays as it is. */}
          {f.isLunch
            ? <span style={{ display: 'block', fontSize: 13, color: C.muted, lineHeight: isMobile ? undefined : '36px' }}>Set per teacher</span>
            : (
              <select id="task-length" style={{ ...selectStyle, ...field, ...selectW }} value={f.defaultDuration} onChange={e => set({ defaultDuration: Number(e.target.value) })}>
                {lengthChoicesWith(f.defaultDuration).map(m => <option key={m} value={m}>{lengthLabel(m)}</option>)}
              </select>
            )}
        </FormRow>
        <div style={switchRow}>
          <FormRow label="" isMobile={isMobile}>
            <FormSwitch trailing={isMobile} on={f.isLunch} onChange={v => set({ isLunch: v })} title="This is the lunch break"
              hint="Each teacher’s lunch is planned as this task, in their own parts." />
          </FormRow>
        </div>
        <div style={switchRow}>
          <FormRow label="" isMobile={isMobile}>
            {/* A lunch break never counts as working time: shown off and fixed (the saved value is the server's, ADR 0053). */}
            <FormSwitch trailing={isMobile} on={f.isLunch ? false : f.usesWorkTime} disabled={f.isLunch} onChange={v => { setWorkTouched(true); set({ usesWorkTime: v }); }} title="Counts as working time"
              hint={f.isLunch ? 'A lunch break never counts as working time.' : 'Off for a lunch break: it doesn’t use up the teacher’s hours.'} />
          </FormRow>
        </div>
      </div>
    ),
    when: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <FormRow label="Days" isMobile={isMobile}>
          <DaysPicker label="Days" days={f.days} onChange={days => set({ days })} />
          {errorFor('days')}
        </FormRow>
        {/* One or more windows (e.g. lunch 11 AM–3 PM). None = any time. */}
        <FormRow label="Allowed times" isMobile={isMobile}>
          {f.isLunch && <span style={{ display: 'block', fontSize: 12, color: C.muted, marginBottom: 8 }}>Lunch parts are placed inside these times.</span>}
          {f.timeWindows.length === 0 && <span style={{ display: 'block', fontSize: 13, color: C.muted, lineHeight: isMobile ? undefined : '36px' }}>Any time of the working day.</span>}
          {f.timeWindows.map((w, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <select aria-label="From" value={w.start} onChange={e => set({ timeWindows: f.timeWindows.map((x, j) => (j === i ? { ...x, start: Number(e.target.value) } : x)) })} style={{ ...selectStyle, ...field, ...(isMobile ? { flex: 1 } : { width: 'auto', minWidth: 112 }) }}>
                {timeChoicesWith(w.start).map(t => <option key={t} value={t}>{clock(t)}</option>)}
              </select>
              <span style={{ fontSize: 13, color: C.muted }}>to</span>
              <select aria-label="To" value={w.end} onChange={e => set({ timeWindows: f.timeWindows.map((x, j) => (j === i ? { ...x, end: Number(e.target.value) } : x)) })} style={{ ...selectStyle, ...field, ...(isMobile ? { flex: 1 } : { width: 'auto', minWidth: 112 }) }}>
                {timeChoicesWith(w.end).map(t => <option key={t} value={t}>{clock(t)}</option>)}
              </select>
              <button type="button" aria-label="Remove this time window" title="Remove" onClick={() => set({ timeWindows: f.timeWindows.filter((_, j) => j !== i) })}
                style={{ width: isMobile ? 44 : 32, height: isMobile ? 44 : 32, flexShrink: 0, border: 'none', background: 'none', color: C.muted, cursor: 'pointer', borderRadius: 6 }}><FontAwesomeIcon icon={faXmark} /></button>
            </div>
          ))}
          {f.timeWindows.length < MAX_WINDOWS && (
            <button type="button" onClick={() => set({ timeWindows: [...f.timeWindows, { start: 11 * 60, end: 15 * 60 }] })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', minHeight: isMobile ? 44 : 28, padding: '4px 0', color: C.primary, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
              <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> Add a time window
            </button>
          )}
          {errorFor('windows')}
        </FormRow>
        {/* e.g. only 2 teachers on lunch at once */}
        <FormRow label="At once" htmlFor="task-at-once" isMobile={isMobile}>
          <select id="task-at-once" value={f.maxAtOnce ?? ''} onChange={e => set({ maxAtOnce: e.target.value ? Number(e.target.value) : null })} style={{ ...selectStyle, ...field, ...selectW }}>
            <option value="">No limit</option>
            {Array.from({ length: 10 }, (_, i) => i + 1).map(n => <option key={n} value={n}>At most {n} {n === 1 ? 'teacher' : 'teachers'}</option>)}
          </select>
        </FormRow>
      </div>
    ),
    often: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {f.isLunch ? (
          <>
            {/* How often is each teacher's: their parts, on each working day (FB-126). The saved counts are kept, unused. */}
            <FormRow label="How often" isMobile={isMobile}>
              <p style={{ margin: 0, fontSize: 13, color: C.muted, lineHeight: isMobile ? undefined : '20px' }}>Set per teacher — each of their lunch parts, on each working day.</p>
            </FormRow>
            <div style={switchRow}>
              <FormRow label="" isMobile={isMobile}>
                <FormSwitch trailing={isMobile} on={f.autoPlanned} onChange={v => set({ autoPlanned: v })} title="Include in Auto-plan"
                  hint="Off: you plan it by hand. Its rules still apply." />
              </FormRow>
            </div>
          </>
        ) : (<>
        <FormRow label="How often" isMobile={isMobile}>
          <Segmented fit={!isMobile} label="How often" options={[{ key: 'any', text: 'Any number' }, { key: 'set', text: 'A set number' }]}
            isOn={k => (k === 'set') === f.counted} onPick={k => set({ counted: k === 'set' })} />
        </FormRow>
        {!f.counted ? (
          <FormRow label="" isMobile={isMobile}>
            <p style={{ margin: 0, fontSize: 13, color: C.muted }}>As often as needed on its days. Auto-plan leaves it to you.</p>
          </FormRow>
        ) : (
          <>
            {/* "2 times a day, on all its days / for each teacher — that's 10 a week." — on deliberate lines, never wrapped mid-phrase. */}
            <FormRow label="" isMobile={isMobile}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, color: C.text }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
                  <input aria-label="Times a day" inputMode="numeric" value={perDayText} onChange={e => setPerDayText(e.target.value)}
                    style={{ ...inputStyle, ...field, width: 56, padding: '0 8px', textAlign: 'center' }} />
                  <span style={{ whiteSpace: 'nowrap' }}>{perDay === 1 ? 'time' : 'times'} a day, on</span>
                  <select aria-label="Days a week" value={f.daysAWeek} onChange={e => set({ daysAWeek: Number(e.target.value) })} style={{ ...selectStyle, ...field, width: 'auto', minWidth: 120 }}>
                    <option value={0}>all its days</option>
                    {Array.from({ length: Math.max(f.days.length, f.daysAWeek) }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} {n === 1 ? 'day' : 'days'} a week</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
                  <span>for</span>
                  <select aria-label="For whom" value={f.requiredForAll ? 'each' : 'branch'} onChange={e => set({ requiredForAll: e.target.value === 'each' })} style={{ ...selectStyle, ...field, width: 'auto', minWidth: 120 }}>
                    <option value="each">each teacher</option>
                    <option value="branch">the branch</option>
                  </select>
                  {oftenOk && <span style={{ color: C.muted, whiteSpace: 'nowrap' }}>— that’s <b style={{ color: C.text }}>{weekly} a week</b>.</span>}
                </div>
              </div>
              {errorFor('perDay', 'daysAWeek')}
            </FormRow>
            <div style={switchRow}>
              <FormRow label="" isMobile={isMobile}>
                <FormSwitch trailing={isMobile} on={f.autoPlanned} onChange={v => set({ autoPlanned: v })} title="Include in Auto-plan"
                  hint="Off: you plan it by hand. Its rules still apply." />
              </FormRow>
            </div>
          </>
        )}
        </>)}
      </div>
    ),
  };

  return (
    // Editing stays open after Save, and Close asks first while something is unsaved (BR-PLAN-125, 126); a new task
    // closes on "Add task", and Cancel just closes (BR-PLAN-128).
    <FormModal title={isNew ? 'New task' : 'Edit task'} onClose={isNew ? onClose : keep.requestClose} cancelLabel={isNew ? undefined : 'Close'} width={560} header={header}
      // Each pane locked while saving: an edit made then would be lost when the saved copy replaces the draft.
      tabs={{ items: TABS.map(t => ({ ...t, content: <fieldset disabled={busy} style={LOCK_WHILE_SAVING}>{panes[t.key]}</fieldset>, problem: problemTab === t.key && t.key !== tab && !nameNotYet })), value: tab, onChange: k => setTab(k as TaskTab) }}
      problemText={problemText} problemTone={nameNotYet ? 'info' : 'error'} notice={isNew ? lunchNotice : keep.notice ?? lunchNotice} footer={isNew ? undefined : keep.footer}
      // Save is on whenever the task is valid, also with nothing changed.
      primary={{ label: busy ? 'Saving…' : isNew ? 'Add task' : 'Save', busy, onClick: isNew ? () => void save() : keep.primaryClick, disabled: !!problem, hint: problem ?? undefined }}
      // Off while something is unsaved: the delete confirm closes this pop-up, which would lose the changes.
      destructive={onDelete ? { label: deleteBusy ? 'Checking…' : 'Delete task', onClick: onDelete, disabled: deleteBusy || busy || dirty } : undefined} />
  );
}

function IconChoice({ label: name, icon, on, onPick, size }: { label: string; icon: typeof DEFAULT_TASK_ICON; on: boolean; onPick: () => void; size: number }) {
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={onPick}
      style={{ width: size, height: size, borderRadius: 8, border: on ? `2px solid ${C.primary}` : '1px solid transparent', background: on ? C.primaryLight : 'transparent', color: on ? C.primary : C.muted, cursor: 'pointer' }}>
      <FontAwesomeIcon icon={icon} style={{ fontSize: 13 }} />
    </button>
  );
}
