import { describe, it, expect } from 'vitest';
import { faHeart } from '@fortawesome/free-solid-svg-icons';
import { CORE_VALUE_ICONS, CORE_VALUE_ICONS_PER_ROW } from '../../constants/coreValueIcons.js';
import type { IconChoice } from '../../components/common/IconChoices.js';
import { iconCountText, iconRows, iconSections, matchIcons, rowStep, searchWords } from '../../components/common/iconSearch.js';

// The searchable icon picker's rules without the screen (UI-CONVENTIONS §5 "Core value icons" → Picker; BR-PTS-271;
// AC-PTS-318): which icons a search keeps (every typed word starts a word of the label, search words or group), the 9
// headed groups when nothing is typed, the rows each group starts afresh, the ↑ / ↓ step between rows, and the count a
// screen reader hears. Run on the real 62-icon set.

const labels = (list: readonly IconChoice[]) => list.map(o => o.label);
const tile = (key: string, group?: string): IconChoice => ({ key, icon: faHeart, label: key, group });

describe('Icon search — what a search keeps (AC-PTS-318)', () => {
  it('reads what was typed as plain words: lower case, accents dropped, punctuation and “&” as spaces', () => {
    expect(searchWords('  Café & Co.  ')).toEqual(['cafe', 'co']);
    expect(searchWords('Well-being')).toEqual(['well', 'being']);
    expect(searchWords('   ')).toEqual([]);
  });

  it('finds Group of people and Two people carrying a box for “team”', () => {
    const found = labels(matchIcons(CORE_VALUE_ICONS, 'team'));
    expect(found).toContain('Group of people');
    expect(found).toContain('Two people carrying a box');
  });

  it('finds Palette for “art” and never Heart — a typed word must start a word, not sit inside one', () => {
    const found = labels(matchIcons(CORE_VALUE_ICONS, 'art'));
    expect(found).toContain('Palette');
    expect(found).not.toContain('Heart');
  });

  it('finds nothing for “unicorn”', () => {
    expect(matchIcons(CORE_VALUE_ICONS, 'unicorn')).toEqual([]);
  });

  it('keeps only the icons every typed word fits, whatever the capitals, accents or punctuation', () => {
    expect(labels(matchIcons(CORE_VALUE_ICONS, 'HAND, heart'))).toEqual(['Hand holding a heart']);
    expect(labels(matchIcons(CORE_VALUE_ICONS, 'hónest'))).toEqual(labels(matchIcons(CORE_VALUE_ICONS, 'honest')));
    expect(matchIcons(CORE_VALUE_ICONS, 'honest').length).toBeGreaterThan(0);
  });

  it('searches the group’s name too, and keeps the set’s order', () => {
    const found = matchIcons(CORE_VALUE_ICONS, 'wellbeing');
    expect(found.map(o => o.key)).toEqual(CORE_VALUE_ICONS.filter(o => found.includes(o)).map(o => o.key));
    for (const o of CORE_VALUE_ICONS.filter(i => i.group === 'Wellbeing & safety')) expect(found, o.key).toContain(o);
  });

  it('keeps every icon when nothing, or only spaces, is typed', () => {
    expect(matchIcons(CORE_VALUE_ICONS, '')).toHaveLength(62);
    expect(matchIcons(CORE_VALUE_ICONS, '  ')).toHaveLength(62);
  });
});

describe('Icon search — groups and rows', () => {
  it('shows the 9 groups under their headings, in order, when nothing is typed', () => {
    const sections = iconSections(CORE_VALUE_ICONS, ' ');
    expect(sections.map(s => s.group)).toEqual([
      'Care & kindness', 'Children & family', 'Teamwork & communication', 'Integrity & trust', 'Growth & learning',
      'Excellence & purpose', 'Joy & creativity', 'Wellbeing & safety', 'Community & world',
    ]);
    expect(sections.flatMap(s => s.items)).toEqual([...CORE_VALUE_ICONS]);
  });

  it('shows what a search found as one grid with no heading', () => {
    const sections = iconSections(CORE_VALUE_ICONS, 'team');
    expect(sections).toHaveLength(1);
    expect(sections[0].group).toBeNull();
    expect(sections[0].items).toEqual(matchIcons(CORE_VALUE_ICONS, 'team'));
    expect(iconSections(CORE_VALUE_ICONS, 'unicorn')).toEqual([{ group: null, items: [] }]);
  });

  it('starts each group on a new row: one row a group 9 to a row (desktop), and the larger groups over two rows 6 to a row (phone)', () => {
    const sections = iconSections(CORE_VALUE_ICONS, '');
    const desktop = iconRows(sections, CORE_VALUE_ICONS_PER_ROW.desktop);
    expect(desktop.map(r => r.length)).toEqual([5, 6, 7, 4, 9, 7, 9, 8, 7]);
    const phone = iconRows(sections, CORE_VALUE_ICONS_PER_ROW.phone);
    expect(phone.map(r => r.length)).toEqual([5, 6, 6, 1, 4, 6, 3, 6, 1, 6, 3, 6, 2, 6, 1]);
    expect(phone[3]).toEqual(['ear']);
    expect(phone.flat()).toEqual(CORE_VALUE_ICONS.map(o => o.key));
  });

  it('runs one search grid on row after row, not by group', () => {
    const rows = iconRows([{ group: null, items: ['a', 'b', 'c', 'd', 'e'].map(k => tile(k)) }], 2);
    expect(rows).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
  });
});

describe('Icon search — ↑ and ↓ between rows', () => {
  const rows = [['a', 'b', 'c'], ['d'], ['e', 'f', 'g']];

  it('goes to the same column in the row below or above', () => {
    expect(rowStep(rows, 'd', 1)).toBe('e');
    expect(rowStep(rows, 'e', -1)).toBe('d');
    expect(rowStep([['a', 'b'], ['c', 'd']], 'b', 1)).toBe('d');
  });

  it('gives a shorter row’s last tile when that column isn’t there', () => {
    expect(rowStep(rows, 'c', 1)).toBe('d');
    expect(rowStep(rows, 'g', -1)).toBe('d');
  });

  it('gives nothing from the top row going up (focus goes to the search box), the bottom row going down, or a key not shown', () => {
    expect(rowStep(rows, 'b', -1)).toBeNull();
    expect(rowStep(rows, 'f', 1)).toBeNull();
    expect(rowStep(rows, 'zzz', 1)).toBeNull();
    expect(rowStep([], 'a', 1)).toBeNull();
  });
});

describe('Icon search — the count a screen reader hears', () => {
  it('says “1 icon” for one and “N icons” otherwise', () => {
    expect(iconCountText(1)).toBe('1 icon');
    expect(iconCountText(0)).toBe('0 icons');
    expect(iconCountText(8)).toBe('8 icons');
  });
});
