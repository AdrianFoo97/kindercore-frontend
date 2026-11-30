import { faCopy, faPen, faFileExport, faPlus, faSave, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import type { SavedTimetable } from '../../api/planner.js';
import { HeaderMenu, MenuDivider, MenuHeading, MenuItem } from './HeaderMenu.js';
import { C } from './plannerStyle.js';

// Operations Planner → File: everything about the timetable as a whole (new,
// save, open a saved one, export, delete). The items never change; ones that
// don't apply are disabled.

interface Props {
  timetableName: string | null;
  saved: SavedTimetable[];
  hasBlocks: boolean; saving: boolean;
  onNew: () => void; onSave: () => void; onSaveAs: () => void; onOpen: (t: SavedTimetable) => void; onExport: () => void;
  onRename: () => void;
  /** Why "Save as new" can't make another draft (10 already), or null. */
  draftLimit: string | null;
  onDeleteSaved: () => void;
}

const statusWord = { published: 'Published', scheduled: 'Scheduled', past: 'Past' } as const;

export default function FileMenu(p: Props) {
  return (
    <HeaderMenu label="File">
      {close => {
        const run = (fn: () => void) => () => { close(); fn(); };
        return (
          <>
            <MenuItem icon={faPlus} label="New" onClick={run(p.onNew)} />
            <MenuItem icon={faSave} label={p.saving ? 'Saving…' : 'Save now'} shortcut="Ctrl+S" disabled={p.saving} hint="Changes save by themselves as a draft — this just saves straight away" onClick={run(p.onSave)} />
            <MenuItem icon={faCopy} label="Save as new…" disabled={p.saving || !p.hasBlocks || !!p.draftLimit} hint={p.draftLimit ?? (p.hasBlocks ? 'A copy as a new draft' : 'Nothing planned yet')} onClick={run(p.onSaveAs)} />
            <MenuItem icon={faPen} label="Rename…" disabled={!p.timetableName} hint={p.timetableName ? 'Or click the name at the top' : 'It gets a name when the first change is saved'} onClick={run(p.onRename)} />
            <MenuItem icon={faFileExport} label="Export" disabled={!p.hasBlocks} hint={p.hasBlocks ? undefined : 'Nothing planned to export yet'} onClick={run(p.onExport)} />

            <MenuDivider />
            <MenuHeading>Open</MenuHeading>
            <div style={{ maxHeight: 220, overflowY: 'auto' }}>
              {p.saved.length === 0 && <div style={{ padding: '6px 10px 8px', fontSize: 13, color: C.muted }}>No saved timetables yet.</div>}
              {p.saved.map(t => (
                <MenuItem key={t.id} label={t.status === 'draft' ? t.name : `${t.name} · ${statusWord[t.status]}`} checked={t.name === p.timetableName} radio onClick={run(() => p.onOpen(t))} />
              ))}
            </div>

            <MenuDivider />
            <MenuItem icon={faTrashCan} label={p.timetableName ? `Delete “${p.timetableName}”…` : 'Delete saved timetable…'} danger disabled={!p.timetableName}
              hint={p.timetableName ? undefined : 'Open a saved timetable to delete it'} onClick={run(p.onDeleteSaved)} />
          </>
        );
      }}
    </HeaderMenu>
  );
}
