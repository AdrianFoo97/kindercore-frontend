import { describe, it, expect } from 'vitest';
import { faHeart, faGem } from '@fortawesome/free-solid-svg-icons';
import {
  CORE_VALUE_ICONS, CORE_VALUE_ICONS_PER_ROW, DEFAULT_CORE_VALUE_ICON, iconFor, iconOptionOf, isCoreValueIcon, suggestedIcons,
} from '../../constants/coreValueIcons.js';
import { sharedIconLine } from '../../pages/company/coreValueIconWords.js';

// A core value's icon in the browser (ADR 0056; BR-PTS-270 to 278; UI-CONVENTIONS §5 "Core value icons"): the 62 icons in
// their 9 groups with word labels and search words, the heart for a missing or unknown key, the icons a name suggests (listed
// first in the picker, never picked: ADR 0070) and the picker's line when another value has the icon too. The keys
// are the server's (coreValueIcons.parity.test.ts in the backend).

/** BR-PTS-271's groups, in order, with how many icons each has. */
const GROUPS: [string, number][] = [
  ['Care & kindness', 5], ['Children & family', 6], ['Teamwork & communication', 7], ['Integrity & trust', 4],
  ['Growth & learning', 9], ['Excellence & purpose', 7], ['Joy & creativity', 9], ['Wellbeing & safety', 8], ['Community & world', 7],
];
/** The first set's 20 keys (2026-12-23): a value saved with any of them must keep drawing it. */
const FIRST_SET = [
  'heart', 'hand-heart', 'child', 'helping-hand', 'dove', 'people', 'handshake', 'speech', 'ear', 'globe',
  'gem', 'scales', 'anchor', 'compass', 'target', 'seedling', 'book', 'bulb', 'palette', 'smile',
];

describe('Core value icons — the set', () => {
  it('has 62 icons in 9 groups, in BR-PTS-271’s order, the heart first, each with a word label, search words and a picture of its own', () => {
    expect(CORE_VALUE_ICONS).toHaveLength(62);
    expect(CORE_VALUE_ICONS[0].key).toBe(DEFAULT_CORE_VALUE_ICON);
    expect(new Set(CORE_VALUE_ICONS.map(o => o.key)).size).toBe(62);
    expect(new Set(CORE_VALUE_ICONS.map(o => o.icon.iconName)).size).toBe(62);
    expect(new Set(CORE_VALUE_ICONS.map(o => o.label)).size).toBe(62);
    // Each group is one run, in order: no icon strays into another group's run.
    const runs: [string, number][] = [];
    for (const o of CORE_VALUE_ICONS) {
      const last = runs[runs.length - 1];
      if (last && last[0] === o.group) last[1]++;
      else runs.push([o.group, 1]);
    }
    expect(runs).toEqual(GROUPS);
    for (const o of CORE_VALUE_ICONS) {
      expect(o.label.trim().length, o.key).toBeGreaterThan(0);
      expect(o.words.trim().length, o.key).toBeGreaterThan(0);
    }
  });

  it('has none that already means rank, a badge, a status or something else in the app (AC-PTS-305)', () => {
    const banned = ['shield', 'star', 'medal', 'award', 'trophy', 'crown', 'lock', 'ring', 'check', 'magnifying-glass', 'search',
      'hourglass', 'flag', 'eye', 'house', 'home', 'bullhorn', 'link', 'gift', 'key'];
    for (const o of CORE_VALUE_ICONS) {
      for (const word of banned) {
        const part = new RegExp(`(^|-)${word}(-|$)`);
        expect(part.test(o.icon.iconName), `${o.key} draws ${o.icon.iconName}`).toBe(false);
        expect(part.test(o.key), o.key).toBe(false);
      }
    }
  });

  it('keeps every key of the first set of 20, so a value saved with one draws the same icon after the change (AC-PTS-305)', () => {
    for (const key of FIRST_SET) expect(isCoreValueIcon(key), key).toBe(true);
    expect(iconOptionOf('people').label).toBe('Group of people');
    expect(iconOptionOf('palette').label).toBe('Palette');
  });

  it('lays the picker out 9 to a row on a desktop, so each group fits one row, and 6 on a phone', () => {
    expect(CORE_VALUE_ICONS_PER_ROW).toEqual({ desktop: 9, phone: 6 });
    for (const [group, size] of GROUPS) expect(size, group).toBeLessThanOrEqual(CORE_VALUE_ICONS_PER_ROW.desktop);
  });

  it('draws the heart for a missing, empty or unknown key, and the picture for a known one (BR-PTS-272, 278)', () => {
    for (const key of [undefined, null, '', 'trophy']) {
      expect(iconFor(key)).toBe(faHeart);
      expect(iconOptionOf(key).key).toBe('heart');
      expect(isCoreValueIcon(key)).toBe(false);
    }
    expect(iconFor('gem')).toBe(faGem);
    expect(iconOptionOf('gem').label).toBe('Gem');
    expect(isCoreValueIcon('gem')).toBe(true);
  });
});

describe('Core value icons — the icons a name suggests, listed first and never picked (BR-PTS-272, 283; AC-PTS-321)', () => {
  it('lists Seedling first for “Growth-minded” and Group of people first for “Teamwork”, whatever the capitals', () => {
    expect(suggestedIcons('Growth-minded')).toEqual(['seedling', 'child-reaching', 'tree']);
    expect(suggestedIcons('Teamwork')).toEqual(['people', 'carry', 'puzzle']);
    expect(suggestedIcons('TEAMWORK')).toEqual(['people', 'carry', 'puzzle']);
  });

  it('suggests nothing for a name no hint matches, or no name yet — so nothing is ever put first, let alone chosen', () => {
    expect(suggestedIcons('Ikhlas')).toEqual([]);
    expect(suggestedIcons('')).toEqual([]);
    expect(suggestedIcons('   ')).toEqual([]);
  });

  it('suggests at most three icons, each one of the set', () => {
    for (const name of ['Safe play', 'Growth', 'Joy', 'Kindness', 'Integrity', 'Hope', 'Learning', 'Respect']) {
      const icons = suggestedIcons(name);
      expect(icons.length, name).toBeLessThanOrEqual(3);
      for (const key of icons) expect(isCoreValueIcon(key), `${name}: ${key}`).toBe(true);
    }
  });

  it('matches a hint only at the start of a word: “Heart of gold” and “Smart start” never get the art hint’s Palette', () => {
    expect(suggestedIcons('Heart of gold')).toEqual(['heart', 'hand-heart']);
    expect(suggestedIcons('Smart start')).not.toContain('palette');
    expect(suggestedIcons('Arts')[0]).toBe('palette');
    expect(suggestedIcons('Creativity')[0]).toBe('palette');
  });

  it('lets the first hint that matches decide, when a name has words for two', () => {
    // "Safe" comes before "play" in the hint list.
    expect(suggestedIcons('Safe play')).toEqual(['umbrella', 'child']);
    expect(suggestedIcons('Play safe')).toEqual(['umbrella', 'child']);
  });
});

describe('Core value icons — sharing one (BR-PTS-274; AC-PTS-304)', () => {
  it('says who else has the icon, as information, and nothing when nobody does', () => {
    expect(sharedIconLine([])).toBeNull();
    expect(sharedIconLine(['Integrity'])).toBe('Integrity has this icon too.');
    expect(sharedIconLine(['Integrity', 'Care'])).toBe('Integrity and Care have this icon too.');
    expect(sharedIconLine(['Integrity', 'Care', 'Joy'])).toBe('Integrity and 2 others have this icon too.');
  });
});
