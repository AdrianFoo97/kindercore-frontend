import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  audienceLabel, boardGroups, countKeeping, countToReach, counterLabel, dateLabel, dateTimeLabel, dayLabel, daysProblem, defaultShowUntil, emptyKindLabel,
  filterBoard, formProblem, hiddenWaitingLabel, historySentence, inLatest, noticeAttachmentRules, noticeFilesProblem, plural, splitMonthTotal,
  visibleBoard, whenLabel,
} from '../../pages/staffNotices/noticeDisplay';
import { boardPoolLink, type BoardEvent, type BoardItem, type BoardPool, type NoticeInput } from '../../api/staffNotices';
import { malaysiaDay, todayInMalaysia } from '../../utils/malaysiaDate';
import { fileStem } from '../../api/client';

// Staff noticeboard (requirement staff-noticeboard.md) — what the screens check and say, with no React. The form's reasons
// are word for word the server's (kindercore-backend staffNotices.logic.ts, pinned by its staffNotices.logic.test.ts with
// the same sentences), so the form never says one thing and the server another. Every day is the Malaysian day:
// Malaysian midnight is 16:00 UTC the evening before.

const ok: NoticeInput = {
  title: 'New pick-up procedure', body: 'From 5 January parents collect at gate B.', audience: { everyone: true, branchIds: [], departmentIds: [] },
  pinned: false, asksConfirm: false, showUntil: '2026-12-31', effectiveFrom: null,
};
const TODAY = '2026-12-01';
const posting = { forPosting: true, audienceCount: 12, today: TODAY, checkDate: true };
const drafting = { forPosting: false, audienceCount: null, today: TODAY, checkDate: true };

afterEach(() => { vi.useRealTimers(); });

describe('Staff notices — why the form can’t be sent yet', () => {
  it('says nothing when the notice is complete', () => {
    expect(formProblem(ok, posting)).toBeNull();
    expect(formProblem(ok, drafting)).toBeNull();
  });

  it('asks for a title, then the text, in grey — the server’s own words', () => {
    expect(formProblem({ ...ok, title: '   ' }, posting)).toEqual({ text: 'Add a title.', tone: 'missing' });
    expect(formProblem({ ...ok, body: '  \n ' }, posting)).toEqual({ text: 'Add the text.', tone: 'missing' });
    // The first problem only: a missing title is said before missing text.
    expect(formProblem({ ...ok, title: '', body: '' }, posting)).toEqual({ text: 'Add a title.', tone: 'missing' });
    // A draft may be saved with no text yet, but never without a title.
    expect(formProblem({ ...ok, body: '' }, drafting)).toBeNull();
    expect(formProblem({ ...ok, title: '' }, drafting)).toEqual({ text: 'Add a title.', tone: 'missing' });
  });

  it('says in red when the title is over 120 characters or the text over 5,000, with how long it is now (AC-NB-9)', () => {
    expect(formProblem({ ...ok, title: 'x'.repeat(120) }, posting)).toBeNull();
    expect(formProblem({ ...ok, title: 'x'.repeat(121) }, posting)).toEqual({ text: 'Keep the title to 120 characters (now 121).', tone: 'wrong' });
    // Spaces around the title don't count, as on the server.
    expect(formProblem({ ...ok, title: `  ${'x'.repeat(120)}  ` }, posting)).toBeNull();
    expect(formProblem({ ...ok, body: 'x'.repeat(5000) }, posting)).toBeNull();
    expect(formProblem({ ...ok, body: 'x'.repeat(5001) }, posting)).toEqual({ text: 'Keep the text to 5,000 characters (now 5,001).', tone: 'wrong' });
    // Too long is wrong for a draft as well.
    expect(formProblem({ ...ok, body: 'x'.repeat(5001) }, drafting)?.tone).toBe('wrong');
  });

  it('asks for a branch or department for “Some staff”, and refuses an audience of nobody in red (AC-NB-7)', () => {
    const some = { ...ok, audience: { everyone: false, branchIds: [], departmentIds: [] } };
    expect(formProblem(some, posting)).toEqual({ text: 'Choose a branch or a department.', tone: 'missing' });
    expect(formProblem({ ...ok, audience: { everyone: false, branchIds: ['br-a'], departmentIds: [] } }, posting)).toBeNull();
    expect(formProblem(ok, { ...posting, audienceCount: 0 })).toEqual({ text: 'No staff match this audience.', tone: 'wrong' });
    // While the count is still coming, nothing is decided on it.
    expect(formProblem(ok, { ...posting, audienceCount: null })).toBeNull();
    // A draft tells nobody, so its audience isn't checked yet.
    expect(formProblem(some, drafting)).toBeNull();
    expect(formProblem(ok, { ...drafting, audienceCount: 0 })).toBeNull();
  });

  it('refuses a Show until before today in red, allows today and no end, and skips the date when told not to check it (AC-NB-29)', () => {
    expect(formProblem({ ...ok, showUntil: '2026-11-30' }, posting)).toEqual({ text: 'Show until can’t be before today.', tone: 'wrong' });
    expect(formProblem({ ...ok, showUntil: TODAY }, posting)).toBeNull();
    expect(formProblem({ ...ok, showUntil: null }, posting)).toBeNull();
    expect(formProblem({ ...ok, showUntil: '2026-11-30' }, drafting)).toEqual({ text: 'Show until can’t be before today.', tone: 'wrong' });
    // A typo fix on a past notice keeps its passed date — the server checks the date only when it changed.
    expect(formProblem({ ...ok, showUntil: '2026-11-30' }, { ...posting, checkDate: false })).toBeNull();
  });
});

describe('Staff notices — Show until starts at today plus the school’s default', () => {
  it('fills in 31 December for a notice started on 1 December with 30 days (AC-NB-29)', () => {
    expect(defaultShowUntil(new Date('2026-12-01T02:00:00Z'), 30)).toBe('2026-12-31');
  });

  it('counts from the Malaysian day — just after Malaysian midnight it is already the next day', () => {
    expect(defaultShowUntil(new Date('2026-11-30T15:59:59Z'), 30)).toBe('2026-12-30'); // 11:59 PM on 30 Nov in Malaysia
    expect(defaultShowUntil(new Date('2026-11-30T16:00:00Z'), 30)).toBe('2026-12-31'); // midnight, 1 Dec in Malaysia
  });

  it('runs over month and year ends, and into a leap day', () => {
    expect(defaultShowUntil(new Date('2027-01-31T04:00:00Z'), 30)).toBe('2027-03-02');
    expect(defaultShowUntil(new Date('2028-01-31T04:00:00Z'), 30)).toBe('2028-03-01'); // 2028 has a 29 February
    expect(defaultShowUntil(new Date('2026-12-15T04:00:00Z'), 30)).toBe('2027-01-14');
    expect(defaultShowUntil(new Date('2026-12-31T04:00:00Z'), 1)).toBe('2027-01-01');
    expect(defaultShowUntil(new Date('2027-03-01T04:00:00Z'), 365)).toBe('2028-02-29');
  });
});

describe('Staff notices — dates and times in Malaysia time', () => {
  const now = new Date('2026-12-02T02:00:00Z'); // 10 AM, 2 Dec 2026 in Malaysia

  it('names a day without the year in this year, and with it otherwise', () => {
    expect(dateLabel('2026-12-31', now)).toBe('31 Dec');
    expect(dateLabel('2026-01-01', now)).toBe('1 Jan');
    expect(dateLabel('2025-12-31', now)).toBe('31 Dec 2025');
    expect(dateLabel('2027-01-05', now)).toBe('5 Jan 2027');
  });

  it('takes “this year” from Malaysia — at Malaysian midnight on New Year’s Eve, 31 Dec is already last year', () => {
    expect(dateLabel('2026-12-31', new Date('2026-12-31T15:59:59Z'))).toBe('31 Dec');
    expect(dateLabel('2026-12-31', new Date('2026-12-31T16:00:00Z'))).toBe('31 Dec 2026');
  });

  it('gives a server time its Malaysian day — never the UTC day, which is a day early before 8 AM', () => {
    expect(dayLabel('2026-12-01T15:59:00Z', now)).toBe('1 Dec');
    expect(dayLabel('2026-12-01T16:00:00Z', now)).toBe('2 Dec');
  });

  it('says Today and Yesterday by the Malaysian day, then the date', () => {
    expect(whenLabel('2026-12-01T16:00:00Z', now)).toBe('Today'); // just after midnight in Malaysia
    expect(whenLabel('2026-12-01T15:59:00Z', now)).toBe('Yesterday'); // 11:59 PM the night before
    expect(whenLabel('2026-11-30T16:00:00Z', now)).toBe('Yesterday');
    expect(whenLabel('2026-11-30T15:59:00Z', now)).toBe('30 Nov');
    expect(whenLabel('2025-11-30T04:00:00Z', now)).toBe('30 Nov 2025');
  });

  it('gives the date and time posted in Malaysia time, with AM and PM (AC-NB-10)', () => {
    expect(dateTimeLabel('2026-12-02T02:32:00Z', now)).toBe('2 Dec, 10:32 AM');
    expect(dateTimeLabel('2026-12-01T16:00:00Z', now)).toBe('2 Dec, 12:00 AM'); // Malaysian midnight
    expect(dateTimeLabel('2026-12-01T15:59:00Z', now)).toBe('1 Dec, 11:59 PM');
    expect(dateTimeLabel('2026-12-02T04:05:00Z', now)).toBe('2 Dec, 12:05 PM'); // noon
    expect(dateTimeLabel('2025-06-01T07:00:00Z', now)).toBe('1 Jun 2025, 3:00 PM');
  });

  it('finds the Malaysian day of any moment, and today in Malaysia', () => {
    expect(malaysiaDay(new Date('2026-11-30T15:59:59Z'))).toBe('2026-11-30');
    expect(malaysiaDay(new Date('2026-11-30T16:00:00Z'))).toBe('2026-12-01');
    expect(malaysiaDay(new Date('2026-12-31T16:00:00Z'))).toBe('2027-01-01');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T17:00:00Z')); // 1 AM, 1 Dec in Malaysia; still 30 Nov in UTC
    expect(todayInMalaysia()).toBe('2026-12-01');
  });
});

// The fixed kinds, as the server sends them on each item (ADR 0075).
const GENERAL = { id: 'ANNOUNCEMENT', name: 'Announcement', icon: 'faBullhorn', color: '#14b8a6' };
const NEW_STUDENTS = { id: 'NEW_STUDENTS', name: 'New students', icon: 'faChildren', color: '#84cc16' };
const EVENTS = { id: 'EVENTS', name: 'Events', icon: 'faStar', color: '#ec4899' };
const VISITS = { id: 'SCHOOL_VISITS', name: 'School visits', icon: 'faDoorOpen', color: '#3b82f6' };
const POOL = { id: 'TEAM_POOL', name: 'Team pool', icon: 'faSackDollar', color: '#f59e0b' };
const notice = (id: string, over: Partial<Extract<BoardItem, { type: 'NOTICE' }>> = {}): BoardItem => ({
  type: 'NOTICE', id, title: id, preview: '', at: '2026-12-01T02:00:00Z', postedByName: 'Pat', editedAt: null, showUntil: null, effectiveFrom: null,
  pinned: false, asksConfirm: false, seen: false, confirmed: false, waiting: false, attachmentCount: 0, counts: null, category: GENERAL, ...over,
});
const news = (id: string, pinned = false): BoardItem => ({ type: 'SCHOOL_NEWS', id, title: id, body: '', at: '2026-12-01T02:00:00Z', pinned, waiting: false, seen: !pinned, category: NEW_STUDENTS });
const event = (id: string, over: Partial<BoardEvent> = {}): BoardItem => ({
  type: 'EVENT', id, title: id, at: '2026-12-01T02:00:00Z', pinned: false, latest: false, waiting: false, seen: false, category: EVENTS, status: 'CONFIRMED', phase: 'UPCOMING',
  firstDay: '2026-12-20', lastDay: '2026-12-20', startMinute: null, endMinute: null, place: null, changed: false, changedFrom: null, reason: null, ...over,
});
const visit = (id: string): BoardItem => ({ type: 'VISIT', id, day: '2026-12-05', startMinute: 600, count: 1, pinned: false, waiting: false, seen: true, category: VISITS });
const pool = (id: string): BoardItem => ({
  type: 'TEAM_POOL', id, title: 'November’s team pool is published', body: 'See My Pay.', at: '2026-12-02T02:00:00Z', year: 2026, month: 10, quarter: '2026-Q4',
  category: POOL, pinned: false, waiting: false, seen: true,
});

describe('Staff notices — the board in groups', () => {
  it('puts notices waiting for my confirmation first, then pinned ones, then the rest with school news — keeping the server’s order in each (AC-NB-13)', () => {
    const groups = boardGroups([
      notice('plain-new'), notice('pinned', { pinned: true }), news('news'), notice('waiting', { waiting: true, asksConfirm: true }),
      notice('waiting-and-pinned', { waiting: true, pinned: true }), notice('plain-old'),
    ]);
    expect(groups.map(g => [g.key, g.label, g.items.map(i => i.id)])).toEqual([
      ['confirm', 'Action required', ['waiting', 'waiting-and-pinned']],
      ['pinned', 'Pinned', ['pinned']],
      ['latest', 'Latest', ['plain-new', 'news', 'plain-old']],
    ]);
  });

  it('groups the board as To confirm, New students, Pinned, Upcoming events, School visits, then Latest — the 2 pinned events soonest first, the Team pool row in Latest (BR-NB-97; AC-NB-101, 118)', () => {
    const groups = boardGroups([
      event('later', { pinned: true, upcomingRank: 1, firstDay: '2026-12-22' }), notice('plain'), pool('pool'), news('enrolled', true), visit('visit'),
      event('sooner-timed', { pinned: true, upcomingRank: 0, firstDay: '2026-12-20', startMinute: 540 }), notice('hr-pinned', { pinned: true }),
      news('older-news'), notice('waiting', { waiting: true, asksConfirm: true }),
    ]);
    expect(groups.map(g => [g.key, g.label, g.items.map(i => i.id)])).toEqual([
      ['confirm', 'Action required', ['waiting']],
      ['news', 'New students', ['enrolled']],
      ['pinned', 'Pinned', ['hr-pinned']],
      ['events', 'Upcoming events', ['sooner-timed', 'later']],
      ['visits', 'School visits', ['visit']],
      ['latest', 'Latest', ['plain', 'pool', 'older-news']],
    ]);
  });

  it('puts an all-day event before a timed one on the same day, and never an unpinned event anywhere — not in Latest (BR-NB-138)', () => {
    const groups = boardGroups([event('timed', { pinned: true, startMinute: 540 }), event('all-day', { pinned: true }), event('further-ahead'), notice('n')]);
    expect(groups.map(g => [g.key, g.items.map(i => i.id)])).toEqual([['events', ['all-day', 'timed']], ['latest', ['n']]]);
    expect([event('x'), visit('v'), pool('p'), news('n', true)].map(inLatest)).toEqual([false, false, true, false]);
  });

  it('heads the list only when there is more than one group, and leaves out empty groups', () => {
    expect(boardGroups([notice('a'), news('b')]).map(g => [g.key, g.label])).toEqual([['latest', '']]);
    expect(boardGroups([notice('a', { pinned: true })]).map(g => [g.key, g.label])).toEqual([['pinned', 'Pinned']]);
    expect(boardGroups([])).toEqual([]);
  });

  it('puts an event in Latest only when the server sends it as a Latest row — Upcoming events switched off (BR-NB-139)', () => {
    expect([event('latest-row', { latest: true }), event('further-ahead'), event('pinned', { pinned: true, upcomingRank: 0 })].map(inLatest))
      .toEqual([true, false, false]);
  });

  it('with Upcoming events switched off, shows no Upcoming events group — every event a row in Latest, in the server’s order among the other rows (AC-NB-135)', () => {
    const groups = boardGroups([
      notice('waiting', { waiting: true, asksConfirm: true }), notice('hr-pinned', { pinned: true }),
      event('picnic', { latest: true, status: 'CANCELLED', phase: 'CANCELLED' }), notice('staff-meeting'), event('fair', { latest: true, firstDay: '2026-12-28' }),
      event('concert', { latest: true, firstDay: '2026-12-03' }),
    ]);
    expect(groups.map(g => [g.key, g.label, g.items.map(i => i.id)])).toEqual([
      ['confirm', 'Action required', ['waiting']],
      ['pinned', 'Pinned', ['hr-pinned']],
      ['latest', 'Latest', ['picnic', 'staff-meeting', 'fair', 'concert']],
    ]);
  });
});

describe('Staff notices — the other words on the screens', () => {
  it('takes “Keep in Latest for” only as a whole number of days from 1 to 365, and “Pin for” from 1 to 30, with the server’s reason (AC-NB-28, 79, 129)', () => {
    const showDaysProblem = (text: string) => daysProblem(text, 1, 365);
    for (const fine of ['1', '30', '365', ' 14 ']) expect(showDaysProblem(fine), fine).toBeNull();
    expect(daysProblem('31', 1, 30)).toBe('Use 1 to 30 days.');
    expect(daysProblem('30', 1, 30)).toBeNull();
    expect(showDaysProblem('0')).toBe('Use 1 to 365 days.');
    expect(showDaysProblem('366')).toBe('Use 1 to 365 days.');
    expect(showDaysProblem('-5')).toBe('Use 1 to 365 days.');
    expect(showDaysProblem('2.5')).toBe('Use a whole number of days.');
    expect(showDaysProblem('')).toBe('Enter a number of days.');
    expect(showDaysProblem('   ')).toBe('Enter a number of days.');
    expect(showDaysProblem('ten')).toBe('Use a whole number of days.');
    // Number() would read these as 5 and 10 — saved as something other than what was typed.
    expect(showDaysProblem('0x5')).toBe('Use a whole number of days.');
    expect(showDaysProblem('1e1')).toBe('Use a whole number of days.');
  });

  it('names an audience: Everyone, up to two names, then “and N others” — departments at branches, unknown ones left out', () => {
    const branch = (id: string) => ({ a: 'Branch A', b: 'Branch B', c: 'Branch C' } as Record<string, string>)[id];
    const dept = (id: string) => ({ acad: 'Academic', sup: 'Support' } as Record<string, string>)[id];
    const label = (branchIds: string[], departmentIds: string[], everyone = false) => audienceLabel({ everyone, branchIds, departmentIds }, branch, dept);
    expect(label(['a'], [], true)).toBe('Everyone');
    expect(label(['a'], [])).toBe('Branch A');
    expect(label(['a', 'b'], [])).toBe('Branch A, Branch B');
    expect(label(['a', 'b', 'c'], [])).toBe('Branch A and 2 others');
    expect(label([], ['acad', 'sup'])).toBe('Academic, Support');
    expect(label(['a'], ['acad'])).toBe('Academic at Branch A');
    expect(label(['a', 'gone'], ['acad', 'removed'])).toBe('Academic at Branch A');
    expect(label(['gone'], ['removed'])).toBe('No staff match');
  });

  it('takes up to 5 photos or PDFs of up to 10 MB each, counting those already on the notice (AC-NB-9)', () => {
    const MB = 1024 * 1024;
    const photo = { type: 'image/jpeg', size: MB };
    expect(noticeFilesProblem([photo, { type: 'image/png', size: MB }, { type: 'image/webp', size: MB }, { type: 'image/gif', size: MB }, { type: 'application/pdf', size: 10 * MB }])).toBeNull();
    expect(noticeFilesProblem(Array(6).fill(photo))).toBe('5 files at most.');
    expect(noticeFilesProblem(Array(3).fill(photo), 2)).toBeNull();
    expect(noticeFilesProblem(Array(3).fill(photo), 3)).toBe('5 files at most.');
    expect(noticeFilesProblem([{ type: 'application/pdf', size: 10 * MB + 1 }])).toBe('That file is over 10 MB.');
    expect(noticeFilesProblem([{ type: 'image/heic', size: MB }])).toBe('Only photos and PDFs can be attached.');
    expect(noticeFilesProblem([{ type: 'application/msword', size: MB }])).toBe('Only photos and PDFs can be attached.');
    // The picker offers only what's left, and checks each file against the ones kept and already picked.
    const rules = noticeAttachmentRules(2);
    expect(rules.max).toBe(3);
    expect(rules.problemOf(photo as File, Array(2).fill(photo))).toBeNull();
    expect(rules.problemOf(photo as File, Array(3).fill(photo))).toBe('5 files at most.');
    expect(rules.problemOf({ type: 'application/msword', size: MB } as File, [])).toBe('Only photos and PDFs can be attached.');
  });

  it('shows a character counter only near the limit, with thousands commas', () => {
    expect(counterLabel(99, 120, 100)).toBeNull();
    expect(counterLabel(100, 120, 100)).toBe('100 / 120');
    expect(counterLabel(121, 120, 100)).toBe('121 / 120');
    expect(counterLabel(4499, 5000, 4500)).toBeNull();
    expect(counterLabel(5001, 5000, 4500)).toBe('5,001 / 5,000');
  });

  it('says “1 confirmation” but “0” or “9 confirmations”, with an irregular plural when given', () => {
    expect(plural(1, 'confirmation')).toBe('1 confirmation');
    expect(plural(0, 'confirmation')).toBe('0 confirmations');
    expect(plural(9, 'confirmation')).toBe('9 confirmations');
    expect(plural(1, 'staff member', 'staff')).toBe('1 staff member');
    expect(plural(9, 'staff member', 'staff')).toBe('9 staff');
  });

  it('asks for a private file without its extension, so a CDN can’t answer it as a public file', () => {
    expect(fileStem('3f9a.jpg')).toBe('3f9a');
    expect(fileStem('3f9a.PDF')).toBe('3f9a');
    expect(fileStem('scan.v2.png')).toBe('scan.v2');
    expect(fileStem('3f9a')).toBe('3f9a');
  });
});

describe('Staff notices — a notice’s history in words', () => {
  it('says a category-only edit as “Edited by … — category changed from A to B” (AC-NB-51)', () => {
    expect(historySentence('EDITED', 'Pat Principal', { categoryFrom: 'General', categoryTo: 'Policy & procedure' }))
      .toBe('Edited by Pat Principal — category changed from General to Policy & procedure');
  });

  it('adds the category change after the words of any other kind of line', () => {
    const change = { categoryFrom: 'General', categoryTo: 'Health & safety' };
    expect(historySentence('ASKED_AGAIN', 'Hana', { ...change, title: 'Old' })).toBe('Edited by Hana — asked everyone to confirm again; category changed from General to Health & safety');
    expect(historySentence('CONFIRM_OFF', 'Hana', { ...change, confirmationsKept: 2 })).toBe('Confirmation switched off by Hana — 2 confirmations kept; category changed from General to Health & safety');
  });

  it('words every other line as before — and leaves a half-recorded category change out', () => {
    expect(historySentence('EDITED', 'Pat', null)).toBe('Edited by Pat');
    expect(historySentence('EDITED', 'Pat', { categoryFrom: 'General' })).toBe('Edited by Pat');
    expect(historySentence('POSTED', 'Pat', null)).toBe('Posted by Pat');
    expect(historySentence('REMINDED', 'Pat', { count: 3 })).toBe('Pat reminded 3 staff');
    expect(historySentence('WITHDRAWN', 'Pat', null)).toBe('Withdrawn by Pat');
    expect(historySentence('RESTORED', 'Pat', null)).toBe('Put back by Pat');
    expect(historySentence('PINNED', 'Pat', null)).toBe('Pinned by Pat');
    expect(historySentence('UNPINNED', 'Pat', null)).toBe('Unpinned by Pat');
    expect(historySentence('SOMETHING', 'Pat', null)).toBe('SOMETHING by Pat');
  });
});

describe('Staff notices — the whole board and the one-kind views (BR-NB-57, 58, 139; AC-NB-111, 134, 135)', () => {
  const board = [
    notice('waiting', { waiting: true, asksConfirm: true }), news('enrolled', true), event('pinned-event', { pinned: true, upcomingRank: 0 }),
    event('further-event'), event('cancelled', { status: 'CANCELLED', phase: 'CANCELLED' }), event('ended', { phase: 'PAST' }), visit('visit'),
    notice('plain'), pool('pool'), news('older-news'),
  ];

  it('with no kind chosen, shows everything but the events outside the pinned 2, leaving no confirmation out (BR-NB-138; AC-NB-134)', () => {
    const { shown, hiddenWaiting } = filterBoard(board, null);
    expect(shown.map(i => i.id)).toEqual(['waiting', 'enrolled', 'pinned-event', 'visit', 'plain', 'pool', 'older-news']);
    expect(hiddenWaiting).toBe(0);
  });

  it('shows only the kind chosen, in the same order, and counts the notices waiting for me that it leaves out (AC-NB-54, 55)', () => {
    expect(filterBoard(board, 'NEW_STUDENTS')).toEqual({ shown: [board[1], board[9]], hiddenWaiting: 1 });
    expect(filterBoard(board, 'TEAM_POOL').shown.map(i => i.id)).toEqual(['pool']);
    expect(filterBoard(board, 'SCHOOL_VISITS').shown.map(i => i.id)).toEqual(['visit']);
    expect(filterBoard(board, 'ANNOUNCEMENT')).toMatchObject({ hiddenWaiting: 0 });
    expect(filterBoard(board, 'ANNOUNCEMENT').shown.map(i => i.id)).toEqual(['waiting', 'plain']);
  });

  it('under Events, shows every upcoming and cancelled event in Upcoming events — not only the pinned 2 — but never an ended one (BR-NB-138; AC-NB-134)', () => {
    const { shown } = filterBoard(board, 'EVENTS');
    expect(shown.map(i => i.id)).toEqual(['pinned-event', 'further-event', 'cancelled']);
    expect(boardGroups(shown).map(g => [g.key, g.items.map(i => i.id)])).toEqual([['events', ['pinned-event', 'further-event', 'cancelled']]]);
  });

  it('on the whole board with Upcoming events switched off, keeps every event sent as a Latest row, a cancelled one too (BR-NB-139; AC-NB-135)', () => {
    const off = [notice('plain'), event('fair', { latest: true }), event('picnic', { latest: true, status: 'CANCELLED', phase: 'CANCELLED' }), news('older-news')];
    expect(filterBoard(off, null)).toEqual({ shown: off, hiddenWaiting: 0 });
  });

  it('in the Events view with Upcoming events switched off, still shows every upcoming event in Upcoming events — none in Latest (AC-NB-111, 135)', () => {
    const off = [notice('plain'), event('concert', { latest: true, firstDay: '2026-12-03' }), event('fair', { latest: true, firstDay: '2026-12-28' })];
    const { shown } = filterBoard(off, 'EVENTS');
    expect(boardGroups(shown).map(g => [g.key, g.items.map(i => i.id)])).toEqual([['events', ['concert', 'fair']]]);
  });

  it('reads a visit from an older server, with no kind on it, as a School visit', () => {
    const { category: _gone, ...old } = visit('old-visit') as Extract<BoardItem, { type: 'VISIT' }>;
    expect(filterBoard([old as BoardItem], 'SCHOOL_VISITS').shown.map(i => i.id)).toEqual(['old-visit']);
  });

  it('shows nothing for a kind no longer offered — every waiting notice counted as left out', () => {
    expect(filterBoard(board, 'COMPETITIONS')).toEqual({ shown: [], hiddenWaiting: 1 });
  });

  it('says how many confirmations the filter hides, one or many (AC-NB-55)', () => {
    expect(hiddenWaitingLabel(1)).toBe('1 notice is waiting for your confirmation.');
    expect(hiddenWaitingLabel(2)).toBe('2 notices are waiting for your confirmation.');
  });

  it('says a chosen kind is empty in its own words, and “No notices in …” for a kind it doesn’t know (BR-NB-61)', () => {
    expect([GENERAL, EVENTS, VISITS, NEW_STUDENTS, POOL].map(emptyKindLabel)).toEqual([
      'No announcements.', 'No upcoming events.', 'No school visits booked.', 'No new students yet.', 'No team pool news.',
    ]);
    expect(emptyKindLabel({ id: 'SOMETHING_NEW', name: 'Something new', icon: 'faStar', color: '#000000' })).toBe('No notices in Something new.');
  });
});

describe('Staff notices — the board 15 rows at a time', () => {
  /** 2 waiting for confirmation, 1 pinned, then `latest` rows of Latest (notices and school news mixed), in board order. */
  const boardOf = (latest: number): BoardItem[] => [
    notice('confirm-1', { waiting: true, asksConfirm: true }), notice('confirm-2', { waiting: true, asksConfirm: true }), notice('pinned-1', { pinned: true }),
    ...Array.from({ length: latest }, (_, i) => (i % 3 === 2 ? news(`latest-${i + 1}`) : notice(`latest-${i + 1}`))),
  ];
  const latestIds = (n: number) => Array.from({ length: n }, (_, i) => `latest-${i + 1}`);

  it('draws every row to confirm and every pinned row, and only the first 15 of Latest — in board order (AC-NB-60)', () => {
    const { visible, latestTotal } = visibleBoard(boardOf(40), 15);
    expect(visible.map(i => i.id)).toEqual(['confirm-1', 'confirm-2', 'pinned-1', ...latestIds(15)]);
    expect(latestTotal).toBe(40);
    expect(visibleBoard(boardOf(40), 30).visible.map(i => i.id)).toEqual(['confirm-1', 'confirm-2', 'pinned-1', ...latestIds(30)]);
    // Past the end: all 40, nothing invented.
    expect(visibleBoard(boardOf(40), 45).visible.map(i => i.id)).toEqual(['confirm-1', 'confirm-2', 'pinned-1', ...latestIds(40)]);
  });

  it('never cuts To confirm or Pinned short, however many there are (AC-NB-61)', () => {
    const many = [
      ...Array.from({ length: 4 }, (_, i) => notice(`c${i}`, { waiting: true, asksConfirm: true })),
      ...Array.from({ length: 20 }, (_, i) => notice(`p${i}`, { pinned: true })),
      ...Array.from({ length: 20 }, (_, i) => notice(`l${i}`)),
    ];
    const { visible, latestTotal } = visibleBoard(many, 15);
    expect(visible.filter(i => i.waiting)).toHaveLength(4);
    expect(visible.filter(i => !i.waiting && i.pinned)).toHaveLength(20);
    expect(visible.filter(i => !i.waiting && !i.pinned)).toHaveLength(15);
    expect(latestTotal).toBe(20);
  });

  it('counts events in Latest among its 15 rows at a time, with Upcoming events switched off (BR-NB-139; AC-NB-135)', () => {
    // 20 notices with an event after every 4th: 25 Latest rows in board order.
    const latest = Array.from({ length: 20 }, (_, i) => i + 1).flatMap(n => (n % 4 === 0
      ? [notice(`latest-${n}`), event(`event-${n / 4}`, { latest: true })] : [notice(`latest-${n}`)]));
    const { visible, latestTotal } = visibleBoard([notice('pinned-1', { pinned: true }), ...latest], 15);
    expect(visible.map(i => i.id)).toEqual([
      'pinned-1', 'latest-1', 'latest-2', 'latest-3', 'latest-4', 'event-1', 'latest-5', 'latest-6', 'latest-7', 'latest-8', 'event-2',
      'latest-9', 'latest-10', 'latest-11', 'latest-12', 'event-3',
    ]);
    expect(latestTotal).toBe(25);
  });

  it('draws nothing of Latest on an empty board and counts none', () => {
    expect(visibleBoard([], 15)).toEqual({ visible: [], latestTotal: 0 });
    const onlyWaiting = [notice('c', { waiting: true })];
    expect(visibleBoard(onlyWaiting, 15)).toEqual({ visible: onlyWaiting, latestTotal: 0 });
  });

  it('shows enough whole steps of 15 to reach a post — the 15th needs 15, the 16th and the 20th need 30 (AC-NB-64)', () => {
    const board = boardOf(40);
    expect(countToReach(board, 'latest-1')).toBe(15);
    expect(countToReach(board, 'latest-15')).toBe(15);
    expect(countToReach(board, 'latest-16')).toBe(30);
    expect(countToReach(board, 'latest-20')).toBe(30);
    expect(countToReach(board, 'latest-31')).toBe(45);
    expect(countToReach(board, 'latest-40')).toBe(45);
  });

  it('shows one step for a post not in Latest — one that’s gone, or a pinned or to-confirm row (always shown anyway)', () => {
    const board = boardOf(40);
    expect(countToReach(board, 'gone')).toBe(15);
    expect(countToReach(board, 'pinned-1')).toBe(15);
    expect(countToReach(board, 'confirm-2')).toBe(15);
    // With a smaller step: still whole steps (the 12th of Latest needs 3 steps of 5).
    expect(countToReach(board, 'latest-12', 5)).toBe(15);
  });

  it('keeps the last row drawn still drawn when new rows arrive above it — never pulled off the screen (BR-NB-64)', () => {
    // 30 drawn, the last was latest-30; three new rows arrive on top: 33 keep it drawn.
    expect(countKeeping(['new-1', 'new-2', 'new-3', ...latestIds(40)], 'latest-30', 30)).toBe(33);
  });

  it('never shrinks the count when rows above are removed or the last one drawn goes — it only grows', () => {
    // Two rows above it went: it's now 28th; still 30 drawn (the rows below move up, nothing disappears).
    expect(countKeeping(latestIds(40).slice(2), 'latest-30', 30)).toBe(30);
    // The last row drawn itself went: keep the count.
    expect(countKeeping(latestIds(40).filter(id => id !== 'latest-30'), 'latest-30', 30)).toBe(30);
    // Nothing changed: the same count.
    expect(countKeeping(latestIds(40), 'latest-30', 30)).toBe(30);
  });

  it('leaves the count as it is after a reset (no last row remembered) — a fresh start stays at 15', () => {
    expect(countKeeping(['new-1', ...latestIds(40)], null, 15)).toBe(15);
    expect(countKeeping([], null, 15)).toBe(15);
  });
});

describe('School news — the month’s total picked out to be shown in bold (BR-NB-87)', () => {
  it('picks out “3 new enrolments” from a post that says how many joined this month so far', () => {
    expect(splitMonthTotal('Starting Mon 4 Jan 2027. Let\'s give them a warm welcome. That\'s 3 new enrolments in December so far!')).toEqual({
      before: 'Starting Mon 4 Jan 2027. Let\'s give them a warm welcome. That\'s ', total: '3 new enrolments', after: ' in December so far!',
    });
  });

  it('picks out “first new enrolment” from the month’s first post', () => {
    expect(splitMonthTotal('Started Mon 30 Nov 2026. Say hello and give them a warm welcome. Our first new enrolment in December!')).toEqual({
      before: 'Started Mon 30 Nov 2026. Say hello and give them a warm welcome. Our ', total: 'first new enrolment', after: ' in December!',
    });
  });

  it('picks out the total from a post in the shorter wording — “Starts …” and “Started …” (BR-NB-34, AC-NB-91)', () => {
    expect(splitMonthTotal('Starts Mon 4 Jan 2027. That\'s 3 new enrolments in December so far!')).toEqual({
      before: 'Starts Mon 4 Jan 2027. That\'s ', total: '3 new enrolments', after: ' in December so far!',
    });
    expect(splitMonthTotal('Started Mon 30 Nov. Our first new enrolment in December!')).toEqual({
      before: 'Started Mon 30 Nov. Our ', total: 'first new enrolment', after: ' in December!',
    });
    expect(splitMonthTotal('Starts Tue 15 Dec.')).toBeNull();
  });

  it('finds nothing to pick out in a post made before totals were added, or in other text that mentions enrolments', () => {
    expect(splitMonthTotal('Starting Tue 5 Jan 2027. Let\'s give them a warm welcome.')).toBeNull();
    expect(splitMonthTotal('That\'s 3 new enrolments in December so far! Let\'s give them a warm welcome.')).toBeNull();
    expect(splitMonthTotal('')).toBeNull();
  });

  it('works with either apostrophe — the straight one the server writes or the curly one', () => {
    expect(splitMonthTotal('Let’s give them a warm welcome. That’s 12 new enrolments in March so far!')?.total).toBe('12 new enrolments');
    expect(splitMonthTotal('Let\'s give them a warm welcome. That\'s 12 new enrolments in March so far!')?.total).toBe('12 new enrolments');
  });
});

describe('Staff notices — where a published-month row opens (ADR 0092; BR-NB-122, 154; AC-NB-153)', () => {
  const row = (over: Partial<BoardPool>): BoardPool => ({
    id: 'p1', title: 'x', body: 'See My Pay.', at: '2027-02-03T02:00:00Z', year: 2026, month: 11,
    category: { id: 'TEAM_POOL', name: 'Team pool' } as BoardPool['category'], pinned: false, waiting: false, seen: true, type: 'TEAM_POOL', quarter: '2026-Q4', ...over,
  } as BoardPool);

  it('opens the team pool on the month’s quarter and the annual bonus on its year, whatever the year — keeping the Notices tab lit', () => {
    expect(boardPoolLink('t-me', row({ type: 'TEAM_POOL', year: 2025, month: 4, quarter: '2025-Q2' } as Partial<BoardPool>)))
      .toBe('/teachers/t-me/my-compensation/pools?quarter=2025-Q2&from=notices');
    expect(boardPoolLink('t-me', row({ type: 'ANNUAL_BONUS', year: 2026, month: 11 } as Partial<BoardPool>)))
      .toBe('/teachers/t-me/my-compensation/annual-bonus?year=2026&from=notices');
    expect(boardPoolLink('t-me', row({ type: 'ANNUAL_BONUS', year: 2027, month: 6 } as Partial<BoardPool>)))
      .toBe('/teachers/t-me/my-compensation/annual-bonus?year=2027&from=notices');
  });
});
