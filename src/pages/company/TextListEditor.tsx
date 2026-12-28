import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGripVertical, faPen, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { iconOptionOf, suggestIcon } from '../../constants/coreValueIcons.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useOnScreen } from '../../hooks/useOnScreen.js';
import { useToast } from '../../components/common/Toast.js';
import { nameKey } from '../../utils/nameKey.js';
import { Problem, SaveButton, rs, st } from './companyParts.js';

// Settings → Company's list editor, for Mission and Core values: add, rename, reorder and remove, saved as one list.
// Core values also have an icon on each row (renderIcon; ADR 0056).

/**
 * One line. A core value has a lasting id, which a rename keeps (earning rules are linked to it), and an icon key; a
 * mission is just text.
 */
export interface TextRow { id?: string; name: string; icon?: string }
/** A line on screen. `key` is its own for as long as it's being worked on, wherever it's moved to. */
interface KeyedRow extends TextRow { key: string }

/** What a row's icon slot is given (core values only). */
export interface IconSlot {
  /** The row's name; null for the add row's new value. */
  rowName: string | null;
  icon: string | undefined;
  /** The other rows, for "Integrity has this icon too." */
  others: TextRow[];
  /** While the list saves. */
  disabled: boolean;
  onPick: (icon: string) => void;
}

/** The add row's icon lines up with the rows' icons, which come after their border and padding and the grip (1 + 8 + 12 + 8). */
const ADD_ROW_INDENT = 29;

const withKeys = (rows: TextRow[]): KeyedRow[] => rows.map((row, i) => ({ ...row, key: row.id ?? `row-${i}` }));
// An icon compares as it shows: a stored key the set no longer has is the heart, as the screen draws it (BR-PTS-278).
const sameIcon = (a: TextRow, b: TextRow) => iconOptionOf(a.icon).key === iconOptionOf(b.icon).key;
const sameRows = (a: TextRow[], b: TextRow[]) =>
  a.length === b.length && a.every((row, i) => row.id === b[i].id && row.name === b[i].name && sameIcon(row, b[i]));

export default function TextListEditor({ title, subtitle, items, isAdmin, onSave, placeholder, itemNoun, maxLength, renderIcon }: {
  title: string; subtitle: string; items: TextRow[]; isAdmin: boolean; maxLength?: number;
  /** Each row's icon, and the add row's (core values): a picker for admins, the icon alone for anyone else. */
  renderIcon?: (slot: IconSlot) => ReactNode;
  /**
   * Saves the whole list; `before` is the list the changes were made on. Puts what was stored in `items`. False: they were
   * asked something first and changed their mind, so nothing was saved.
   */
  onSave: (rows: TextRow[], before: TextRow[]) => Promise<boolean>; placeholder: string; itemNoun: string;
}) {
  const { showToast } = useToast();
  const onScreen = useOnScreen();
  /**
   * The list being worked on, and the one it started from; null shows `items`, so a refresh from the server is seen. Taken
   * as soon as a box opens: a refresh then can't move rows underneath it.
   */
  const { isMobile } = useIsMobile();
  const [draft, setDraft] = useState<{ rows: KeyedRow[]; before: TextRow[] } | null>(null);
  const list = draft?.rows ?? withKeys(items);
  const [newItem, setNewItem] = useState('');
  /** The add row's icon once picked; until then one the typed name suggests, else the first of the set no value has. */
  const [newIcon, setNewIcon] = useState<string | null>(null);
  const addIcon = newIcon ?? suggestIcon(newItem, list.map(row => row.icon));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState<number | null>(null);
  const dragIdx = useRef<number | null>(null);
  const addedRows = useRef(0);
  /** The open rename box: which row (never its place, which can change), what's typed, and whether they tried to leave it. */
  const [editing, setEditing] = useState<{ key: string; value: string; left: boolean } | null>(null);
  const id = useId();
  const renameId = (key: string) => `${id}-rename-${key}`;
  /** The row whose box was closed from the keyboard: focus goes back to its pencil, not the top of the page. */
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    if (editing || !refocus.current) return;
    document.getElementById(`${id}-rename-${refocus.current}`)?.focus();
    refocus.current = null;
  }, [editing, id]);
  // While a save runs nothing can be changed: a change made then would be lost when it lands.
  const canEdit = isAdmin && !saving;
  // Each icon button has a real box of its own: side by side, invisible touch areas overlap and the pencil removes.
  const box = isMobile ? { width: 44, height: 44 } : { width: 28, height: 28 };
  /** A rename's problem line starts under the box: past the grip, and the icon when there is one (8 apart). */
  const problemIndent = 20 + (renderIcon ? box.width + 8 : 0);

  const change = (next: (rows: KeyedRow[]) => KeyedRow[]) =>
    setDraft(d => ({ rows: next(d?.rows ?? withKeys(items)), before: d?.before ?? items }));
  /** Close the box. Nothing changed: back to showing `items`. */
  const stopEditing = () => { setEditing(null); setDraft(d => (d && sameRows(d.rows, d.before) ? null : d)); };
  const reset = () => { setDraft(null); setNewItem(''); setNewIcon(null); setEditing(null); setError(''); };

  /** Why a name can't be used, besides being empty: another line has it, or it's too long. */
  const nameProblem = (name: string, exceptKey: string | null): string | null => {
    const typed = name.trim();
    if (!typed) return null;
    if (maxLength !== undefined && typed.length > maxLength) return `Keep it to ${maxLength} characters. This has ${typed.length}.`;
    return list.some(row => row.key !== exceptKey && nameKey(row.name) === nameKey(typed)) ? `“${typed}” is already in the list.` : null;
  };
  const addProblem = nameProblem(newItem, null);
  const emptied = editing !== null && !editing.value.trim();
  const editBlocked = editing !== null && (emptied || nameProblem(editing.value, editing.key) !== null);
  // An emptied box is only called out once they leave it: clearing it to type a new name isn't a mistake.
  const editProblem = !editing ? null : emptied ? (editing.left ? 'Enter a name.' : null) : nameProblem(editing.value, editing.key);

  const handleDragStart = (idx: number) => { dragIdx.current = idx; };
  const handleDragOver = (e: React.DragEvent, idx: number) => { e.preventDefault(); setDragOver(idx); };
  const handleDrop = (targetIdx: number) => {
    const from = dragIdx.current;
    if (from === null || from === targetIdx || !canEdit) { setDragOver(null); return; }
    change(rows => {
      const next = [...rows];
      const [moved] = next.splice(from, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    dragIdx.current = null; setDragOver(null);
  };

  const addItem = () => {
    const name = newItem.trim();
    if (!name || addProblem || !canEdit) return;
    const key = `new-${++addedRows.current}`;
    change(rows => [...rows, { key, name, ...(renderIcon ? { icon: addIcon } : {}) }]);
    setNewItem(''); setNewIcon(null);
  };

  const removeItem = (key: string) => change(rows => rows.filter(row => row.key !== key));
  /** A picked icon is a change like a rename: on screen at once, stored only on Save. */
  const pickIcon = (key: string, icon: string) => change(rows => rows.map(row => (row.key === key ? { ...row, icon } : row)));
  const iconSlot = (row: KeyedRow | null) => renderIcon?.({
    rowName: row?.name ?? null, icon: row ? row.icon : addIcon, disabled: saving,
    others: list.filter(other => other.key !== row?.key),
    onPick: icon => (row ? pickIcon(row.key, icon) : setNewIcon(icon)),
  });

  const startEdit = (row: KeyedRow) => {
    change(rows => rows);
    setEditing({ key: row.key, value: row.name, left: false });
  };
  /** The rows with the name in the open box put on its row. */
  const withTypedName = (rows: KeyedRow[]) =>
    (editing ? rows.map(row => (row.key === editing.key ? { ...row, name: editing.value.trim() } : row)) : rows);
  const commitEdit = () => {
    if (!editing) return;
    // A name that can't be used stays in the box, marked, until it's changed or Escape is pressed.
    if (editBlocked) { setEditing({ ...editing, left: true }); return; }
    change(withTypedName);
    stopEditing();
  };

  // A name left in its box counts as a change, also while it can't be used yet.
  const dirty = draft !== null && !sameRows(editing?.left ? withTypedName(draft.rows) : draft.rows, draft.before);

  const handleSave = async () => {
    if (!draft || editBlocked) return;
    // A box can still be open: its name was taken when they left it, and free again since. Saved as it shows.
    const rows = withTypedName(draft.rows);
    setDraft({ ...draft, rows });
    setEditing(null);
    setSaving(true); setError('');
    try {
      if (!(await onSave(rows.map(({ id: rowId, name, icon }) => ({ id: rowId, name, icon })), draft.before))) return;
      setDraft(null);
      showToast(`${title} saved`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
      // Left meanwhile (the Branches tab, the menu): there's no card to say it on.
      if (!onScreen.current) showToast(`Couldn’t save the ${itemNoun}s.`, 'error');
    } finally { setSaving(false); }
  };

  return (
    <div style={st.card}>
      <div style={{ ...st.cardHeader, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h2 style={st.cardTitle}>{title}</h2>
          <p style={st.cardSub}>{subtitle}</p>
        </div>
        <span style={{ fontSize: 11, color: '#64748b', flexShrink: 0, marginLeft: 12 }}>{list.length} {list.length === 1 ? itemNoun : `${itemNoun}s`}</span>
      </div>
      <div style={st.cardBody}>
        {isAdmin && (
          <div style={{ display: 'flex', gap: 6, marginBottom: 12, alignItems: 'center', paddingLeft: renderIcon ? ADD_ROW_INDENT : 0 }}>
            {iconSlot(null)}
            <input
              style={{ ...st.textInput, flex: 1, ...(isMobile ? st.phoneInput : {}) }}
              placeholder={placeholder}
              value={newItem}
              onChange={e => setNewItem(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addItem()}
              disabled={saving}
              aria-invalid={!!addProblem} aria-describedby={addProblem ? `${id}-add` : undefined}
            />
            <button onClick={addItem} style={{ ...rs.addBtn, ...(isMobile ? { minHeight: 44 } : {}) }} disabled={!newItem.trim() || !!addProblem || saving}>
              <FontAwesomeIcon icon={faPlus} style={{ marginRight: 5 }} /> Add
            </button>
          </div>
        )}
        {addProblem && <Problem id={`${id}-add`} style={{ margin: '-8px 0 12px' }}>{addProblem}</Problem>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {list.length === 0 && (
            <p style={{ fontSize: 12, color: '#c4c9d4', fontStyle: 'italic', margin: '4px 0' }}>No {itemNoun}s added yet.</p>
          )}
          {list.map((item, idx) => (
            <div
              key={item.key}
              draggable={canEdit && editing?.key !== item.key}
              onDragStart={() => handleDragStart(idx)}
              onDragOver={e => handleDragOver(e, idx)}
              onDrop={() => handleDrop(idx)}
              onDragLeave={() => setDragOver(null)}
              style={{
                ...rs.row,
                ...(dragOver === idx ? { borderColor: '#5a79c8', background: '#f0f4fa' } : {}),
                cursor: canEdit && editing?.key !== item.key ? 'grab' : 'default',
                flexWrap: editing?.key === item.key && editProblem ? 'wrap' : undefined,
              }}
            >
              {isAdmin && <FontAwesomeIcon icon={faGripVertical} aria-hidden style={{ ...rs.handle }} />}
              {iconSlot(item)}
              {editing?.key === item.key ? (
                <input
                  autoFocus
                  aria-label={`Rename ${item.name}`}
                  aria-invalid={!!editProblem} aria-describedby={editProblem ? `${id}-edit` : undefined}
                  style={{ ...st.textInput, flex: 1, padding: '2px 7px', ...(isMobile ? st.phoneInput : {}) }}
                  value={editing.value}
                  onChange={e => setEditing({ ...editing, value: e.target.value, left: false })}
                  onBlur={commitEdit}
                  onKeyDown={e => {
                    // Not passed on: focus moves to the pencil, which this same key press would then click.
                    if (e.key === 'Enter') { e.preventDefault(); if (!editBlocked) refocus.current = item.key; commitEdit(); }
                    if (e.key === 'Escape') { refocus.current = item.key; stopEditing(); }
                  }}
                />
              ) : (
                <span style={rs.text}>{item.name}</span>
              )}
              {editing?.key === item.key && editProblem && <Problem id={`${id}-edit`} style={{ margin: `0 0 4px ${problemIndent}px`, flexBasis: '100%' }}>{editProblem}</Problem>}
              {isAdmin && editing?.key !== item.key && (
                <div style={{ ...rs.actions, gap: 0 }}>
                  <button id={renameId(item.key)} aria-label={`Rename ${item.name}`} onClick={() => startEdit(item)} disabled={saving || editBlocked} title={editBlocked ? 'Finish the open name first' : 'Rename'}
                    style={{ ...rs.actionBtn, ...box, ...(saving || editBlocked ? rs.actionOff : {}) }}><FontAwesomeIcon icon={faPen} /></button>
                  <button aria-label={`Remove ${item.name}`} onClick={() => removeItem(item.key)} disabled={saving} title="Remove"
                    style={{ ...rs.actionBtn, ...box, color: '#dca0a0', ...(saving ? rs.actionOff : {}) }}><FontAwesomeIcon icon={faXmark} /></button>
                </div>
              )}
            </div>
          ))}
        </div>

        <SaveButton saving={saving} saved={false} dirty={dirty || editProblem !== null} blocked={editBlocked || !dirty} onSave={handleSave} onCancel={reset} error={error} />
      </div>
    </div>
  );
}
