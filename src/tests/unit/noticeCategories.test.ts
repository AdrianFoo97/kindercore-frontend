import { describe, it, expect } from 'vitest';
import { faBullhorn, faChildren, faDoorOpen, faSackDollar, faStar, faTag } from '@fortawesome/free-solid-svg-icons';
import { ApiError, isStaleRefusal } from '../../api/client';
import { noticeIcon } from '../../pages/staffNotices/noticeIcons';
import { BOARD_SWITCHES, switchOn } from '../../pages/staffNotices/noticeKinds';

// The notice board's kinds as the browser draws them (staff-noticeboard.md §20; ADR 0075): the kinds and their looks are
// fixed in the server's code and carried on every item — the browser only draws an icon by its name; and which refusals
// mean "this page was out of date — refresh". That the switches' keys and looks match the server's: the backend's
// noticeKinds.parity.test.ts.

describe('Notice kinds — drawing them', () => {
  it('draws each kind’s icon by its name — Announcement, Events, School visits, New students, Team pool — and a plain tag for a name it doesn’t know, never a crash', () => {
    expect(noticeIcon('faBullhorn')).toBe(faBullhorn);
    expect(noticeIcon('faStar')).toBe(faStar);
    expect(noticeIcon('faDoorOpen')).toBe(faDoorOpen);
    expect(noticeIcon('faChildren')).toBe(faChildren);
    expect(noticeIcon('faSackDollar')).toBe(faSackDollar);
    expect(noticeIcon('faSkull')).toBe(faTag);
  });

  it('lists the five switches in Settings → Staff notices in order — New enrolments, Team pool published, Annual bonus published, Booked school visits, Upcoming events — each on unless saved off (AC-NB-112, 113; BR-NB-151)', () => {
    expect(BOARD_SWITCHES.map(s => [s.label, s.key])).toEqual([
      ['New enrolments', 'school_news_enrolments'], ['Team pool published', 'notice_board_profit_sharing'],
      ['Annual bonus published', 'notice_board_annual_bonus'],
      ['Booked school visits', 'notice_board_visits'], ['Upcoming events', 'notice_board_events'],
    ]);
    expect([switchOn(undefined), switchOn(true), switchOn(false), switchOn('false')]).toEqual([true, true, false, false]);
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
