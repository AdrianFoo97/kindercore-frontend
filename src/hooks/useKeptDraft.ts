import { useEffect, useRef } from 'react';
import { dropDraft, keepDraft } from '../utils/formDrafts.js';

/** The one line a form shows when its kept draft was dropped because the record changed meanwhile (BR-DRAFT-11). */
export const DRAFT_CHANGED = 'This was changed since you left it, so your changes weren’t kept.';

/**
 * Keeps a half-written staff form in memory until the page reloads (ADR 0091).
 * - While `unsaved` is true, every change of `value` is kept under `key` (with the record's `base` for an edit).
 * - When `unsaved` turns false (the form emptied, or back to the record as it stands), the draft is dropped.
 * - Leaving (unmounting) keeps it: that is the point.
 * `unsaved` is the same fact the page gives `useWarnOnUnload`. Call `settled()` on a successful send or save, a delete,
 * and Cancel's Discard, before closing or navigating: it drops the draft and keeps nothing more until the form is no
 * longer unsaved.
 */
export function useKeptDraft(key: string, value: unknown, unsaved: boolean, base: string | null = null): { settled: () => void } {
  const settledKey = useRef<string | null>(null);
  const keptHere = useRef(false);

  useEffect(() => {
    if (settledKey.current === key) {
      // Settled: nothing is kept while the settled work is still on screen. A form that stays mounted (e.g. an inline
      // editor closed by Discard) keeps again once it is empty or closed and something new is typed.
      if (!unsaved) settledKey.current = null;
      return;
    }
    if (unsaved) {
      keepDraft(key, value, base);
      keptHere.current = true;
    } else if (keptHere.current) {
      // Only a draft this form kept is dropped here: an edit that hasn't copied its record in yet (so isn't "unsaved")
      // must not throw away the draft it is about to read.
      dropDraft(key);
      keptHere.current = false;
    }
  }, [key, value, unsaved, base]);

  return {
    settled: () => {
      settledKey.current = key;
      dropDraft(key);
    },
  };
}
