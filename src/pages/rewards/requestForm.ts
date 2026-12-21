import type { RequestColleague, RequestOptions, RequestableRule } from '../../api/points.js';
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

/** One rule’s request limit for one colleague this month (BR-PTS-220 to 226): null when the rule has no limit. */
export interface RuleLimit { limit: number; used: number; left: number }

export function ruleLimit(options: RequestOptions, colleagueId: string, rule: RequestableRule | null): RuleLimit | null {
  if (!rule || rule.requestLimit == null) return null;
  const used = options.askedThisMonth.find(a => a.teacherId === colleagueId && a.ruleId === rule.id)?.count ?? 0;
  return { limit: rule.requestLimit, used, left: Math.max(0, rule.requestLimit - used) };
}

/** '2026-12' → ['December', 'January']: the month the limit counts by, and when it starts again. */
export function monthNames(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number);
  const name = (i: number) => new Date(Date.UTC(y, i, 1)).toLocaleString('en-MY', { month: 'long', timeZone: 'UTC' });
  return [name(m - 1), name(m)];
}

/** At the limit, in the server’s words (BR-PTS-225). `used` is above the limit when it was lowered later (BR-PTS-224). */
export function limitReachedText(colleague: string, rule: string, limit: number, month: string, used = limit): string {
  const [now, next] = monthNames(month);
  if (limit > 1 && used > limit) {
    return `You’ve asked for ${colleague} under “${rule}” ${used} times in ${now}; this rule now allows ${limit}. You can ask again in ${next}.`;
  }
  return limit === 1
    ? `You’ve already asked for ${colleague} under “${rule}” in ${now}. You can ask again in ${next}.`
    : `You’ve asked for ${colleague} under “${rule}” ${limit} times in ${now}, the most this rule allows. You can ask again in ${next}.`;
}

/** The count line: only when the limit is above 1, some are used and some are left. */
export function limitLeftText(colleague: string, l: RuleLimit | null): string | null {
  if (!l || l.limit <= 1 || l.used === 0 || l.left === 0) return null;
  return `You can ask ${l.left} more ${l.left === 1 ? 'time' : 'times'} this month for ${colleague} under this rule.`;
}

/**
 * The For list. With a colleague picked, a rule at its limit for them stays, off, saying so: in its label for the native
 * list, in `why` for the search box (its list only).
 */
export function ruleOptions(options: RequestOptions, colleagueId: string, asSearch: boolean, fmt: (n: number) => string): SearchOption[] {
  const list = options.rules.map((r): SearchOption => {
    const label = `${r.label} (${fmt(r.amount)})`;
    const l = colleagueId ? ruleLimit(options, colleagueId, r) : null;
    if (!l || l.left > 0) return { value: r.id, label };
    const why = l.limit > 1 && l.used > l.limit ? `asked ${l.used}, limit ${l.limit}`
      : l.limit === 1 ? 'asked this month' : `asked ${l.used} of ${l.limit} this month`;
    return asSearch ? { value: r.id, label, why: why[0].toUpperCase() + why.slice(1), disabled: true } : { value: r.id, label: `${label} · ${why}`, disabled: true };
  });
  // The search box lists the ones that can be picked first.
  return asSearch ? [...list.filter(o => !o.disabled), ...list.filter(o => o.disabled)] : list;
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
