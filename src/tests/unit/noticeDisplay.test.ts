import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  audienceLabel, boardGroups, counterLabel, dateLabel, dateTimeLabel, dayLabel, defaultShowUntil, formProblem, noticeAttachmentRules,
  noticeFilesProblem, plural, showDaysProblem, whenLabel,
} from '../../pages/staffNotices/noticeDisplay';
import type { BoardItem, NoticeInput } from '../../api/staffNotices';
import { malaysiaDay, todayInMalaysia } from '../../utils/malaysiaDate';
import { fileStem } from '../../api/client';

// Staff noticeboard (requirement staff-noticeboard.md) — what the screens check and say, with no React. The form's reasons
// are word for word the server's (kindercore-backend staffNotices.logic.ts, pinned by its staffNotices.logic.test.ts with
// the same sentences), so the form never says one thing and the server another. Every day is the Malaysian day:
// Malaysian midnight is 16:00 UTC the evening before.

const ok: NoticeInput = {
  title: 'New pick-up procedure', body: 'From 5 January parents collect at gate B.', audience: { everyone: true, branchIds: [], departmentIds: [] },
  pinned: false, asksConfirm: false, showUntil: '2026-12-31',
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

const notice = (id: string, over: Partial<Extract<BoardItem, { type: 'NOTICE' }>> = {}): BoardItem => ({
  type: 'NOTICE', id, title: id, preview: '', at: '2026-12-01T02:00:00Z', postedByName: 'Pat', editedAt: null, showUntil: null,
  pinned: false, asksConfirm: false, seen: false, confirmed: false, waiting: false, attachmentCount: 0, counts: null, ...over,
});
const news = (id: string): BoardItem => ({ type: 'SCHOOL_NEWS', id, title: id, body: '', at: '2026-12-01T02:00:00Z', pinned: false, waiting: false, seen: false });

describe('Staff notices — the board in groups', () => {
  it('puts notices waiting for my confirmation first, then pinned ones, then the rest with school news — keeping the server’s order in each (AC-NB-13)', () => {
    const groups = boardGroups([
      notice('plain-new'), notice('pinned', { pinned: true }), news('news'), notice('waiting', { waiting: true, asksConfirm: true }),
      notice('waiting-and-pinned', { waiting: true, pinned: true }), notice('plain-old'),
    ]);
    expect(groups.map(g => [g.key, g.label, g.items.map(i => i.id)])).toEqual([
      ['confirm', 'To confirm', ['waiting', 'waiting-and-pinned']],
      ['pinned', 'Pinned', ['pinned']],
      ['latest', 'Latest', ['plain-new', 'news', 'plain-old']],
    ]);
  });

  it('heads the list only when there is more than one group, and leaves out empty groups', () => {
    expect(boardGroups([notice('a'), news('b')]).map(g => [g.key, g.label])).toEqual([['latest', '']]);
    expect(boardGroups([notice('a', { pinned: true })]).map(g => [g.key, g.label])).toEqual([['pinned', 'Pinned']]);
    expect(boardGroups([])).toEqual([]);
  });
});

describe('Staff notices — the other words on the screens', () => {
  it('takes “Show new notices for” only as a whole number of days from 1 to 365, with the server’s reason (AC-NB-28)', () => {
    for (const fine of ['1', '30', '365', ' 14 ']) expect(showDaysProblem(fine), fine).toBeNull();
    expect(showDaysProblem('0')).toBe('Use 1 to 365 days.');
    expect(showDaysProblem('366')).toBe('Use 1 to 365 days.');
    expect(showDaysProblem('-5')).toBe('Use 1 to 365 days.');
    expect(showDaysProblem('2.5')).toBe('Use a whole number of days.');
    expect(showDaysProblem('')).toBe('Enter a number of days.');
    expect(showDaysProblem('   ')).toBe('Enter a number of days.');
    expect(showDaysProblem('ten')).toBe('Enter a number of days.');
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
    // The picker offers only what's left, and says the rule.
    const rules = noticeAttachmentRules(2);
    expect(rules.max).toBe(3);
    expect(rules.hint).toBe('Up to 5 photos or PDFs, 10 MB each.');
    expect(rules.problem(Array(4).fill(photo))).toBe('5 files at most.');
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
