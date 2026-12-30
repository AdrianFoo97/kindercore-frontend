import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import { FormRow } from '../../components/common/FormRow.js';
import ItemColorField from '../../components/common/ItemColorField.js';
import MultiSearchSelect from '../../components/common/MultiSearchSelect.js';
import Segmented from '../../components/common/Segmented.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { CategoryPosition, SopCategory, SopCategoryDraft } from '../../api/sop-categories.js';
import { changedColor, freeColor, sharingColor } from '../../utils/freeColor.js';
import { guideCategoryNameProblem, guideCategoryPositionsProblem, guideCountText } from './sopCategories.js';

// Settings → How-to guides → Categories → New category / Edit category (UI-CONVENTIONS §5 "How-to guide categories —
// who can see each"; how-to-guides.md §6, ADR 0076). Name, colour, and who can see it: all positions (now and later), or
// some — none picked is allowed and means hidden from staff. Edit also says how many guides use it, and offers Delete
// (the caller confirms).

type Who = 'all' | 'some';
const WHO_CHOICES: { key: Who; text: string }[] = [{ key: 'all', text: 'All positions' }, { key: 'some', text: 'Some positions' }];
const C = { text: '#0f172a', muted: '#64748b', border: '#e2e8f0', red: '#b91c1c', accent: '#5a67d8' };

export default function SopCategoryModal({ category, categories, positions, positionsFailed, onRetryPositions, guideCount, busy, onSave, onDelete, onClose }: {
  /** null = a new category. */
  category: SopCategory | null;
  categories: SopCategory[];
  /** The positions to pick from; undefined while loading or after a failure. */
  positions: CategoryPosition[] | undefined;
  positionsFailed: boolean;
  onRetryPositions: () => void;
  /** Guides filed under it (edit). */
  guideCount: number;
  busy: boolean;
  onSave: (draft: SopCategoryDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  // Guide categories are their own colour group.
  const others = categories.filter(c => c.id !== category?.id);
  const [draft, setDraft] = useState<SopCategoryDraft>(() => category
    ? { name: category.name, color: category.color, allPositions: !!category.allPositions, positionIds: category.positionIds ?? [] }
    // New ones open on Some positions, none picked: hidden from staff until someone is chosen (BR-GUIDE-2).
    : { name: '', color: freeColor(others.map(o => o.color)), allPositions: false, positionIds: [] });
  const [initial] = useState(() => JSON.stringify(draft));
  const [nameTouched, setNameTouched] = useState(false);
  const dirty = JSON.stringify(draft) !== initial;
  const problem = guideCategoryNameProblem(draft.name, categories, category?.id ?? null);
  const tooMany = guideCategoryPositionsProblem(draft.positionIds);
  const set = (patch: Partial<SopCategoryDraft>) => setDraft(d => ({ ...d, ...patch }));
  const field: React.CSSProperties = { height: isMobile ? 44 : 36, fontSize: isMobile ? 16 : 14 };
  const noPositions = !!positions && positions.length === 0;

  return (
    <FormModal title={category ? 'Edit category' : 'New category'} onClose={onClose} width={480} phone="popup"
      primary={{
        // On whenever the name is fine (zero positions is allowed: it is hidden); with nothing changed it just closes.
        // The phone sheet's title bar is short: "Add" there, as the other sheets.
        label: busy ? 'Saving…' : category ? 'Save' : isMobile ? 'Add' : 'Add category', busy,
        onClick: () => (category && !dirty ? onClose() : onSave({ ...draft, name: draft.name.trim() })),
        disabled: !!problem || !!tooMany, hint: problem?.text ?? tooMany ?? undefined,
      }}
      destructive={category && onDelete ? { label: 'Delete category', onClick: onDelete } : undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <FormRow label="Name" htmlFor="guide-category-name" isMobile={isMobile}>
          <input id="guide-category-name" autoFocus={!category} value={draft.name}
            onChange={e => { setNameTouched(true); set({ name: e.target.value }); }}
            aria-invalid={!!problem && !problem.blank} aria-describedby={nameTouched && problem ? 'guide-category-name-problem' : undefined}
            style={{ width: '100%', ...field, padding: '0 12px', border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: 'inherit', color: C.text, boxSizing: 'border-box' }} />
          {nameTouched && problem && (
            <div id="guide-category-name-problem" role={problem.blank ? undefined : 'alert'} style={{ marginTop: 6, fontSize: 12, color: problem.blank ? C.muted : C.red }}>{problem.text}</div>
          )}
        </FormRow>
        <FormRow label="Colour" isMobile={isMobile}>
          <ItemColorField isMobile={isMobile} color={draft.color} sharedWith={sharingColor(draft.color, others)}
            onChange={() => set({ color: changedColor(draft.color, others.map(o => o.color)) })} />
        </FormRow>
        <FormRow label="Who can see it" isMobile={isMobile}>
          <Segmented<Who> label="Who can see it" fit={!isMobile} height={isMobile ? 44 : 32} options={WHO_CHOICES}
            isOn={k => (k === 'all') === draft.allPositions} onPick={k => set({ allPositions: k === 'all' })} />
          {/* Switching to All positions and back keeps the picks. */}
          {!draft.allPositions && (
            <div style={{ marginTop: 8 }}>
              <MultiSearchSelect id="guide-category-positions" compact={!isMobile} placeholder="Choose positions"
                options={(positions ?? []).map(p => ({ value: p.positionId, label: p.name, hint: p.departmentName ?? undefined }))}
                values={draft.positionIds} onChange={ids => set({ positionIds: ids })}
                disabled={!positions || noPositions} describedBy="guide-category-positions-note" />
              <div id="guide-category-positions-note">
                {positionsFailed ? (
                  <div role="alert" style={{ marginTop: 6, fontSize: 12, color: C.red, display: 'flex', alignItems: 'center', gap: 8 }}>
                    Couldn’t load the positions.
                    <button type="button" onClick={onRetryPositions} style={{ minHeight: isMobile ? 44 : 28, padding: '0 4px', border: 'none', background: 'none', color: C.accent, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
                  </div>
                ) : tooMany ? (
                  <div role="alert" style={{ marginTop: 6, fontSize: 12, color: C.red }}>{tooMany}</div>
                ) : noPositions ? (
                  <div style={{ marginTop: 6, fontSize: 12, color: C.muted }}>No positions yet.</div>
                ) : !draft.positionIds.length ? (
                  <div style={{ marginTop: 6, fontSize: 12, color: C.muted, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FontAwesomeIcon icon={faEyeSlash} aria-hidden style={{ fontSize: 12 }} />
                    Hidden from staff until you choose a position.
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </FormRow>
        {category && (
          <FormRow label="Used by" isMobile={isMobile}>
            <p style={{ margin: 0, fontSize: 13, color: guideCount ? C.text : C.muted, lineHeight: isMobile ? undefined : '36px' }}>{guideCountText(guideCount)}</p>
          </FormRow>
        )}
      </div>
    </FormModal>
  );
}
