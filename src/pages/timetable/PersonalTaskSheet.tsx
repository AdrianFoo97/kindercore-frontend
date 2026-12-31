import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import Segmented from '../../components/common/Segmented.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDiscardConfirm } from '../../hooks/useDiscardConfirm.js';
import { DRAFT_CHANGED, useKeptDraft } from '../../hooks/useKeptDraft.js';
import StaffNoteBand from '../../components/common/StaffNoteBand.js';
import { myDraftKey, readDraft } from '../../utils/formDrafts.js';
import { addPersonalTask, changePersonalTask, deletePersonalTask, personalTasksKey, type PersonalTask } from '../../api/personalTasks.js';
import { hhmmOf, minuteOf } from '../schoolEvents/eventDisplay.js';
import { WEEK_DAYS, timeRange } from './timetableView.js';
import {
  allowedHours, clashLines, draftProblems, hoursHint, isOffDay, isValid, offDaysText, outsideTheirHoursText, TITLE_MAX,
  type Problem, type TaskDraft, type WorkHours,
} from './personalTaskForm.js';

// Staff app → Timetable → one personal task: add, change or delete your own (a centred pop-up on a phone), or read a team
// member's (managers, read-only). UI-CONVENTIONS §5 "Your own blocks on the grid"; personal-tasks.md UC-PTASK-1, 3–5.
// A half-written task is kept until the page reloads (ADR 0091): one per task, and one per day and start time tapped for
// a new one. A tap outside or Escape puts it aside; Cancel throws it away, asking first when something was typed.

const C = { strong: '#334155', text: '#475569', muted: '#64748b', border: '#e2e8f0', accent: '#7c3aed', red: '#b91c1c', amber: '#b45309' };

type Timed = { startMinute: number; durationMinutes: number; label: string };
type Slot = { startMinute: number; durationMinutes: number };

export type SheetTarget =
  /** A new task; from a free time's "Add task", it opens on that free time (`durationMinutes` already capped by the caller). */
  | { kind: 'add'; day: number; startMinute?: number; durationMinutes?: number }
  | { kind: 'edit'; task: PersonalTask }
  | { kind: 'view'; task: PersonalTask };

export default function PersonalTaskSheet({ teacherId, target, work, managersCanSee, tasks, schoolOn, onClose }: {
  teacherId: string;
  target: SheetTarget;
  work: WorkHours;
  managersCanSee: boolean;
  /** All their personal tasks (for clashes and the day's limit). */
  tasks: PersonalTask[];
  /** The school blocks on a weekday, labelled ("Science · N1"). */
  schoolOn: (day: number) => Timed[];
  onClose: () => void;
}) {
  if (target.kind === 'view') return <ReadOnlySheet task={target.task} outside={outsideTheirHoursText(target.task, work)} clashes={clashesOf(target.task, tasks, schoolOn)} onClose={onClose} />;
  return <EditSheet teacherId={teacherId} task={target.kind === 'edit' ? target.task : null} day={target.kind === 'add' ? target.day : target.task.dayOfWeek}
    slot={target.kind === 'add' && target.startMinute != null ? { startMinute: target.startMinute, durationMinutes: target.durationMinutes ?? 60 } : null}
    work={work} managersCanSee={managersCanSee} tasks={tasks} schoolOn={schoolOn} onClose={onClose} />;
}

/** What a saved task clashes with: the school blocks and their other tasks that day. */
const clashesOf = (task: PersonalTask, tasks: PersonalTask[], schoolOn: (day: number) => Timed[]) =>
  clashLines(draftOf(task), [...schoolOn(task.dayOfWeek), ...othersOn(tasks, task.dayOfWeek, task.id)]);

const othersOn = (tasks: PersonalTask[], day: number, except: string | null): Timed[] =>
  tasks.filter(t => t.dayOfWeek === day && t.id !== except).map(t => ({ startMinute: t.startMinute, durationMinutes: t.durationMinutes, label: t.title }));

const draftOf = (t: PersonalTask): TaskDraft => ({ title: t.title, dayOfWeek: t.dayOfWeek, startMinute: t.startMinute, endMinute: t.startMinute + t.durationMinutes });

const sameDraft = (a: TaskDraft, b: TaskDraft) =>
  a.title === b.title && a.dayOfWeek === b.dayOfWeek && a.startMinute === b.startMinute && a.endMinute === b.endMinute;

/** A new task opens on the day shown (if they work it), from the start of their hours, for an hour — or on the free time picked. */
function newDraft(day: number, work: WorkHours, slot: Slot | null): TaskDraft {
  if (slot) return { title: '', dayOfWeek: isOffDay(work, day) ? null : day, startMinute: slot.startMinute, endMinute: slot.startMinute + slot.durationMinutes };
  const { startMinute, endMinute } = allowedHours(work);
  return { title: '', dayOfWeek: isOffDay(work, day) ? null : day, startMinute, endMinute: Math.min(startMinute + 60, endMinute) };
}

function EditSheet({ teacherId, task, day, slot, work, managersCanSee, tasks, schoolOn, onClose }: {
  teacherId: string; task: PersonalTask | null; day: number; slot: Slot | null; work: WorkHours; managersCanSee: boolean;
  tasks: PersonalTask[]; schoolOn: (day: number) => Timed[]; onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { confirm } = useDeleteDialog();
  // What it opens on, without a draft: the task as it stands, or a new one on the day and time tapped. A task has no
  // version stamp, so its draft is tied to the task as it was (its fields).
  const [start] = useState<TaskDraft>(() => (task ? draftOf(task) : newDraft(day, work, slot)));
  const draftKey = myDraftKey(teacherId, 'personal-task', task ? task.id : `new:${day}:${start.startMinute}`);
  const base = task ? JSON.stringify(start) : null;
  const [opened] = useState(() => readDraft<TaskDraft>(draftKey, base));
  const draftChanged = !!opened && 'changed' in opened;
  const [draft, setDraft] = useState<TaskDraft>(() => (opened && 'value' in opened ? opened.value : start));
  const [titleTouched, setTitleTouched] = useState(false);
  // Ends follows Starts (keeping the length) only until they set Ends themselves — never changed after that.
  const [endTouched, setEndTouched] = useState(!!task);
  const [busy, setBusy] = useState(false);
  const [serverProblem, setServerProblem] = useState<string | null>(null);
  const set = (patch: Partial<TaskDraft>) => { setDraft(d => ({ ...d, ...patch })); setServerProblem(null); };
  const unsaved = !sameDraft(draft, start);
  const { settled } = useKeptDraft(draftKey, draft, unsaved, base);
  const { askDiscard, dialog } = useDiscardConfirm();
  const close = () => { settled(); onClose(); };

  const others = draft.dayOfWeek === null ? 0 : othersOn(tasks, draft.dayOfWeek, task?.id ?? null).length;
  const problems = draftProblems(draft, work, others, titleTouched);
  const valid = isValid(problems) && !!draft.title.trim();
  const clashes = draft.dayOfWeek === null ? [] : clashLines(draft, [...schoolOn(draft.dayOfWeek), ...othersOn(tasks, draft.dayOfWeek, task?.id ?? null)]);
  const offDays = offDaysText(work);
  const hint = hoursHint(work);
  const refresh = () => queryClient.invalidateQueries({ queryKey: personalTasksKey(teacherId) });

  const setStart = (startMinute: number | null) => {
    // Not past midnight: the time field can't show it (it would go blank while the reason names it).
    const followed = !endTouched && startMinute !== null && draft.startMinute !== null && draft.endMinute !== null
      ? startMinute + (draft.endMinute - draft.startMinute) : null;
    set(followed !== null && followed < 24 * 60 ? { startMinute, endMinute: followed } : { startMinute });
  };

  const save = async () => {
    if (!valid || busy) return;
    const fields = { title: draft.title.trim(), dayOfWeek: draft.dayOfWeek!, startMinute: draft.startMinute!, durationMinutes: draft.endMinute! - draft.startMinute! };
    // Valid but nothing changed: just close (house rule — Save is never off for "unchanged").
    if (task && fields.title === task.title && fields.dayOfWeek === task.dayOfWeek && fields.startMinute === task.startMinute && fields.durationMinutes === task.durationMinutes) { close(); return; }
    setBusy(true);
    try {
      if (task) await changePersonalTask(teacherId, task.id, fields); else await addPersonalTask(teacherId, fields);
      await refresh();
      showToast(task ? 'Saved' : 'Task added');
      close();
    } catch (e) {
      // Their words stay; the server's reason shows. Something changed meanwhile: fetch the fresh list too.
      setServerProblem(e instanceof Error ? e.message : 'Couldn’t save. Try again.');
      void refresh();
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!task) return;
    onClose();
    void confirm({
      entityType: 'task', entityName: task.title, title: `Delete “${task.title}”?`, actionLabel: 'Delete',
      consequence: `Every ${WEEK_DAYS[task.dayOfWeek]}, ${timeRange(task.startMinute, task.durationMinutes)}. It comes off your timetable.`,
      onConfirm: async () => {
        try {
          await deletePersonalTask(teacherId, task.id);
          settled();
          showToast('Task deleted');
        } catch (e) {
          showToast(e instanceof Error ? e.message : 'Couldn’t delete. Try again.', 'error');
        } finally {
          await refresh();
        }
      },
    });
  };

  const field: React.CSSProperties = { width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '0 12px', fontSize: 16, border: `1px solid ${C.border}`, borderRadius: 12, background: '#fff', color: C.strong, fontFamily: 'inherit' };
  const label: React.CSSProperties = { display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 700, color: C.strong };
  return (<>
    <FormModal
      phone="popup"
      title={task ? 'Edit task' : 'New task'}
      subtitle={managersCanSee ? 'Your managers can see your tasks.' : 'Only you can see your tasks.'}
      onClose={onClose}
      onCancel={() => askDiscard({ unsaved, savedName: task?.title ?? null, onDiscard: close })}
      width={480}
      primary={{
        label: busy ? (task ? 'Saving…' : 'Adding…') : task ? 'Save' : isMobile ? 'Add' : 'Add task',
        onClick: () => void save(), busy, disabled: !valid, tone: C.accent,
        hint: firstProblem(problems)?.text ?? (draft.title.trim() ? undefined : 'Add a title.'),
      }}
      destructive={task ? { label: 'Delete task', onClick: remove } : undefined}
      problemText={serverProblem ?? undefined}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {draftChanged && <StaffNoteBand>{DRAFT_CHANGED}</StaffNoteBand>}
        <div>
          <label htmlFor="ptask-title" style={label}>Title</label>
          <input id="ptask-title" style={field} value={draft.title} placeholder="e.g. Mark workbooks" autoComplete="off"
            onChange={e => { set({ title: e.target.value }); setTitleTouched(true); }} />
          <FieldNote problem={problems.title} />
        </div>
        <div>
          <span style={label}>Day</span>
          <Segmented label="Day" height={isMobile ? 44 : 36} isOn={k => k === draft.dayOfWeek} onPick={d => set({ dayOfWeek: d })}
            options={WEEK_DAYS.map((d, i) => ({ key: i, text: d.slice(0, 3), disabled: isOffDay(work, i) }))} />
          {/* The off-days note always shows (e.g. with "Choose a day." after Add on a day off, AC-PTASK-32) — except when
              the chosen day is itself one they no longer work: that red reason replaces it, never both. */}
          <FieldNote problem={problems.day} note={draft.dayOfWeek !== null && isOffDay(work, draft.dayOfWeek) ? null : offDays} />
        </div>
        <div>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label htmlFor="ptask-start" style={label}>Starts</label>
              <input id="ptask-start" type="time" step={300} style={field} value={hhmmOf(draft.startMinute)} onChange={e => setStart(minuteOf(e.target.value))} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label htmlFor="ptask-end" style={label}>Ends</label>
              <input id="ptask-end" type="time" step={300} style={field} value={hhmmOf(draft.endMinute)} onChange={e => { setEndTouched(true); set({ endMinute: minuteOf(e.target.value) }); }} />
            </div>
          </div>
          <FieldNote problem={problems.time} fallback={hint} />
        </div>
        {/* Last on purpose: it appears and grows as the times change, so nothing below it jumps. */}
        <ClashBox lines={clashes} />
      </div>
    </FormModal>
    {dialog}
  </>);
}

const firstProblem = (p: { title?: Problem; day?: Problem; time?: Problem }) => p.title ?? p.day ?? p.time;

/**
 * Under a field: its problem (grey = still to fill in, red = fix it), else a quiet hint (`fallback`, replaced by the
 * problem). A `note` is a line of its own that always shows (e.g. the days they don't work).
 */
function FieldNote({ problem, fallback, note }: { problem?: Problem; fallback?: string | null; note?: string | null }) {
  const wrong = problem?.tone === 'wrong';
  const line = problem?.text ?? fallback;
  return (
    <>
      {line && (
        <div role={wrong ? 'alert' : undefined} style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6, fontSize: 12, lineHeight: 1.4, color: wrong ? C.red : C.muted }}>
          {problem && <FontAwesomeIcon icon={wrong ? faCircleExclamation : faCircleInfo} aria-hidden style={{ fontSize: 12 }} />}
          <span>{line}</span>
        </div>
      )}
      {note && <div style={{ marginTop: line ? 2 : 6, fontSize: 12, lineHeight: 1.4, color: C.muted }}>{note}</div>}
    </>
  );
}

/** What it clashes with — a note, never a block: it saves, and sits side by side on the grid (BR-PTASK-9, 10). */
function ClashBox({ lines, readOnly = false }: { lines: string[]; readOnly?: boolean }) {
  return (
    <div role="status">
      {lines.length > 0 && (
        <div style={{ display: 'flex', gap: 8, padding: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, fontSize: 13, lineHeight: 1.4, color: C.strong }}>
          <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ marginTop: 2, fontSize: 13, color: C.amber }} />
          <div>
            {lines.length === 1
              ? <div style={{ fontWeight: 700 }}>Clashes with {lines[0]}</div>
              : <><div style={{ fontWeight: 700 }}>Clashes with:</div>{lines.map((l, i) => <div key={i}>{l}</div>)}</>}
            <div style={{ marginTop: 2, color: C.text }}>{readOnly ? 'They sit side by side.' : 'They’ll sit side by side. You can still save.'}</div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A team member's task, read-only (BR-PTASK-26): its title as the sheet's, when it repeats, why it's marked (outside their
 * hours — the grid's amber mark, in words), and what it clashes with.
 */
function ReadOnlySheet({ task, outside, clashes, onClose }: { task: PersonalTask; outside: string | null; clashes: string[]; onClose: () => void }) {
  return (
    <FormModal phone="popup" title={task.title} subtitle={`Every ${WEEK_DAYS[task.dayOfWeek]} · ${timeRange(task.startMinute, task.durationMinutes)}`} onClose={onClose} width={480}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {outside && (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 13, lineHeight: 1.4, color: C.strong }}>
            <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 12, color: C.amber }} />
            <span>{outside}</span>
          </div>
        )}
        <ClashBox lines={clashes} readOnly />
      </div>
    </FormModal>
  );
}
