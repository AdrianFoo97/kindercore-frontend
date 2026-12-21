import { describe, it, expect, beforeEach } from 'vitest';
import type { RequestColleague, RequestOptions } from '../../api/points.js';
import { clearDraft, colleagueOptions, loadDraft, missing, saveDraft } from '../../pages/rewards/requestForm.js';
import { onlyOwnerCanUse } from '../../pages/rewards/rewardsUi.js';

// The Request points form's rules on their own (ADR 0045 piece 5; points-rewards.md BR-PTS-165 to 169; AC-PTS-183, 184, 190;
// UI-CONVENTIONS §5 "Points requests for a colleague"): the colleague list, what keeps Send off, and the draft kept while
// the app is open.

const person = (teacherId: string, name: string, over: Partial<RequestColleague> = {}): RequestColleague =>
  ({ teacherId, name, blocked: null, ...over });
const OPTIONS: RequestOptions = {
  rules: [{ id: 'rule-love', icon: 'heart', label: 'Love children', amount: 20, coreValues: [] }],
  colleagues: [person('t-ai', 'Nurul Aisyah'), person('t-nora', 'Nora', { blocked: 'noDecider' }), person('t-siti', 'Siti', { blocked: 'canGrant' })],
  askedThisMonth: [],
};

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
