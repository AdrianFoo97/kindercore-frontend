import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faBroom, faBullhorn, faBus, faCakeCandles, faCalendarCheck, faCalendarXmark, faChalkboardUser, faChildren, faClipboardCheck,
  faClock, faCloudShowersHeavy, faDoorClosed, faFileLines, faFireExtinguisher, faFutbol, faGraduationCap, faHandsBubbles,
  faHandshake, faKitMedical, faLightbulb, faListCheck, faMusic, faPaintbrush, faScaleBalanced, faScrewdriverWrench,
  faShieldHalved, faSmog, faStar, faTag, faTrophy, faUmbrellaBeach, faUserPlus, faUsers, faUtensils, faVirus,
} from '@fortawesome/free-solid-svg-icons';

// A notice category's icon, by its Font Awesome name (the server keeps the set — staffNoticeCategories.logic
// NOTICE_CATEGORY_ICONS; this only draws them). The picker offers the server's set that this map can draw, nothing else.

const ICONS: Record<string, { icon: IconDefinition; label: string }> = {
  faBullhorn: { icon: faBullhorn, label: 'Announcement' }, faFileLines: { icon: faFileLines, label: 'Policy' },
  faClipboardCheck: { icon: faClipboardCheck, label: 'Procedure' }, faScaleBalanced: { icon: faScaleBalanced, label: 'Rules' },
  faListCheck: { icon: faListCheck, label: 'Checklist' }, faLightbulb: { icon: faLightbulb, label: 'Idea' },
  faShieldHalved: { icon: faShieldHalved, label: 'Safety' }, faKitMedical: { icon: faKitMedical, label: 'First aid' },
  faFireExtinguisher: { icon: faFireExtinguisher, label: 'Fire drill' }, faHandsBubbles: { icon: faHandsBubbles, label: 'Hygiene' },
  faVirus: { icon: faVirus, label: 'Illness' }, faSmog: { icon: faSmog, label: 'Haze' },
  faCloudShowersHeavy: { icon: faCloudShowersHeavy, label: 'Weather' }, faCalendarXmark: { icon: faCalendarXmark, label: 'Closure' },
  faCalendarCheck: { icon: faCalendarCheck, label: 'Date' }, faUmbrellaBeach: { icon: faUmbrellaBeach, label: 'Holiday' },
  faDoorClosed: { icon: faDoorClosed, label: 'Closed' }, faStar: { icon: faStar, label: 'Event' },
  faMusic: { icon: faMusic, label: 'Concert' }, faGraduationCap: { icon: faGraduationCap, label: 'Graduation' },
  faTrophy: { icon: faTrophy, label: 'Sports day' }, faCakeCandles: { icon: faCakeCandles, label: 'Celebration' },
  faPaintbrush: { icon: faPaintbrush, label: 'Art' }, faFutbol: { icon: faFutbol, label: 'Games' },
  faUsers: { icon: faUsers, label: 'Meeting' }, faChalkboardUser: { icon: faChalkboardUser, label: 'Training' },
  faHandshake: { icon: faHandshake, label: 'Partnership' }, faUserPlus: { icon: faUserPlus, label: 'New staff' },
  faClock: { icon: faClock, label: 'Reminder' }, faBus: { icon: faBus, label: 'Transport' },
  faUtensils: { icon: faUtensils, label: 'Meals' }, faBroom: { icon: faBroom, label: 'Cleaning' },
  faScrewdriverWrench: { icon: faScrewdriverWrench, label: 'Repairs' },
  faChildren: { icon: faChildren, label: 'New students' },
};

/** The icon to draw — a plain tag for a name this app can't draw (never a crash). */
export const noticeIcon = (name: string): IconDefinition => ICONS[name]?.icon ?? faTag;
export const noticeIconLabel = (name: string): string => ICONS[name]?.label ?? 'Icon';

/** The picker's rows, by meaning (design: one wrapping row per group, ≤ 7 so a group fits one phone line). */
const ICON_GROUPS: string[][] = [
  ['faBullhorn', 'faFileLines', 'faClipboardCheck', 'faScaleBalanced', 'faListCheck', 'faLightbulb', 'faClock'], // notices
  ['faShieldHalved', 'faKitMedical', 'faFireExtinguisher', 'faHandsBubbles', 'faVirus', 'faSmog', 'faCloudShowersHeavy'], // safety & health
  ['faCalendarCheck', 'faUmbrellaBeach', 'faCalendarXmark', 'faDoorClosed'], // dates
  ['faStar', 'faMusic', 'faGraduationCap', 'faTrophy', 'faCakeCandles', 'faPaintbrush', 'faFutbol'], // events
  ['faUsers', 'faChalkboardUser', 'faHandshake', 'faUserPlus'], // people
  ['faBus', 'faUtensils', 'faBroom', 'faScrewdriverWrench'], // day to day
];

/**
 * The picker's choices in their groups: only what the server accepts and this app can draw (never the children icon —
 * New students only). An icon the server adds that no group lists yet goes in a last row, so it's still offered.
 */
export function pickableIconGroups(serverSet: string[] | undefined): string[][] {
  const ok = new Set((serverSet ?? []).filter(n => n in ICONS && n !== 'faChildren'));
  const grouped = ICON_GROUPS.map(g => g.filter(n => ok.has(n)));
  const listed = new Set(ICON_GROUPS.flat());
  const rest = [...ok].filter(n => !listed.has(n));
  return [...grouped, rest].filter(g => g.length > 0);
}

/** The picker's choices in grid order. */
export const pickableIcons = (serverSet: string[] | undefined): string[] => pickableIconGroups(serverSet).flat();
