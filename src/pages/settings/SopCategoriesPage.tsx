import { useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faEyeSlash, faPen, faPlus } from '@fortawesome/free-solid-svg-icons';
import { ApiError, isStaleRefusal } from '../../api/client.js';
import {
  SOP_CATEGORIES_KEY, SOP_CATEGORY_POSITIONS_KEY, createCategory, deleteCategory, fetchCategories, fetchCategoryPositions,
  reorderCategories, updateCategory, type SopCategory, type SopCategoryDraft,
} from '../../api/sop-categories.js';
import { fetchTemplates } from '../../api/sop-templates.js';
import { useToast } from '../../components/common/Toast.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import SopCategoryModal from './SopCategoryModal.js';
import { deleteConsequence, guideCountText, guideCounts, onlyCategoryCount, whoSeesText } from './sopCategories.js';
import { openRowProps } from './orderedList/openRow.js';
import { DragHandle, ListLoading, ReorderAnnouncer, ReorderArrows } from './orderedList/ReorderControls.js';
import { LIST_C as C, LIST_ROW_CLASS, LIST_ROW_CSS, listCard as card, listLinkBtn as linkBtn, listRow } from './orderedList/orderedListStyles.js';
import { useListReorder } from './orderedList/useListReorder.js';
import { useCanEditThisSetting } from './useSettingsAccess.js';

// Settings → How-to guides → Categories (UI-CONVENTIONS §5 "An ordered settings list saved item by item" and "How-to
// guide categories — who can see each"; how-to-guides.md §6, ADR 0076). What guides are filed under, in the library's
// order, and which positions may see each: a category open to no position is hidden from staff. Guide managers and
// admins (who keep this page) see every category whatever its positions.

/** Everything that shows a category or a guide's categories. */
async function refreshGuideData(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: SOP_CATEGORIES_KEY }),
    qc.invalidateQueries({ queryKey: ['sop-templates'] }),
    qc.invalidateQueries({ queryKey: ['sop-template'] }),
  ]);
}

export default function SopCategoriesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { confirm } = useDeleteDialog();
  const canEdit = useCanEditThisSetting();
  const list = useQuery({ queryKey: SOP_CATEGORIES_KEY, queryFn: fetchCategories });
  const guides = useQuery({ queryKey: ['sop-templates'], queryFn: () => fetchTemplates() });
  const positions = useQuery({ queryKey: SOP_CATEGORY_POSITIONS_KEY, queryFn: fetchCategoryPositions, enabled: canEdit });
  const categories = list.data ?? [];
  const filed = guideCounts(guides.data ?? []);
  /** The open pop-up: a category, or null for a new one. */
  const [editing, setEditing] = useState<SopCategory | null | undefined>(undefined);
  const [reordering, setReordering] = useState(false);
  const order = useListReorder<SopCategory, SopCategory[]>({
    queryKey: SOP_CATEGORIES_KEY, items: categories, withOrder: (_data, next) => next,
    save: reorderCategories, refresh: () => refreshGuideData(qc),
  });

  const save = useMutation({
    mutationFn: async (d: SopCategoryDraft): Promise<void> => { if (editing) await updateCategory(editing.id, d); else await createCategory(d); },
    onSuccess: async () => { await refreshGuideData(qc); showToast(editing ? 'Saved' : 'Category added'); setEditing(undefined); },
    onError: e => {
      showToast(e instanceof Error && e.message ? e.message : 'Couldn’t save the category.', 'error');
      // Out of date (a position went, or the category itself): refresh; gone (404) — close.
      if (isStaleRefusal(e)) {
        void refreshGuideData(qc); void positions.refetch();
        if (e instanceof ApiError && e.status === 404) setEditing(undefined);
      }
    },
  });

  /** Delete — after the pop-up closes. Not blocked: guides left with no category show to every staff member (BR-GUIDE-6). */
  const askDelete = (c: SopCategory) => {
    setEditing(undefined);
    const n = filed.get(c.id) ?? 0;
    void confirm({
      entityType: 'Category', entityName: c.name, title: `Delete “${c.name}”?`,
      consequence: deleteConsequence(n, onlyCategoryCount(guides.data ?? [], c.id)),
      actionLabel: 'Delete',
      onConfirm: async () => {
        try { await deleteCategory(c.id); await refreshGuideData(qc); showToast('Category deleted'); }
        catch (e) {
          showToast(e instanceof Error && e.message ? e.message : 'Couldn’t delete the category.', 'error');
          void refreshGuideData(qc);
          if (!isStaleRefusal(e)) throw e;
        }
      },
    });
  };

  const body = list.isLoading ? (
    <ListLoading label="Loading categories" />
  ) : list.isError ? (
    <div style={{ ...card, padding: 16, display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, color: C.text }}>
      Couldn’t load the categories.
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
            const who = whoSeesText(c, positions.data);
            return (
              <li key={c.id} className={LIST_ROW_CLASS} {...order.dropTarget(c.id)} {...openRowProps(c.name, rowAction, isMobile)} style={listRow(i === 0, !!rowAction)}>
                {canEdit && !isMobile && <DragHandle name={c.name} onStart={() => order.startDrag(c.id)} onMove={by => order.moveBy(c.id, by)} />}
                <span aria-hidden style={{ width: 10, height: 10, borderRadius: '50%', background: c.color, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 500, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                  {/* Who sees it always shows — it's what people come here to check. Hidden is a choice, not a fault: grey. */}
                  <div style={{ marginTop: 2, fontSize: 12, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {who ?? <><FontAwesomeIcon icon={faEyeSlash} aria-hidden style={{ fontSize: 11, marginRight: 6 }} />Hidden from staff</>}
                  </div>
                </div>
                {reordering ? (
                  <ReorderArrows name={c.name} first={i === 0} last={i === categories.length - 1} onMove={by => order.moveBy(c.id, by)} />
                ) : (
                  <>
                    <span style={{ fontSize: 13, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{guideCountText(filed.get(c.id) ?? 0)}</span>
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
  );

  return (
    <div className={embedded ? undefined : 'm-pad'}>
      {!embedded && <h1>How-to guide categories</h1>}
      {body}
      {editing !== undefined && (
        <SopCategoryModal
          key={editing?.id ?? 'new'}
          category={editing} categories={categories}
          positions={positions.data} positionsFailed={positions.isError} onRetryPositions={() => void positions.refetch()}
          guideCount={editing ? filed.get(editing.id) ?? 0 : 0}
          busy={save.isPending} onSave={d => save.mutate(d)}
          onDelete={editing ? () => askDelete(editing) : undefined}
          onClose={() => setEditing(undefined)} />
      )}
    </div>
  );
}
