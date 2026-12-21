import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { RequestColleague, RequestOptions, RequestableRule } from '../../api/points.js';
import {
  clearDraft, colleagueOptions, limitLeftText, limitReachedText, loadDraft, missing, monthNames, ruleLimit, ruleOptions, saveDraft,
} from '../../pages/rewards/requestForm.js';
import { onlyOwnerCanUse } from '../../pages/rewards/rewardsUi.js';

// The Request points form's rules on their own (ADR 0045 piece 5, ADR 0049; points-rewards.md BR-PTS-165 to 169, 220 to 225;
// AC-PTS-183, 184, 190, 250, 256, 257; UI-CONVENTIONS §5 "Points requests for a colleague"): the colleague list, a rule's
// request limit for a colleague and what the form says about it, what keeps Send off, and the draft kept while the app is open.

const person = (teacherId: string, name: string, over: Partial<RequestColleague> = {}): RequestColleague =>
  ({ teacherId, name, blocked: null, ...over });
const OPTIONS: RequestOptions = {
  rules: [{ id: 'rule-love', icon: 'heart', label: 'Love children', amount: 20, coreValues: [], requestLimit: 1 }],
  colleagues: [person('t-ai', 'Nurul Aisyah'), person('t-nora', 'Nora', { blocked: 'noDecider' }), person('t-siti', 'Siti', { blocked: 'canGrant' })],
  askedThisMonth: [],
  month: '2026-12',
};
const limitRule = (id: string, label: string, requestLimit: number | null): RequestableRule =>
  ({ id, icon: 'star', label, amount: 10, coreValues: [], requestLimit });
/** Five rules, and how often Mei asked for Ali (t-ali) under each in December; Siti (t-siti) she asked for under none. */
const LIMITS: RequestOptions = {
  rules: [
    limitRule('r-once', 'Once', 1), limitRule('r-full', 'Full', 10), limitRule('r-lowered', 'Lowered', 3),
    limitRule('r-free', 'Free', null), limitRule('r-some', 'Some', 10),
  ],
  colleagues: [person('t-ali', 'Ali'), person('t-siti', 'Siti')],
  askedThisMonth: [
    { teacherId: 't-ali', ruleId: 'r-once', count: 1 }, { teacherId: 't-ali', ruleId: 'r-full', count: 10 },
    { teacherId: 't-ali', ruleId: 'r-lowered', count: 5 }, { teacherId: 't-ali', ruleId: 'r-free', count: 40 },
    { teacherId: 't-ali', ruleId: 'r-some', count: 3 },
  ],
  month: '2026-12',
};
const ruleOf = (id: string) => LIMITS.rules.find(r => r.id === id)!;
const fmt = (n: number) => n.toLocaleString('en-MY');

describe('Request points — the colleague list', () => {
  it('lists the ones who can be asked for first, in the server’s order, then those nobody can approve for, off, with why (AC-PTS-184; BR-PTS-169)', () => {
    const list = colleagueOptions([
      person('t-nora', 'Nora', { blocked: 'noDecider' }), person('t-ai', 'Aisyah'), person('t-ben', 'Ben', { blocked: 'noDecider' }), person('t-siti', 'Siti'),
    ]);
    expect(list).toEqual([
      { value: 't-ai', label: 'Aisyah' }, { value: 't-siti', label: 'Siti' },
      { value: 't-nora', label: 'Nora', why: 'No one can approve points for them yet', disabled: true },
      { value: 't-ben', label: 'Ben', why: 'No one can approve points for them yet', disabled: true },
    ]);
  });

  it('lets someone a manager may grant points to be picked, saying she can grant them herself (AC-PTS-190)', () => {
    expect(colleagueOptions([person('t-siti', 'Siti', { blocked: 'canGrant' })])).toEqual([
      { value: 't-siti', label: 'Siti', why: 'You can grant them points yourself' },
    ]);
  });

  it('adds the branch, or the branch and position, only for the two the server marks as sharing a name (AC-PTS-184)', () => {
    expect(colleagueOptions([
      person('t-1', 'Nurul Aisyah', { branch: 'Bangsar' }), person('t-2', 'Nurul Aisyah', { branch: 'Bangsar', position: 'Teacher' }),
      person('t-3', 'Tan Li', { position: 'Cook' }), person('t-4', 'Mei'),
    ]).map(o => [o.label, o.hint])).toEqual([
      ['Nurul Aisyah', 'Bangsar'], ['Nurul Aisyah', 'Bangsar · Teacher'], ['Tan Li', 'Cook'], ['Mei', undefined],
    ]);
  });
});

describe('Request points — a rule’s request limit for the colleague picked (ADR 0049)', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('works out what is used and left for that colleague and rule only — never below none left — and nothing for a rule with no limit or no rule (BR-PTS-221, 224)', () => {
    expect(ruleLimit(LIMITS, 't-ali', ruleOf('r-some'))).toEqual({ limit: 10, used: 3, left: 7 });
    expect(ruleLimit(LIMITS, 't-siti', ruleOf('r-some'))).toEqual({ limit: 10, used: 0, left: 10 });
    expect(ruleLimit(LIMITS, 't-ali', ruleOf('r-lowered'))).toEqual({ limit: 3, used: 5, left: 0 });
    expect(ruleLimit(LIMITS, 't-ali', ruleOf('r-free'))).toBeNull();
    expect(ruleLimit(LIMITS, 't-ali', null)).toBeNull();
  });

  it('says how many are left once some of a limit above 1 is used — “7 more times”, “1 more time” (AC-PTS-257)', () => {
    expect(limitLeftText('Ali', { limit: 10, used: 3, left: 7 })).toBe('You can ask 7 more times this month for Ali under this rule.');
    expect(limitLeftText('Ali', { limit: 10, used: 9, left: 1 })).toBe('You can ask 1 more time this month for Ali under this rule.');
  });

  it('says nothing about a count for a limit of 1, when none is used yet, when none is left, or with no limit (AC-PTS-257)', () => {
    expect(limitLeftText('Ali', { limit: 1, used: 0, left: 1 })).toBeNull();
    expect(limitLeftText('Ali', { limit: 10, used: 0, left: 10 })).toBeNull();
    expect(limitLeftText('Ali', { limit: 10, used: 10, left: 0 })).toBeNull();
    expect(limitLeftText('Ali', { limit: 3, used: 5, left: 0 })).toBeNull();
    expect(limitLeftText('Ali', null)).toBeNull();
  });

  it('words the limit as the server does: “already asked” for 1, “10 times … the most this rule allows” above 1, and what a lowered rule now allows (BR-PTS-225; AC-PTS-250, 256)', () => {
    expect(limitReachedText('Ali', 'Help a colleague', 1, '2026-12'))
      .toBe('You’ve already asked for Ali under “Help a colleague” in December. You can ask again in January.');
    expect(limitReachedText('Ali', 'Help a colleague', 10, '2026-12', 10))
      .toBe('You’ve asked for Ali under “Help a colleague” 10 times in December, the most this rule allows. You can ask again in January.');
    expect(limitReachedText('Ali', 'Help a colleague', 3, '2026-12', 5))
      .toBe('You’ve asked for Ali under “Help a colleague” 5 times in December; this rule now allows 3. You can ask again in January.');
    expect(limitReachedText('Ali', 'Help a colleague', 1, '2026-12', 5))
      .toBe('You’ve already asked for Ali under “Help a colleague” in December. You can ask again in January.');
  });

  it('names the server’s month and the next, December going on to January, whatever the phone’s clock says', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-15T04:00:00Z'));
    expect(monthNames('2026-12')).toEqual(['December', 'January']);
    expect(monthNames('2027-01')).toEqual(['January', 'February']);
    expect(monthNames('2026-11')).toEqual(['November', 'December']);
  });

  it('lists every rule plainly before a colleague is picked, and for a colleague none is used up for', () => {
    for (const colleague of ['', 't-siti']) {
      expect(ruleOptions(LIMITS, colleague, false, fmt), colleague).toEqual(LIMITS.rules.map(r => ({ value: r.id, label: `${r.label} (10)` })));
    }
  });

  it('keeps a rule at its limit for the colleague in the For list, off, saying so — “asked this month”, “asked 10 of 10 this month”, “asked 5, limit 3” — and never one with no limit or some left (AC-PTS-256, 257)', () => {
    expect(ruleOptions(LIMITS, 't-ali', false, fmt)).toEqual([
      { value: 'r-once', label: 'Once (10) · asked this month', disabled: true },
      { value: 'r-full', label: 'Full (10) · asked 10 of 10 this month', disabled: true },
      { value: 'r-lowered', label: 'Lowered (10) · asked 5, limit 3', disabled: true },
      { value: 'r-free', label: 'Free (10)' },
      { value: 'r-some', label: 'Some (10)' },
    ]);
  });

  it('in the search box past 15 rules, says why beside a rule at its limit rather than in its name, and lists those last', () => {
    expect(ruleOptions(LIMITS, 't-ali', true, fmt)).toEqual([
      { value: 'r-free', label: 'Free (10)' },
      { value: 'r-some', label: 'Some (10)' },
      { value: 'r-once', label: 'Once (10)', why: 'Asked this month', disabled: true },
      { value: 'r-full', label: 'Full (10)', why: 'Asked 10 of 10 this month', disabled: true },
      { value: 'r-lowered', label: 'Lowered (10)', why: 'Asked 5, limit 3', disabled: true },
    ]);
  });
});

describe('Request points — what keeps Send off', () => {
  it('asks for the colleague first, then the rule, then what they saw — and nothing once all three are there (AC-PTS-183)', () => {
    expect(missing({ colleague: '', ruleId: '', note: '' })).toBe('Choose a colleague.');
    expect(missing({ colleague: '', ruleId: 'rule-love', note: 'Saw it' })).toBe('Choose a colleague.');
    expect(missing({ colleague: 't-ai', ruleId: '', note: 'Saw it' })).toBe('Choose an earning rule.');
    expect(missing({ colleague: 't-ai', ruleId: 'rule-love', note: ' \n ' })).toBe('Write what you saw.');
    expect(missing({ colleague: 't-ai', ruleId: 'rule-love', note: 'Saw it' })).toBeNull();
  });

  it('names the owner when someone else opens the form or the list, or “they” before the name has loaded', () => {
    expect(onlyOwnerCanUse('Amelia')).toBe('Only Amelia can use this.');
    expect(onlyOwnerCanUse('Amelia', 'see')).toBe('Only Amelia can see this.');
    expect(onlyOwnerCanUse(null)).toBe('Only they can use this.');
    expect(onlyOwnerCanUse(undefined, 'see')).toBe('Only they can see this.');
  });
});

describe('Request points — the draft kept while the app is open', () => {
  beforeEach(() => { clearDraft('t-mei'); clearDraft('t-ravi'); });

  it('gives back what was typed, for that person only, until it is cleared', () => {
    saveDraft('t-mei', { colleague: 't-ai', ruleId: 'rule-love', note: 'Stayed late' });
    expect(loadDraft('t-mei', OPTIONS)).toEqual({ colleague: 't-ai', ruleId: 'rule-love', note: 'Stayed late' });
    expect(loadDraft('t-ravi', OPTIONS)).toEqual({ colleague: '', ruleId: '', note: '' });
    clearDraft('t-mei');
    expect(loadDraft('t-mei', OPTIONS)).toEqual({ colleague: '', ruleId: '', note: '' });
  });

  it('forgets an empty draft, and keeps one with only words, exactly as typed', () => {
    saveDraft('t-mei', { colleague: 't-ai', ruleId: '', note: '' });
    saveDraft('t-mei', { colleague: '', ruleId: '', note: '' });
    expect(loadDraft('t-mei', OPTIONS)).toEqual({ colleague: '', ruleId: '', note: '' });
    saveDraft('t-mei', { colleague: '', ruleId: '', note: '  two spaces  ' });
    expect(loadDraft('t-mei', OPTIONS).note).toBe('  two spaces  ');
  });

  it('drops a colleague who can no longer be asked for or has gone, and a rule no longer offered — the words always stay', () => {
    for (const colleague of ['t-nora', 't-left']) {
      saveDraft('t-mei', { colleague, ruleId: 'rule-love', note: 'Stayed late' });
      expect(loadDraft('t-mei', OPTIONS), colleague).toEqual({ colleague: '', ruleId: 'rule-love', note: 'Stayed late' });
    }
    saveDraft('t-mei', { colleague: 't-siti', ruleId: 'rule-gone', note: 'Stayed late' });
    // Someone she may grant herself is kept: the form then sends her to Grant points.
    expect(loadDraft('t-mei', OPTIONS)).toEqual({ colleague: 't-siti', ruleId: '', note: 'Stayed late' });
  });
});
