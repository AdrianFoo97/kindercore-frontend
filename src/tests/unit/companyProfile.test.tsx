import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import {
  CORE_VALUE_NAME_MAX, DEFAULT_MISSION_ICON, MISSIONS_MAX, MISSION_TEXT_MAX, MISSION_TITLE_MAX, MISSION_ZH_MAX, VISION_MAX,
  lengthProblem, missionsOf, moved, takenNameProblem, valueTile, visionOf,
} from '../../utils/companyProfile.js';
import { readCoreValues } from '../../utils/coreValues.js';
import CoreValuesLine, { CoreValueNames, CoreValueZh, chineseName } from '../../components/common/CoreValuesLine.js';

// Settings → Company's readers and checks in the browser (ADR 0070; company-profile.md BR-CO-3 to 6; points-rewards.md
// BR-PTS-282, 284), and how a core value's Chinese name shows on staff screens. The readers take the old saved shapes as
// the new, as the server's do (the limits are checked against the server's by the backend's companyProfile.parity test).

const KINDNESS = { id: 'cv-2', name: 'Kindness', icon: 'hand-heart' };

describe('Company profile — reading what is stored', () => {
  it('reads a vision saved before Chinese text as its English with none, the new shape as it is, and anything else as no vision', () => {
    expect(visionOf('To nurture every child')).toEqual({ text: 'To nurture every child', zh: null });
    expect(visionOf({ text: 'To nurture', zh: '培育' })).toEqual({ text: 'To nurture', zh: '培育' });
    expect(visionOf({ text: 'To nurture', zh: '  ' })).toEqual({ text: 'To nurture', zh: null });
    for (const raw of [undefined, null, 5, ['x']]) expect(visionOf(raw), JSON.stringify(raw)).toEqual({ text: '', zh: null });
  });

  it('reads missions saved as plain text with no Chinese, title or icon, and leaves out any item it can’t read (AC-CO-3)', () => {
    expect(missionsOf(['Safe days', { text: 'Grow', zh: '成长', title: 'Teachers', icon: 'people' }, { title: 'No text' }, 5])).toEqual([
      { text: 'Safe days', zh: null, title: null, icon: null },
      { text: 'Grow', zh: '成长', title: 'Teachers', icon: 'people' },
    ]);
    expect(missionsOf([{ text: 'Grow', zh: ' ', title: '', icon: 'trophy' }])).toEqual([{ text: 'Grow', zh: null, title: null, icon: null }]);
    for (const raw of [undefined, null, 'Safe days', { text: 'x' }]) expect(missionsOf(raw), JSON.stringify(raw)).toEqual([]);
  });

  it('reads a core value’s blank or missing Chinese name as none, and still can’t read plain names from before ids', () => {
    expect(readCoreValues([{ ...KINDNESS, nameZh: '仁爱' }, { id: 'cv-3', name: 'Joy', nameZh: '   ' }, { id: 'cv-4', name: 'Love' }]))
      .toEqual([{ ...KINDNESS, nameZh: '仁爱' }, { id: 'cv-3', name: 'Joy', nameZh: null }, { id: 'cv-4', name: 'Love', nameZh: null }]);
    expect(readCoreValues(['Kindness'])).toBeNull();
    expect(readCoreValues(undefined)).toEqual([]);
  });

  it('draws a mission with no icon of its own with the default mission icon — never the heart', () => {
    expect(DEFAULT_MISSION_ICON).not.toBe('heart');
    expect(DEFAULT_MISSION_ICON).toBe('target');
  });
});

describe('Company profile — what can’t be saved, in words (BR-CO-3, 4, 6)', () => {
  it('has the limits the server has: 1,000 for the vision, 500 for a mission and its Chinese, 40 for a title, 10 missions, 191 for a value’s name', () => {
    expect([VISION_MAX, MISSION_TEXT_MAX, MISSION_ZH_MAX, MISSION_TITLE_MAX, MISSIONS_MAX, CORE_VALUE_NAME_MAX]).toEqual([1000, 500, 500, 40, 10, 191]);
  });

  it('says how long something is over its limit, counting it as the server does — trimmed — and nothing at the limit', () => {
    expect(lengthProblem('x'.repeat(41), 40)).toBe('Keep it to 40 characters. This has 41.');
    expect(lengthProblem('育'.repeat(1001), 1000)).toBe('Keep it to 1,000 characters. This has 1,001.');
    expect(lengthProblem('x'.repeat(40), 40)).toBeNull();
    expect(lengthProblem(`  ${'x'.repeat(40)}  `, 40)).toBeNull();
    expect(lengthProblem('', 40)).toBeNull();
  });

  it('says a name another value has is taken, whatever its capitals and spaces, quoting the other value’s own spelling — in English and in Chinese', () => {
    const others = [{ ...KINDNESS, nameZh: '仁爱' }, { id: 'cv-5', name: 'Team Work', nameZh: null }];
    expect(takenNameProblem(' kindness ', others, 'name')).toBe('“Kindness” is already a core value.');
    expect(takenNameProblem('team   work', others, 'name')).toBe('“Team Work” is already a core value.');
    expect(takenNameProblem(' 仁爱', others, 'nameZh')).toBe('仁爱 is already a core value.');
    expect(takenNameProblem('Joy', others, 'name')).toBeNull();
    expect(takenNameProblem('快乐', others, 'nameZh')).toBeNull();
    // Nothing typed is never taken, nor does a value with no Chinese name take the empty one.
    expect(takenNameProblem('   ', others, 'nameZh')).toBeNull();
  });
});

describe('Company profile — order and colour (BR-PTS-284; AC-PTS-323)', () => {
  it('gives each place in the list its own soft colour, cycling once the set runs out', () => {
    const first = [0, 1, 2, 3, 4, 5].map(valueTile);
    expect(new Set(first.map(t => t.background)).size).toBe(6);
    expect(valueTile(6)).toEqual(valueTile(0));
    expect(valueTile(13)).toEqual(valueTile(1));
  });

  it('moves one item from one place to another, keeping the rest in order, and leaves the list it was given alone', () => {
    const list = ['a', 'b', 'c', 'd'];
    expect(moved(list, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moved(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moved(list, 1, 1)).toEqual(list);
    expect(list).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('A core value’s Chinese name on staff screens (BR-PTS-282)', () => {
  it('follows each name with its Chinese on a values line — “Kindness 仁爱” — read as Chinese, and shows none for a blank or missing one', () => {
    const { container } = render(<CoreValuesLine values={[
      { name: 'Kindness', icon: 'hand-heart', nameZh: '仁爱' }, { name: 'Respect', icon: 'scales', nameZh: '  ' }, { name: 'Joy', icon: 'smile' },
    ]} />);
    expect(container.textContent).toBe('Core values: Kindness 仁爱, Respect, Joy');
    expect([...container.querySelectorAll('[lang="zh"]')].map(z => z.textContent)).toEqual(['仁爱']);
  });

  it('puts the Chinese name on its own line under a value that has one, and draws nothing for one that has none', () => {
    const { container } = render(<><CoreValueZh value={{ nameZh: '仁爱' }} /><CoreValueZh value={{ nameZh: '   ' }} /><CoreValueZh value={{ nameZh: null }} /><CoreValueZh value={{}} /></>);
    const lines = container.querySelectorAll('[lang="zh"]');
    expect([...lines].map(z => z.textContent)).toEqual(['仁爱']);
    expect((lines[0] as HTMLElement).style.display).toBe('block');
    expect(container.children).toHaveLength(1);
    expect([chineseName({ nameZh: ' 仁爱 ' }), chineseName({ nameZh: '' }), chineseName({})]).toEqual(['仁爱', null, null]);
  });

  it('names values in English only on HR’s and admins’ screens', () => {
    const { container } = render(<CoreValueNames names={['Kindness', 'Respect']} />);
    expect(container.textContent).toBe('Core values: Kindness\u00A0· Respect');
    expect(container.querySelector('[lang="zh"]')).toBeNull();
  });
});
