import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faPen, faPlus } from '@fortawesome/free-solid-svg-icons';
import { isStaleRefusal } from '../../api/client.js';
import {
  createNoticeCategory, deleteNoticeCategory, fetchNoticeCategories, invalidateNoticeCategories, noticeCategoriesKey,
  reorderNoticeCategories, updateNoticeCategory, type NoticeCategory, type NoticeCategoryInput,
} from '../../api/staffNoticeCategories.js';
import { fetchSettings } from '../../api/settings.js';
import { SHOW_DAYS_DEFAULT, SHOW_DAYS_SETTING } from '../../api/staffNotices.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import CategoryTile from '../staffNotices/CategoryTile.js';
import { pickableIconGroups } from '../staffNotices/noticeIcons.js';
import NoticeCategoryModal from './NoticeCategoryModal.js';
import { noticeCountText } from './noticeCategories.js';
import { openRowProps } from './orderedList/openRow.js';
import { DragHandle, ListLoading, ReorderAnnouncer, ReorderArrows } from './orderedList/ReorderControls.js';
import { LIST_C as C, LIST_ROW_CLASS, LIST_ROW_CSS, listCard as card, listLinkBtn as linkBtn, listRow } from './orderedList/orderedListStyles.js';
import { useListReorder } from './orderedList/useListReorder.js';
import { useCanEditThisSetting } from './useSettingsAccess.js';

// Settings → HRMS → Employee Relations → Notice categories (staff-noticeboard.md §14; design: notice categories). The
// school's kinds of notice — name, icon, colour (set by the app) and starting values for new notices — in the order the
// notice form and the board's filter show them. General is the default (new notices start on it) and New students is
// built in for school news: neither can be deleted. Deleting one in use moves its notices to the category picked.

type ListData = { categories: NoticeCategory[]; icons?: string[] };

export default function NoticeCategoriesPage() {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { confirm } = useDeleteDialog();
  const canEdit = useCanEditThisSetting();
  const list = useQuery({ queryKey: noticeCategoriesKey, queryFn: fetchNoticeCategories });
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const showDays = Number((settings.data as Record<string, unknown> | undefined)?.[SHOW_DAYS_SETTING]) || SHOW_DAYS_DEFAULT;
  const categories = list.data?.categories ?? [];
  const iconGroups = pickableIconGroups(list.data?.icons);
  const [editing, setEditing] = useState<NoticeCategory | null | undefined>(undefined);
  const [reordering, setReordering] = useState(false);
  const order = useListReorder<NoticeCategory, ListData>({
    queryKey: noticeCategoriesKey, items: categories, withOrder: (data, next) => ({ ...data, categories: next }),
    save: reorderNoticeCategories, refresh: () => invalidateNoticeCategories(qc),
  });

  const save = useMutation({
    mutationFn: async (d: NoticeCategoryInput): Promise<void> => {
      if (!editing) { await createNoticeCategory(d); return; }
      // New students: only its name and colour can change — the server refuses anything else for it.
      await updateNoticeCategory(editing.id, editing.builtIn === 'SCHOOL_NEWS' ? { name: d.name, color: d.color } : d);
    },
    onSuccess: async () => { await invalidateNoticeCategories(qc); showToast(editing ? 'Saved' : 'Category added'); setEditing(undefined); },
    onError: e => showToast(e instanceof Error && e.message ? e.message : 'Couldn’t save the category.', 'error'),
  });

  /** Delete — after the pop-up closes. Notices that use it move to the category picked here, in the same step (BR-NB-49). */
  const askDelete = (c: NoticeCategory) => {
    setEditing(undefined);
    const used = c.noticeCount ?? 0;
    // Any other category but New students; the default first. General can't be deleted, so there's always one.
    const targets = categories.filter(x => x.id !== c.id && x.builtIn !== 'SCHOOL_NEWS')
      .sort((a, b) => Number(b.builtIn === 'DEFAULT') - Number(a.builtIn === 'DEFAULT'));
    const target = { id: targets[0]?.id ?? '' };
    void confirm({
      entityType: 'Category', entityName: c.name, title: `Delete “${c.name}”?`,
      consequence: used ? `${used === 1 ? '1 notice uses' : `${used} notices use`} it.` : 'It’s removed from the notice form’s list.',
      actionLabel: used ? 'Move and delete' : 'Delete',
      extra: used ? <MoveNoticesTo count={used} others={targets} onPick={id => { target.id = id; }} /> : undefined,
      onConfirm: async () => {
        try {
          await deleteNoticeCategory(c.id, used ? target.id : undefined);
          await invalidateNoticeCategories(qc);
          showToast('Category deleted');
        } catch (e) {
          showToast(e instanceof Error && e.message ? e.message : 'Couldn’t delete the category.', 'error');
          // Refused because this page was out of date (someone posted in it, or the target went): refresh and close, so
          // the next try opens with the real count and the "Move them to" choice. Anything else: stay open to retry.
          void invalidateNoticeCategories(qc);
          if (!isStaleRefusal(e)) throw e;
        }
      },
    });
  };

  return (
    <div className="m-pad">
      <h1>Notice categories</h1>
      {list.isLoading ? (
        <ListLoading label="Loading notice categories" />
      ) : list.isError ? (
        <div style={{ ...card, padding: 16, display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, color: C.text }}>
          Couldn’t load the notice categories.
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
          <ul style={{ ...card, listStyle: 'none', margin: 0, padding: 0 }}>
            {categories.map((c, i) => {
              const rowAction = canEdit && !reordering ? () => setEditing(c) : undefined;
              const starts = [c.newNoticesAskConfirm && 'ask to confirm', c.newNoticesNoEnd && 'no end date'].filter(Boolean);
              return (
                <li key={c.id} className={LIST_ROW_CLASS} {...order.dropTarget(c.id)} {...openRowProps(c.name, rowAction, isMobile)} style={listRow(i === 0, !!rowAction)}>
                  {canEdit && !isMobile && <DragHandle name={c.name} onStart={() => order.startDrag(c.id)} onMove={by => order.moveBy(c.id, by)} />}
                  <CategoryTile color={c.color} icon={c.icon} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ fontSize: 14, fontWeight: 500, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                      {c.builtIn && <span style={badge}>{c.builtIn === 'DEFAULT' ? 'Default' : 'Built in'}</span>}
                    </div>
                    {starts.length > 0 && <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>New notices {starts.join(' · ')}</div>}
                  </div>
                  {reordering ? (
                    <ReorderArrows name={c.name} first={i === 0} last={i === categories.length - 1} onMove={by => order.moveBy(c.id, by)} />
                  ) : (
                    <>
                      <span style={{ fontSize: 13, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {c.builtIn === 'SCHOOL_NEWS' ? 'School news' : noticeCountText(c.noticeCount ?? 0)}
                      </span>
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
          <style>{LIST_ROW_CSS}</style>
          <ReorderAnnouncer text={order.announce} />
        </>
      )}

      {editing !== undefined && (
        <NoticeCategoryModal key={editing?.id ?? 'new'} category={editing} categories={categories} iconGroups={iconGroups} showDays={showDays}
          busy={save.isPending} onSave={d => save.mutate(d)}
          onDelete={editing && !editing.builtIn ? () => askDelete(editing) : undefined}
          onClose={() => setEditing(undefined)} />
      )}
    </div>
  );
}

/** "Move them to [category ▾]" inside the delete dialog — the choice is read when Delete is pressed. */
function MoveNoticesTo({ count, others, onPick }: { count: number; others: NoticeCategory[]; onPick: (id: string) => void }) {
  const [to, setTo] = useState(others[0]?.id ?? '');
  const target = others.find(o => o.id === to) ?? others[0];
  if (!target) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: C.text }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        Move {count === 1 ? 'it' : 'them'} to
        <span className="frame" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, height: 36, padding: '0 10px', border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', boxSizing: 'border-box' }}>
          <CategoryTile color={target.color} icon={target.icon} size={20} />
          <select className="in-frame" value={to} onChange={e => { setTo(e.target.value); onPick(e.target.value); }}
            style={{ border: 'none', background: 'transparent', fontSize: 13, fontFamily: 'inherit', color: C.text, height: 34 }}>
            {others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </span>
      </label>
      <div style={{ fontSize: 12, color: C.muted }}>{count === 1 ? 'It' : 'They'}’ll show as {target.name}. Nothing else about {count === 1 ? 'it' : 'them'} changes.</div>
    </div>
  );
}

const badge: React.CSSProperties = { flexShrink: 0, height: 20, padding: '0 8px', borderRadius: 999, background: '#f1f5f9', color: '#475569', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' };
