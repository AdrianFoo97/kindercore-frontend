import { readSignedInUser } from './signedInUser.js';

// Half-written staff forms, kept in the app's memory until the page reloads (ADR 0091; staff-form-drafts.md).
// - Memory only: never localStorage, sessionStorage or the server. A draft may name a child, and a reload — which
//   signing out always does — must leave nothing behind on a shared phone (ADR 0054 A).
// - One draft per signed-in user, staff page, form and record, so an admin's or another person's draft never shows.
// - An edit's draft is tied to the record as it was (`base`): if the record has moved on, the draft is dropped and the
//   form is told so once (BR-DRAFT-11).

/** Each staff form's fixed name in the key. */
export type DraftForm =
  | 'incident' | 'facility' | 'purchase' | 'nominate' | 'reward-receipt'
  | 'personal-task' | 'guide' | 'notice' | 'bug' | 'feature' | 'display-name'
  /** A staff record's unsaved training ticks: one draft per person (the record id), for one semester. */
  | 'training-record'
  /** A half-written proof of an external training course: one draft per course (the record id). */
  | 'training-proof';

export interface DraftKeyParts {
  /** The signed-in user (an admin in View Staff App is a different user). */
  userId: string;
  /** The staff member whose app page this is. */
  staffId: string;
  form: DraftForm | string;
  /** `'new'` for a new one; a record's id for an edit. */
  recordId: string;
}

export type ReadDraft<T> = { value: T } | { changed: true } | null;

interface Kept { value: unknown; base: string | null }

const drafts = new Map<string, Kept>();

export const draftKey = ({ userId, staffId, form, recordId }: DraftKeyParts): string =>
  JSON.stringify([userId, staffId, form, recordId]);

/** The key for the person signed in on this device. */
export const myDraftKey = (staffId: string, form: DraftForm, recordId: string): string =>
  draftKey({ userId: readSignedInUser()?.id ?? '', staffId, form, recordId });

export function keepDraft(key: string, value: unknown, base: string | null): void {
  drafts.set(key, { value, base });
}

/**
 * The kept draft, if it was kept against this `base` (null for a new form). One kept against another base is dropped
 * and reported once as `changed`; after that there is nothing.
 */
export function readDraft<T>(key: string, base: string | null): ReadDraft<T> {
  const kept = drafts.get(key);
  if (!kept) return null;
  if (kept.base !== base) {
    drafts.delete(key);
    return { changed: true };
  }
  return { value: kept.value as T };
}

export function dropDraft(key: string): void {
  drafts.delete(key);
}

/** Everything, as a reload does (tests start clean with it). */
export function forgetAllDrafts(): void {
  drafts.clear();
}

/** The kept value, or undefined — for a form that only needs to know whether one came back. */
export const keptValue = <T,>(read: ReadDraft<T>): T | undefined => (read && 'value' in read ? read.value : undefined);
