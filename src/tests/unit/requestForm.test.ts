import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { RequestColleague, RequestOptions, RequestableRule } from '../../api/points.js';
import {
  FILES_TOO_BIG_TO_SEND, OTHER_ACTIVITIES, allowsWho, clearDraft, clearJustSent, colleagueLabel, colleagueOptions, colleagueSlots, draftIsReady, isJustSent,
  isPickable, markJustSent, twinHint, valueFilters, limitLeftText, limitName, limitReachedText, loadDraft, missing, recentColleagueIds,
  pickedFileKind, receiveFullText, receiveIsFull, refusedFilesText, requestFileProblemOf, ruleLimit, ruleOptions, saveDraft, startingWho,
  evidenceMissing, evidenceText, tooBigText, videoLengthProblem, whoReasons, wrongWhoText,
} from '../../pages/rewards/requestForm.js';
import { monthNames } from '../../utils/malaysiaDate.js';
import { onlyOwnerCanUse } from '../../pages/rewards/rewardsUi.js';

// The Nominate form's rules on their own (ADR 0045 piece 5, ADR 0049, 0054, 0055; points-rewards.md BR-PTS-165 to 169,
// 220 to 231, 243 to 247; AC-PTS-183, 184, 190, 250, 256, 257; UI-CONVENTIONS §5 "Nominate"): who it is for, the colleague
// list, a rule's limit and what the form says about it, the files that may go with it, what keeps Send off, and the draft
// kept while the app is open.

const MB = 1024 * 1024;
const person = (teacherId: string, name: string, over: Partial<RequestColleague> = {}): RequestColleague =>
  ({ teacherId, name, blocked: null, ...over });
const aRule = (id: string, label: string, over: Partial<RequestableRule> = {}): RequestableRule =>
  ({ id, icon: 'star', label, amount: 10, coreValues: [], forColleague: true, forSelf: false, requestLimit: 1, selfRequestLimit: null, ...over });
const OPTIONS: RequestOptions = {
  rules: [aRule('rule-love', 'Love children', { amount: 20 })],
  colleagues: [person('t-ai', 'Nurul Aisyah'), person('t-nora', 'Nora', { blocked: 'noDecider' }), person('t-siti', 'Siti', { blocked: 'canGrant' })],
  self: { blocked: null },
  askedThisMonth: [],
  month: '2026-12',
};
const limitRule = (id: string, label: string, requestLimit: number | null): RequestableRule => aRule(id, label, { requestLimit });
/** Five rules, and how often Mei nominated Ali (t-ali) under each in December; Siti (t-siti) she nominated under none. */
const LIMITS: RequestOptions = {
  rules: [
    limitRule('r-once', 'Once', 1), limitRule('r-full', 'Full', 10), limitRule('r-lowered', 'Lowered', 3),
    limitRule('r-free', 'Free', null), limitRule('r-some', 'Some', 10),
  ],
  colleagues: [person('t-ali', 'Ali'), person('t-siti', 'Siti')],
  self: { blocked: null },
  askedThisMonth: [
    { teacherId: 't-ali', ruleId: 'r-once', count: 1 }, { teacherId: 't-ali', ruleId: 'r-full', count: 10 },
    { teacherId: 't-ali', ruleId: 'r-lowered', count: 5 }, { teacherId: 't-ali', ruleId: 'r-free', count: 40 },
    { teacherId: 't-ali', ruleId: 'r-some', count: 3 },
  ],
  month: '2026-12',
};
const ruleOf = (id: string) => LIMITS.rules.find(r => r.id === id)!;
const fmt = (n: number) => n.toLocaleString('en-MY');

/** Mei (t-mei) may nominate a colleague under "Help out", herself under "Tidy up" (once a month), or either under "Both". */
const WHO: RequestOptions = {
  rules: [
    aRule('r-colleague', 'Help out'),
    aRule('r-self', 'Tidy up', { forColleague: false, forSelf: true, requestLimit: null, selfRequestLimit: 1 }),
    aRule('r-both', 'Both', { forSelf: true, requestLimit: 2, selfRequestLimit: 3 }),
  ],
  colleagues: [person('t-ali', 'Ali')],
  self: { blocked: null },
  askedThisMonth: [{ teacherId: 't-mei', ruleId: 'r-self', count: 1 }, { teacherId: 't-mei', ruleId: 'r-both', count: 1 }],
  month: '2026-12',
};

describe('Nominate — who it is for: Myself or A colleague (ADR 0055)', () => {
  it('lets each rule be used only for the kinds of nomination it allows (BR-PTS-243)', () => {
    expect(['self', 'colleague'].map(w => allowsWho(WHO.rules[0], w as 'self'))).toEqual([false, true]);
    expect(['self', 'colleague'].map(w => allowsWho(WHO.rules[1], w as 'self'))).toEqual([true, false]);
    expect(['self', 'colleague'].map(w => allowsWho(WHO.rules[2], w as 'self'))).toEqual([true, true]);
  });

  it('says why Myself or A colleague can’t be used: no rule allows it, or nobody can decide points for you (BR-PTS-246, 247)', () => {
    expect(whoReasons(WHO)).toEqual({ self: null, colleague: null });
    expect(whoReasons({ ...WHO, rules: [WHO.rules[0]] }))
      .toEqual({ self: 'No earning rule allows nominating yourself yet.', colleague: null });
    expect(whoReasons({ ...WHO, rules: [WHO.rules[1]] }))
      .toEqual({ self: null, colleague: 'No earning rule allows nominating a colleague yet.' });
    expect(whoReasons({ ...WHO, self: { blocked: 'noDecider' } }).self).toBe('Nobody can decide happiness points for you at the moment.');
    // No rule for yourself says so first, even when nobody could decide either.
    expect(whoReasons({ rules: [WHO.rules[0]], self: { blocked: 'noDecider' } }).self).toBe('No earning rule allows nominating yourself yet.');
  });

  it('opens on the kept choice while it can be used, else A colleague when it can, else Myself', () => {
    expect(startingWho(WHO)).toBe('colleague');
    expect(startingWho(WHO, 'self')).toBe('self');
    expect(startingWho({ ...WHO, rules: [WHO.rules[1]] })).toBe('self');
    expect(startingWho({ ...WHO, rules: [WHO.rules[1]] }, 'colleague')).toBe('self');
    expect(startingWho({ ...WHO, self: { blocked: 'noDecider' } }, 'self')).toBe('colleague');
    // Neither can be used: A colleague, whose reason then shows.
    expect(startingWho({ ...WHO, rules: [] })).toBe('colleague');
  });

  it('lists only the rules that allow the choice — but keeps the one already picked, off, so the box still shows it', () => {
    expect(ruleOptions(WHO, 't-ali', false, fmt).map(o => o.value)).toEqual(['r-colleague', 'r-both']);
    expect(ruleOptions(WHO, '', false, fmt, { who: 'self' }).map(o => o.value)).toEqual(['r-self', 'r-both']);
    expect(ruleOptions(WHO, '', false, fmt, { who: 'self', keep: 'r-colleague' }))
      .toEqual([{ value: 'r-colleague', label: 'Help out (10)', disabled: true }, { value: 'r-self', label: 'Tidy up (10)' }, { value: 'r-both', label: 'Both (10)' }]);
  });

  it('says plainly why a kept rule can’t be used for the choice now', () => {
    expect(wrongWhoText('Love children', 'self')).toBe('“Love children” can’t be used to nominate yourself. Choose another rule.');
    expect(wrongWhoText('Tidy up', 'colleague')).toBe('“Tidy up” can’t be used to nominate a colleague. Choose another rule.');
  });

  it('counts Myself against the rule’s own limit for yourself, from your own count — never the colleague limit (BR-PTS-244, 245)', () => {
    expect(ruleLimit(WHO, 't-mei', WHO.rules[1], 'self')).toEqual({ limit: 1, used: 1, left: 0 });
    expect(ruleLimit(WHO, 't-mei', WHO.rules[2], 'self')).toEqual({ limit: 3, used: 1, left: 2 });
    expect(ruleLimit(WHO, 't-mei', WHO.rules[2], 'colleague')).toEqual({ limit: 2, used: 1, left: 1 });
    expect(ruleLimit(WHO, 't-mei', aRule('r-x', 'X', { forSelf: true, selfRequestLimit: null }), 'self')).toBeNull();
    expect(ruleOptions(WHO, 't-mei', false, fmt, { who: 'self' }))
      .toEqual([{ value: 'r-self', label: 'Tidy up (10) · nominated this month', disabled: true }, { value: 'r-both', label: 'Both (10)' }]);
  });

  it('names you as “yourself” in the limit lines for Myself, and the colleague otherwise', () => {
    expect(limitName('self', 'Ali')).toBe('yourself');
    expect(limitName('colleague', 'Ali')).toBe('Ali');
    expect(limitReachedText(limitName('self', ''), 'Tidy up', 1, '2026-12'))
      .toBe('You’ve already nominated yourself under “Tidy up” in December. You can nominate again in January.');
  });
});

describe('Nominate — the colleague list', () => {
  it('lists the ones who can be nominated first, in the server’s order, then those nobody can approve for, off, with why (AC-PTS-184; BR-PTS-169)', () => {
    const list = colleagueOptions([
      person('t-nora', 'Nora', { blocked: 'noDecider' }), person('t-ai', 'Aisyah'), person('t-ben', 'Ben', { blocked: 'noDecider' }), person('t-siti', 'Siti'),
    ]);
    expect(list).toEqual([
      { value: 't-ai', label: 'Aisyah' }, { value: 't-siti', label: 'Siti' },
      { value: 't-nora', label: 'Nora', why: 'No one can approve happiness points for them yet', disabled: true },
      { value: 't-ben', label: 'Ben', why: 'No one can approve happiness points for them yet', disabled: true },
    ]);
  });

  it('lets someone a manager may grant points to be picked, saying she can grant them herself (AC-PTS-190)', () => {
    expect(colleagueOptions([person('t-siti', 'Siti', { blocked: 'canGrant' })])).toEqual([
      { value: 't-siti', label: 'Siti', why: 'You can grant them happiness points yourself' },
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

// Recent colleagues first (user, 2026-12-30: "show the most recent, then only sort by name"): up to 3 colleagues they
// nominated most recently, newest first, under "Recent" — never themselves, never one nobody can approve for — then everyone
// else under "Everyone" in the server's A–Z order, those nobody can approve for last. No groups when there is no recent one.
describe('Nominate — recent colleagues first', () => {
  const at = (teacherId: string, createdAt: string, self = false) => ({ teacherId, createdAt, self });

  it('takes the colleagues they nominated newest first, each once, leaving out nominating themselves', () => {
    expect(recentColleagueIds([
      at('t-ali', '2026-12-01T02:00:00Z'), at('t-siti', '2026-12-20T02:00:00Z'), at('t-me', '2026-12-25T02:00:00Z', true),
      at('t-ali', '2026-12-22T02:00:00Z'), at('t-ben', '2026-12-10T02:00:00Z'),
    ])).toEqual(['t-ali', 't-siti', 't-ben']);
    expect(recentColleagueIds([])).toEqual([]);
    expect(recentColleagueIds([at('t-me', '2026-12-25T02:00:00Z', true)])).toEqual([]);
  });

  it('puts up to 3 recent colleagues under “Recent”, newest first, then everyone else A–Z under “Everyone”, those nobody can approve for last', () => {
    const everyone = [
      person('t-ai', 'Aisyah'), person('t-ben', 'Ben'), person('t-mei', 'Mei'), person('t-nora', 'Nora', { blocked: 'noDecider' }),
      person('t-siti', 'Siti'), person('t-zara', 'Zara'),
    ];
    const list = colleagueOptions(everyone, ['t-zara', 't-mei', 't-ai', 't-ben']);
    expect(list.map(o => [o.group, o.label])).toEqual([
      ['Recent', 'Zara'], ['Recent', 'Mei'], ['Recent', 'Aisyah'],
      ['Everyone', 'Ben'], ['Everyone', 'Siti'], ['Everyone', 'Nora'],
    ]);
    expect(list.find(o => o.value === 't-nora')).toMatchObject({ disabled: true, why: 'No one can approve happiness points for them yet' });
  });

  it('never lists one nobody can approve for, or one no longer offered, under “Recent”', () => {
    const list = colleagueOptions([person('t-ai', 'Aisyah'), person('t-nora', 'Nora', { blocked: 'noDecider' })], ['t-nora', 't-gone', 't-ai']);
    expect(list.map(o => [o.group, o.label])).toEqual([['Recent', 'Aisyah'], ['Everyone', 'Nora']]);
  });

  it('shows no groups when they have nominated nobody yet who can still be picked', () => {
    const list = colleagueOptions([person('t-ai', 'Aisyah'), person('t-nora', 'Nora', { blocked: 'noDecider' })], ['t-nora']);
    expect(list.map(o => o.group)).toEqual([undefined, undefined]);
    expect(colleagueOptions([person('t-ai', 'Aisyah')])).toEqual([{ value: 't-ai', label: 'Aisyah' }]);
  });
});

// Step 1 of Nominate (UI-CONVENTIONS §5 "The form in two steps"): who — Myself and up to 3 colleague slots, then Find — and the
// Core values tiles over the activities.
describe('Nominate — step 1: who, and the core value tiles', () => {
  it('counts a colleague as pickable unless nobody can approve for them — one she may grant herself still is', () => {
    expect([person('a', 'A'), person('b', 'B', { blocked: 'canGrant' }), person('c', 'C', { blocked: 'noDecider' })].map(isPickable)).toEqual([true, true, false]);
  });

  it('fills the colleague slots with the one picked from Find first, then the recent ones newest first — at most 3, never one nobody can approve for or who is gone', () => {
    const all = [person('t-ai', 'Aisyah'), person('t-ben', 'Ben'), person('t-mei', 'Mei'), person('t-nora', 'Nora', { blocked: 'noDecider' }), person('t-zara', 'Zara')];
    expect(colleagueSlots(all, ['t-zara', 't-nora', 't-mei', 't-ai'], null).map(c => c.name)).toEqual(['Zara', 'Mei', 'Aisyah']);
    expect(colleagueSlots(all, ['t-zara', 't-mei', 't-ai'], 't-ben').map(c => c.name)).toEqual(['Ben', 'Zara', 'Mei']);
    // Picked from Find while already recent: it leads, and isn't there twice.
    expect(colleagueSlots(all, ['t-zara', 't-mei', 't-ai'], 't-mei').map(c => c.name)).toEqual(['Mei', 'Zara', 'Aisyah']);
    // Fewer than 3 picked or recent: the rest A–Z (next test).
    expect(colleagueSlots(all, ['t-gone', 't-ben'], 't-nora').map(c => c.name)).toEqual(['Ben', 'Aisyah', 'Mei']);
  });

  it('fills the empty colleague slots with other colleagues A–Z, up to 3 — never one nobody can approve for, nor one who can award points themselves (user, 2026-12-30)', () => {
    const all = [person('t-zara', 'Zara'), person('t-ali', 'Ali', { blocked: 'canGrant' }), person('t-ben', 'Ben'), person('t-ana', 'Ana', { blocked: 'noDecider' }), person('t-mei', 'Mei')];
    expect(colleagueSlots(all, [], null).map(c => c.name)).toEqual(['Ben', 'Mei', 'Zara']);
    expect(colleagueSlots(all, ['t-zara'], null).map(c => c.name)).toEqual(['Zara', 'Ben', 'Mei']);
    expect(colleagueSlots([person('t-ali', 'Ali', { blocked: 'canGrant' }), person('t-mei', 'Mei')], [], null).map(c => c.name)).toEqual(['Mei']);
    expect(colleagueSlots([], [], null)).toEqual([]);
  });

  it('announces a colleague by name — with the branch, or branch and position, only for one sharing a name', () => {
    expect(colleagueLabel(person('t-1', 'Nur Aisyah', { branch: 'Bangsar', position: 'Teacher' }))).toBe('Nur Aisyah, Bangsar · Teacher');
    expect(colleagueLabel(person('t-2', 'Nur Aisyah', { branch: 'Bangsar' }))).toBe('Nur Aisyah, Bangsar');
    expect(colleagueLabel(person('t-3', 'Mei'))).toBe('Mei');
    expect([twinHint(person('t-1', 'X', { branch: 'Bangsar', position: 'Teacher' })), twinHint(person('t-3', 'Mei'))]).toEqual(['Bangsar · Teacher', '']);
  });

  it('makes one tile per core value that has an activity, in the company’s order — a value no longer in it after — then “Other activities” for those with none', () => {
    const v = (name: string, icon: string | null = null) => ({ id: name, name, icon });
    const rules = [
      aRule('r-1', 'Help', { coreValues: [v('Kindness', 'heart'), v('Teamwork')] }), aRule('r-2', 'Tidy', { coreValues: [] }),
      aRule('r-3', 'Read', { coreValues: [v('Love')] }), aRule('r-4', 'Old', { coreValues: [v('Retired value')] }), aRule('r-5', 'Care', { coreValues: [v('Kindness', 'heart')] }),
    ];
    expect(valueFilters(rules, ['Love', 'Integrity', 'Kindness', 'Teamwork'])).toEqual([
      { name: 'Love', icon: null, place: 0, ruleIds: ['r-3'] },
      { name: 'Kindness', icon: 'heart', place: 2, ruleIds: ['r-1', 'r-5'] },
      { name: 'Teamwork', icon: null, place: 3, ruleIds: ['r-1'] },
      { name: 'Retired value', icon: null, place: 4, ruleIds: ['r-4'] },
      { name: OTHER_ACTIVITIES, icon: null, place: null, ruleIds: ['r-2'] },
    ]);
    expect(OTHER_ACTIVITIES).toBe('Other activities');
    expect(valueFilters([], ['Love'])).toEqual([]);
  });
});

describe('Nominate — a rule’s limit for the colleague picked (ADR 0049)', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('works out what is used and left for that colleague and rule only — never below none left — and nothing for a rule with no limit or no rule (BR-PTS-221, 224)', () => {
    expect(ruleLimit(LIMITS, 't-ali', ruleOf('r-some'))).toEqual({ limit: 10, used: 3, left: 7 });
    expect(ruleLimit(LIMITS, 't-siti', ruleOf('r-some'))).toEqual({ limit: 10, used: 0, left: 10 });
    expect(ruleLimit(LIMITS, 't-ali', ruleOf('r-lowered'))).toEqual({ limit: 3, used: 5, left: 0 });
    expect(ruleLimit(LIMITS, 't-ali', ruleOf('r-free'))).toBeNull();
    expect(ruleLimit(LIMITS, 't-ali', null)).toBeNull();
  });

  it('says how many are left once some of a limit above 1 is used — “7 more times”, “1 more time” (AC-PTS-257)', () => {
    expect(limitLeftText('Ali', { limit: 10, used: 3, left: 7 })).toBe('You can nominate Ali 7 more times this month under this rule.');
    expect(limitLeftText('Ali', { limit: 10, used: 9, left: 1 })).toBe('You can nominate Ali 1 more time this month under this rule.');
  });

  it('says nothing about a count for a limit of 1, when none is used yet, when none is left, or with no limit (AC-PTS-257)', () => {
    expect(limitLeftText('Ali', { limit: 1, used: 0, left: 1 })).toBeNull();
    expect(limitLeftText('Ali', { limit: 10, used: 0, left: 10 })).toBeNull();
    expect(limitLeftText('Ali', { limit: 10, used: 10, left: 0 })).toBeNull();
    expect(limitLeftText('Ali', { limit: 3, used: 5, left: 0 })).toBeNull();
    expect(limitLeftText('Ali', null)).toBeNull();
  });

  it('words the limit as the server does: “already nominated” for 1, “10 times … the most this rule allows” above 1, and what a lowered rule now allows (BR-PTS-225; AC-PTS-250, 256)', () => {
    expect(limitReachedText('Ali', 'Help a colleague', 1, '2026-12'))
      .toBe('You’ve already nominated Ali under “Help a colleague” in December. You can nominate again in January.');
    expect(limitReachedText('Ali', 'Help a colleague', 10, '2026-12', 10))
      .toBe('You’ve nominated Ali under “Help a colleague” 10 times in December, the most this rule allows. You can nominate again in January.');
    expect(limitReachedText('Ali', 'Help a colleague', 3, '2026-12', 5))
      .toBe('You’ve nominated Ali under “Help a colleague” 5 times in December; this rule now allows 3. You can nominate again in January.');
    expect(limitReachedText('Ali', 'Help a colleague', 1, '2026-12', 5))
      .toBe('You’ve already nominated Ali under “Help a colleague” in December. You can nominate again in January.');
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

  it('keeps a rule at its limit for the colleague in the For list, off, saying so — “nominated this month”, “nominated 10 of 10 this month”, “nominated 5, limit 3” — and never one with no limit or some left (AC-PTS-256, 257)', () => {
    expect(ruleOptions(LIMITS, 't-ali', false, fmt)).toEqual([
      { value: 'r-once', label: 'Once (10) · nominated this month', disabled: true },
      { value: 'r-full', label: 'Full (10) · nominated 10 of 10 this month', disabled: true },
      { value: 'r-lowered', label: 'Lowered (10) · nominated 5, limit 3', disabled: true },
      { value: 'r-free', label: 'Free (10)' },
      { value: 'r-some', label: 'Some (10)' },
    ]);
  });

  it('in the search box past 15 rules, says why beside a rule at its limit rather than in its name, and lists those last', () => {
    expect(ruleOptions(LIMITS, 't-ali', true, fmt)).toEqual([
      { value: 'r-free', label: 'Free (10)' },
      { value: 'r-some', label: 'Some (10)' },
      { value: 'r-once', label: 'Once (10)', why: 'Nominated this month', disabled: true },
      { value: 'r-full', label: 'Full (10)', why: 'Nominated 10 of 10 this month', disabled: true },
      { value: 'r-lowered', label: 'Lowered (10)', why: 'Nominated 5, limit 3', disabled: true },
    ]);
  });
});

// A rule's own limit per person received (ADR 0071; points-rewards.md BR-PTS-286, 290; AC-PTS-327): the options say only who
// can't be given a rule again this month — never how many times — and the form says so in a colleague's words.
describe('Nominate — someone who can’t receive a rule again this month (ADR 0071; BR-PTS-286, 290; AC-PTS-327)', () => {
  /** Ali (t-ali) can't be given "Some" or "Free" again in December; Mei (t-mei), asking for herself, can't be given "Both". */
  const FULL: RequestOptions = { ...LIMITS, receiveFull: { 'r-some': ['t-ali'], 'r-free': ['t-ali'], 'r-once': ['t-ali'] } };

  it('knows a person can’t receive a rule only when the server lists them under that rule — not another person, another rule, no one picked, or an older server', () => {
    expect(receiveIsFull(FULL, 't-ali', 'r-some')).toBe(true);
    expect(receiveIsFull(FULL, 't-siti', 'r-some')).toBe(false);
    expect(receiveIsFull(FULL, 't-ali', 'r-full')).toBe(false);
    expect(receiveIsFull(FULL, '', 'r-some')).toBe(false);
    expect(receiveIsFull(LIMITS, 't-ali', 'r-some')).toBe(false);
  });

  it('says who can’t receive it and in which month, never how often: “Ali can’t receive “Help a colleague” again in December.”, “You …” for Myself', () => {
    expect(receiveFullText('colleague', 'Ali', 'Help a colleague', '2026-12')).toBe('Ali can’t receive “Help a colleague” again in December.');
    expect(receiveFullText('self', 'Mei', 'Tidy up', '2027-01')).toBe('You can’t receive “Tidy up” again in January.');
    expect(receiveFullText('colleague', 'Ali', 'Help a colleague', '2026-12')).not.toMatch(/\d+ time/);
  });

  it('keeps a rule the colleague can’t receive in the For list, off, saying “Ali can’t receive it this month” — and their own nomination limit wins when both are reached', () => {
    expect(ruleOptions(FULL, 't-ali', false, fmt, { personName: 'Ali' })).toEqual([
      // Mei's own nominations of Ali under "Once" are used up too: that's the one said.
      { value: 'r-once', label: 'Once (10) · nominated this month', disabled: true },
      { value: 'r-full', label: 'Full (10) · nominated 10 of 10 this month', disabled: true },
      { value: 'r-lowered', label: 'Lowered (10) · nominated 5, limit 3', disabled: true },
      { value: 'r-free', label: 'Free (10) · Ali can’t receive it this month', disabled: true },
      { value: 'r-some', label: 'Some (10) · Ali can’t receive it this month', disabled: true },
    ]);
    // Someone else, or no one picked yet: every rule they may be nominated under stays open.
    expect(ruleOptions(FULL, 't-siti', false, fmt, { personName: 'Siti' }).every(o => !o.disabled)).toBe(true);
    expect(ruleOptions(FULL, '', false, fmt).every(o => !o.disabled)).toBe(true);
  });

  it('says “they” with no name, “you” for Myself, and in the search box puts the reason beside the rule and lists it last', () => {
    const one: RequestOptions = { ...LIMITS, askedThisMonth: [], receiveFull: { 'r-some': ['t-ali'] } };
    expect(ruleOptions(one, 't-ali', false, fmt).find(o => o.value === 'r-some'))
      .toEqual({ value: 'r-some', label: 'Some (10) · they can’t receive it this month', disabled: true });
    const search = ruleOptions(one, 't-ali', true, fmt, { personName: 'Ali' });
    expect(search[search.length - 1]).toEqual({ value: 'r-some', label: 'Some (10)', why: 'Ali can’t receive it this month', disabled: true });
    const self: RequestOptions = { ...WHO, receiveFull: { 'r-both': ['t-mei'] } };
    expect(ruleOptions(self, 't-mei', false, fmt, { who: 'self', personName: 'Mei' }).find(o => o.value === 'r-both'))
      .toEqual({ value: 'r-both', label: 'Both (10) · you can’t receive it this month', disabled: true });
  });
});

describe('Nominate — the photos, video and document that may go with it (ADR 0054; BR-PTS-229 to 231)', () => {
  const file = (name: string, type: string, size = MB) => ({ name, type, size });

  it('knows a photo (an iPhone HEIC too, even when the phone gives no type), a video and a PDF — and nothing else', () => {
    expect(pickedFileKind(file('a.jpg', 'image/jpeg'))).toBe('image');
    expect(pickedFileKind(file('a.heic', 'image/heic'))).toBe('image');
    expect(pickedFileKind(file('IMG_1.HEIC', ''))).toBe('image');
    expect(pickedFileKind(file('a.mov', 'video/quicktime'))).toBe('video');
    expect(pickedFileKind(file('a.pdf', 'application/pdf'))).toBe('pdf');
    for (const f of [file('a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), file('a.mp3', 'audio/mpeg'), file('a.txt', '')]) {
      expect(pickedFileKind(f), f.name).toBeNull();
    }
  });

  it('refuses a Word file naming every type it takes', () => {
    expect(requestFileProblemOf(file('Notes.docx', 'application/msword'), []))
      .toBe('“Notes.docx” isn’t a photo, video or PDF. Use JPG, PNG, WebP, GIF, MP4, MOV, WebM or PDF.');
  });

  it('takes up to three files and one video, naming the one that wasn’t added', () => {
    const three = [file('1.jpg', 'image/jpeg'), file('2.jpg', 'image/jpeg'), file('3.pdf', 'application/pdf')];
    expect(requestFileProblemOf(file('2.jpg', 'image/jpeg'), three.slice(0, 2))).toBeNull();
    expect(requestFileProblemOf(file('4.jpg', 'image/jpeg'), three)).toBe('A nomination takes up to 3 files. “4.jpg” wasn’t added.');
    expect(requestFileProblemOf(file('b.mp4', 'video/mp4'), [file('a.mp4', 'video/mp4')])).toBe('A nomination takes 1 video. “b.mp4” wasn’t added.');
  });

  it('refuses a video over 50 MB, a PDF or GIF over 10 MB at once, and checks a photo only once it is shrunk', () => {
    expect(requestFileProblemOf(file('IMG_2201', 'video/mp4', 62 * MB), [])).toBe('“IMG_2201” is 62 MB. Use a clip under 50 MB: shorter, and not 4K.');
    expect(requestFileProblemOf(file('Plan.pdf', 'application/pdf', 10 * MB + 1), [])).toBe('“Plan.pdf” is 11 MB. Use one under 10 MB.');
    expect(requestFileProblemOf(file('party.gif', 'image/gif', 14 * MB), [])).toBe('“party.gif” is 14 MB. Use one under 10 MB.');
    expect(requestFileProblemOf(file('big.jpg', 'image/jpeg', 30 * MB), [])).toBeNull();
    expect(requestFileProblemOf(file('Plan.pdf', 'application/pdf', 10 * MB), [])).toBeNull();
  });

  it('rounds a size up, so a file just over the limit never reads as the limit itself', () => {
    expect(tooBigText({ name: 'a.pdf', size: 10 * MB + 1 }, 10 * MB)).toBe('“a.pdf” is 11 MB. Use one under 10 MB.');
  });

  it('refuses a clip over 30 seconds, and lets one through whose length can’t be read', () => {
    expect(videoLengthProblem('IMG_2201', 45.2)).toBe('“IMG_2201” is 46 seconds. Use a clip under 30 seconds.');
    expect(videoLengthProblem('IMG_2201', 30)).toBeNull();
    for (const s of [null, NaN, Infinity]) expect(videoLengthProblem('IMG_2201', s), String(s)).toBeNull();
  });

  it('names the file and the limit when the server refuses the files, and keeps the server’s words when nothing here is wrong', () => {
    const files = [new File(['x'], 'ok.jpg', { type: 'image/jpeg' }), new File([new Uint8Array(11 * MB)], 'Plan.pdf', { type: 'application/pdf' })];
    expect(refusedFilesText(files, 'Server words')).toBe('“Plan.pdf” is 11 MB. Use one under 10 MB.');
    expect(refusedFilesText([files[0]], 'Server words')).toBe('Server words');
    expect(FILES_TOO_BIG_TO_SEND).toBe('The files are too big to send. Use a shorter video.');
  });
});

describe('Nominate — what keeps Send off', () => {
  it('on Nomination details asks only for the words, naming the colleague — “Write what Nikki did.” — and nothing once there are some (AC-PTS-183)', () => {
    expect(missing({ note: '' }, 'Nikki')).toBe('Write what Nikki did.');
    expect(missing({ who: 'colleague', note: ' \n ' }, 'Nikki')).toBe('Write what Nikki did.');
    expect(missing({ who: 'colleague', note: 'Saw it' }, 'Nikki')).toBeNull();
  });

  it('for Myself asks “Write what you did.”, never naming anyone', () => {
    expect(missing({ who: 'self', note: '  ' }, 'Mei')).toBe('Write what you did.');
    expect(missing({ who: 'self', note: 'Tidied up' }, 'Mei')).toBeNull();
  });

  it('opens Nomination details only on a draft naming who and the activity — a colleague or Myself, and a rule', () => {
    expect(draftIsReady({ who: 'colleague', colleague: 't-ai', ruleId: 'rule-love' })).toBe(true);
    expect(draftIsReady({ who: 'self', colleague: '', ruleId: 'r-self' })).toBe(true);
    expect(draftIsReady({ who: 'colleague', colleague: '', ruleId: 'rule-love' })).toBe(false);
    expect(draftIsReady({ who: 'colleague', colleague: 't-ai', ruleId: '' })).toBe(false);
    expect(draftIsReady({ who: 'self', colleague: '', ruleId: '' })).toBe(false);
  });

  it('remembers “just sent” per person until it is cleared — never for anyone else', () => {
    clearJustSent('t-mei'); clearJustSent('t-ali');
    expect(isJustSent('t-mei')).toBe(false);
    markJustSent('t-mei');
    expect([isJustSent('t-mei'), isJustSent('t-ali')]).toEqual([true, false]);
    clearJustSent('t-mei');
    expect(isJustSent('t-mei')).toBe(false);
  });

  it('names the owner when someone else opens the form or the list, or “they” before the name has loaded', () => {
    expect(onlyOwnerCanUse('Amelia')).toBe('Only Amelia can use this.');
    expect(onlyOwnerCanUse('Amelia', 'see')).toBe('Only Amelia can see this.');
    expect(onlyOwnerCanUse(null)).toBe('Only they can use this.');
    expect(onlyOwnerCanUse(undefined, 'see')).toBe('Only they can see this.');
  });
});

describe('Nominate — the draft kept while the app is open', () => {
  beforeEach(() => { clearDraft('t-mei'); clearDraft('t-ravi'); });
  const empty = { who: 'colleague', colleague: '', ruleId: '', note: '', files: [] };

  it('gives back what was typed and picked, files and who included, for that person only, until it is cleared', () => {
    const photo = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    saveDraft('t-mei', { colleague: 't-ai', ruleId: 'rule-love', note: 'Stayed late', files: [photo] });
    expect(loadDraft('t-mei', OPTIONS)).toEqual({ who: 'colleague', colleague: 't-ai', ruleId: 'rule-love', note: 'Stayed late', files: [photo] });
    expect(loadDraft('t-ravi', OPTIONS)).toEqual(empty);
    clearDraft('t-mei');
    expect(loadDraft('t-mei', OPTIONS)).toEqual(empty);
  });

  it('forgets an empty draft, and keeps one with only words, exactly as typed', () => {
    saveDraft('t-mei', { colleague: 't-ai', ruleId: '', note: '' });
    saveDraft('t-mei', { colleague: '', ruleId: '', note: '' });
    expect(loadDraft('t-mei', OPTIONS)).toEqual(empty);
    saveDraft('t-mei', { colleague: '', ruleId: '', note: '  two spaces  ' });
    expect(loadDraft('t-mei', OPTIONS).note).toBe('  two spaces  ');
  });

  it('drops a colleague who can no longer be nominated or has gone, and a rule no longer offered — the words always stay', () => {
    for (const colleague of ['t-nora', 't-left']) {
      saveDraft('t-mei', { colleague, ruleId: 'rule-love', note: 'Stayed late' });
      expect(loadDraft('t-mei', OPTIONS), colleague).toMatchObject({ colleague: '', ruleId: 'rule-love', note: 'Stayed late' });
    }
    saveDraft('t-mei', { colleague: 't-siti', ruleId: 'rule-gone', note: 'Stayed late' });
    // Someone she may grant herself is kept: the form then sends her to Grant points.
    expect(loadDraft('t-mei', OPTIONS)).toMatchObject({ colleague: 't-siti', ruleId: '', note: 'Stayed late' });
  });

  it('keeps Myself and the colleague picked before it, and gives way to A colleague when Myself can’t be used now', () => {
    saveDraft('t-mei', { who: 'self', colleague: 't-ali', ruleId: 'r-self', note: 'Tidied up' });
    expect(loadDraft('t-mei', WHO)).toEqual({ who: 'self', colleague: 't-ali', ruleId: 'r-self', note: 'Tidied up', files: [] });
    expect(loadDraft('t-mei', { ...WHO, self: { blocked: 'noDecider' } }).who).toBe('colleague');
  });
});

describe('Evidence an activity requires (ADR 0081; BR-PTS-364)', () => {
  it('asks for a file under a Required activity until one is ready, and never under an Optional one', () => {
    expect(evidenceMissing({ evidenceRequired: true }, 0)).toBe(true);
    expect(evidenceMissing({ evidenceRequired: true }, 1)).toBe(false);
    expect(evidenceMissing({ evidenceRequired: false }, 0)).toBe(false);
    expect(evidenceMissing({}, 0)).toBe(false);
  });

  it('says what to add under the picker — a photo, video or document — with their full name or “you”', () => {
    expect(evidenceText('colleague', 'Alicia Tan')).toBe('Add a photo, video or document of what Alicia Tan did.');
    expect(evidenceText('self', 'Alicia Tan')).toBe('Add a photo, video or document of what you did.');
  });
});
