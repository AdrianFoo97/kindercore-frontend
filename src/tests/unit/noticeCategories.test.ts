import { describe, it, expect } from 'vitest';
import { faBullhorn, faStar, faTag } from '@fortawesome/free-solid-svg-icons';
import { ApiError, isStaleRefusal } from '../../api/client';
import { NOTICE_CATEGORY_NAME_MAX, firstFreeIcon, noticeCategoryNameProblem, noticeCountText } from '../../pages/settings/noticeCategories';
import { noticeIcon, noticeIconLabel, pickableIconGroups, pickableIcons } from '../../pages/staffNotices/noticeIcons';

// Settings → Notice categories (staff-noticeboard.md §14): the page's own rules — a name that's unique (capitals and
// spaces at either end don't count, New students included) and at most 30 characters, kept as typed; the count text; the
// icon a new category starts on; which icons the picker offers, in their groups; and which refusals mean "this page was
// out of date — refresh".

/** The server's icon set as it is today (kindercore-backend NOTICE_CATEGORY_ICONS, in its order). */
const SERVER_ICONS = [
  'faBullhorn', 'faFileLines', 'faClipboardCheck', 'faScaleBalanced', 'faListCheck', 'faLightbulb',
  'faShieldHalved', 'faKitMedical', 'faFireExtinguisher', 'faHandsBubbles', 'faVirus', 'faSmog', 'faCloudShowersHeavy',
  'faCalendarXmark', 'faCalendarCheck', 'faUmbrellaBeach', 'faDoorClosed',
  'faStar', 'faMusic', 'faGraduationCap', 'faTrophy', 'faCakeCandles', 'faPaintbrush', 'faFutbol',
  'faUsers', 'faChalkboardUser', 'faHandshake', 'faUserPlus',
  'faClock',
  'faBus', 'faUtensils', 'faBroom', 'faScrewdriverWrench',
];
const LIST = [
  { id: 'gen', name: 'General', icon: 'faBullhorn' }, { id: 'events', name: 'Events', icon: 'faStar' },
  { id: 'news', name: 'New students', icon: 'faChildren' },
];

describe('Notice categories — the name', () => {
  it('needs a name of at most 30 characters — the reason says how long it is now; spaces at either end don’t count (AC-NB-45)', () => {
    expect(NOTICE_CATEGORY_NAME_MAX).toBe(30);
    expect(noticeCategoryNameProblem('  ', LIST, null)).toBe('Give the category a name.');
    expect(noticeCategoryNameProblem('x'.repeat(31), LIST, null)).toBe('Keep the name to 30 characters (now 31).');
    expect(noticeCategoryNameProblem('x'.repeat(30), LIST, null)).toBeNull();
    expect(noticeCategoryNameProblem(`  ${'x'.repeat(30)}  `, LIST, null)).toBeNull();
  });

  it('refuses a name another category has — “ general ” and “new students” too — naming the one that has it (AC-NB-45)', () => {
    expect(noticeCategoryNameProblem(' general ', LIST, null)).toBe('There’s already a category called “General”.');
    expect(noticeCategoryNameProblem('new students', LIST, null)).toBe('There’s already a category called “New students”.');
    expect(noticeCategoryNameProblem('EVENTS', LIST, null)).toBe('There’s already a category called “Events”.');
    expect(noticeCategoryNameProblem('Inspection & compliance', LIST, null)).toBeNull();
  });

  it('lets a category keep or re-case its own name, but not take another’s', () => {
    expect(noticeCategoryNameProblem('events', LIST, 'events')).toBeNull();
    expect(noticeCategoryNameProblem('General', LIST, 'events')).toBe('There’s already a category called “General”.');
  });

  it('says how many notices use a category in words', () => {
    expect([0, 1, 2, 12].map(noticeCountText)).toEqual(['No notices', '1 notice', '2 notices', '12 notices']);
  });
});

describe('Notice categories — icons', () => {
  it('starts a new category on the first icon in the picker no other category has, and on the first icon when all are taken (AC-NB-46)', () => {
    expect(firstFreeIcon(['faBullhorn', 'faFileLines', 'faStar'], LIST)).toBe('faFileLines');
    expect(firstFreeIcon(['faBullhorn', 'faStar'], LIST)).toBe('faBullhorn');
    expect(firstFreeIcon([], LIST)).toBe('faBullhorn');
  });

  it('offers every icon of the server’s set this app can draw, each once, in six meaning groups of at most 7 — never the children icon (AC-NB-46)', () => {
    const groups = pickableIconGroups([...SERVER_ICONS, 'faChildren']);
    expect(groups).toHaveLength(6);
    expect(groups.every(g => g.length >= 1 && g.length <= 7)).toBe(true);
    expect(groups[0][0]).toBe('faBullhorn');
    expect(new Set(groups.flat())).toEqual(new Set(SERVER_ICONS));
    expect(groups.flat()).toHaveLength(SERVER_ICONS.length);
    expect(groups.flat()).not.toContain('faChildren');
    expect(pickableIcons(SERVER_ICONS)).toEqual(groups.flat());
  });

  it('offers only what the server accepts: an icon it dropped is gone, a group left empty is dropped, and an icon this app can’t draw is never offered', () => {
    expect(pickableIconGroups(['faStar', 'faMusic', 'faSkull'])).toEqual([['faStar', 'faMusic']]);
    expect(pickableIconGroups(['faBus', 'faBullhorn'])).toEqual([['faBullhorn'], ['faBus']]);
    expect(pickableIconGroups(undefined)).toEqual([]);
    expect(pickableIcons(['faChildren'])).toEqual([]);
  });

  it('draws each icon by its name, and a plain tag (labelled “Icon”) for a name it doesn’t know — never a crash', () => {
    expect(noticeIcon('faBullhorn')).toBe(faBullhorn);
    expect(noticeIcon('faStar')).toBe(faStar);
    expect(noticeIconLabel('faStar')).toBe('Event');
    expect(noticeIconLabel('faChildren')).toBe('New students');
    expect(noticeIcon('faSkull')).toBe(faTag);
    expect(noticeIconLabel('faSkull')).toBe('Icon');
  });
});

describe('A refusal that means “this page was out of date”', () => {
  it('counts the server’s 400, 404 and 409 as out of date — refresh and close — but not a 403, a 500, a network error or nothing', () => {
    for (const status of [400, 404, 409]) expect(isStaleRefusal(new ApiError('Refused', status)), String(status)).toBe(true);
    for (const status of [401, 403, 500, 503]) expect(isStaleRefusal(new ApiError('Failed', status)), String(status)).toBe(false);
    expect(isStaleRefusal(new Error('Failed to fetch'))).toBe(false);
    expect(isStaleRefusal(null)).toBe(false);
    expect(isStaleRefusal(undefined)).toBe(false);
  });
});
