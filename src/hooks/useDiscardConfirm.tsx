import { useEffect, useRef, useState, type ReactNode } from 'react';
import ConfirmDialog from '../components/common/ConfirmDialog.js';
import { STAFF } from '../components/common/staffTheme.js';

export interface DiscardAsk {
  /** Something typed would be lost — the same fact given to useKeptDraft. False: discards at once, no question. */
  unsaved: boolean;
  /** An edit: the record's saved name ("“Mark workbooks” stays as it was."). Null or absent: a new one. */
  savedName?: string | null;
  /** Usually `settled()` then closing or navigating, as Cancel did before. */
  onDiscard: () => void;
}

/**
 * Cancel on a form that keeps its draft (ADR 0091; BR-DRAFT-6): it asks first, but only when something would be lost.
 * "Discard what you typed?" for a new one, "Discard your changes?" for an edit; Discard in red, Keep editing returns to
 * the form (focus back on the Cancel that asked). Render `dialog` beside the form, not inside a FormModal's body.
 */
export function useDiscardConfirm(): { askDiscard: (ask: DiscardAsk) => void; dialog: ReactNode } {
  const [asking, setAsking] = useState<DiscardAsk | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  // Escape answers this question only (Keep editing): the form under it must not take the same press as "put it aside".
  useEffect(() => {
    if (!asking) return;
    const stopForm = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); };
    document.addEventListener('keydown', stopForm, true);
    return () => document.removeEventListener('keydown', stopForm, true);
  }, [asking]);

  const askDiscard = (ask: DiscardAsk) => {
    if (!ask.unsaved) { ask.onDiscard(); return; }
    opener.current = document.activeElement as HTMLElement | null;
    setAsking(ask);
  };
  const keepEditing = () => {
    setAsking(null);
    const back = opener.current;
    if (back && document.contains(back)) requestAnimationFrame(() => back.focus());
  };
  const discard = () => {
    const ask = asking;
    setAsking(null);
    ask?.onDiscard();
  };

  const edit = asking?.savedName != null;
  const dialog = asking && (
    <ConfirmDialog
      destructive
      size="sm"
      accent={STAFF.violet}
      title={edit ? 'Discard your changes?' : 'Discard what you typed?'}
      message={edit ? `“${asking.savedName}” stays as it was.` : 'This can’t be undone.'}
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      onConfirm={discard}
      onCancel={keepEditing}
    />
  );
  return { askDiscard, dialog };
}
