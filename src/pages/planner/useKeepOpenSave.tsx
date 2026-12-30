import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import { modalBtn } from '../../components/common/FormModal.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// The Planner's edit pop-ups stay open after Save (BR-PLAN-125, 126; UI-CONVENTIONS §5 "Edit pop-ups stay open after
// Save"): Details → Classes / Subjects / Teachers, Tasks… and Staff to plan. Save never closes — it says "Saved" in the
// FormModal's `notice` slot until the next edit or switch. Close, Escape and a backdrop tap close straight away with
// nothing unsaved; with unsaved changes they ask first, in place — the footer becomes "Unsaved changes to Aisyah.
// [Keep editing] [Don’t save] [Save]" (never a second dialog). Escape there = Keep editing; Save saves, then closes;
// "Don’t save" closes with nothing saved (not "Discard", which in the title puts the saved values back and stays).
// A link out of the pop-up (`requestLeave`) asks the same question, and goes there instead of closing.

const SAVED_GREEN = '#047857';
const DANGER = '#b91c1c';

/**
 * The style of the plain `<fieldset disabled={saving}>` (no frame) round each pop-up's form: it stays locked until the
 * saved copy replaces the draft — anything typed meanwhile would be lost.
 */
export const LOCK_WHILE_SAVING: React.CSSProperties = { margin: 0, padding: 0, minInlineSize: 0, border: 'none' };

export function useKeepOpenSave({ dirty, name, onClose, save, canSave, busy, initialNote = null }: {
  /** The form holds changes not saved yet. */
  dirty: boolean;
  /** What the question names: "Unsaved changes to <name>." */
  name: string;
  /** Shuts the pop-up (nothing asked). */
  onClose: () => void;
  /** Starts the pop-up's own Save — which calls `done()` once saved, or `failed()`. */
  save: () => void;
  /** Every value is valid — the question's Save is off otherwise. */
  canSave: boolean;
  /** A save is running. */
  busy: boolean;
  /** Said on opening (e.g. "Task deleted" after a delete moved it to the next task). */
  initialNote?: string | null;
}) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState<string | null>(initialNote);
  // Refs, not state: the save's answer arrives in the closure of the render that started it.
  const closeAfterSave = useRef(false);
  /** Where the question leads once answered Save or Don't save: closing, or another place (a link in the form). */
  const leaveTo = useRef<() => void>(onClose);
  const ask = (then: () => void) => { leaveTo.current = then; setAsking(true); };
  // "Saved" stays until the next edit; the question goes once nothing is unsaved.
  useEffect(() => { if (dirty) setNote(null); else setAsking(false); }, [dirty]);

  // The form is locked while saving, so a field that had focus (Save by Return) loses it to <body> — and the next Tab
  // would go to the page behind. Once the save ends, focus goes back to it (or to the dialog).
  const focusBeforeSave = useRef<HTMLElement | null>(null);
  const startSave = () => { focusBeforeSave.current = document.activeElement as HTMLElement | null; save(); };
  useEffect(() => {
    if (busy) return;
    const before = focusBeforeSave.current;
    focusBeforeSave.current = null;
    if (!before || document.activeElement !== document.body) return;
    if (document.contains(before) && !before.matches(':disabled')) before.focus();
    else document.querySelector<HTMLElement>('[role="dialog"]')?.focus();
  }, [busy]);

  const saveAndClose = () => { closeAfterSave.current = true; startSave(); };
  const keepEditing = () => { closeAfterSave.current = false; setAsking(false); };
  return {
    /** FormModal's `onClose` (Close, Escape, a phone's backdrop tap): asks first while something is unsaved; Escape on the question = keep editing. */
    requestClose: () => { if (asking) keepEditing(); else if (dirty) ask(onClose); else onClose(); },
    /**
     * A link out of the pop-up (Edit their record, Mark one in Tasks…): straight there with nothing unsaved; otherwise the
     * same question as Close first, and `then` once it's answered Save (after saving) or Don't save.
     */
    requestLeave: (then: () => void) => { if (dirty) ask(then); else then(); },
    /** FormModal's main action: Save — or, while the question is up, Save and close. */
    primaryClick: asking ? saveAndClose : startSave,
    /** The save went through and the form shows the server's copy: closes when the question asked for it, else says so. */
    done: (text = 'Saved') => {
      if (closeAfterSave.current) { closeAfterSave.current = false; leaveTo.current(); return; }
      setNote(text);
    },
    /** The save was refused: the pop-up stays open, with its normal footer, so the reason shows. */
    failed: () => { closeAfterSave.current = false; setAsking(false); },
    /** A switch to another item ends "Saved". */
    clearNote: () => setNote(null),
    notice: note && !dirty ? <SavedNote text={note} /> : undefined,
    footer: asking
      ? <UnsavedQuestion name={name} canSave={canSave} busy={busy} onKeep={keepEditing} onDontSave={() => leaveTo.current()} onSave={saveAndClose} />
      : undefined,
  };
}

function SavedNote({ text }: { text: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: SAVED_GREEN }}>
      <FontAwesomeIcon icon={faCircleCheck} aria-hidden />{text}
    </span>
  );
}

/** The footer while closing with unsaved changes (desktop: one line; phone: the strip under the header, buttons wrap under the sentence). */
function UnsavedQuestion({ name, canSave, busy, onKeep, onDontSave, onSave }: {
  name: string; canSave: boolean; busy: boolean; onKeep: () => void; onDontSave: () => void; onSave: () => void;
}) {
  const { isMobile } = useIsMobile();
  const box = useRef<HTMLDivElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  // Focus to Save (the Return default) — Keep editing when Save is off — and back where it was once the question goes
  // (the dialog itself when that was the Close button, which the question replaced).
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const dialog = box.current?.closest<HTMLElement>('[role="dialog"]') ?? null;
    (canSave ? saveButton : keepButton).current?.focus();
    return () => {
      if (before && before !== document.body && document.contains(before)) before.focus();
      else if (dialog && document.contains(dialog)) dialog.focus();
    };
  }, []);
  const tap: React.CSSProperties = isMobile ? { minHeight: 44 } : {};
  const off = !canSave || busy;
  return (
    <div ref={box} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
      <span style={{ flex: isMobile ? '1 1 100%' : '1 1 auto', minWidth: 0, marginRight: 'auto', fontSize: 13, fontWeight: 600, color: '#0f172a' }}>Unsaved changes to {name}.</span>
      <button ref={keepButton} type="button" onClick={onKeep} disabled={busy} style={{ ...modalBtn.cancel, ...tap, border: 'none', background: 'none', ...(busy ? { cursor: 'default' } : {}) }}>Keep editing</button>
      <button type="button" onClick={onDontSave} disabled={busy} style={{ ...modalBtn.cancel, ...tap, color: DANGER, ...(busy ? { cursor: 'default' } : {}) }}>Don’t save</button>
      <button ref={saveButton} type="button" onClick={onSave} disabled={off} style={{ ...modalBtn.primary(off), ...tap }}>{busy ? 'Saving…' : 'Save'}</button>
    </div>
  );
}
