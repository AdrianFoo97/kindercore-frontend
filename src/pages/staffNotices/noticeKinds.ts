import type { NoticeCategoryTag } from '../../api/staffNoticeCategories.js';
import { ENROLMENT_NEWS_SETTING, enrolmentNewsOn } from '../../api/schoolNews.js';

// The system kinds that can be switched on or off in Settings → Staff notices (ADR 0075; UI-CONVENTIONS §5 "Notice kinds",
// "Settings → Staff notices"). Each switch is a boolean setting, missing = on; the server hides the kind everywhere at once.
// The looks are the designer's table — the same as the server's NOTICE_KINDS, which the board items carry themselves.

export interface BoardSwitch {
  /** The setting's key (PATCH /api/settings/:key). */
  key: string;
  label: string;
  kind: NoticeCategoryTag;
}

export const BOARD_SWITCHES: BoardSwitch[] = [
  { key: ENROLMENT_NEWS_SETTING, label: 'New enrolments', kind: { id: 'NEW_STUDENTS', name: 'New students', icon: 'faChildren', color: '#84cc16' } },
  { key: 'notice_board_profit_sharing', label: 'Team pool published', kind: { id: 'TEAM_POOL', name: 'Team pool', icon: 'faSackDollar', color: '#f59e0b' } },
  { key: 'notice_board_annual_bonus', label: 'Annual bonus published', kind: { id: 'ANNUAL_BONUS', name: 'Annual bonus', icon: 'faAward', color: '#10b981' } },
  { key: 'notice_board_visits', label: 'Booked school visits', kind: { id: 'SCHOOL_VISITS', name: 'School visits', icon: 'faDoorOpen', color: '#3b82f6' } },
  { key: 'notice_board_events', label: 'Upcoming events', kind: { id: 'EVENTS', name: 'Events', icon: 'faStar', color: '#ec4899' } },
];

/** A switch's saved value: on unless saved as off (the enrolment switch's rule, the same for every kind). */
export const switchOn = enrolmentNewsOn;
