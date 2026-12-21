import type { RequestColleague, RequestOptions } from '../../api/points.js';
import type { SearchOption } from '../../components/common/SearchSelect.js';

// The Request points form's rules, on their own (ADR 0045; UI-CONVENTIONS §5 "Points requests for a colleague").

export interface RequestDraft { colleague: string; ruleId: string; note: string }

/** "Bangsar", "Bangsar · Teacher": only two people with the same name get one (BR-PTS-166). */
const twinHint = (c: RequestColleague) => [c.branch, c.position].filter(Boolean).join(' · ');

/**
 * The colleague list: the ones that can be picked A–Z, then those nobody can approve for, off. The hint is only for
 * same-name twins; why one can't be (or needn't be) asked for is `why`, shown in the list and never in the closed box.
 */
export function colleagueOptions(colleagues: RequestColleague[]): SearchOption[] {
  const option = (c: RequestColleague): SearchOption => {
    const why = c.blocked === 'noDecider' ? 'No one can approve points for them yet'
      : c.blocked === 'canGrant' ? 'You can grant them points yourself' : '';
    const hint = twinHint(c);
    return { value: c.teacherId, label: c.name, ...(hint ? { hint } : {}), ...(why ? { why } : {}), ...(c.blocked === 'noDecider' ? { disabled: true } : {}) };
  };
  return [...colleagues.filter(c => c.blocked !== 'noDecider'), ...colleagues.filter(c => c.blocked === 'noDecider')].map(option);
}

/** What keeps Send off, first first, or null. */
export function missing(v: RequestDraft): string | null {
  if (!v.colleague) return 'Choose a colleague.';
  if (!v.ruleId) return 'Choose an earning rule.';
  if (!v.note.trim()) return 'Write what you saw.';
  return null;
}

// What's typed is kept per person while the app is open, so leaving the form any way (Back, the tab bar, a link) never
// loses it; sending clears it. In memory only, never in the browser's storage: the words may name a child, and signing
// out (a full reload) must leave nothing behind on a shared tablet. A real reload asks first (useWarnOnUnload).
const drafts = new Map<string, RequestDraft>();

export function saveDraft(teacherId: string, d: RequestDraft): void {
  if (!d.colleague && !d.ruleId && !d.note) drafts.delete(teacherId);
  else drafts.set(teacherId, d);
}

export function clearDraft(teacherId: string): void {
  drafts.delete(teacherId);
}

/**
 * The kept draft, against what can be picked now: a colleague who can no longer be asked for, or a rule no longer
 * offered, is dropped (the missing-reason line then says what to choose). The words always stay.
 */
export function loadDraft(teacherId: string, options: RequestOptions): RequestDraft {
  const d: Partial<RequestDraft> = drafts.get(teacherId) ?? {};
  const colleague = options.colleagues.find(c => c.teacherId === d.colleague && c.blocked !== 'noDecider');
  const rule = options.rules.find(r => r.id === d.ruleId);
  return { colleague: colleague?.teacherId ?? '', ruleId: rule?.id ?? '', note: typeof d.note === 'string' ? d.note : '' };
}
