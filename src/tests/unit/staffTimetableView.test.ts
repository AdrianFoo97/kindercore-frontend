import { describe, it, expect } from 'vitest';
import { blocksOn, classNowOrNext, clashLabels, dayFromParam, hourSpan, offHours, schoolHours, nextUp, nextUpHeading, openingDay, overlaps, sideBySide, teacherLine, timeRange } from '../../pages/timetable/timetableView';

// Staff app → Timetable: the day it opens on and what each row says.

describe('Staff timetable — the day view', () => {
  it('opens on today, or Monday at the weekend', () => {
    expect(openingDay(new Date('2026-11-25T09:00:00'))).toBe(2); // a Wednesday
    expect(openingDay(new Date('2026-11-28T09:00:00'))).toBe(0); // Saturday → Monday
    expect(openingDay(new Date('2026-11-29T09:00:00'))).toBe(0); // Sunday → Monday
  });

  it('opens the day named in the address (?day=0 to 4, Monday first) — anything else opens today', () => {
    // Today is a Friday (4): no wrong reading of the bad values below (NaN, 0, 1, 2.5, 3, 5, -1) can come out as 4 by chance.
    const friday = new Date('2026-12-04T09:00:00');
    expect(dayFromParam('0', friday)).toBe(0);
    expect(dayFromParam('3', friday)).toBe(3);
    expect(dayFromParam('4', friday)).toBe(4);
    for (const raw of [null, '', 'abc', '5', '-1', '2.5', '1e0', ' 3', '3 ', '03', '9']) {
      expect(dayFromParam(raw, friday), `?day=${raw}`).toBe(4);
    }
    // No day in the address at the weekend: Monday, as when the page first opens.
    expect(dayFromParam(null, new Date('2026-12-05T09:00:00'))).toBe(0); // a Saturday
  });

  it('lists one day’s blocks earliest first, with their times', () => {
    const blocks = [{ dayOfWeek: 1, startMinute: 600 }, { dayOfWeek: 0, startMinute: 540 }, { dayOfWeek: 1, startMinute: 510 }];
    expect(blocksOn(blocks, 1)).toEqual([{ dayOfWeek: 1, startMinute: 510 }, { dayOfWeek: 1, startMinute: 600 }]);
    expect(timeRange(540, 90)).toBe('9 AM–10:30 AM');
  });

  it('shows the day as a time grid: whole hours around the blocks', () => {
    expect(hourSpan([{ startMinute: 510, durationMinutes: 60 }, { startMinute: 960, durationMinutes: 30 }])).toEqual({ from: 480, to: 1020 });
    expect(hourSpan([{ startMinute: 540, durationMinutes: 60 }])).toEqual({ from: 540, to: 600 });
  });

  it('spans the branch’s whole opening hours — stretched for any block outside them', () => {
    const lessons = [{ startMinute: 510, durationMinutes: 60 }, { startMinute: 810, durationMinutes: 30 }]; // 8:30 … 2 PM
    expect(hourSpan(lessons, [{ openMinute: 450, closeMinute: 1080 }])).toEqual({ from: 420, to: 1080 }); // open 7:30 AM–6 PM
    expect(hourSpan(lessons, [{ openMinute: 540, closeMinute: 780 }])).toEqual({ from: 480, to: 840 }); // a block before opening still shows
    expect(hourSpan(lessons, [{ openMinute: null, closeMinute: null }])).toEqual({ from: 480, to: 840 });
    // A branch with no opening hours set shows the default day, 7 AM–7 PM
    expect(hourSpan(lessons, [schoolHours({ openMinute: null, closeMinute: null })])).toEqual({ from: 420, to: 1140 });
    expect(schoolHours({ openMinute: 450, closeMinute: 1080 })).toEqual({ openMinute: 450, closeMinute: 1080 });
  });

  it('greys the time outside someone’s working hours — all day when they don’t work that day', () => {
    const span = { from: 420, to: 1140 }; // 7 AM–7 PM
    const work = { startMinute: 480, endMinute: 1020, days: [0, 1, 2, 3] }; // 8 AM–5 PM, Mon–Thu
    expect(offHours(0, work, span)).toEqual([{ from: 420, to: 480 }, { from: 1020, to: 1140 }]);
    expect(offHours(4, work, span)).toEqual([span]); // Friday: not a working day
    expect(offHours(0, { ...work, days: [] }, span)).toEqual([{ from: 420, to: 480 }, { from: 1020, to: 1140 }]); // no days set = every day
    expect(offHours(0, { startMinute: null, endMinute: null, days: [] }, span)).toEqual([]); // hours not set → nothing greyed
    expect(offHours(0, { ...work, startMinute: 420, endMinute: 1140 }, span)).toEqual([]); // works the whole span
  });

  it('puts overlapping blocks side by side, and the rest full width', () => {
    const blocks = [
      { startMinute: 540, durationMinutes: 60 }, // 9–10, overlaps the next
      { startMinute: 570, durationMinutes: 60 }, // 9:30–10:30
      { startMinute: 630, durationMinutes: 30 }, // 10:30–11 — touches, doesn't overlap
      { startMinute: 600, durationMinutes: 15 }, // 10–10:15 — reuses the first column
    ];
    expect(sideBySide(blocks)).toEqual([{ lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 0, lanes: 1 }, { lane: 0, lanes: 2 }]);
  });

  it('gives three blocks at the same time three columns — and a chain of overlaps shares one set of columns', () => {
    const same = { startMinute: 540, durationMinutes: 60 };
    expect(sideBySide([same, same, same])).toEqual([{ lane: 0, lanes: 3 }, { lane: 1, lanes: 3 }, { lane: 2, lanes: 3 }]);
    // 9–10 overlaps 9:30–10:30, which overlaps 10–11 (9–10 and 10–11 only touch): two columns for all three, listed in any order
    const chain = [{ startMinute: 600, durationMinutes: 60 }, { startMinute: 540, durationMinutes: 60 }, { startMinute: 570, durationMinutes: 60 }];
    expect(sideBySide(chain)).toEqual([{ lane: 0, lanes: 2 }, { lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }]);
  });

  it('counts two blocks as clashing when they overlap by a minute or more — one ending as the other starts doesn’t clash (BR-PTASK-8)', () => {
    const science = { startMinute: 570, durationMinutes: 60 }; // 9:30–10:30
    expect(overlaps(science, { startMinute: 600, durationMinutes: 45 })).toBe(true); // 10–10:45 (AC-PTASK-3)
    expect(overlaps(science, { startMinute: 630, durationMinutes: 30 })).toBe(false); // 10:30–11 (AC-PTASK-4)
    expect(overlaps(science, { startMinute: 540, durationMinutes: 30 })).toBe(false); // 9–9:30 ends as it starts
    expect(overlaps(science, { startMinute: 629, durationMinutes: 30 })).toBe(true); // one minute
    expect(overlaps(science, { startMinute: 480, durationMinutes: 240 })).toBe(true); // covers it
    expect(overlaps(science, science)).toBe(true);
  });

  it('names what each personal task clashes with, in order — school blocks are never asked (AC-PTASK-5, 6)', () => {
    const items = [
      { startMinute: 750, durationMinutes: 30, label: 'Lunch Break', personal: false }, // 12:30–1
      { startMinute: 765, durationMinutes: 30, label: 'Call parents', personal: true }, // 12:45–1:15
      { startMinute: 840, durationMinutes: 60, label: 'Mark workbooks', personal: true }, // 2–3
      { startMinute: 870, durationMinutes: 60, label: 'Plan art', personal: true }, // 2:30–3:30
      { startMinute: 1020, durationMinutes: 30, label: 'Tidy room', personal: true }, // 5–5:30, alone
    ];
    expect(clashLabels(items, x => x.personal)).toEqual([undefined, ['Lunch Break'], ['Plan art'], ['Mark workbooks'], []]);
  });

  it('a branch open 7:30 AM–6 PM and a teacher working 8 AM–5 PM Mon–Thu: the grid runs 7 AM–6 PM, 7–8 and 5–6 grey; Friday all grey', () => {
    const span = hourSpan([{ startMinute: 540, durationMinutes: 60 }], [schoolHours({ openMinute: 450, closeMinute: 1080 })]);
    expect(span).toEqual({ from: 420, to: 1080 });
    const work = { startMinute: 480, endMinute: 1020, days: [0, 1, 2, 3] };
    expect(offHours(0, work, span)).toEqual([{ from: 420, to: 480 }, { from: 1020, to: 1080 }]);
    expect(offHours(4, work, span)).toEqual([span]);
  });

  it('greys only the hours the grid shows — working hours running past it are cut to it', () => {
    const span = { from: 420, to: 1140 }; // 7 AM–7 PM
    expect(offHours(0, { startMinute: 360, endMinute: 1020, days: [] }, span)).toEqual([{ from: 1020, to: 1140 }]); // starts at 6 AM: no grey in the morning
    expect(offHours(0, { startMinute: 480, endMinute: 1260, days: [] }, span)).toEqual([{ from: 420, to: 480 }]); // works till 9 PM: no grey in the evening
  });

  describe('Home → Next up', () => {
    // A week: Monday 9–10 Math, 10:30–11:30 English; Wednesday 8:30–9 Circle time.
    const week = [
      { dayOfWeek: 0, startMinute: 630, durationMinutes: 60, title: 'English' },
      { dayOfWeek: 0, startMinute: 540, durationMinutes: 60, title: 'Math' },
      { dayOfWeek: 2, startMinute: 510, durationMinutes: 30, title: 'Circle time' },
    ];
    const at = (iso: string) => new Date(iso);
    const title = (d: Date) => { const n = nextUp(week, d); return n && [n.block.title, n.when, n.then?.title ?? null, nextUpHeading(n, d)]; };

    it('shows what’s on now, until when, and what follows', () => {
      expect(title(at('2026-11-30T09:15:00'))).toEqual(['Math', 'now', 'English', 'Now · until 10 AM']); // a Monday
    });

    it('between blocks, shows the next one today', () => {
      expect(title(at('2026-11-30T10:05:00'))).toEqual(['English', 'today', null, 'Next · 10:30 AM']);
    });

    it('after the last block, or at the weekend, shows the next school day’s first block', () => {
      expect(title(at('2026-11-30T12:00:00'))).toEqual(['Circle time', 'later', null, 'Wednesday · 8:30 AM']); // Monday afternoon → Wednesday
      expect(title(at('2026-12-01T18:00:00'))).toEqual(['Circle time', 'later', null, 'Tomorrow · 8:30 AM']); // Tuesday evening
      expect(title(at('2026-12-05T10:00:00'))).toEqual(['Math', 'later', null, 'Monday · 9 AM']); // Saturday
      expect(nextUp([], at('2026-11-30T09:00:00'))).toBeNull();
    });

    it('on Tuesday at 9:15 with blocks 9–10 and 10:30–11: “Now · until 10 AM” then the 10:30 one; at 10:10 “Next · 10:30 AM”', () => {
      const tuesday = [{ dayOfWeek: 1, startMinute: 540, durationMinutes: 60, title: 'Math' }, { dayOfWeek: 1, startMinute: 630, durationMinutes: 30, title: 'Art' }];
      const now = nextUp(tuesday, at('2026-12-01T09:15:00'))!;
      expect([nextUpHeading(now, at('2026-12-01T09:15:00')), now.then?.title, now.then?.startMinute]).toEqual(['Now · until 10 AM', 'Art', 630]);
      expect(nextUpHeading(nextUp(tuesday, at('2026-12-01T10:10:00'))!, at('2026-12-01T10:10:00'))).toBe('Next · 10:30 AM');
    });

    it('“Then” is the next block still to start — an overlapping one already under way is skipped', () => {
      const overlap = [
        { dayOfWeek: 0, startMinute: 540, durationMinutes: 120, title: 'Math' }, // 9–11
        { dayOfWeek: 0, startMinute: 570, durationMinutes: 30, title: 'Circle time' }, // 9:30–10, already on at 9:45
        { dayOfWeek: 0, startMinute: 660, durationMinutes: 30, title: 'Art' }, // 11–11:30
      ];
      const n = nextUp(overlap, at('2026-11-30T09:45:00'))!;
      expect([n.block.title, n.when, n.then?.title]).toEqual(['Math', 'now', 'Art']);
    });

    it('a block is “now” from its first minute until it ends — the last one of the day has nothing after it', () => {
      expect(title(at('2026-11-30T09:00:00'))).toEqual(['Math', 'now', 'English', 'Now · until 10 AM']); // the minute it starts
      expect(title(at('2026-11-30T10:00:00'))).toEqual(['English', 'today', null, 'Next · 10:30 AM']); // the minute it ends: on to the next
      expect(title(at('2026-11-30T11:00:00'))).toEqual(['English', 'now', null, 'Now · until 11:30 AM']); // the day’s last block
      expect(title(at('2026-11-30T11:30:00'))).toEqual(['Circle time', 'later', null, 'Wednesday · 8:30 AM']);
    });

    it('on a day with nothing, on Friday evening, or on Sunday, finds the next school day — Sunday calls Monday “tomorrow”', () => {
      expect(title(at('2026-12-01T08:00:00'))).toEqual(['Circle time', 'later', null, 'Tomorrow · 8:30 AM']); // Tuesday has nothing
      expect(title(at('2026-12-04T18:00:00'))).toEqual(['Math', 'later', null, 'Monday · 9 AM']); // Friday evening → next week
      expect(title(at('2026-12-06T10:00:00'))).toEqual(['Math', 'later', null, 'Tomorrow · 9 AM']); // Sunday
    });
  });

  it('opens By class on the class taught now, else the next lesson’s, over a weekend Monday’s first — never a task, or a class the picker doesn’t offer (AC-PLAN-96, 97)', () => {
    const b = (dayOfWeek: number, startMinute: number, classId: string | null, kind = 'lesson') => ({ dayOfWeek, startMinute, durationMinutes: 60, classId, kind });
    const OFFERED = ['tulip', 'rose', 'daisy'];
    // Monday: Daisy 8–9. Tuesday: Tulip 9–10, lunch duty 12–1, Rose 2–3. Friday: a class with no published timetable.
    const week = [b(1, 840, 'rose'), b(1, 720, null, 'task'), b(1, 540, 'tulip'), b(0, 480, 'daisy'), b(4, 540, 'orchid')];
    const opensOn = (iso: string, blocks = week, offered = OFFERED) => classNowOrNext(blocks, offered, new Date(iso));
    expect(opensOn('2026-12-01T09:00:00'), 'its first minute').toBe('tulip'); // a Tuesday
    expect(opensOn('2026-12-01T09:59:00'), 'its last minute').toBe('tulip');
    expect(opensOn('2026-12-01T10:00:00'), 'between lessons').toBe('rose');
    expect(opensOn('2026-12-01T12:30:00'), 'on lunch duty').toBe('rose');
    expect(opensOn('2026-12-01T15:00:00'), 'after the last lesson, Friday’s class passed over').toBe('daisy');
    expect(opensOn('2026-12-05T10:00:00'), 'Saturday').toBe('daisy');
    expect(opensOn('2026-12-06T10:00:00'), 'Sunday').toBe('daisy');
    // A task for a class isn't teaching it.
    expect(opensOn('2026-12-01T09:15:00', [b(1, 540, 'tulip', 'task'), b(1, 660, 'rose')])).toBe('rose');
    for (const [blocks, offered] of [[[], OFFERED], [[b(1, 720, null, 'task')], OFFERED], [[b(1, 540, null)], OFFERED], [week, []]] as [typeof week, string[]][]) {
      expect(opensOn('2026-12-01T09:15:00', blocks, offered)).toBeNull();
    }
  });

  it('never leaves a class lesson’s teacher blank — an unnamed one says so', () => {
    expect(teacherLine(['Amy', 'Ben'])).toBe('Amy, Ben');
    expect(teacherLine([])).toBe('Teacher to be confirmed');
  });
});
