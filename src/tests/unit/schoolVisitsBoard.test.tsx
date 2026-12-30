import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { BoardItem, BoardVisit } from '../../api/staffNotices.js';
import { boardGroups, countToReach, filterBoard, inLatest, visibleBoard, visitTitle } from '../../pages/staffNotices/noticeDisplay.js';
import { STAFF_THEME } from '../../pages/staffNotices/NoticeParts.js';
import VisitRow from '../../pages/staffNotices/VisitRow.js';

// Booked school visits on the staff board (staff-noticeboard.md §18, BR-NB-88..95; ADR 0060). The server sends only the
// visit's Malaysian day, start time and how many start then (pinned by the backend's schoolVisits.logic.test.ts); these
// tests prove where the board puts them, that the category filter leaves them out, and what a row says. Malaysian
// midnight is 16:00 UTC the evening before.

vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));

const GENERAL = { id: 'cat-general', name: 'General', icon: 'faBullhorn', color: '#14b8a6' };
const NEW_STUDENTS = { id: 'cat-news', name: 'New students', icon: 'faChildren', color: '#84cc16' };
// A school's own category that happens to be called "School visits" — an ordinary category (BR-NB-93).
const OWN_VISITS_CATEGORY = { id: 'cat-own-visits', name: 'School visits', icon: 'faSchool', color: '#0ea5e9' };

const notice = (id: string, over: Partial<Extract<BoardItem, { type: 'NOTICE' }>> = {}): BoardItem => ({
  type: 'NOTICE', id, title: id, preview: '', at: '2026-12-01T02:00:00Z', postedByName: 'Pat', editedAt: null, showUntil: null, effectiveFrom: null,
  pinned: false, asksConfirm: false, seen: false, confirmed: false, waiting: false, attachmentCount: 0, counts: null, category: GENERAL, ...over,
});
const news = (id: string): BoardItem => ({ type: 'SCHOOL_NEWS', id, title: id, body: '', at: '2026-12-01T02:00:00Z', pinned: false, waiting: false, seen: false, category: NEW_STUDENTS });
const visit = (day: string, startMinute = 600, count = 1): BoardVisit => ({
  type: 'VISIT', id: `visit-${day}-${startMinute}`, day, startMinute, count, pinned: false, waiting: false, seen: true,
});

afterEach(() => { vi.useRealTimers(); });

describe('School visits on the board — where they sit', () => {
  it('orders the board: the notice to confirm, the pinned one, School visits soonest first, then Latest (AC-NB-99)', () => {
    // The server sends visits soonest first (7 January before 10 January) after the notices.
    const board = [
      notice('latest-1'), notice('pinned', { pinned: true }), notice('to-confirm', { waiting: true, asksConfirm: true }),
      visit('2027-01-07'), visit('2027-01-10'),
    ];
    expect(boardGroups(board).map(g => [g.key, g.label, g.items.map(i => i.id)])).toEqual([
      ['confirm', 'Action required', ['to-confirm']],
      ['pinned', 'Pinned', ['pinned']],
      ['visits', 'School visits', ['visit-2027-01-07-600', 'visit-2027-01-10-600']],
      ['latest', 'Latest', ['latest-1']],
    ]);
  });

  it('heads Latest once visits are there, and shows the School visits group on its own when there is nothing else', () => {
    expect(boardGroups([notice('a'), visit('2027-01-07')]).map(g => [g.key, g.label])).toEqual([['visits', 'School visits'], ['latest', 'Latest']]);
    expect(boardGroups([visit('2027-01-07')]).map(g => [g.key, g.label])).toEqual([['visits', 'School visits']]);
  });

  it('never puts a visit in Latest — so Latest’s paging neither counts nor hides one (BR-NB-94)', () => {
    const v = visit('2027-01-07');
    expect(inLatest(v)).toBe(false);
    expect(inLatest(notice('a'))).toBe(true);
    expect(inLatest(notice('p', { pinned: true }))).toBe(false);
    const board = [visit('2027-01-07'), visit('2027-01-08'), notice('a'), notice('b'), notice('c')];
    // Only one Latest row drawn: both visits still show, and only 3 rows count as Latest.
    const { visible, latestTotal } = visibleBoard(board, 1);
    expect(visible.map(i => i.id)).toEqual(['visit-2027-01-07-600', 'visit-2027-01-08-600', 'a']);
    expect(latestTotal).toBe(3);
    // A visit isn't in Latest, so reaching it needs one step only.
    expect(countToReach(board, 'visit-2027-01-08-600', 15)).toBe(15);
  });
});

describe('School visits on the board — the category filter', () => {
  const board = [
    notice('general-1'), news('news-1'), notice('own-visits-notice', { category: OWN_VISITS_CATEGORY }),
    visit('2027-01-07'), visit('2027-01-10'),
  ];

  it('shows visits with the filter on all, and none with any category chosen — New students or General (AC-NB-98)', () => {
    expect(filterBoard(board, null).shown.filter(i => i.type === 'VISIT')).toHaveLength(2);
    expect(filterBoard(board, 'cat-news').shown.map(i => i.id)).toEqual(['news-1']);
    expect(filterBoard(board, 'cat-general').shown.map(i => i.id)).toEqual(['general-1']);
  });

  it('treats a school’s own “School visits” category as ordinary: choosing it shows its notice and no booked visit (AC-NB-98)', () => {
    const { shown, hiddenWaiting } = filterBoard(board, 'cat-own-visits');
    expect(shown.map(i => i.id)).toEqual(['own-visits-notice']);
    expect(hiddenWaiting).toBe(0);
    // With all shown, that notice sits in Latest like any other, not in the School visits group.
    const groups = boardGroups(board);
    expect(groups.find(g => g.key === 'latest')?.items.map(i => i.id)).toContain('own-visits-notice');
    expect(groups.find(g => g.key === 'visits')?.items.every(i => i.type === 'VISIT')).toBe(true);
  });
});

describe('School visits on the board — what a row says', () => {
  const shownText = (el: HTMLElement) => {
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('span').forEach(s => { if (s.style.position === 'absolute') s.remove(); });
    // Each piece of text apart, as the screen lays them out side by side.
    const pieces: string[] = [];
    const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) pieces.push(n.textContent ?? '');
    return pieces.join(' ').replace(/\s+/g, ' ').trim();
  };

  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); });

  it('titles one visit “School visit” and two at the same time “2 school visits”', () => {
    expect(visitTitle(1)).toBe('School visit');
    expect(visitTitle(2)).toBe('2 school visits');
    expect(visitTitle(3)).toBe('3 school visits');
  });

  it('reads “In 3 days · Fri, 10:00 AM” three days ahead and “Today · 10:00 AM” on the day — nothing to open (AC-NB-92, 96)', () => {
    // Tuesday 5 January 2027, 10:00 AM in Malaysia.
    vi.setSystemTime(new Date('2027-01-05T02:00:00Z'));
    const r = render(<VisitRow v={visit('2027-01-08')} t={STAFF_THEME} divider={false} />);
    expect(shownText(r.container)).toContain('School visit');
    expect(shownText(r.container)).toContain('In 3 days · Fri, 10:00 AM');
    // No link, no button, no unread dot: a visit is looked at, never opened or confirmed.
    expect(within(r.container).queryAllByRole('button')).toHaveLength(0);
    expect(within(r.container).queryAllByRole('link')).toHaveLength(0);
    expect(r.container.textContent).not.toMatch(/Pinned|To confirm|Read by|Edit|Withdraw|Delete|Hide/);
    r.unmount();

    // Friday 8 January 2027, early morning in Malaysia (00:30 = 16:30 UTC the evening before).
    vi.setSystemTime(new Date('2027-01-07T16:30:00Z'));
    const today = render(<VisitRow v={visit('2027-01-08')} t={STAFF_THEME} divider={false} />);
    expect(shownText(today.container)).toContain('Today · 10:00 AM');
  });

  it('shows one row “2 school visits” for two visits at the same day and time, and says the full when to screen readers (AC-NB-92)', () => {
    vi.setSystemTime(new Date('2027-01-05T02:00:00Z'));
    const r = render(<VisitRow v={visit('2027-01-08', 600, 2)} t={STAFF_THEME} divider={false} />);
    expect(shownText(r.container)).toContain('2 school visits');
    expect(r.container.textContent).toContain('2 school visits, Friday 8 January 2027, 10:00 AM, in 3 days.');
  });

  it('sits under the fixed “School visits” heading with a date tile and no category name (AC-NB-98)', async () => {
    vi.setSystemTime(new Date('2027-01-05T02:00:00Z'));
    const { NoticeGroups } = await import('../../pages/staffNotices/NoticeParts.js');
    render(<NoticeGroups items={[notice('Staff meeting', { pinned: true }), visit('2027-01-08')]} t={STAFF_THEME} onOpen={() => {}} onOpenEvent={() => {}} onOpenPool={() => {}} />);
    const group = screen.getByRole('region', { name: 'School visits' });
    expect(within(group).getByText('School visits')).toBeTruthy();
    // The date tile: the month and day of the visit.
    expect(group.textContent).toMatch(/JAN/i);
    expect(group.textContent).toContain('8');
    // No category tile or name inside the visits group, and the only button on the board is the notice's.
    expect(group.textContent).not.toContain('General');
    expect(within(group).queryAllByRole('button')).toHaveLength(0);
  });
});
