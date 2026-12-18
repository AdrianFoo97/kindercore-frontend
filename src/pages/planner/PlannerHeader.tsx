import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChalkboardTeacher, faHouse, faListCheck, faPlus, faRotateLeft, faRotateRight, faObjectGroup, faCloud,
  faSchool, faTrash, faWandMagicSparkles, faBullhorn, faCircleCheck, faCloudArrowUp, faTriangleExclamation, faCheck, faCircleExclamation, faBookOpen, faUserCheck } from '@fortawesome/free-solid-svg-icons';
import type { SavedTimetable } from '../../api/planner.js';
import BranchPicker from '../branches/BranchPicker.js';
import type { BranchOption } from '../branches/useBranch.js';
import type { ViewMode } from './timeline.js';
import { C } from './plannerStyle.js';
import FileMenu from './FileMenu.js';
import { HeaderMenu, MenuDivider, MenuItem } from './HeaderMenu.js';
import TimetableTitle from './TimetableTitle.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import type { DetailsKind } from './planningDetails.js';
import type { SaveState } from './useAutoSave.js';

// Operations Planner → the top, laid out like a document editor:
//  1. the timetable's NAME as the title (rename in place), its status and save
//     state beside it, and a menu bar under it (File · Edit) for the rarer and
//     destructive actions; only Publish and Auto-plan stay as buttons (top right);
//  2. one toolbar for what's on screen: Undo / Redo · view · filters (the day filter sits above the day column).

const btn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 12px', borderRadius: 8,
  border: `1px solid ${C.border}`, background: '#fff', color: C.text, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
};
/** How each timetable status looks (never colour alone — the word is there too). */
const STATUS_LOOK = {
  draft: { label: 'Draft', bg: '#f1f5f9', fg: '#475569' },
  scheduled: { label: 'Scheduled', bg: '#e0e7ff', fg: '#4338ca' },
  published: { label: 'Published', bg: '#dcfce7', fg: '#15803d' },
  past: { label: 'Past', bg: '#f1f5f9', fg: '#475569' },
} as const;
const iconBtn: React.CSSProperties = { ...btn, width: 32, padding: 0, justifyContent: 'center' };
/** The two main actions (top right) — rounded, like a document's Share button. */
const pill: React.CSSProperties = { ...btn, minHeight: 36, padding: '0 16px', borderRadius: 999, fontSize: 14 };
/** The toolbar: one soft-tinted bar; its controls are borderless. */
const TOOLBAR_BG = '#f1f4f9';
const toolBtn: React.CSSProperties = { ...iconBtn, border: 'none', background: 'transparent', width: 30, minHeight: 30 };
/** A block breaks a rule — red, the first of the alert chips (never colour alone: icon + words). */
const brokenChip = (base: React.CSSProperties): React.CSSProperties => ({ ...base, border: 'solid 1px #fca5a5', background: '#fef2f2', color: '#b91c1c' });
const alertChip: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 10px', borderRadius: 999, border: '1px solid #fcd34d', background: '#fffbeb', color: '#b45309', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap', flexShrink: 0 };
/** A segment in the toolbar (view, day): white when on. */
const segment = (on: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 10px', border: 'none', borderRadius: 6,
  background: on ? '#fff' : 'transparent', boxShadow: on ? '0 1px 2px rgba(15,23,42,0.10)' : 'none',
  fontSize: 12, fontWeight: 600, color: on ? C.text : C.muted, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
});

interface Props {
  branches: BranchOption[]; branchId: string | null; onBranch: (id: string) => void;
  timetableName: string | null;
  timetableStatus: 'draft' | 'scheduled' | 'published' | 'past' | null;
  /** Why no new draft can be started (10 already), or null. */
  draftLimit: string | null;
  saveState: SaveState; onRetrySave: () => void;
  /** The branch has no published timetable — remind (and offer Publish). */
  branchUnpublished: boolean;
  /** Blocks still missing a subject / teacher — tap to go to the next one. */
  incomplete: number; onNextIncomplete: () => void;
  /** Blocks on someone who isn't planned (left, or switched off in Staff to plan) — they stop Publish; tap to go to the next one. */
  broken?: number; onNextBroken?: () => void;
  /** Why Publish is off while `broken` > 0 (its title and hidden description), or null. */
  publishBlocked?: string | null;
  view: ViewMode; onView: (v: ViewMode) => void;
  filters: { id: string; label: string }[]; /** Chips on (none = All). */ shown: string[]; onFilter: (id: string) => void;
  showUnassigned: boolean; onShowUnassigned: (on: boolean) => void; unassignedLabel: string;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  autoPlanning: boolean; onAutoPlan: () => void;
  onNew: () => void; onClear: () => void; onSave: () => void; onSaveAs: () => void; saving: boolean;
  onRename: () => void;
  /** Rename in place (clicking the title). */
  onRenameTo: (name: string) => void;
  /** Select every block shown (Ctrl+A). */
  onSelectAll: () => void;
  /** Details menu: a teacher's, subject's or class's planning details. */
  onDetails: (kind: DetailsKind) => void;
  /** Details → Staff to plan…: who the Planner plans, person by person (ADR 0041). Never disabled. */
  onStaffToPlan: () => void;
  /** Details → Tasks… edits the tasks (off, with the reason, while there are none); Details → New task… adds one —
   * create and edit are separate items (user, 2026-11-30; BR-PLAN-45). */
  onTasks: () => void;
  onNewTask: () => void;
  taskCount: number;
  /** How many of each there are at this branch (0 = that Details item is disabled). */
  detailCounts: Record<DetailsKind, number>;
  /** Who is planned couldn't load — the teacher count is unknown, so say that instead of "No staff". */
  staffError?: boolean;
  onPublish: () => void; canPublish: boolean; isPublished: boolean;
  /** Why Publish is off when there's nothing to publish (no blocks yet). */
  publishOffReason?: string;
  saved: SavedTimetable[]; onLoad: (t: SavedTimetable) => void; onDeleteSaved: () => void; hasBlocks: boolean;
  onExport: () => void;
}

export default function PlannerHeader(p: Props) {
  const { isMobile } = useIsMobile();
  // Publish on / off and why — one answer for the Publish button and the "No timetable published" chip.
  const blocked = p.canPublish ? p.publishBlocked ?? null : null;
  const publishOn = p.canPublish && !blocked;
  const publishWhy = blocked ?? (p.isPublished ? 'This is the branch’s published timetable' : publishOn ? 'Make this the branch’s timetable — only one is published at a time' : p.publishOffReason ?? 'Plan the week first, then publish it');
  // "By …": how the week's rows are arranged — so it isn't read as one more filter next to the chips that list the
  // classes / tasks themselves (and it's the staff app's word, "By class"). Text only (a segment is text or an icon).
  const views: { key: ViewMode; label: string }[] = [
    { key: 'classroom', label: 'By class' },
    { key: 'teacher', label: 'By teacher' },
    { key: 'task', label: 'By task' },
  ];
  return (
    <header style={{ background: C.card, borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
      {/* Title row: the timetable (name, status, save state, menus) on the left; the two main actions on the right. */}
      <div style={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', gap: 12, padding: '8px 16px 4px', flexWrap: 'wrap' }}>
        <Link to="/tools/operations-planner" aria-label="Planner home" title="Planner home — drafts and the published timetable"
          style={{ ...iconBtn, width: 40, height: 40, border: 'none', borderRadius: 10, background: C.primaryLight, color: C.primary, textDecoration: 'none' }}>
          <FontAwesomeIcon icon={faHouse} style={{ fontSize: 15 }} />
        </Link>
        {/* Phone: the title fills the row beside the home button (the actions wrap below) instead of shrinking to "Dr…". */}
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: isMobile ? '1 1 calc(100% - 52px)' : 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
            <TimetableTitle name={p.timetableName} onRename={p.onRenameTo} />
            {p.timetableStatus && (
              <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: STATUS_LOOK[p.timetableStatus].bg, color: STATUS_LOOK[p.timetableStatus].fg, flexShrink: 0 }}>{STATUS_LOOK[p.timetableStatus].label}</span>
            )}
            {/* Like a Google Docs title row: name · status · where it lives (quiet, no box) · save state last, so the
                branch doesn't slide sideways each time "Saving…" comes and goes. */}
            <BranchPicker branches={p.branches} value={p.branchId} onChange={p.onBranch} quiet />
            <SaveStatus state={p.saveState} onRetry={p.onRetrySave} />
            {!!p.broken && (
              <button type="button" onClick={e => { e.stopPropagation(); p.onNextBroken?.(); }} title="Go to the next block that breaks a rule" style={brokenChip(alertChip)}>
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ fontSize: 11 }} />
                {p.broken} {p.broken === 1 ? 'breaks' : 'break'} a rule
              </button>
            )}
            {p.branchUnpublished && (
              <button type="button" onClick={publishOn ? p.onPublish : undefined} aria-disabled={!publishOn}
                title={publishOn ? 'Staff have no timetable to follow yet — publish this one' : publishWhy}
                style={{ ...alertChip, cursor: publishOn ? 'pointer' : 'default' }}>
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ fontSize: 11 }} /> No timetable published
              </button>
            )}
            {p.incomplete > 0 && (
              <button type="button" onClick={e => { e.stopPropagation(); p.onNextIncomplete(); }} title="Go to the next block missing a subject or teacher" style={alertChip}>
                <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 11 }} />
                {p.incomplete} {p.incomplete === 1 ? 'needs' : 'need'} a subject or teacher
              </button>
            )}
          </div>
          {/* Menu bar */}
          <nav aria-label="Timetable menu" style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <FileMenu timetableName={p.timetableName} saved={p.saved} hasBlocks={p.hasBlocks} saving={p.saving}
              onNew={p.onNew} onSave={p.onSave} onSaveAs={p.onSaveAs} onRename={p.onRename} draftLimit={p.draftLimit} onOpen={p.onLoad} onExport={p.onExport} onDeleteSaved={p.onDeleteSaved} />
            <HeaderMenu label="Edit">
              {close => {
                const run = (fn: () => void) => () => { close(); fn(); };
                return (
                  <>
                    <MenuItem icon={faRotateLeft} label="Undo" shortcut="Ctrl+Z" disabled={!p.canUndo} hint={p.canUndo ? undefined : 'Nothing to undo'} onClick={run(p.onUndo)} />
                    <MenuItem icon={faRotateRight} label="Redo" shortcut="Ctrl+Y" disabled={!p.canRedo} hint={p.canRedo ? undefined : 'Nothing to redo'} onClick={run(p.onRedo)} />
                    <MenuDivider />
                    <MenuItem icon={faObjectGroup} label="Select all shown" shortcut="Ctrl+A" disabled={!p.hasBlocks} hint={p.hasBlocks ? 'Every block in this view, with the filters applied' : 'Nothing planned yet'} onClick={run(p.onSelectAll)} />
                    <MenuDivider />
                    <MenuItem icon={faTrash} label="Clear all…" danger disabled={!p.hasBlocks} hint={p.hasBlocks ? 'Take every block off this branch’s week (Undo brings it back)' : 'The week is already empty'} onClick={run(p.onClear)} />
                  </>
                );
              }}
            </HeaderMenu>
            <HeaderMenu label="Details">
              {close => (
                <>
                  {/* Set-up order: a class's hours → its lessons → who is planned → who teaches what. Disabled (with the reason) when there's nothing to edit. */}
                  {([['class', faSchool, 'Classes…', 'classes'], ['subject', faBookOpen, 'Subjects…', 'subjects'], ['teacher', faChalkboardTeacher, 'Teachers…', 'teachers']] as const).map(([kind, icon, text, plural]) => {
                    const none = p.detailCounts[kind] === 0;
                    const why = kind === 'teacher' ? (p.staffError ? 'Couldn’t load who’s planned' : 'No staff to plan at this branch — choose them in Staff to plan…') : `No ${plural} at this branch yet — add them in Settings → Timetable`;
                    const item = <MenuItem key={kind} icon={icon} label={text} disabled={none} hint={none ? why : undefined} onClick={() => { close(); p.onDetails(kind); }} />;
                    return kind !== 'teacher' ? item : [<MenuItem key="staff-to-plan" icon={faUserCheck} label="Staff to plan…" onClick={() => { close(); p.onStaffToPlan(); }} />, item];
                  })}
                  <MenuDivider />
                  <MenuItem icon={faListCheck} label="Tasks…" disabled={!p.taskCount} hint={p.taskCount ? undefined : 'No tasks yet — add one with New task…'} onClick={() => { close(); p.onTasks(); }} />
                  <MenuItem icon={faPlus} label="New task…" onClick={() => { close(); p.onNewTask(); }} />
                </>
              )}
            </HeaderMenu>
          </nav>
        </div>
        {/* Off stays focusable with its reason (aria-disabled + title + a hidden description beside it) — never a bare greyed button. */}
        <button type="button" onClick={publishOn ? p.onPublish : undefined} aria-disabled={!publishOn} title={publishWhy} aria-describedby={publishOn ? undefined : 'publish-off-reason'}
          style={{ ...pill, ...(isMobile ? { minHeight: 44 } : {}), color: publishOn || p.isPublished ? '#15803d' : '#64748b', borderColor: publishOn ? '#86efac' : C.border, cursor: publishOn ? 'pointer' : 'default' }}>
          <FontAwesomeIcon icon={p.isPublished ? faCircleCheck : faBullhorn} style={publishOn || p.isPublished ? undefined : { color: '#94a3b8' }} /> {p.isPublished ? 'Published' : 'Publish'}
        </button>
        {!publishOn && <span id="publish-off-reason" style={SR_ONLY}>{publishWhy}</span>}
        <button type="button" onClick={p.onAutoPlan} disabled={p.autoPlanning || !p.branchId}
          title="Plan the week again around locked blocks: each class’s lessons per week, with teachers who may teach them and are free. Locked blocks and by-hand tasks stay as they are."
          style={{ ...pill, ...(isMobile ? { minHeight: 44 } : {}), background: C.primary, borderColor: C.primary, color: '#fff', opacity: p.autoPlanning ? 0.6 : 1, cursor: p.autoPlanning ? 'default' : 'pointer' }}>
          <FontAwesomeIcon icon={faWandMagicSparkles} /> {p.autoPlanning ? 'Planning…' : 'Auto-plan'}
        </button>
      </div>

      {/* Toolbar — what's on screen, in one bar (like a document's formatting bar). */}
      <div role="toolbar" aria-label="Planner toolbar" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 16px 10px', padding: '4px 8px', background: TOOLBAR_BG, borderRadius: 12, flexWrap: 'wrap' }}>
        <button type="button" onClick={p.onUndo} disabled={!p.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)" style={{ ...toolBtn, opacity: p.canUndo ? 1 : 0.35, cursor: p.canUndo ? 'pointer' : 'default' }}><FontAwesomeIcon icon={faRotateLeft} /></button>
        <button type="button" onClick={p.onRedo} disabled={!p.canRedo} aria-label="Redo" title="Redo (Ctrl+Y)" style={{ ...toolBtn, opacity: p.canRedo ? 1 : 0.35, cursor: p.canRedo ? 'pointer' : 'default' }}><FontAwesomeIcon icon={faRotateRight} /></button>
        <Sep />
        <div role="radiogroup" aria-label="View" style={{ display: 'flex', gap: 2 }}>
          {views.map(v => (
            <button key={v.key} type="button" role="radio" aria-checked={p.view === v.key} onClick={() => p.onView(v.key)} style={segment(p.view === v.key)}>
              {v.label}
            </button>
          ))}
        </div>
        <Sep />
        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', flex: 1, minWidth: 0 }}>
          {p.filters.map(f => {
            const on = f.id === 'all' ? p.shown.length === 0 : p.shown.includes(f.id);
            return (
              <button key={f.id} type="button" aria-pressed={on} onClick={() => p.onFilter(f.id)}
                title={f.id === 'all' ? 'Show everything' : on ? `Hide ${f.label}` : `Show ${f.label}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 12px', borderRadius: 999, border: `1px solid ${on ? C.primary : 'transparent'}`, background: on ? C.primaryLight : 'transparent', color: on ? C.primary : C.text, fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit', flexShrink: 0 }}>
                {on && f.id !== 'all' && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 10 }} />}
                {f.label}
              </button>
            );
          })}
        </div>
        {p.view === 'teacher' && <Sep />}
        {p.view === 'teacher' && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: C.text, cursor: 'pointer', flexShrink: 0 }}>
            <input type="checkbox" checked={p.showUnassigned} onChange={e => p.onShowUnassigned(e.target.checked)} style={{ width: 16, height: 16, accentColor: C.primary }} />
            {p.unassignedLabel}
          </label>
        )}
      </div>
    </header>
  );
}

/** A thin divider between toolbar groups. */
function Sep() {
  return <span aria-hidden style={{ width: 1, height: 20, background: '#d5dbe5', flexShrink: 0 }} />;
}

/** "Saving…" / "Saved" (a cloud, like a document) / "Couldn’t save — Retry" — so it's always clear the work is kept. */
function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === 'idle') return null;
  if (state === 'error') {
    return (
      <button type="button" onClick={onRetry} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', padding: 0, fontSize: 12, fontWeight: 600, color: '#b91c1c', cursor: 'pointer', fontFamily: 'inherit' }}>
        <FontAwesomeIcon icon={faTriangleExclamation} /> Couldn’t save — Retry
      </button>
    );
  }
  return (
    <span role="status" title={state === 'saving' ? 'Saving your changes as a draft' : 'All changes saved as a draft'} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.muted }}>
      <FontAwesomeIcon icon={state === 'saving' ? faCloudArrowUp : faCloud} style={{ fontSize: 12 }} /> {state === 'saving' ? 'Saving…' : 'Saved'}
    </span>
  );
}
