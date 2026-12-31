import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen } from '@fortawesome/free-solid-svg-icons';
import { saveMyDisplayName } from '../../api/profilePhoto.js';
import { useToast } from '../../components/common/Toast.js';
import { useDiscardConfirm } from '../../hooks/useDiscardConfirm.js';
import { useKeptDraft } from '../../hooks/useKeptDraft.js';
import { keptValue, myDraftKey, readDraft } from '../../utils/formDrafts.js';
import { shownName, updateSignedInUser, type SignedInUser } from '../../utils/signedInUser.js';

// My Profile → the name: shown as their display name (by default their full
// name), with a pencil to change it. Records (requested by, signed off by…)
// always keep the full name; blank goes back to it.
// A half-typed name is kept until the page reloads (ADR 0091): leaving My Profile mid-edit and coming back opens the
// editor again with it — unless the saved name changed meanwhile, which drops it (the page says so above the profile
// card: onDraftDropped). Cancel (and Escape) ask before throwing a change away.

/** Same limit as the server (profilePhoto.controller MAX_DISPLAY_NAME). */
const MAX_DISPLAY_NAME = 60;

/** My Profile's line when a kept name was dropped because the saved one changed meanwhile (BR-DRAFT-11; the designer). */
export const DISPLAY_NAME_CHANGED = 'Your display name was changed since you left it, so your changes weren’t kept.';

export default function DisplayNameEditor({ user, accent, textColor, onDraftDropped, onEdit }: {
  user: SignedInUser; accent: string; textColor: string;
  /** A kept name was dropped on opening, as the saved one changed meanwhile. */
  onDraftDropped?: () => void;
  /** The pencil was pressed. */
  onEdit?: () => void;
}) {
  const { showToast } = useToast();
  const { id } = useParams<{ id?: string }>();
  const shown = shownName(user);
  const draftKey = myDraftKey(id ?? user.teacherId ?? '', 'display-name', 'mine');
  // Kept against the name as it was saved: a name changed since (another device, an admin) drops it.
  const [opened] = useState(() => readDraft<string>(draftKey, shown));
  const [editing, setEditing] = useState(() => keptValue(opened) !== undefined);
  const [draft, setDraft] = useState(() => keptValue(opened) ?? '');
  const [saving, setSaving] = useState(false);
  const unchanged = draft.trim() === shown;
  const unsaved = editing && !unchanged;
  const { settled } = useKeptDraft(draftKey, draft, unsaved, shown);
  const { askDiscard, dialog } = useDiscardConfirm();
  const cancel = () => askDiscard({ unsaved, savedName: shown, onDiscard: () => { settled(); setEditing(false); } });
  useEffect(() => {
    if (opened && 'changed' in opened) onDraftDropped?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const startEditing = () => { setDraft(shown); setEditing(true); onEdit?.(); };

  const save = async () => {
    // Unchanged: Save is never off for that (house rule) — it just closes, saving nothing.
    if (unchanged) { setEditing(false); return; }
    setSaving(true);
    try {
      const { displayName } = await saveMyDisplayName(draft.trim() || null);
      settled();
      updateSignedInUser({ displayName });
      showToast('Name updated');
      setEditing(false);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Couldn’t save your name.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (<div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
        <span style={{ fontSize: 22, fontWeight: 800, color: textColor, letterSpacing: '-0.02em', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {shown || 'Account'}
        </span>
        <button type="button" onClick={startEditing} aria-label="Change the name the app shows you by" title="Change your display name"
          style={{ flexShrink: 0, width: 44, height: 44, margin: '-4px 0', border: 'none', background: 'none', color: '#57506B', fontSize: 14, cursor: 'pointer', borderRadius: 999 }}>
          <FontAwesomeIcon icon={faPen} />
        </button>
      </div>
    </div>);
  }

  return (
    <div style={{ minWidth: 0 }}>
      <label htmlFor="display-name" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#64748b', marginBottom: 4 }}>Display name</label>
      <input id="display-name" value={draft} maxLength={MAX_DISPLAY_NAME} autoFocus autoComplete="nickname" placeholder={user.name}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !saving) void save(); if (e.key === 'Escape') cancel(); }}
        style={{ width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '8px 12px', fontSize: 16, fontFamily: 'inherit', color: textColor, border: '1px solid #e2e8f0', borderRadius: 10 }} />
      <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, lineHeight: 1.4 }}>
        Shown around the app. Records keep your full name ({user.name}). Leave blank to use it.
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" onClick={cancel} disabled={saving}
          style={{ minHeight: 40, padding: '0 14px', borderRadius: 10, border: '1px solid #e2e8f0', background: '#fff', color: '#334155', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>
          Cancel
        </button>
        <button type="button" onClick={() => void save()} disabled={saving}
          style={{ minHeight: 40, padding: '0 16px', borderRadius: 10, border: 'none', background: accent, color: '#fff', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.55 : 1 }}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
      {dialog}
    </div>
  );
}
