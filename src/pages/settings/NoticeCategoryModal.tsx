import { useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { NoticeCategory, NoticeCategoryInput } from '../../api/staffNoticeCategories.js';
import FormModal from '../../components/common/FormModal.js';
import { FormRow, FormSwitch } from '../../components/common/FormRow.js';
import ItemColorField from '../../components/common/ItemColorField.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { changedColor, freeColor, sharingColor } from '../../utils/freeColor.js';
import CategoryTile, { categoryTone } from '../staffNotices/CategoryTile.js';
import { noticeIcon, noticeIconLabel } from '../staffNotices/noticeIcons.js';
import { firstFreeIcon, noticeCategoryNameProblem } from './noticeCategories.js';

// Settings → Notice categories → Add / Edit (design: notice categories; staff-noticeboard.md BR-NB-44..49). Name, an icon
// from the fixed set (a grid), a colour set by the app (group C — notice categories only), and the two starting values for
// new notices. New students: name and colour only (its icon is fixed for school news). Edit says how many notices use it
// and offers Delete (not for the default or New students — the page confirms and moves its notices).

export default function NoticeCategoryModal({ category, categories, iconGroups, showDays, busy, onSave, onDelete, onClose }: {
  /** null = a new category. */
  category: NoticeCategory | null;
  categories: NoticeCategory[];
  /** The icons that can be picked, in their meaning groups (the server's set this app can draw). */
  iconGroups: string[][];
  /** The school's "Show new notices for" days — the no-end switch's hint says it. */
  showDays: number;
  busy: boolean;
  onSave: (draft: NoticeCategoryInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const schoolNews = category?.builtIn === 'SCHOOL_NEWS';
  const others = categories.filter(c => c.id !== category?.id);
  const icons = iconGroups.flat();
  const iconButtons = useRef(new Map<string, HTMLButtonElement>());
  const [draft, setDraft] = useState<NoticeCategoryInput>(() => category
    ? { name: category.name, icon: category.icon, color: category.color, newNoticesAskConfirm: !!category.newNoticesAskConfirm, newNoticesNoEnd: !!category.newNoticesNoEnd }
    : { name: '', icon: firstFreeIcon(icons, others), color: freeColor(others.map(o => o.color)), newNoticesAskConfirm: false, newNoticesNoEnd: false });
  const [initial] = useState(() => JSON.stringify(draft));
  const [nameTouched, setNameTouched] = useState(false);
  const dirty = JSON.stringify(draft) !== initial;
  const problem = noticeCategoryNameProblem(draft.name, categories, category?.id ?? null);
  const set = (patch: Partial<NoticeCategoryInput>) => setDraft(d => ({ ...d, ...patch }));
  const field: React.CSSProperties = { height: isMobile ? 44 : 36, fontSize: isMobile ? 16 : 14 };
  const sharedIcon = others.find(o => o.icon === draft.icon && o.builtIn !== 'SCHOOL_NEWS');
  const tone = categoryTone(draft.color);
  const used = category?.noticeCount ?? 0;
  // What New students may change is the page's call (it sends only name and colour for it).
  // Unchanged: Save just closes (house rule — never off because nothing changed).
  const save = () => (category && !dirty ? onClose() : onSave({ ...draft }));
  // The icon grid is one tab stop (the chosen icon); the arrow keys, Home and End move the choice (ARIA radio group).
  const tabStop = icons.includes(draft.icon) ? draft.icon : icons[0];
  const onIconKey = (e: React.KeyboardEvent, name: string) => {
    const i = icons.indexOf(name);
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % icons.length
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + icons.length) % icons.length
        : e.key === 'Home' ? 0 : e.key === 'End' ? icons.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    set({ icon: icons[to] });
    iconButtons.current.get(icons[to])?.focus();
  };

  return (
    <FormModal title={category ? 'Edit category' : 'New category'} onClose={onClose} width={560}
      primary={{
        label: busy ? 'Saving…' : category ? 'Save' : 'Add category', busy, onClick: save,
        disabled: !!problem, hint: problem ?? undefined,
      }}
      destructive={category && onDelete ? { label: 'Delete category', onClick: onDelete } : undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <FormRow label="Name" htmlFor="notice-category-name" isMobile={isMobile}>
          <input id="notice-category-name" autoFocus={!category} value={draft.name} onChange={e => { setNameTouched(true); set({ name: e.target.value }); }}
            style={{ width: '100%', ...field, padding: '0 12px', border: '1px solid #e2e8f0', borderRadius: 8, fontFamily: 'inherit', color: '#0f172a', boxSizing: 'border-box' }} />
          {nameTouched && problem && <div role="alert" style={{ marginTop: 6, fontSize: 12, color: '#b91c1c' }}>{problem}</div>}
        </FormRow>
        <FormRow label="Icon" isMobile={isMobile}>
          {schoolNews ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#64748b', minHeight: 36 }}>
              <CategoryTile color={draft.color} icon={category!.icon} /> Fixed for school news.
            </div>
          ) : (
            <>
              {/* One wrapping row per meaning group, no headings (design: icon groups). */}
              <div role="radiogroup" aria-label="Icon" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {iconGroups.map(group => (
                  <div key={group[0]} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {group.map(name => {
                      const on = draft.icon === name;
                      const size = isMobile ? 44 : 40;
                      return (
                        <button key={name} ref={el => { if (el) iconButtons.current.set(name, el); else iconButtons.current.delete(name); }}
                          type="button" role="radio" aria-checked={on} aria-label={noticeIconLabel(name)} title={noticeIconLabel(name)}
                          tabIndex={name === tabStop ? 0 : -1} onKeyDown={e => onIconKey(e, name)}
                          onClick={() => set({ icon: name })} className="icon-pick" style={{
                            width: size, height: size, borderRadius: 10, cursor: 'pointer',
                            border: on ? `2px solid ${tone.fg}` : '1px solid #e2e8f0', background: on ? tone.bg : '#fff', color: on ? tone.fg : '#475569', fontSize: 15,
                          }}>
                          <FontAwesomeIcon icon={noticeIcon(name)} />
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              {sharedIcon && <div style={{ marginTop: 6, fontSize: 12, color: '#64748b' }}>{sharedIcon.name} has this icon too.</div>}
              <style>{'.icon-pick:not([aria-checked="true"]):hover { background: #f8fafc !important; }'}</style>
            </>
          )}
        </FormRow>
        <FormRow label="Colour" isMobile={isMobile}>
          {/* Group C: only notice categories count as "used" (BR-NB-46). */}
          <ItemColorField isMobile={isMobile} color={draft.color} sharedWith={sharingColor(draft.color, others)}
            onChange={() => set({ color: changedColor(draft.color, others.map(o => o.color)) })} />
        </FormRow>
        {!schoolNews && (
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <FormRow label="" isMobile={isMobile}>
              <FormSwitch trailing={isMobile} on={draft.newNoticesAskConfirm} onChange={v => set({ newNoticesAskConfirm: v })}
                title="New notices ask staff to confirm" hint="They can still turn it off on the notice." />
            </FormRow>
            <FormRow label="" isMobile={isMobile}>
              <FormSwitch trailing={isMobile} on={draft.newNoticesNoEnd} onChange={v => set({ newNoticesNoEnd: v })}
                title="New notices have no end date" hint={`Show until starts empty instead of the usual ${showDays} days.`} />
            </FormRow>
          </div>
        )}
        {category && (
          <FormRow label="Used by" isMobile={isMobile}>
            <p style={{ margin: 0, fontSize: 13, color: '#0f172a', lineHeight: 1.5, paddingTop: isMobile ? 0 : 8 }}>
              {schoolNews ? 'School news posts.'
                : category.builtIn === 'EVENTS' ? `${used ? `${used === 1 ? '1 notice' : `${used} notices`} and school events` : 'School events'}. Changes show on all of them.`
                : used ? `${used === 1 ? '1 notice' : `${used} notices`}. Changes show on all of them.` : 'No notices yet.'}
              {/* Why there's no Delete (BR-NB-44). */}
              {category.builtIn === 'DEFAULT' && ' It’s the default, so it can’t be deleted.'}
              {category.builtIn === 'EVENTS' && (used ? ' It’s built in for school events, so it can’t be deleted.' : ' It’s built in, so it can’t be deleted.')}
            </p>
          </FormRow>
        )}
      </div>
    </FormModal>
  );
}
