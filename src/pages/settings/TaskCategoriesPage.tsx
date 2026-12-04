import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronRight, faPen, faPlus } from '@fortawesome/free-solid-svg-icons';
import { ApiError, isStaleRefusal } from '../../api/client.js';
import {
  TASK_CATEGORIES_KEY, createTaskCategory, deleteTaskCategory, fetchTaskCategories, invalidateTaskData, reorderTaskCategories, updateTaskCategory,
} from '../../api/taskCategories.js';
import { fetchSubjects, fetchTasks } from '../../api/planner.js';
import { useToast } from '../../components/common/Toast.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { TaskCategory } from '../../types/index.js';
import SettingsNote from './SettingsNote.js';
import TaskCategoryModal, { type TaskCategoryDraft } from './TaskCategoryModal.js';
import { taskCountText } from './taskCategories.js';
import { openRowProps } from './orderedList/openRow.js';
import { DragHandle, ListLoading, ReorderAnnouncer, ReorderArrows } from './orderedList/ReorderControls.js';
import { LIST_C as C, LIST_ROW_CLASS, LIST_ROW_CSS, listCard as card, listLinkBtn as linkBtn, listRow } from './orderedList/orderedListStyles.js';
import { useListReorder } from './orderedList/useListReorder.js';
import { useCanEditThisSetting } from './useSettingsAccess.js';

// Settings → Operations → Task categories (FB-16, task-categories.md; UI-CONVENTIONS §5 "An ordered settings list
// saved item by item"). The school's own list: name, colour (set by the system) and whether new tasks in it count as
// working time. Order = the task editor's dropdown order. Tasks themselves are set up in the Planner.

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
  const order = useListReorder<TaskCategory, TaskCategory[]>({
    queryKey: TASK_CATEGORIES_KEY, items: categories, withOrder: (_data, next) => next,
    save: reorderTaskCategories, refresh: () => qc.invalidateQueries({ queryKey: TASK_CATEGORIES_KEY }),
  });

  // Subjects and task categories are one colour group (BR-COLOUR-4).
  const colorGroup = [
    ...subjects.map(s => ({ id: `subject-${s.id}`, name: s.name, color: s.color })),
    ...categories.map(c => ({ id: c.id, name: c.name, color: c.color })),
  ];

  const save = useMutation({
    mutationFn: async (d: TaskCategoryDraft): Promise<void> => { if (editing) await updateTaskCategory(editing.id, d); else await createTaskCategory(d); },
    onSuccess: async () => { await invalidateTaskData(qc); showToast(editing ? 'Saved' : 'Category added'); setEditing(undefined); },
    onError: e => {
      showToast(e instanceof Error && e.message ? e.message : 'Couldn’t save the category.', 'error');
      // The list changed meanwhile: refresh so the name check is current; the category itself gone (404) — close.
      if (isStaleRefusal(e)) { void invalidateTaskData(qc); if (e instanceof ApiError && e.status === 404) setEditing(undefined); }
    },
  });

  /** Delete — after the pop-up closes. Tasks that use it move to the category picked here, in the same step (BR-TCAT-13). */
  const askDelete = (c: TaskCategory) => {
    setEditing(undefined);
    const used = tasks.filter(t => t.categoryId === c.id).map(t => t.name);
    const others = categories.filter(x => x.id !== c.id);
    if (!others.length) {
      void confirm({
        entityType: 'Category', entityName: c.name, title: `Can’t delete “${c.name}”`,
        blocked: true,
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
        catch (e) {
          showToast(e instanceof Error && e.message ? e.message : 'Couldn’t delete the category.', 'error');
          // Refused because this page was out of date (a task was given it, or the target went): refresh and close, so the
          // next try opens with the real tasks and the "Move them to" choice. Anything else: stay open to retry.
          void invalidateTaskData(qc);
          if (!isStaleRefusal(e)) throw e;
        }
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
        <ListLoading label="Loading task categories" />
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
                const rowAction = canEdit && !reordering ? () => setEditing(c) : undefined;
                return (
                  <li key={c.id} className={LIST_ROW_CLASS} {...order.dropTarget(c.id)} {...openRowProps(c.name, rowAction, isMobile)} style={listRow(i === 0, !!rowAction)}>
                    {canEdit && !isMobile && <DragHandle name={c.name} onStart={() => order.startDrag(c.id)} onMove={by => order.moveBy(c.id, by)} />}
                    <span aria-hidden style={{ width: 10, height: 10, borderRadius: '50%', background: c.color, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                      {/* Only the exception is said — so Break stands out without a column of switches. */}
                      {!c.newTasksUseWorkTime && <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>New tasks don’t count as working time</div>}
                    </div>
                    {reordering ? (
                      <ReorderArrows name={c.name} first={i === 0} last={i === categories.length - 1} onMove={by => order.moveBy(c.id, by)} />
                    ) : (
                      <>
                        <span style={{ fontSize: 13, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{taskCountText(c.taskCount)}</span>
                        {canEdit && (isMobile
                          ? <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: C.muted }} />
                          : <button type="button" onClick={e => { e.stopPropagation(); setEditing(c); }} aria-label={`Edit ${c.name}`} title="Edit"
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
          <style>{LIST_ROW_CSS}</style>
          <ReorderAnnouncer text={order.announce} />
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
        {/* Hugs the chosen text (§4) — a native select is as wide as its longest option and would drop to its own line. */}
        <span className="frame" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, height: 36, padding: '0 10px', border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', boxSizing: 'border-box', maxWidth: '100%' }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: target.color, flexShrink: 0 }} />
          <span style={{ fontSize: 13, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{target.name}</span>
          <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 10, color: C.muted }} />
          <select value={to} onChange={e => { setTo(e.target.value); onPick(e.target.value); }} aria-label={`Move ${names.length === 1 ? 'it' : 'them'} to`}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, fontSize: 16, cursor: 'pointer' }}>
            {others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </span>
      </label>
      <div style={{ fontSize: 12, color: C.muted }}>{names.length === 1 ? 'It' : 'They'}’ll show in {target.name}’s colour. Nothing else about {names.length === 1 ? 'it' : 'them'} changes.</div>
    </div>
  );
}

