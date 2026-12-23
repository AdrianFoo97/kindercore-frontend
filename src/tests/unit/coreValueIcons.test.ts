import { describe, it, expect } from 'vitest';
import { faHeart, faGem } from '@fortawesome/free-solid-svg-icons';
import { CORE_VALUE_ICONS, CORE_VALUE_ICONS_PER_ROW, DEFAULT_CORE_VALUE_ICON, firstFreeIcon, iconFor, iconOptionOf, isCoreValueIcon } from '../../constants/coreValueIcons.js';
import { sharedIconLine } from '../../pages/company/coreValueIconWords.js';

// A core value's icon in the browser (ADR 0056; BR-PTS-270 to 278; UI-CONVENTIONS §5 "Core value icons"): the 20 icons
// with their word labels, the heart for a missing or unknown key, the icon a new value starts on, and the picker's line
// when another value has the icon too. The keys are the server's (coreValueIcons.parity.test.ts in the backend).

describe('Core value icons — the set', () => {
  it('has 20 icons in 4 rows of 5, the heart first, each with a word label that says what the picture is', () => {
    expect(CORE_VALUE_ICONS).toHaveLength(20);
    expect(CORE_VALUE_ICONS_PER_ROW).toBe(5);
    expect(CORE_VALUE_ICONS[0].key).toBe(DEFAULT_CORE_VALUE_ICON);
    expect(new Set(CORE_VALUE_ICONS.map(o => o.key)).size).toBe(20);
    expect(new Set(CORE_VALUE_ICONS.map(o => o.icon.iconName)).size).toBe(20);
    for (const o of CORE_VALUE_ICONS) expect(o.label.trim().length, o.key).toBeGreaterThan(0);
    for (const banned of ['shield', 'star', 'medal', 'award', 'trophy', 'crown', 'lock', 'ring', 'check']) {
      expect(CORE_VALUE_ICONS.some(o => o.icon.iconName.includes(banned)), banned).toBe(false);
    }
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

describe('Core value icons — a new value’s icon (BR-PTS-272; AC-PTS-301)', () => {
  it('starts on the first icon in the set no value shows yet, counting a missing or unknown one as the heart', () => {
    expect(firstFreeIcon([])).toBe('heart');
    expect(firstFreeIcon(['heart', 'hand-heart'])).toBe('child');
    expect(firstFreeIcon([undefined, 'trophy', 'hand-heart'])).toBe('child');
    expect(firstFreeIcon(['gem'])).toBe('heart');
  });

  it('starts on the heart once all 20 are used', () => {
    expect(firstFreeIcon(CORE_VALUE_ICONS.map(o => o.key))).toBe('heart');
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
