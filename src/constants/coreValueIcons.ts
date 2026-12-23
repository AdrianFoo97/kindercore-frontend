import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import type { IconChoice } from '../components/common/IconChoices.js';
import {
  faAnchor, faBookOpen, faBullseye, faComments, faCompass, faDove, faEarListen, faEarthAsia, faFaceSmile, faGem,
  faHandHoldingHeart, faHandsHoldingChild, faHandshake, faHandshakeAngle, faHeart, faLightbulb, faPalette, faPeopleGroup,
  faScaleBalanced, faSeedling,
} from '@fortawesome/free-solid-svg-icons';

// The icons a core value can have (ADR 0056; BR-PTS-270 to 278; UI-CONVENTIONS §5 "Core value icons"). The server keeps
// the keys (`CORE_VALUE_ICONS` in coreValues.logic.ts, same order); this maps each to its picture and the word for it.
// Four rows of five, each a meaning group. Never a shield, star, medal, trophy, crown, lock, ring or check: those are
// rank, skill badges and status.

/** `key` is what's stored; `label` says what the picture is (never a value's name): the picker's hover and screen-reader text. */
export type CoreValueIconOption = IconChoice;

export const CORE_VALUE_ICONS: readonly CoreValueIconOption[] = [
  { key: 'heart', icon: faHeart, label: 'Heart' },
  { key: 'hand-heart', icon: faHandHoldingHeart, label: 'Hand holding a heart' },
  { key: 'child', icon: faHandsHoldingChild, label: 'Hands holding a child' },
  { key: 'helping-hand', icon: faHandshakeAngle, label: 'Helping hand' },
  { key: 'dove', icon: faDove, label: 'Dove' },

  { key: 'people', icon: faPeopleGroup, label: 'Group of people' },
  { key: 'handshake', icon: faHandshake, label: 'Handshake' },
  { key: 'speech', icon: faComments, label: 'Speech bubbles' },
  { key: 'ear', icon: faEarListen, label: 'Listening ear' },
  { key: 'globe', icon: faEarthAsia, label: 'Globe' },

  { key: 'gem', icon: faGem, label: 'Gem' },
  { key: 'scales', icon: faScaleBalanced, label: 'Scales' },
  { key: 'anchor', icon: faAnchor, label: 'Anchor' },
  { key: 'compass', icon: faCompass, label: 'Compass' },
  { key: 'target', icon: faBullseye, label: 'Target' },

  { key: 'seedling', icon: faSeedling, label: 'Seedling' },
  { key: 'book', icon: faBookOpen, label: 'Open book' },
  { key: 'bulb', icon: faLightbulb, label: 'Light bulb' },
  { key: 'palette', icon: faPalette, label: 'Palette' },
  { key: 'smile', icon: faFaceSmile, label: 'Smile' },
];

/** Tiles per row in the picker: up / down move by this many. */
export const CORE_VALUE_ICONS_PER_ROW = 5;
/** What a value shows when it has no icon, or one no longer in the set (BR-PTS-272, 278). */
export const DEFAULT_CORE_VALUE_ICON = 'heart';

const BY_KEY = new Map(CORE_VALUE_ICONS.map(o => [o.key, o]));

/** The key is one of the set (a stored key since taken out of it isn't). */
export const isCoreValueIcon = (key: unknown): key is string => typeof key === 'string' && BY_KEY.has(key);

/** The picture for a key: the heart when it's missing or unknown. */
export const iconFor = (key: string | null | undefined): IconDefinition => BY_KEY.get(key ?? '')?.icon ?? faHeart;

/** The option a key shows as: the heart's when it's missing or unknown. */
export const iconOptionOf = (key: string | null | undefined): CoreValueIconOption => BY_KEY.get(key ?? '') ?? CORE_VALUE_ICONS[0];

/** A new value's icon: the first of the set no value shows yet; the heart when every one is used. */
export function firstFreeIcon(shown: (string | null | undefined)[]): string {
  const used = new Set(shown.map(key => iconOptionOf(key).key));
  return CORE_VALUE_ICONS.find(o => !used.has(o.key))?.key ?? DEFAULT_CORE_VALUE_ICON;
}
