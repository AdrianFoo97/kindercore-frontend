import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faChevronRight, faGripVertical, faPen, faPlus } from '@fortawesome/free-solid-svg-icons';
import {
  TASK_CATEGORIES_KEY, createTaskCategory, deleteTaskCategory, fetchTaskCategories, invalidateTaskData, reorderTaskCategories, updateTaskCategory,
} from '../../api/taskCategories.js';
import { fetchSubjects, fetchTasks } from '../../api/planner.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { TaskCategory } from '../../types/index.js';
import SettingsNote from './SettingsNote.js';
import TaskCategoryModal, { type TaskCategoryDraft } from './TaskCategoryModal.js';
import { dropped, moved, taskCountText } from './taskCategories.js';
import { useCanEditThisSetting } from './useSettingsAccess.js';

// Settings → Operations → Task categories (FB-16, task-categories.md; UI-CONVENTIONS §5 "An ordered settings list
// saved item by item"). The school's own list: name, colour (set by the system) and whether new tasks in it count as
// working time. Order = the task editor's dropdown order. Tasks themselves are set up in the Planner.

const C = { text: '#0f172a', muted: '#64748b', border: '#e2e8f0', line: '#eceef2', accent: '#5a67d8', hover: '#f8fafc' };

export default function TaskCategoriesPage() {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { confirm } = useDeleteDialog();
  const canEdit = useCanEditThisSetting();
  const list = useQuery({ queryKey: TASK_CATEGORIES_KEY, queryFn: fetchTaskCategories });
  const { data: subjects = [] } = useQuery({ queryKey: ['planner-subjects'], queryFn: fetchSubjects });
  const { data: tasks = [] } = useQuery({ queryKey: ['planner-tasks'], queryFn: fetchTasks });
  const categories = list.data ?? [];
  /** The open pop-up: a category, or null for a new one. */
  const [editing, setEditing] = useState<TaskCategory | null | undefined>(undefined);
  const [reordering, setReordering] = useState(false);
  const [announce, setAnnounce] = useState('');
  const dragId = useRef<string | null>(null);

  // Subjects and task categories are one colour group (BR-COLOUR-4).
  const colorGroup = [
    ...subjects.map(s => ({ id: `subject-${s.id}`, name: s.name, color: s.color })),
    ...categories.map(c => ({ id: c.id, name: c.name, color: c.color })),
  ];

  const reorder = useMutation({
    mutationFn: (next: TaskCategory[]) => reorderTaskCategories(next.map(c => c.id)),
    onMutate: async next => {
      await qc.cancelQueries({ queryKey: TASK_CATEGORIES_KEY });
      const before = qc.getQueryData<TaskCategory[]>(TASK_CATEGORIES_KEY);
      qc.setQueryData(TASK_CATEGORIES_KEY, next);
      return { before };
    },
    onError: (_e, _next, ctx) => { if (ctx?.before) qc.setQueryData(TASK_CATEGORIES_KEY, ctx.before); showToast('Couldn’t save the order.', 'error'); },
    onSettled: () => qc.invalidateQueries({ queryKey: TASK_CATEGORIES_KEY }),
  });
  const moveTo = (next: TaskCategory[] | null, id: string) => {
    if (!next) return;
    reorder.mutate(next);
    const at = next.findIndex(c => c.id === id);
    setAnnounce(`${next[at].name} moved to ${at + 1} of ${next.length}`);
  };

  const save = useMutation({
    mutationFn: async (d: TaskCategoryDraft): Promise<void> => { if (editing) await updateTaskCategory(editing.id, d); else await createTaskCategory(d); },
    onSuccess: async () => { await invalidateTaskData(qc); showToast(editing ? 'Saved' : 'Category added'); setEditing(undefined); },
    onError: e => showToast(e instanceof Error && e.message ? e.message : 'Couldn’t save the category.', 'error'),
  });

  /** Delete — after the pop-up closes. Tasks that use it move to the category picked here, in the same step (BR-TCAT-13). */
  const askDelete = (c: TaskCategory) => {
    setEditing(undefined);
    const used = tasks.filter(t => t.categoryId === c.id).map(t => t.name);
    const others = categories.filter(x => x.id !== c.id);
    if (!others.length) {
      void confirm({
        entityType: 'Category', entityName: c.name, title: `Can’t delete “${c.name}”`,
        dependencies: [{ label: 'category', count: 1 }],
        blockedHint: 'It’s the only category, and every task needs one. Add another category first.',
        onConfirm: () => {},
      });
      return;
    }
    const target = { id: others[0].id };
    void confirm({
      entityType: 'Category', entityName: c.name, title: `Delete “${c.name}”?`,
      consequence: used.length ? usesLine(used) : 'It’s removed from the task editor’s list.',
      actionLabel: used.length ? 'Move and delete' : 'Delete',
      extra: used.length ? <MoveTasksTo names={used} others={others} onPick={id => { target.id = id; }} /> : undefined,
      onConfirm: async () => {
        try { await deleteTaskCategory(c.id, used.length ? target.id : undefined); await invalidateTaskData(qc); showToast('Category deleted'); }
        catch (e) { showToast(e instanceof Error && e.message ? e.message : 'Couldn’t delete the category.', 'error'); throw e; }
      },
    });
  };

  return (
    <div className="m-pad">
      <h1>Task categories</h1>
      <SettingsNote>
        Tasks themselves are set up in the Planner: Details → Tasks.{!isMobile && <> <Link to="/tools/operations-planner" style={{ fontWeight: 600, color: C.accent }}>Open the Planner</Link></>}
      </SettingsNote>

      {list.isLoading ? (
        <div style={card}><div style={{ padding: 24 }}><LoadingSpinner label="Loading task categories" /></div></div>
      ) : list.isError ? (
        <div style={{ ...card, padding: 16, display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, color: C.text }}>
          Couldn’t load the task categories.
          <button type="button" onClick={() => void list.refetch()} style={linkBtn(isMobile)}>Retry</button>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0 12px' }}>
            <span style={{ fontSize: 13, color: C.muted, flex: 1 }}>{categories.length} {categories.length === 1 ? 'category' : 'categories'}</span>
            {canEdit && isMobile && categories.length > 1 && (
              <button type="button" onClick={() => setReordering(r => !r)} style={linkBtn(true)}>{reordering ? 'Done' : 'Reorder'}</button>
            )}
            {canEdit && !reordering && (
              <button type="button" onClick={() => setEditing(null)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 8, background: C.accent, color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> Add category
              </button>
            )}
          </div>

          {!categories.length ? (
            <div style={{ ...card, padding: 16, fontSize: 13, color: C.muted }}>No categories yet.</div>
          ) : (
            <ul style={{ ...card, listStyle: 'none', margin: 0, padding: 0 }}>
              {categories.map((c, i) => {
                const rowAction = isMobile && canEdit && !reordering ? () => setEditing(c) : undefined;
                return (
                  <li key={c.id} className="tc-row"
                    onDragOver={e => { if (dragId.current) e.preventDefault(); }}
                    onDrop={() => { if (dragId.current) moveTo(dropped(categories, dragId.current, c.id), dragId.current); dragId.current = null; }}
                    onClick={rowAction}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '12px 16px', boxSizing: 'border-box', borderTop: i ? `1px solid ${C.line}` : 'none', cursor: rowAction ? 'pointer' : 'default' }}>
                    {canEdit && !isMobile && (
                      <button type="button" draggable aria-label={`Move ${c.name} — drag, or use the arrow keys`} title="Drag to reorder"
                        onDragStart={e => { dragId.current = c.id; e.dataTransfer.effectAllowed = 'move'; }}
                        onKeyDown={e => {
                          if (e.key === 'ArrowUp') { e.preventDefault(); moveTo(moved(categories, c.id, -1), c.id); }
                          if (e.key === 'ArrowDown') { e.preventDefault(); moveTo(moved(categories, c.id, 1), c.id); }
                        }}
                        style={{ width: 28, height: 28, flexShrink: 0, border: 'none', borderRadius: 6, background: 'none', color: '#94a3b8', cursor: 'grab' }}>
                        <FontAwesomeIcon icon={faGripVertical} />
                      </button>
                    )}
                    <span aria-hidden style={{ width: 10, height: 10, borderRadius: '50%', background: c.color, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                      {/* Only the exception is said — so Break stands out without a column of switches. */}
                      {!c.newTasksUseWorkTime && <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>New tasks don’t count as working time</div>}
                    </div>
                    {reordering ? (
                      <span style={{ display: 'flex', gap: 4 }}>
                        <ArrowBtn icon={faArrowUp} label={`Move ${c.name} up`} disabled={i === 0} onClick={() => moveTo(moved(categories, c.id, -1), c.id)} />
                        <ArrowBtn icon={faArrowDown} label={`Move ${c.name} down`} disabled={i === categories.length - 1} onClick={() => moveTo(moved(categories, c.id, 1), c.id)} />
                      </span>
                    ) : (
                      <>
                        <span style={{ fontSize: 13, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{taskCountText(c.taskCount)}</span>
                        {canEdit && (isMobile
                          ? <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: C.muted }} />
                          : <button type="button" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`} title="Edit"
                              style={{ width: 28, height: 28, flexShrink: 0, border: 'none', borderRadius: 6, background: 'none', color: C.muted, cursor: 'pointer' }}>
                              <FontAwesomeIcon icon={faPen} style={{ fontSize: 12 }} />
                            </button>)}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <style>{`.tc-row:hover { background: ${C.hover}; }`}</style>
          <div aria-live="polite" style={srOnly}>{announce}</div>
        </>
      )}

      {editing !== undefined && (
        <TaskCategoryModal
          key={editing?.id ?? 'new'}
          category={editing} categories={categories} colorGroup={colorGroup}
          usedBy={editing ? tasks.filter(t => t.categoryId === editing.id).map(t => t.name) : []}
          busy={save.isPending} onSave={d => save.mutate(d)}
          onDelete={editing ? () => askDelete(editing) : undefined}
          onClose={() => setEditing(undefined)} />
      )}
    </div>
  );
}

/** "Day Care uses it." / "Gate duty and Nap watch use it." / "A, B and 3 more use it." */
function usesLine(names: string[]): string {
  const who = names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
  return `${who} ${names.length === 1 ? 'uses' : 'use'} it.`;
}

/** "Move them to [category ▾]" inside the delete dialog — the choice is read when Delete is pressed. */
function MoveTasksTo({ names, others, onPick }: { names: string[]; others: TaskCategory[]; onPick: (id: string) => void }) {
  const [to, setTo] = useState(others[0].id);
  const target = others.find(o => o.id === to) ?? others[0];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: C.text }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        Move {names.length === 1 ? 'it' : 'them'} to
        <span className="frame" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, height: 36, padding: '0 10px', border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', boxSizing: 'border-box' }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: target.color }} />
          <select className="in-frame" value={to} onChange={e => { setTo(e.target.value); onPick(e.target.value); }}
            style={{ border: 'none', background: 'transparent', fontSize: 13, fontFamily: 'inherit', color: C.text, height: 34 }}>
            {others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </span>
      </label>
      <div style={{ fontSize: 12, color: C.muted }}>{names.length === 1 ? 'It' : 'They'}’ll show in {target.name}’s colour. Nothing else about {names.length === 1 ? 'it' : 'them'} changes.</div>
    </div>
  );
}

function ArrowBtn({ icon, label, disabled, onClick }: { icon: typeof faArrowUp; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={e => { e.stopPropagation(); onClick(); }}
      style={{ width: 44, height: 44, border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', color: disabled ? '#cbd5e1' : C.text, cursor: disabled ? 'default' : 'pointer' }}>
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

const card: React.CSSProperties = { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden' };
const linkBtn = (mobile: boolean): React.CSSProperties => ({ minHeight: mobile ? 44 : 28, padding: '0 8px', border: 'none', borderRadius: 6, background: 'none', color: C.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' });
const srOnly: React.CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };
