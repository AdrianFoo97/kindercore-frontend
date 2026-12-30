import {
  faAppleWhole, faBicycle, faCarrot, faCat, faClover, faCloud, faCookie, faCow, faDog, faDove, faDragon, faDrum, faFaceSmile,
  faFeather, faFish, faFrog, faFutbol, faGuitar, faHeadphones, faHeart, faHippo, faHorse, faIceCream, faKiwiBird, faLeaf, faLemon,
  faMoon, faMountainSun, faMugHot, faMusic, faOtter, faPaintbrush, faPalette, faPaw, faRainbow, faRocket, faSeedling, faSnowflake,
  faSpa, faSun, faTree, faUmbrellaBeach,
} from '@fortawesome/free-solid-svg-icons';
import type { IconChoice } from '../components/common/IconChoices.js';

// The favourite icon on a staff member's Home card, chosen on My Profile (UI-CONVENTIONS §5 "Favourite icon"; ADR 0078).
// The server's PROFILE_ICONS (profileIcon.logic.ts) holds the same keys in the same order — the backend's
// profileIcons.parity.test.ts keeps the two equal. A key never changes once saved; the set only grows, added to both.
// One theme per row of 6.

export const FAVOURITE_ICONS: readonly IconChoice[] = [
  // Garden
  { key: 'seedling', icon: faSeedling, label: 'Seedling' },
  { key: 'leaf', icon: faLeaf, label: 'Leaf' },
  { key: 'clover', icon: faClover, label: 'Clover' },
  { key: 'tree', icon: faTree, label: 'Tree' },
  { key: 'lotus', icon: faSpa, label: 'Lotus' },
  { key: 'feather', icon: faFeather, label: 'Feather' },
  // Sky
  { key: 'sun', icon: faSun, label: 'Sun' },
  { key: 'moon', icon: faMoon, label: 'Moon' },
  { key: 'cloud', icon: faCloud, label: 'Cloud' },
  { key: 'rainbow', icon: faRainbow, label: 'Rainbow' },
  { key: 'snowflake', icon: faSnowflake, label: 'Snowflake' },
  { key: 'mountain-sun', icon: faMountainSun, label: 'Mountain and sun' },
  // Pets
  { key: 'cat', icon: faCat, label: 'Cat' },
  { key: 'dog', icon: faDog, label: 'Dog' },
  { key: 'paw', icon: faPaw, label: 'Paw print' },
  { key: 'fish', icon: faFish, label: 'Fish' },
  { key: 'dove', icon: faDove, label: 'Dove' },
  { key: 'frog', icon: faFrog, label: 'Frog' },
  // Wild
  { key: 'hippo', icon: faHippo, label: 'Hippo' },
  { key: 'horse', icon: faHorse, label: 'Horse' },
  { key: 'kiwi', icon: faKiwiBird, label: 'Kiwi bird' },
  { key: 'otter', icon: faOtter, label: 'Otter' },
  { key: 'cow', icon: faCow, label: 'Cow' },
  { key: 'dragon', icon: faDragon, label: 'Dragon' },
  // Treats
  { key: 'warm-drink', icon: faMugHot, label: 'Warm drink' },
  { key: 'ice-cream', icon: faIceCream, label: 'Ice cream' },
  { key: 'apple', icon: faAppleWhole, label: 'Apple' },
  { key: 'lemon', icon: faLemon, label: 'Lemon' },
  { key: 'carrot', icon: faCarrot, label: 'Carrot' },
  { key: 'cookie', icon: faCookie, label: 'Cookie' },
  // Making
  { key: 'music', icon: faMusic, label: 'Music notes' },
  { key: 'guitar', icon: faGuitar, label: 'Guitar' },
  { key: 'headphones', icon: faHeadphones, label: 'Headphones' },
  { key: 'palette', icon: faPalette, label: 'Palette' },
  { key: 'paintbrush', icon: faPaintbrush, label: 'Paintbrush' },
  { key: 'drum', icon: faDrum, label: 'Drum' },
  // Fun
  { key: 'heart', icon: faHeart, label: 'Heart' },
  { key: 'smile', icon: faFaceSmile, label: 'Smiley face' },
  { key: 'rocket', icon: faRocket, label: 'Rocket' },
  { key: 'beach', icon: faUmbrellaBeach, label: 'Beach umbrella' },
  { key: 'bicycle', icon: faBicycle, label: 'Bicycle' },
  { key: 'football', icon: faFutbol, label: 'Football' },
];

export const FAVOURITE_ICONS_PER_ROW = 6;
export const DEFAULT_FAVOURITE_ICON = 'seedling';

const BY_KEY = new Map(FAVOURITE_ICONS.map(o => [o.key, o]));

/** The icon for a stored key — the seedling for null or a key no longer in the list. */
export const favouriteIconOf = (key: string | null | undefined): IconChoice => BY_KEY.get(key ?? '') ?? BY_KEY.get(DEFAULT_FAVOURITE_ICON)!;
