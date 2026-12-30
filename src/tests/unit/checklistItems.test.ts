import { describe, it, expect } from 'vitest';
import { checklistItemProblem, checklistLinkProblem, isExternalLink, matchesTemplate, parseChecklistTemplate, storedLinksOf, updateToTemplate } from '../../pages/checklistItems.js';

describe('Checklist items with a link button', () => {
  it('accepts web addresses and app pages, and explains anything else', () => {
    expect(checklistLinkProblem('https://forms.gle/abc')).toBeNull();
    expect(checklistLinkProblem('/teachers/t1/home')).toBeNull();
    expect(checklistLinkProblem('javascript:alert(1)')).toMatch(/https:\/\//);
    expect(checklistLinkProblem('http://forms.gle/abc')).toMatch(/https:\/\//); // https only, as the server
    expect(checklistItemProblem({ task: 'EPF form', linkUrl: 'https://kwsp.gov.my' })).toMatch(/label/);
    expect(checklistItemProblem({ task: 'EPF form', linkLabel: 'Open form', linkUrl: 'https://kwsp.gov.my' })).toBeNull();
    expect(checklistItemProblem({ task: '  ' })).toMatch(/needs some text/);
    expect(checklistItemProblem({ task: 'EPF form', description: 'x'.repeat(501) })).toMatch(/description/);
  });

  it('reads old plain-text lists and new ones, and opens web links in a new tab', () => {
    expect(parseChecklistTemplate(['Sign contract', { task: 'App', description: ' Ask the office. ', linkLabel: 'Get it', linkUrl: 'https://x.example' }, '  ']))
      .toEqual([{ task: 'Sign contract' }, { task: 'App', description: 'Ask the office.', linkLabel: 'Get it', linkUrl: 'https://x.example' }]);
    expect(isExternalLink('https://x.example')).toBe(true);
    expect(isExternalLink('/settings')).toBe(false);
  });

  it('reads a list stored before the https rule with its http button — task, description and When too — so it saves again unchanged', () => {
    const stored = [{ task: 'EPF form', description: 'KWSP 6', linkLabel: 'Open form', linkUrl: 'http://kwsp.gov.my', when: 'week1' }, { task: 'Sign contract', linkLabel: 'Open', linkUrl: 'https://x.example' }];
    const read = parseChecklistTemplate(stored);
    expect(read).toEqual(stored);
    expect(read.map(item => checklistItemProblem(item, storedLinksOf(read)))).toEqual([null, null]);
  });

  it('spots a checklist made from an older version of the steps, ticks aside', () => {
    const template = [{ task: 'Sign contract' }, { task: 'EPF form', linkLabel: 'Open', linkUrl: 'https://kwsp.gov.my' }];
    expect(matchesTemplate([{ task: 'Sign contract', done: true }, { task: 'EPF form', linkLabel: 'Open', linkUrl: 'https://kwsp.gov.my', done: false }], template)).toBe(true);
    expect(matchesTemplate([{ task: 'Sign contract', done: true }, { task: 'EPF form', done: false }], template)).toBe(false);
    expect(matchesTemplate([{ task: 'Sign contract', done: true }], template)).toBe(false);
  });

  it('brings a checklist up to the latest steps, keeping ticks on steps that still match', () => {
    const old = [{ task: 'Sign contract', done: true }, { task: 'Old step', done: true }, { task: 'EPF  form', done: true }];
    const latest = [{ task: 'EPF form', description: 'KWSP 6' }, { task: 'Sign contract' }, { task: 'Meet buddy' }];
    expect(updateToTemplate(old, latest)).toEqual({
      steps: [{ task: 'EPF form', description: 'KWSP 6', done: true }, { task: 'Sign contract', done: true }, { task: 'Meet buddy', done: false }],
      added: 1, removed: 1,
    });
  });
});

describe('Checklist items — a link saved before links had to be https', () => {
  const OLD = 'http://kindertech.example/app';
  const OLD_ITEM = { task: 'Parent app', linkLabel: 'Download', linkUrl: OLD };

  it('is read back with its button, drawn as a web link as before; a link that could run code is still dropped', () => {
    expect(parseChecklistTemplate([OLD_ITEM])).toEqual([OLD_ITEM]);
    expect(isExternalLink(OLD)).toBe(true);
    expect(parseChecklistTemplate([{ task: 'X', linkLabel: 'Go', linkUrl: 'javascript:alert(1)' }])).toEqual([{ task: 'X' }]);
    expect(parseChecklistTemplate([{ task: 'Y', linkLabel: 'Go', linkUrl: 'data:text/html,<script>alert(1)</script>' }])).toEqual([{ task: 'Y' }]);
  });

  it('may stay as it is when the step is edited, but a new or changed http link is refused', () => {
    const stored = storedLinksOf(parseChecklistTemplate([OLD_ITEM]));
    expect(checklistItemProblem(OLD_ITEM, stored)).toBeNull();
    expect(checklistItemProblem({ ...OLD_ITEM, linkUrl: ` ${OLD} ` }, stored)).toBeNull();
    expect(checklistItemProblem(OLD_ITEM)).toMatch(/https:\/\//);
    expect(checklistItemProblem({ ...OLD_ITEM, linkUrl: 'http://kindertech.example/new' }, stored)).toMatch(/https:\/\//);
    expect(checklistItemProblem({ ...OLD_ITEM, linkUrl: 'javascript:alert(1)' }, new Set(['javascript:alert(1)']))).toMatch(/https:\/\//);
  });

  it('a new web link must be a whole https link: https:/ or https: alone is refused, as the server does', () => {
    for (const typo of ['https:/forms.gle/abc', 'https:forms.gle']) expect(checklistLinkProblem(typo), typo).toMatch(/https:\/\//);
  });
});
