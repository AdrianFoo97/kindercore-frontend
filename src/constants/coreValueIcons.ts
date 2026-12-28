import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import type { IconChoice } from '../components/common/IconChoices.js';
import {
  faAnchor, faAppleWhole, faBaby, faBabyCarriage, faBookOpen, faBookOpenReader, faBrain, faBridge, faBullseye, faChildReaching,
  faChildren, faComments, faCompass, faCubes, faDove, faDroplet, faEarListen, faEarthAsia, faFaceLaughBeam, faFaceSmile,
  faFingerprint, faFire, faFlask, faGem, faGraduationCap, faHand, faHandHoldingHeart, faHandsClapping, faHandsHolding,
  faHandsHoldingChild, faHandsHoldingCircle, faHandshake, faHandshakeAngle, faHeart, faHeartPulse, faKitMedical, faLanguage,
  faLeaf, faLightbulb, faMountainSun, faMugHot, faMusic, faPaintbrush, faPalette, faPencil, faPeopleCarryBox, faPeopleGroup,
  faPeopleRoof, faPuzzlePiece, faRainbow, faRecycle, faRocket, faScaleBalanced, faSeedling, faShapes, faSpa, faStairs,
  faStopwatch, faSun, faTree, faUmbrella, faUniversalAccess,
} from '@fortawesome/free-solid-svg-icons';

// The icons a core value can have (ADR 0056; BR-PTS-270 to 278; UI-CONVENTIONS §5 "Core value icons"). The server keeps
// the keys (`CORE_VALUE_ICONS` in coreValues.logic.ts, same order); this maps each to its picture, the word for it, its
// group and the words people would search for it by. 62 in 9 groups (user, 2026-12-28). A key names the picture, never a
// value, and never changes once saved. Never a shield, star, medal, trophy, crown, lock, ring or check: those are rank,
// skill badges and status; nor an icon that already means something else in the app.

/** `key` is what's stored; `label` says what the picture is (never a value's name): the picker's hover and screen-reader text. */
export type CoreValueIconOption = IconChoice & { group: string; words: string };

const CARE = 'Care & kindness';
const CHILDREN = 'Children & family';
const TEAM = 'Teamwork & communication';
const TRUST = 'Integrity & trust';
const GROWTH = 'Growth & learning';
const PURPOSE = 'Excellence & purpose';
const JOY = 'Joy & creativity';
const WELLBEING = 'Wellbeing & safety';
const WORLD = 'Community & world';

export const CORE_VALUE_ICONS: readonly CoreValueIconOption[] = [
  { key: 'heart', icon: faHeart, label: 'Heart', group: CARE, words: 'love kindness care compassion empathy warmth' },
  { key: 'hand-heart', icon: faHandHoldingHeart, label: 'Hand holding a heart', group: CARE, words: 'giving generosity kindness charity appreciation gratitude care' },
  { key: 'helping-hand', icon: faHandshakeAngle, label: 'Helping hand', group: CARE, words: 'help support service assist kindness care' },
  { key: 'open-hands', icon: faHandsHolding, label: 'Open hands', group: CARE, words: 'humility generosity welcome giving offer modest' },
  { key: 'warm-drink', icon: faMugHot, label: 'Warm drink', group: CARE, words: 'welcome warmth comfort hospitality tea coffee cup' },

  { key: 'child', icon: faHandsHoldingChild, label: 'Hands holding a child', group: CHILDREN, words: 'child children kid nurture safety protect care' },
  { key: 'children', icon: faChildren, label: 'Two children', group: CHILDREN, words: 'children kids friends play together' },
  { key: 'child-reaching', icon: faChildReaching, label: 'Child reaching up', group: CHILDREN, words: 'child growth aspiration potential reach ambition kid' },
  { key: 'baby', icon: faBaby, label: 'Baby', group: CHILDREN, words: 'baby infant toddler nursery' },
  { key: 'pram', icon: faBabyCarriage, label: 'Pram', group: CHILDREN, words: 'baby stroller infant nursery carriage' },
  { key: 'family', icon: faPeopleRoof, label: 'Family under a roof', group: CHILDREN, words: 'family parents home community belonging house' },

  { key: 'people', icon: faPeopleGroup, label: 'Group of people', group: TEAM, words: 'team teamwork together community collaboration unity staff' },
  { key: 'handshake', icon: faHandshake, label: 'Handshake', group: TEAM, words: 'partnership trust respect agreement cooperation team' },
  { key: 'carry', icon: faPeopleCarryBox, label: 'Two people carrying a box', group: TEAM, words: 'team teamwork cooperation sharing help together support' },
  { key: 'clapping', icon: faHandsClapping, label: 'Clapping hands', group: TEAM, words: 'appreciation recognition celebration praise encouragement applause thanks' },
  { key: 'puzzle', icon: faPuzzlePiece, label: 'Puzzle piece', group: TEAM, words: 'team collaboration fit together problem solving' },
  { key: 'speech', icon: faComments, label: 'Speech bubbles', group: TEAM, words: 'communication talk conversation open dialogue feedback voice' },
  { key: 'ear', icon: faEarListen, label: 'Listening ear', group: TEAM, words: 'listen listening understanding empathy hear' },

  { key: 'scales', icon: faScaleBalanced, label: 'Scales', group: TRUST, words: 'integrity honesty fairness justice ethics balance truth' },
  { key: 'anchor', icon: faAnchor, label: 'Anchor', group: TRUST, words: 'reliability dependable steady stability loyalty consistency resilience' },
  { key: 'fingerprint', icon: faFingerprint, label: 'Fingerprint', group: TRUST, words: 'authentic identity unique individual genuine integrity' },
  { key: 'raised-hand', icon: faHand, label: 'Raised hand', group: TRUST, words: 'responsibility accountability ownership initiative volunteer' },

  { key: 'seedling', icon: faSeedling, label: 'Seedling', group: GROWTH, words: 'growth grow develop potential plant progress' },
  { key: 'stairs', icon: faStairs, label: 'Stairs', group: GROWTH, words: 'improvement progress steps journey continuous growth' },
  { key: 'book', icon: faBookOpen, label: 'Open book', group: GROWTH, words: 'learning knowledge reading education study' },
  { key: 'reader', icon: faBookOpenReader, label: 'Person reading', group: GROWTH, words: 'reading reader literacy stories learning book' },
  { key: 'pencil', icon: faPencil, label: 'Pencil', group: GROWTH, words: 'writing drawing learning school craft' },
  { key: 'graduation-cap', icon: faGraduationCap, label: 'Graduation cap', group: GROWTH, words: 'education qualification graduate achievement learning study' },
  { key: 'brain', icon: faBrain, label: 'Brain', group: GROWTH, words: 'thinking mind smart intelligence wisdom knowledge' },
  { key: 'flask', icon: faFlask, label: 'Flask', group: GROWTH, words: 'science curiosity experiment discovery explore stem' },
  { key: 'bulb', icon: faLightbulb, label: 'Light bulb', group: GROWTH, words: 'idea innovation creativity thinking insight inspiration' },

  { key: 'gem', icon: faGem, label: 'Gem', group: PURPOSE, words: 'excellence quality best professional value diamond' },
  { key: 'target', icon: faBullseye, label: 'Target', group: PURPOSE, words: 'goal focus result commitment aim accountability' },
  { key: 'compass', icon: faCompass, label: 'Compass', group: PURPOSE, words: 'purpose vision direction leadership mission guidance' },
  { key: 'peak', icon: faMountainSun, label: 'Mountain and sun', group: PURPOSE, words: 'achievement challenge resilience perseverance courage ambition summit' },
  { key: 'rocket', icon: faRocket, label: 'Rocket', group: PURPOSE, words: 'ambition innovation launch bold dream aspiration' },
  { key: 'flame', icon: faFire, label: 'Flame', group: PURPOSE, words: 'passion energy enthusiasm drive dedication spirit fire' },
  { key: 'stopwatch', icon: faStopwatch, label: 'Stopwatch', group: PURPOSE, words: 'punctuality time efficiency discipline prompt timely' },

  { key: 'smile', icon: faFaceSmile, label: 'Smile', group: JOY, words: 'joy happy happiness positive cheerful friendly' },
  { key: 'laughing-face', icon: faFaceLaughBeam, label: 'Laughing face', group: JOY, words: 'fun laughter humour joy happy play' },
  { key: 'sun', icon: faSun, label: 'Sun', group: JOY, words: 'bright sunshine optimism positive energy warmth' },
  { key: 'rainbow', icon: faRainbow, label: 'Rainbow', group: JOY, words: 'hope diversity colour imagination creativity' },
  { key: 'palette', icon: faPalette, label: 'Palette', group: JOY, words: 'art creativity painting colour imagination expression' },
  { key: 'paintbrush', icon: faPaintbrush, label: 'Paintbrush', group: JOY, words: 'art painting craft creativity drawing' },
  { key: 'music', icon: faMusic, label: 'Music notes', group: JOY, words: 'music song singing rhythm dance' },
  { key: 'shapes', icon: faShapes, label: 'Shapes', group: JOY, words: 'play explore learning discovery curiosity' },
  { key: 'blocks', icon: faCubes, label: 'Building blocks', group: JOY, words: 'play building toys creativity construct' },

  { key: 'dove', icon: faDove, label: 'Dove', group: WELLBEING, words: 'peace calm gentle patience hope harmony' },
  { key: 'lotus', icon: faSpa, label: 'Lotus flower', group: WELLBEING, words: 'mindfulness calm balance wellness self care serenity' },
  { key: 'leaf', icon: faLeaf, label: 'Leaf', group: WELLBEING, words: 'nature green environment growth fresh' },
  { key: 'heartbeat', icon: faHeartPulse, label: 'Heartbeat', group: WELLBEING, words: 'health wellbeing wellness fitness life' },
  { key: 'apple', icon: faAppleWhole, label: 'Apple', group: WELLBEING, words: 'nutrition food healthy eating fruit health' },
  { key: 'water-drop', icon: faDroplet, label: 'Water drop', group: WELLBEING, words: 'hygiene clean cleanliness water wash' },
  { key: 'umbrella', icon: faUmbrella, label: 'Umbrella', group: WELLBEING, words: 'safety protection security shelter safe' },
  { key: 'first-aid', icon: faKitMedical, label: 'First aid kit', group: WELLBEING, words: 'health safety care medical first aid' },

  { key: 'globe', icon: faEarthAsia, label: 'Globe', group: WORLD, words: 'global world diversity culture international multicultural' },
  { key: 'hands-circle', icon: faHandsHoldingCircle, label: 'Hands around a circle', group: WORLD, words: 'community belonging inclusion together support' },
  { key: 'universal-access', icon: faUniversalAccess, label: 'Person in a circle', group: WORLD, words: 'inclusion accessibility equality equity acceptance' },
  { key: 'languages', icon: faLanguage, label: 'Languages', group: WORLD, words: 'language bilingual multilingual translation culture' },
  { key: 'bridge', icon: faBridge, label: 'Bridge', group: WORLD, words: 'connection relationship partnership family community' },
  { key: 'tree', icon: faTree, label: 'Tree', group: WORLD, words: 'nature growth roots environment forest sustainability' },
  { key: 'recycle', icon: faRecycle, label: 'Recycle arrows', group: WORLD, words: 'sustainability environment eco green recycling planet' },
];

/** Tiles per row in the picker: every group fits one row on a desktop (UI-CONVENTIONS §5 "Core value icons" → Picker). */
export const CORE_VALUE_ICONS_PER_ROW = { desktop: 9, phone: 6 } as const;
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

/**
 * Words in a value's name and the icons they suggest, first matching hint wins (UI-CONVENTIONS §5 "Core value icons" →
 * Starting icon). Every stem matches from the start of a word, so "Heart" or "Smart start" never hits "art".
 */
const NAME_HINTS: readonly [RegExp, readonly string[]][] = [
  [/\b(safe|protect|secur)/i, ['umbrella', 'child']],
  [/\b(hygien|clean)/i, ['water-drop']],
  [/\b(health|wellness|well-?being)/i, ['heartbeat', 'lotus', 'apple']],
  [/\b(nutrition|food|eating)/i, ['apple']],
  [/\b(mindful|calm|seren|tranquil|balance|self[- ]?care)/i, ['lotus', 'dove']],
  [/\b(peace|gentle|patien)/i, ['dove', 'lotus']],
  [/\b(child|kid|nurtur)/i, ['child', 'children', 'child-reaching']],
  [/\b(famil|parent|home)/i, ['family', 'bridge']],
  [/\b(bab(y|ies)|infant|toddler|nurser)/i, ['baby', 'pram']],
  [/\bplay/i, ['blocks', 'shapes', 'laughing-face']],
  [/\b(music|song|sing)/i, ['music']],
  [/\b(paint|draw|craft)/i, ['paintbrush', 'pencil']],
  [/\b(creativ|arts?\b|artist|imagin|express)/i, ['palette', 'paintbrush', 'rainbow']],
  [/\b(innovat|idea|insight|inspir)/i, ['bulb', 'rocket']],
  [/\b(curio|explor|discover|wonder|scien|inquir|experiment|stem\b|steam\b)/i, ['flask', 'shapes']],
  [/\b(read(s|er|ers|ing)?\b|litera|stor(y|ies)\b)/i, ['reader', 'book']],
  [/\b(learn|knowledge|educat|wisdom|stud)/i, ['book', 'graduation-cap', 'brain']],
  [/\b(think|smart|intellig|mind\b)/i, ['brain', 'bulb']],
  [/\b(qualif|graduat|achiev)/i, ['graduation-cap', 'peak']],
  [/\b(grow|develop|potential)/i, ['seedling', 'child-reaching', 'tree']],
  [/\b(improv|progress|step|journey|continu)/i, ['stairs', 'seedling']],
  [/\b(team|collab|together|unity|unite)/i, ['people', 'carry', 'puzzle']],
  [/\b(cooperat|co-operat|shar(e|ing)\b)/i, ['carry', 'handshake']],
  [/\b(appreciat|recogni|celebrat|gratitud|grateful|thank|encourag|prais)/i, ['clapping', 'hand-heart']],
  [/\b(communit|belong)/i, ['hands-circle', 'people', 'family']],
  [/\b(inclusi|accept|accessib|equal|equit)/i, ['universal-access', 'hands-circle']],
  [/\b(divers|global|world|multicultur|cultur|international)/i, ['globe', 'languages']],
  [/\b(languag|lingual|bilingual|multilingual)/i, ['languages']],
  [/\b(connect|relationship|bridg)/i, ['bridge', 'handshake']],
  [/\b(sustain|environment|recycl|eco\b|green|planet)/i, ['recycle', 'tree', 'leaf']],
  [/\b(nature|natural|outdoor|tree|forest|root)/i, ['tree', 'leaf']],
  [/\b(welcom|hospital|warmth|comfort)/i, ['warm-drink', 'open-hands']],
  [/\b(love|loving|kind(ness|ly|hearted)?\b|car(e|es|ing)\b|compassion|empath|warm|heart)/i, ['heart', 'hand-heart']],
  [/\b(help|serv(e|es|ice|ing)\b|support|assist)/i, ['helping-hand', 'carry']],
  [/\b(generos|generous|giv(e|es|ing)\b|charit)/i, ['hand-heart', 'open-hands']],
  [/\b(humble|humility|modest)/i, ['open-hands']],
  [/\b(partner|trust|respect)/i, ['handshake', 'bridge']],
  [/\b(listen|understand)/i, ['ear']],
  [/\b(communicat|open|dialog|voice|feedback|convers|transparen)/i, ['speech', 'ear']],
  [/\b(integrity|honest|fair|ethic|justice|truth)/i, ['scales', 'fingerprint']],
  [/\b(authentic|genuine|unique|individual|identity)/i, ['fingerprint']],
  [/\b(responsib|accountab|ownership|initiative|volunteer)/i, ['raised-hand', 'target']],
  [/\b(excellen|quality|best\b|professional)/i, ['gem', 'peak']],
  [/\b(reliab|depend|consisten|steady|stabil|loyal)/i, ['anchor']],
  [/\b(resilien|persever|persist|determin|courag|brave|grit\b|challeng)/i, ['peak', 'anchor']],
  [/\b(ambiti|aspir|dream|bold)/i, ['rocket', 'child-reaching', 'peak']],
  [/\b(passion|enthusias|energ|dedicat|spirit|driv)/i, ['flame', 'sun']],
  [/\b(punctual|timel|efficien|prompt|disciplin)/i, ['stopwatch', 'target']],
  [/\b(purpose|vision|lead|direction|mission|guid)/i, ['compass']],
  [/\b(goal|focus|result|commit|aim)/i, ['target', 'peak']],
  [/\b(joy|happ|positiv|cheer|friendl)/i, ['smile', 'sun', 'laughing-face']],
  [/\b(fun\b|laugh|humou?r)/i, ['laughing-face', 'smile']],
  [/\b(bright|sunshine|optimis)/i, ['sun']],
  [/\bhope/i, ['rainbow', 'dove']],
];

/**
 * A new value's icon: the first icon its name suggests that no other value has (else that hint's first), or, with no
 * hint, the first of the set no value shows yet.
 */
export function suggestIcon(name: string, shown: (string | null | undefined)[]): string {
  const hit = NAME_HINTS.find(([re]) => re.test(name));
  if (!hit) return firstFreeIcon(shown);
  const used = new Set(shown.map(key => iconOptionOf(key).key));
  return hit[1].find(key => !used.has(key)) ?? hit[1][0];
}
