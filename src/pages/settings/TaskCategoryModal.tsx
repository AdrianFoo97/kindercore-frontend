import { useState } from 'react';
import FormModal from '../../components/common/FormModal.js';
import { FormRow, FormSwitch } from '../../components/common/FormRow.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { TaskCategory } from '../../types/index.js';
import { changedColor, freeColor, sharingColor } from '../../utils/freeColor.js';
import ItemColorField from '../../components/common/ItemColorField.js';
import { categoryFormProblem, type ColorItem } from './taskCategories.js';

// Settings → Task categories → New category / Edit category (UI-CONVENTIONS §5, task-categories.md UC-TCAT-1/2).
// Name, colour (set by the system, "Change colour" — BR-COLOUR-*), and whether new tasks in it count as working time.
// Edit also says which tasks use it, and offers Delete (the caller confirms and moves its tasks).

export interface TaskCategoryDraft { name: string; color: string; newTasksUseWorkTime: boolean }

const MAX_USED_NAMES = 5;

export default function TaskCategoryModal({ category, categories, colorGroup, usedBy, busy, onSave, onDelete, onClose }: {
  /** null = a new category. */
  category: TaskCategory | null;
  categories: TaskCategory[];
  /** Everything in the same colour group (subjects + task categories) — for an unused colour and the "has this colour too" note. */
  colorGroup: ColorItem[];
  /** Names of the tasks in it (edit). */
  usedBy: string[];
  busy: boolean;
  onSave: (draft: TaskCategoryDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const others = colorGroup.filter(c => c.id !== category?.id);
  const [draft, setDraft] = useState<TaskCategoryDraft>(() => category
    ? { name: category.name, color: category.color, newTasksUseWorkTime: category.newTasksUseWorkTime }
    : { name: '', color: freeColor(others.map(o => o.color)), newTasksUseWorkTime: true });
  const [initial] = useState(() => JSON.stringify(draft));
  const [nameTouched, setNameTouched] = useState(false);
  const dirty = JSON.stringify(draft) !== initial;
  const problem = categoryFormProblem(draft.name, categories, category?.id ?? null);
  const set = (patch: Partial<TaskCategoryDraft>) => setDraft(d => ({ ...d, ...patch }));
  const field: React.CSSProperties = { height: isMobile ? 44 : 36, fontSize: isMobile ? 16 : 14 };
  const usedText = usedBy.length
    ? usedBy.slice(0, MAX_USED_NAMES).join(', ') + (usedBy.length > MAX_USED_NAMES ? ` and ${usedBy.length - MAX_USED_NAMES} more` : '')
    : 'No tasks yet.';

  return (
    <FormModal title={category ? 'Edit category' : 'New category'} onClose={onClose} width={480}
      primary={{
        // Save is on whenever the form is valid; with nothing changed it just closes (user's rule, 2026-12-03).
        label: busy ? 'Saving…' : category ? 'Save' : 'Add category', busy, onClick: () => (category && !dirty ? onClose() : onSave({ ...draft })),
        disabled: !!problem, hint: problem ?? undefined,
      }}
      destructive={category && onDelete ? { label: 'Delete category', onClick: onDelete } : undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <FormRow label="Name" htmlFor="category-name" isMobile={isMobile}>
          <input id="category-name" autoFocus={!category} value={draft.name} onChange={e => { setNameTouched(true); set({ name: e.target.value }); }}
            style={{ width: '100%', ...field, padding: '0 12px', border: '1px solid #e2e8f0', borderRadius: 8, fontFamily: 'inherit', color: '#0f172a', boxSizing: 'border-box' }} />
          {nameTouched && problem && <div role="alert" style={{ marginTop: 6, fontSize: 12, color: '#b91c1c' }}>{problem}</div>}
        </FormRow>
        <FormRow label="Colour" isMobile={isMobile}>
          <ItemColorField isMobile={isMobile} color={draft.color} sharedWith={sharingColor(draft.color, others)}
            onChange={() => set({ color: changedColor(draft.color, others.map(o => o.color)) })} />
        </FormRow>
        <div style={{ marginTop: 8 }}>
          <FormRow label="" isMobile={isMobile}>
            <FormSwitch trailing={isMobile} on={draft.newTasksUseWorkTime} onChange={v => set({ newTasksUseWorkTime: v })} title="New tasks count as working time"
              hint="Turn off for breaks: new tasks in it won’t use up the teacher’s hours." />
          </FormRow>
        </div>
        {category && (
          <FormRow label="Used by" isMobile={isMobile}>
            <p style={{ margin: 0, fontSize: 13, color: usedBy.length ? '#0f172a' : '#64748b', lineHeight: isMobile ? undefined : '36px' }}>{usedText}</p>
          </FormRow>
        )}
      </div>
    </FormModal>
  );
}
