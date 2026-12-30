import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowTurnDown, faCheck, faChevronDown, faChevronRight, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';
import type { SopTemplate } from '../../../api/sop-templates.js';
import { createStep, reorderSteps, updateStep, type SopStep, type UpsertSopStepPayload } from '../../../api/sop-steps.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import StepPhotoField from '../guidePhotos/StepPhotoField.js';
import { C, drawerS } from './guidePageStyles.js';

export type DrawerState =
  | { mode: 'closed' }
  | { mode: 'new'; section: string; insertAfterId: string | null }
  | { mode: 'edit'; step: SopStep };

// ── Add/edit step side panel ─────────────────────────────────────────────────
// Deliberately not a full page and not a blocking modal — it's a fixed panel
// docked to the right, with the steps table still fully visible and
// scrollable to its left, so the admin can check other steps' wording while
// composing this one.

export default function StepDrawer({ drawer, templateId, steps, sections, allTemplates, hidden, onHide, onCancel, onSaved }: {
  drawer: Extract<DrawerState, { mode: 'new' } | { mode: 'edit' }>;
  templateId: string;
  steps: SopStep[];
  sections: string[];
  allTemplates: SopTemplate[];
  /** Slides the panel off-screen without unmounting it — the component
   *  (and its draft state below) stays alive so nothing typed is lost. */
  hidden: boolean;
  onHide: () => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const isEditing = drawer.mode === 'edit';
  const editingStep = isEditing ? drawer.step : null;
  const initialSection = isEditing ? editingStep!.section : drawer.section;

  const [section, setSection] = useState(initialSection);
  const [title, setTitle] = useState(editingStep?.title ?? '');
  const [detail, setDetail] = useState(editingStep?.detail ?? '');
  const [linkedTemplateId, setLinkedTemplateId] = useState(editingStep?.linkedTemplateId ?? '');
  const [imageId, setImageId] = useState<string | null>(editingStep?.imageId ?? null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const linkableTemplates = allTemplates.filter(t => t.id !== templateId);
  const linkedTemplate = linkableTemplates.find(t => t.id === linkedTemplateId) ?? null;

  // Search + filter-by-label picker for "Linked How-To Guide" — a plain
  // <select> stops scaling once the library has more than a handful of
  // guides. Category options are derived from linkableTemplates itself
  // (not a separate org-wide fetch) so the filter never offers a label that
  // would filter everything out.
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkCategoryFilter, setLinkCategoryFilter] = useState<string>('ALL');
  const linkMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!linkMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (linkMenuRef.current && !linkMenuRef.current.contains(e.target as Node)) setLinkMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [linkMenuOpen]);
  const linkableCategories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string }>();
    for (const t of linkableTemplates) for (const c of t.categories ?? []) map.set(c.id, c);
    return [...map.values()];
  }, [linkableTemplates]);
  const filteredLinkableTemplates = linkableTemplates.filter(t => {
    const matchesSearch = !linkSearch.trim() || t.title.toLowerCase().includes(linkSearch.trim().toLowerCase());
    const matchesCategory = linkCategoryFilter === 'ALL' || (t.categories ?? []).some(c => c.id === linkCategoryFilter);
    return matchesSearch && matchesCategory;
  });

  const insertAfterStep = !isEditing && drawer.insertAfterId ? steps.find(st => st.id === drawer.insertAfterId) : null;
  // Fixed = the section is already implied by context (inserting after a
  // specific step, or the user was already on a single-section tab when
  // they hit "Add step") — in either case, showing an editable picker below
  // would just contradict what the text above already says. Editing an
  // existing step is always fixed too — it already has a section, and
  // moving it between sections isn't something this form does. Only when
  // there's no such anchor (opened from "All sections") is the section
  // genuinely undecided, so that's the only time the picker is needed.
  const sectionIsFixed = !!insertAfterStep || !!initialSection;
  const contextText = isEditing
    ? `Editing a step in ${editingStep!.section}`
    : insertAfterStep
      ? `Inserting right after "${insertAfterStep.title}" in ${insertAfterStep.section}`
      : initialSection
        ? `Adding to the end of ${initialSection}`
        : sections.length > 0
          ? 'Choose a section for this step'
          : 'Adding the first step of this How-To Guide';

  const submit = async () => {
    if (!title.trim() || !section.trim()) return;
    setSaving(true);
    try {
      const payload: UpsertSopStepPayload = {
        sopTemplateId: templateId, section: section.trim(), title: title.trim(), detail: detail.trim() || null,
        linkedTemplateId: linkedTemplateId || null, imageId,
      };
      if (isEditing) {
        await updateStep(editingStep!.id, payload);
        showToast('Step updated');
      } else {
        const created = await createStep(payload);
        // New steps land at the end by default (backend auto-appends) — if
        // this was "insert after X", splice it into place using the same
        // reorder endpoint drag-and-drop already relies on.
        if (drawer.insertAfterId) {
          const ids = steps.map(st => st.id);
          const idx = ids.indexOf(drawer.insertAfterId);
          if (idx >= 0) {
            ids.splice(idx + 1, 0, created.id);
            await reorderSteps(templateId, ids);
          }
        }
        showToast('Step added');
      }
      onSaved();
    } catch (e: any) {
      showToast(e?.message ?? 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ ...drawerS.panel, ...(isMobile ? { width: 'auto', left: 0 } : null), transform: hidden ? 'translateX(100%)' : 'translateX(0)' }}>
      <div style={drawerS.header}>
        <div style={{ minWidth: 0 }}>
          <h2 style={drawerS.title}>{isEditing ? 'Edit step' : 'New step'}</h2>
          <div style={drawerS.context}>
            <FontAwesomeIcon icon={faArrowTurnDown} style={{ fontSize: 10, marginRight: 6, transform: 'scaleX(-1)' }} />
            {contextText}
          </div>
        </div>
        <button onClick={onHide} style={drawerS.closeBtn} aria-label="Hide" title="Hide — your draft is kept">
          <FontAwesomeIcon icon={faChevronRight} />
        </button>
      </div>

      <div style={drawerS.body}>
        {/* Sections are an org-wide list (Settings → Operation → How-To Guide
            Sections), not invented per-document — the same "Main Process"
            means the same thing on every guide. The free-text fallback
            only fires if that list is somehow completely empty (e.g. an
            admin deleted every section), so there's still a way to start. */}
        {!sectionIsFixed && (
          <div style={drawerS.field}>
            <label style={drawerS.label}>Section</label>
            {sections.length > 0 ? (
              <>
                <div style={drawerS.chipRow}>
                  {sections.map(sec => {
                    const active = section === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setSection(sec)}
                        style={{ ...drawerS.chip, ...(active ? drawerS.chipActive : {}) }}
                      >
                        {sec}
                      </button>
                    );
                  })}
                </div>
                <Link to="/settings/sop-sections" style={drawerS.manageLink}>
                  Manage sections
                  <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 9, marginLeft: 6 }} />
                </Link>
              </>
            ) : (
              <input
                autoFocus
                type="text"
                value={section}
                onChange={e => setSection(e.target.value)}
                placeholder="e.g. Main Process"
                style={drawerS.input}
              />
            )}
          </div>
        )}

        <div style={drawerS.field}>
          <label style={drawerS.label}>Step title</label>
          <input
            autoFocus={sectionIsFixed || sections.length > 0}
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="e.g. Scan the Picking Task Sheet"
            style={drawerS.input}
          />
        </div>

        <div style={drawerS.field}>
          <label style={drawerS.label}>
            Operation details and standard
            <span style={drawerS.labelHint}>One line each. Start a line with "-" for a bullet point — plain lines stay plain text.</span>
          </label>
          <textarea
            value={detail}
            onChange={e => setDetail(e.target.value)}
            placeholder={'e.g.\nLog into PDA system → Picking.\n- Scan the Picking Task Sheet.\n- Multiple sheets can be scanned together.'}
            style={drawerS.textarea}
          />
        </div>

        <div style={drawerS.field}>
          <label style={drawerS.label}>
            Photo
            <span style={drawerS.labelHint}>Optional — one clear picture of how it should look.</span>
          </label>
          <StepPhotoField imageId={imageId} onChange={setImageId} stepTitle={title} accent={C.primary} onBusy={setPhotoBusy} />
        </div>

        {linkableTemplates.length > 0 && (
          <div style={{ ...drawerS.field, marginBottom: 0, position: 'relative' }} ref={linkMenuRef}>
            <label style={drawerS.label}>
              Linked How-To Guide
              <span style={drawerS.labelHint}>Optional — if this step hands off to another procedure, link it here.</span>
            </label>
            <button
              type="button"
              onClick={() => setLinkMenuOpen(o => !o)}
              style={{ ...drawerS.input, display: 'flex', alignItems: 'center', textAlign: 'left' as const, cursor: 'pointer', color: linkedTemplate ? C.text : C.mutedSoft }}
            >
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>
                {linkedTemplate ? linkedTemplate.title : 'No linked How-To Guide'}
              </span>
              <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 10, color: C.mutedSoft, marginLeft: 8, flexShrink: 0 }} />
            </button>

            {linkMenuOpen && (
              <div style={drawerS.linkMenu}>
                <div style={{ position: 'relative', padding: 8, borderBottom: `1px solid ${C.divider}` }}>
                  <FontAwesomeIcon icon={faMagnifyingGlass} style={{ position: 'absolute', left: 20, top: '50%', transform: 'translateY(-50%)', fontSize: 11, color: C.mutedSoft }} />
                  <input
                    autoFocus
                    type="text"
                    value={linkSearch}
                    onChange={e => setLinkSearch(e.target.value)}
                    placeholder="Search by title…"
                    style={{ ...drawerS.input, paddingLeft: 28 }}
                  />
                </div>

                {linkableCategories.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap' as const, gap: 5, padding: '8px 8px 0' }}>
                    <button
                      type="button"
                      onClick={() => setLinkCategoryFilter('ALL')}
                      style={{ ...drawerS.filterChip, ...(linkCategoryFilter === 'ALL' ? drawerS.filterChipActive : {}) }}
                    >
                      All categories
                    </button>
                    {linkableCategories.map(c => {
                      const active = linkCategoryFilter === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setLinkCategoryFilter(c.id)}
                          style={{ ...drawerS.filterChip, ...(active ? { background: c.color, borderColor: c.color, color: '#fff' } : {}) }}
                        >
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div style={drawerS.linkMenuList}>
                  <button
                    type="button"
                    onClick={() => { setLinkedTemplateId(''); setLinkMenuOpen(false); }}
                    style={{ ...drawerS.linkMenuItem, ...(linkedTemplateId === '' ? drawerS.linkMenuItemActive : {}) }}
                  >
                    No linked How-To Guide
                  </button>
                  {filteredLinkableTemplates.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => { setLinkedTemplateId(t.id); setLinkMenuOpen(false); }}
                      style={{ ...drawerS.linkMenuItem, ...(linkedTemplateId === t.id ? drawerS.linkMenuItemActive : {}) }}
                    >
                      <span style={{ display: 'block' }}>{t.title}</span>
                      {(t.categories ?? []).length > 0 && (
                        <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap' as const, marginTop: 4 }}>
                          {t.categories!.map(c => (
                            <span key={c.id} style={{ ...drawerS.linkMenuChip, background: `${c.color}1a`, color: c.color }}>{c.name}</span>
                          ))}
                        </span>
                      )}
                    </button>
                  ))}
                  {filteredLinkableTemplates.length === 0 && (
                    <div style={{ padding: '10px 12px', fontSize: 12, color: C.mutedSoft }}>No guides match.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div style={drawerS.footer}>
        <button onClick={onCancel} style={drawerS.cancelBtn}>Cancel</button>
        <button
          onClick={submit}
          disabled={!title.trim() || !section.trim() || saving || photoBusy}
          title={photoBusy ? 'Wait for the photo to finish uploading' : undefined}
          style={{ ...drawerS.saveBtn, opacity: !title.trim() || !section.trim() || saving || photoBusy ? 0.5 : 1 }}
        >
          <FontAwesomeIcon icon={faCheck} style={{ marginRight: 6 }} />
          {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create step'}
        </button>
      </div>
    </div>
  );
}
