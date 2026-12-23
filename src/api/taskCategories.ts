import type { QueryClient } from '@tanstack/react-query';
import { apiFetch } from './client.js';
import type { TaskCategory } from '../types/index.js';

// Task categories (Settings → Task categories; FB-16). A task's colour is its category's, so a change here refreshes
// everything that shows a task (Planner lists and blocks, the staff timetables) — `invalidateTaskData`.

export const TASK_CATEGORIES_KEY = ['planner-task-categories'] as const;

export const fetchTaskCategories = () => apiFetch<TaskCategory[]>('/api/planner/task-categories');

export interface TaskCategoryInput { name: string; color: string; newTasksUseWorkTime: boolean }

export const createTaskCategory = (data: TaskCategoryInput) =>
  apiFetch<{ id: string }>('/api/planner/task-categories', { method: 'POST', body: JSON.stringify(data) });

export const updateTaskCategory = (id: string, data: Partial<TaskCategoryInput>) =>
  apiFetch<{ ok: true }>(`/api/planner/task-categories/${id}`, { method: 'PUT', body: JSON.stringify(data) });

export const reorderTaskCategories = (orderedIds: string[]) =>
  apiFetch<{ ok: true }>('/api/planner/task-categories/reorder', { method: 'POST', body: JSON.stringify({ orderedIds }) });

/** Deletes it; its tasks (if any) move to `moveTo` in the same step. */
export const deleteTaskCategory = (id: string, moveTo?: string) =>
  apiFetch<{ moved: number }>(`/api/planner/task-categories/${id}${moveTo ? `?moveTo=${encodeURIComponent(moveTo)}` : ''}`, { method: 'DELETE' });

const TASK_LIST_KEY = ['planner-tasks'] as const;
/** Everything that shows a task's category or colour (ARCHITECTURE §8) — the task list among them. */
const TASK_DATA_KEYS = [TASK_CATEGORIES_KEY, TASK_LIST_KEY, ['planner-blocks'], ['staff-timetable'], ['class-timetable'], ['saved-timetables']] as const;
const refreshTaskKeys = (qc: QueryClient) => TASK_DATA_KEYS.map(queryKey => ({ queryKey, done: qc.invalidateQueries({ queryKey: [...queryKey] }) }));

/** After a category or task change: refreshes everything that shows a task, resolving once all of it is in. */
export const invalidateTaskData = (qc: QueryClient) => Promise.all(refreshTaskKeys(qc).map(r => r.done));

/** The same refresh, resolving once the task list itself is in — the rest refreshes behind it (a pop-up that stays open
 * after Save waits only for what it shows). */
export const invalidateTaskDataForList = (qc: QueryClient) => refreshTaskKeys(qc).find(r => r.queryKey === TASK_LIST_KEY)!.done;
