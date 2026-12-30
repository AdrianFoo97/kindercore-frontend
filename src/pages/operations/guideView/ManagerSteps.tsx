import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faChevronRight, faChevronUp, faGripVertical, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import type { SopStep } from '../../../api/sop-steps.js';
import { StepPhotoPanel } from '../guidePhotos/StepPhoto.js';
import StepOpenButton from './StepOpenButton.js';
import type { useStepsCollapsed } from './useStepsCollapsed.js';
import { detailLinesOf, renderDetailLines } from './detailLines.js';
import { C, s, sMobile } from './guidePageStyles.js';

// A guide's steps in the manager view and on desktop: grouped by section (each header folds its steps), as stacked
// cards on a phone and as the source document's two-column table on a wide screen. In edit mode each step gets its
// insert / edit / archive buttons, and the steps reorder by drag (desktop) or Move up / down (phone).

interface Props {
  /** The steps on screen, already grouped by section (and filtered to one, if picked). */
  steps: SopStep[];
  sectionCounts: Map<string, number>;
  /** A step's linked guide, once it resolves to one the reader may open (BR-GUIDE-18). */
  linkedGuide: (id: string | null) => { id: string; title: string } | undefined;
  guideHref: (id: string) => string;
  canEdit: boolean;
  isMobile: boolean;
  stepsView: ReturnType<typeof useStepsCollapsed>;
  /** The on-screen steps' ids in their new order. */
  onReorder: (ids: string[]) => void;
  onInsertAfter: (step: SopStep) => void;
  onEdit: (step: SopStep) => void;
  onDelete: (step: SopStep) => void;
}

/** A step's detail lines in the table / cards. */
const detailLines = (lines: string[]) => renderDetailLines(lines, { list: { margin: '0 0 4px', paddingLeft: 16 }, para: { margin: '0 0 4px' } });

export default function ManagerSteps({
  steps, sectionCounts, linkedGuide, guideHref, canEdit, isMobile, stepsView, onReorder, onInsertAfter, onEdit, onDelete,
}: Props) {
  // Sections folded by their header (a visit's state, not remembered).
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const foldSection = (name: string) => setFolded(prev => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);

  /** Steps only: a tap anywhere on a step opens/closes it — except on its own buttons and links (edit, move, "Open …"). */
  const tapToToggle = (id: string) => (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
    stepsView.toggleStep(id);
  };

  // Reorders against the steps on screen — grouped by section or filtered to one — so a move lands exactly where it
  // appears to; re-grouping by `section` on the next render keeps each step inside its own section.
  const move = (fromId: string, toIdx: (from: number) => number) => {
    const ids = steps.map(st => st.id);
    const from = ids.indexOf(fromId);
    const to = from < 0 ? -1 : toIdx(from);
    if (from < 0 || to < 0 || to >= ids.length || to === from) return;
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    onReorder(ids);
  };
  const onDragStart = (id: string) => (e: React.DragEvent) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = 'move';
  };
  const onDragOver = (id: string) => (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropId !== id) setDropId(id);
  };
  const onDragEnd = () => { setDragId(null); setDropId(null); };
  const onDrop = (targetId: string) => (e: React.DragEvent) => {
    e.preventDefault();
    if (dragId) move(dragId, () => steps.findIndex(st => st.id === targetId));
    onDragEnd();
  };
  // HTML5 drag never fires from a touch, so the phone cards get Move up / down instead.
  const moveStep = (id: string, direction: -1 | 1) => move(id, from => from + direction);

  // Running per-section step number (resets whenever the section changes), so a step reads "3rd thing to do in Main
  // Process" — as the source document's own numbered lists read.
  let runningIndex = 0;
  let lastSection: string | null = null;
  const rows = steps.map((st, i) => {
    const showHeader = st.section !== lastSection;
    if (showHeader) { lastSection = st.section; runningIndex = 0; }
    runningIndex += 1;
    const lines = detailLinesOf(st.detail);
    // Loose FK — only shown once it resolves to a guide in the reader's own list, so a deleted (or hidden) target
    // quietly disappears instead of dead-ending the click.
    const linkedTemplate = linkedGuide(st.linkedTemplateId ?? null);
    const hasMore = lines.length > 0 || !!linkedTemplate || !!st.imageId;
    return {
      st, isDrag: dragId === st.id, isDrop: dropId === st.id && dragId !== st.id, showHeader, stepNumber: runningIndex, lines,
      linkedTemplate, hasMore, isFirst: i === 0, isLast: i === steps.length - 1, open: stepsView.isOpen(st.id),
      folded: folded.has(st.section),
    };
  });
  const chip = { ...s.stepNumber, background: 'var(--sop-accent-soft)', color: 'var(--sop-accent)' };
  // A section's header is a button that folds its steps.
  const sectionHeader = (name: string) => {
    const isFolded = folded.has(name);
    return (
      <button type="button" className="sop-section-head" onClick={() => foldSection(name)} aria-expanded={!isFolded}
        style={{ ...s.sectionHeadBtn, minHeight: isMobile ? 44 : 32 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{name}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{sectionCounts.get(name) ?? 0}</span>
        <span aria-hidden style={{ marginLeft: 'auto', width: isMobile ? 44 : 28, height: isMobile ? 44 : 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <FontAwesomeIcon icon={faChevronUp} className="guide-chevron" style={{ fontSize: 12, color: C.muted, transform: isFolded ? 'rotate(180deg)' : 'none' }} />
        </span>
      </button>
    );
  };
  const linkTo = (t: { id: string; title: string }) => (
    <Link to={guideHref(t.id)} style={s.linkedGuide}>
      Open “{t.title}”<FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 9 }} />
    </Link>
  );

  // A table with a "read the detail column" job doesn't survive a phone screen (the detail column shrinks to a few
  // characters, or scrolls sideways row after row) — stacked cards read top to bottom at full width instead.
  if (isMobile) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.map(({ st, showHeader, stepNumber, lines, linkedTemplate, isFirst, isLast, hasMore, open, folded: isFolded }) => (
          <React.Fragment key={st.id}>
            {showHeader && <div style={{ paddingTop: isFirst ? 0 : 12 }}>{sectionHeader(st.section)}</div>}
            {!isFolded && (
              <div className="guide-fade" onClick={stepsView.collapsed && hasMore ? tapToToggle(st.id) : undefined}
                style={{ ...sMobile.stepCard, background: '#fff', ...(stepsView.collapsed && hasMore ? { cursor: 'pointer' } : null) }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  {canEdit && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 1 }}>
                      <button type="button" onClick={() => moveStep(st.id, -1)} disabled={isFirst} aria-label="Move step up" title="Move step up"
                        style={{ ...s.iconBtn, width: 20, height: 16, fontSize: 10, opacity: isFirst ? 0.35 : 1, cursor: isFirst ? 'default' : 'pointer' }}>
                        <FontAwesomeIcon icon={faArrowUp} />
                      </button>
                      <button type="button" onClick={() => moveStep(st.id, 1)} disabled={isLast} aria-label="Move step down" title="Move step down"
                        style={{ ...s.iconBtn, width: 20, height: 16, fontSize: 10, opacity: isLast ? 0.35 : 1, cursor: isLast ? 'default' : 'pointer' }}>
                        <FontAwesomeIcon icon={faArrowDown} />
                      </button>
                    </div>
                  )}
                  <span style={{ ...chip, marginTop: 1 }}>{stepNumber}</span>
                  <span style={{ flex: 1, fontWeight: 600, color: C.text }}>{st.title}</span>
                  {stepsView.collapsed && hasMore && <StepOpenButton open={open} title={st.title} onClick={() => stepsView.toggleStep(st.id)} />}
                </div>
                {open && (lines.length > 0 || linkedTemplate) && (
                  <div style={sMobile.stepCardDetail}>
                    {detailLines(lines)}
                    {linkedTemplate && linkTo(linkedTemplate)}
                  </div>
                )}
                {open && st.imageId && <StepPhotoPanel imageId={st.imageId} alt={st.title} />}
                {canEdit && (
                  <div style={sMobile.stepCardActions}>
                    <RowActions step={st} always onInsertAfter={onInsertAfter} onEdit={onEdit} onDelete={onDelete} />
                  </div>
                )}
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
    );
  }

  // Two columns — Step / Operation details and standard — as the source document's table (步骤 / 操作细节和标准), so a
  // trainer sees the shape they know from the printed guide.
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={s.table}>
        <thead>
          <tr>
            <th style={{ ...s.th, width: '30%' }}>Step</th>
            <th style={s.th}>Operation Details &amp; Standard</th>
            {canEdit && <th style={{ ...s.th, width: 118 }} />}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ st, isDrag, isDrop, showHeader, stepNumber, lines, linkedTemplate, hasMore, open, folded: isFolded }) => (
            <React.Fragment key={st.id}>
              {showHeader && (
                <tr>
                  <td colSpan={canEdit ? 3 : 2} style={s.sectionHeaderCell}>{sectionHeader(st.section)}</td>
                </tr>
              )}
              {!isFolded && (
                <tr className="sop-step-row guide-fade" onClick={stepsView.collapsed && hasMore ? tapToToggle(st.id) : undefined}
                  onDragOver={onDragOver(st.id)} onDrop={onDrop(st.id)} style={{
                    opacity: isDrag ? 0.45 : 1,
                    background: isDrop ? 'var(--sop-accent-soft)' : undefined,
                    cursor: stepsView.collapsed && hasMore ? 'pointer' : undefined,
                  }}>
                  <td style={s.tdStep}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      {canEdit && (
                        <span className="sop-grip" draggable onDragStart={onDragStart(st.id)} onDragEnd={onDragEnd}
                          style={{ ...s.dragHandle, color: C.mutedSoft }} title="Drag to reorder">
                          <FontAwesomeIcon icon={faGripVertical} />
                        </span>
                      )}
                      <span style={chip}>{stepNumber}</span>
                      <span style={{ flex: 1, fontWeight: 600, color: C.text, paddingTop: 2 }}>{st.title}</span>
                      {stepsView.collapsed && hasMore && <StepOpenButton open={open} title={st.title} onClick={() => stepsView.toggleStep(st.id)} />}
                    </div>
                  </td>
                  <td className="sop-detail-cell" style={s.tdDetail}>
                    {open && detailLines(lines)}
                    {open && linkedTemplate && linkTo(linkedTemplate)}
                    {open && st.imageId && <StepPhotoPanel imageId={st.imageId} alt={st.title} maxWidth={360} maxHeight={270} />}
                  </td>
                  {canEdit && (
                    <td style={s.tdActions}>
                      <RowActions step={st} always={false} onInsertAfter={onInsertAfter} onEdit={onEdit} onDelete={onDelete} />
                    </td>
                  )}
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A step's edit-mode buttons. On desktop they show on row hover / focus (.sop-row-action); on a phone, always. */
function RowActions({ step, always, onInsertAfter, onEdit, onDelete }: {
  step: SopStep; always: boolean; onInsertAfter: (st: SopStep) => void; onEdit: (st: SopStep) => void; onDelete: (st: SopStep) => void;
}) {
  const cls = always ? undefined : 'sop-row-action';
  const shown = always ? { opacity: 1 } : null;
  return (
    <>
      <button className={cls} onClick={() => onInsertAfter(step)} style={{ ...s.iconBtn, ...shown }}
        aria-label="Insert step after this one" title="Insert step after this one">
        <FontAwesomeIcon icon={faPlus} />
      </button>
      <button className={cls} onClick={() => onEdit(step)} style={{ ...s.iconBtn, ...shown }} aria-label="Edit step" title="Edit step">
        <FontAwesomeIcon icon={faPen} />
      </button>
      <button className={cls} onClick={() => onDelete(step)} style={{ ...s.iconBtn, color: C.danger, ...shown }}
        aria-label="Archive step" title="Archive step">
        <FontAwesomeIcon icon={faTrash} />
      </button>
    </>
  );
}
