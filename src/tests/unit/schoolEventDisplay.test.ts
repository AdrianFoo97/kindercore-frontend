import { describe, it, expect } from 'vitest';
import {
  cancelReasonProblem, countdownLabel, eventFormProblem, hhmmOf, isEventDay, longDatesLabel, minuteOf, postponeReasonProblem, remindersLeftLabel,
  shortDatesLabel, timeLabel, timesLabel,
} from '../../pages/schoolEvents/eventDisplay';
import type { EventInput } from '../../api/schoolEvents';

// School events — what the managers' screens say and check, with no React (school-events.md BR-EV-5..8, 26, 27; design
// spec B–E). The form's reasons are word for word the server's (kindercore-backend schoolEvents.logic.ts eventInputProblem,
// pinned by its schoolEvents.logic.test.ts) and in its order, so the first reason the form shows is the one the server
// would give. Every day is a Malaysian 'YYYY-MM-DD' passed in; nothing reads the clock.

const TODAY = '2026-12-01';
/** Sports day on Saturday 12 December, 9 AM to noon, in the Hall, for everyone. */
const ok: EventInput = {
  title: 'Sports day', body: 'Bring hats.', place: 'Hall', firstDay: '2026-12-12', lastDay: '2026-12-12', startMinute: 540, endMinute: 720,
  audience: { everyone: true, branchIds: [], departmentIds: [] }, inChargeTeacherId: null,
};
const adding = { today: TODAY, started: false, datesChanged: true, timesOn: true };
const problem = (over: Partial<EventInput>, opts: Partial<typeof adding> = {}) => eventFormProblem({ ...ok, ...over }, { ...adding, ...opts });
const nobody = { everyone: false, branchIds: [], departmentIds: [] };

describe('School events — why the form can’t be saved yet', () => {
  it('says nothing when the event is complete — with times, only a start, or no times switched on', () => {
    expect(problem({})).toBeNull();
    expect(problem({ endMinute: null })).toBeNull();
    expect(problem({ startMinute: null, endMinute: null, place: null, body: null }, { timesOn: false })).toBeNull();
  });

  it('asks for a name in grey and refuses one over 120 characters in red, saying how long it is now — the server’s words (AC-EV-2)', () => {
    expect(problem({ title: '' })).toEqual({ tone: 'missing', text: 'Add a name.', field: 'title' });
    expect(problem({ title: '   ' })).toEqual({ tone: 'missing', text: 'Add a name.', field: 'title' });
    expect(problem({ title: 'x'.repeat(121) })).toEqual({ tone: 'wrong', text: 'Keep the name to 120 characters (now 121).', field: 'title' });
    expect(problem({ title: ` ${'x'.repeat(120)} ` })).toBeNull();
  });

  it('asks for the date, then the last day, and refuses a last day before the first (AC-EV-2)', () => {
    expect(problem({ firstDay: '', lastDay: '' })).toEqual({ tone: 'missing', text: 'Choose the date.', field: 'dates' });
    expect(problem({ lastDay: '' })).toEqual({ tone: 'missing', text: 'Choose the last day.', field: 'dates' });
    expect(problem({ lastDay: '2026-12-11' })).toEqual({ tone: 'wrong', text: 'The last day can’t be before the first.', field: 'dates' });
    expect(problem({ lastDay: '2026-12-14' })).toBeNull();
  });

  it('asks for a start time once “Set times” is on, never takes an end without a start, and wants the end after the start (AC-EV-2)', () => {
    expect(problem({ startMinute: null, endMinute: null })).toEqual({ tone: 'missing', text: 'Choose a start time.', field: 'times' });
    expect(problem({ startMinute: null, endMinute: null }, { timesOn: false })).toBeNull();
    expect(problem({ startMinute: null, endMinute: 720 })).toEqual({ tone: 'wrong', text: 'Add a start time, or clear the end time.', field: 'times' });
    expect(problem({ endMinute: 540 })).toEqual({ tone: 'wrong', text: 'The end time must be after the start.', field: 'times' });
    expect(problem({ endMinute: 539 })).toEqual({ tone: 'wrong', text: 'The end time must be after the start.', field: 'times' });
  });

  it('refuses a place over 120 characters and details over 5,000, saying how long they are now (AC-EV-2)', () => {
    expect(problem({ place: ` ${'x'.repeat(120)} ` })).toBeNull();
    expect(problem({ place: 'x'.repeat(121) })).toEqual({ tone: 'wrong', text: 'Keep the place to 120 characters (now 121).', field: 'place' });
    expect(problem({ body: 'x'.repeat(5000) })).toBeNull();
    expect(problem({ body: 'x'.repeat(5001) })).toEqual({ tone: 'wrong', text: 'Keep the details to 5,000 characters (now 5,001).', field: 'body' });
  });

  it('asks for a branch or a department when it isn’t for everyone', () => {
    expect(problem({ audience: nobody })).toEqual({ tone: 'missing', text: 'Choose a branch or a department.', field: 'audience' });
    expect(problem({ audience: { ...nobody, departmentIds: ['ACADEMIC'] } })).toBeNull();
  });

  it('refuses a new date before today, but keeps a passed date that wasn’t changed — a Planning event can be renamed (AC-EV-2, AC-EV-6)', () => {
    expect(problem({ firstDay: '2026-11-30', lastDay: '2026-11-30' })).toEqual({ tone: 'wrong', text: 'The date can’t be before today.', field: 'dates' });
    expect(problem({ firstDay: TODAY, lastDay: TODAY })).toBeNull();
    expect(problem({ firstDay: '2026-11-30', lastDay: '2026-11-30' }, { datesChanged: false })).toBeNull();
  });

  it('lets an event on now keep its passed first day, but not end before today (BR-EV-7)', () => {
    const running = { started: true, datesChanged: true };
    expect(problem({ firstDay: '2026-11-30', lastDay: '2026-12-03' }, running)).toBeNull();
    expect(problem({ firstDay: '2026-11-30', lastDay: TODAY }, running)).toBeNull();
    expect(problem({ firstDay: '2026-11-30', lastDay: '2026-11-30' }, running)).toEqual({ tone: 'wrong', text: 'The last day can’t be before today.', field: 'dates' });
  });

  it('gives the first problem only, in the server’s order: name, dates, times, place, details, audience, then a date in the past', () => {
    expect(problem({ title: '', firstDay: '' })?.text).toBe('Add a name.');
    expect(problem({ firstDay: '', lastDay: '', endMinute: 100 })?.text).toBe('Choose the date.');
    expect(problem({ lastDay: '2026-12-11', endMinute: 100 })?.text).toBe('The last day can’t be before the first.');
    expect(problem({ endMinute: 100, place: 'x'.repeat(121) })?.text).toBe('The end time must be after the start.');
    expect(problem({ place: 'x'.repeat(121), body: 'x'.repeat(5001) })?.text).toBe('Keep the place to 120 characters (now 121).');
    expect(problem({ body: 'x'.repeat(5001), audience: nobody })?.text).toBe('Keep the details to 5,000 characters (now 5,001).');
    expect(problem({ audience: nobody, firstDay: '2026-11-30', lastDay: '2026-11-30' })?.text).toBe('Choose a branch or a department.');
  });
});

describe('School events — dates and times in words', () => {
  it('says a time of day with AM and PM, and an event’s times as a range, a start alone, or nothing', () => {
    expect([0, 540, 720, 1439].map(timeLabel)).toEqual(['12:00 AM', '9:00 AM', '12:00 PM', '11:59 PM']);
    expect(timesLabel({ startMinute: 540, endMinute: 720 })).toBe('9:00 AM – 12:00 PM');
    expect(timesLabel({ startMinute: 540, endMinute: null })).toBe('9:00 AM');
    expect(timesLabel({ startMinute: null, endMinute: null })).toBeNull();
  });

  it('turns a time box’s “07:30” into minutes and back, and leaves an empty box empty', () => {
    expect([minuteOf('07:30'), minuteOf('00:00'), minuteOf('23:59')]).toEqual([450, 0, 1439]);
    expect([minuteOf(''), minuteOf('7:30'), minuteOf('noon')]).toEqual([null, null, null]);
    expect([hhmmOf(450), hhmmOf(0), hhmmOf(1439), hhmmOf(null)]).toEqual(['07:30', '00:00', '23:59', '']);
    for (const m of [0, 1, 450, 725, 1439]) expect(minuteOf(hhmmOf(m)), String(m)).toBe(m);
  });

  it('writes dates short — one day, days in a month, across months — with the year only when it isn’t this year', () => {
    expect(shortDatesLabel({ firstDay: '2026-12-12', lastDay: '2026-12-12' }, TODAY)).toBe('Sat 12 Dec');
    expect(shortDatesLabel({ firstDay: '2026-12-11', lastDay: '2026-12-13' }, TODAY)).toBe('Fri 11 – Sun 13 Dec');
    expect(shortDatesLabel({ firstDay: '2026-11-30', lastDay: '2026-12-02' }, TODAY)).toBe('Mon 30 Nov – Wed 2 Dec');
    expect(shortDatesLabel({ firstDay: '2027-01-05', lastDay: '2027-01-05' }, TODAY)).toBe('Tue 5 Jan 2027');
    expect(shortDatesLabel({ firstDay: '2026-12-30', lastDay: '2027-01-02' }, TODAY)).toBe('Wed 30 Dec – Sat 2 Jan 2027');
  });

  it('writes dates in full — one day, days in a month, across months and across years', () => {
    expect(longDatesLabel({ firstDay: '2026-12-12', lastDay: '2026-12-12' })).toBe('Saturday 12 December 2026');
    expect(longDatesLabel({ firstDay: '2026-12-11', lastDay: '2026-12-13' })).toBe('Friday 11 – Sunday 13 December 2026');
    expect(longDatesLabel({ firstDay: '2026-11-30', lastDay: '2026-12-02' })).toBe('Monday 30 November – Wednesday 2 December 2026');
    expect(longDatesLabel({ firstDay: '2026-12-30', lastDay: '2027-01-02' })).toBe('Wednesday 30 December 2026 – Saturday 2 January 2027');
  });

  it('counts down “In 11 days”, “Tomorrow”, “Today”, then “On now · Day 2 of 3” — and nothing once it has ended (BR-EV-27)', () => {
    const oneDay = { firstDay: '2026-12-12', lastDay: '2026-12-12' };
    expect(['2026-12-01', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map(d => countdownLabel(oneDay, d)))
      .toEqual(['In 11 days', 'In 2 days', 'Tomorrow', 'Today', null]);
    const threeDays = { firstDay: '2026-12-11', lastDay: '2026-12-13' };
    expect(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'].map(d => countdownLabel(threeDays, d)))
      .toEqual(['Today', 'On now · Day 2 of 3', 'On now · Day 3 of 3', null]);
    expect(countdownLabel({ firstDay: '2027-01-01', lastDay: '2027-01-01' }, '2026-12-31')).toBe('Tomorrow');
    expect(['2026-12-10', '2026-12-11', '2026-12-13', '2026-12-14'].map(d => isEventDay(threeDays, d))).toEqual([false, true, true, false]);
  });

  it('tells the Confirm dialog which reminders are still to come: both, the day before only, or none (BR-EV-28)', () => {
    const at = (today: string) => remindersLeftLabel('2026-12-12', today);
    expect(at('2026-12-04')).toBe('reminders 7 days and 1 day before'); // 8 days ahead
    expect(at('2026-12-05')).toBe('a reminder the day before'); // 7 days — the confirm bell is today's reminder
    expect(at('2026-12-10')).toBe('a reminder the day before'); // 2 days
    expect(at('2026-12-11')).toBeNull(); // the day before
    expect(at('2026-12-12')).toBeNull(); // the day itself
  });

  it('wants a cancel reason of at most 500 characters once trimmed; a postpone reason may be left out (BR-EV-16, 18)', () => {
    expect(cancelReasonProblem('')).toEqual({ tone: 'missing', text: 'Add a reason.' });
    expect(cancelReasonProblem('   ')).toEqual({ tone: 'missing', text: 'Add a reason.' });
    expect(cancelReasonProblem(` ${'x'.repeat(500)} `)).toBeNull();
    expect(cancelReasonProblem('x'.repeat(501))).toEqual({ tone: 'wrong', text: 'Keep the reason to 500 characters (now 501).' });
    expect(postponeReasonProblem('')).toBeNull();
    expect(postponeReasonProblem('   ')).toBeNull();
    expect(postponeReasonProblem(` ${'x'.repeat(500)} `)).toBeNull();
    expect(postponeReasonProblem('x'.repeat(501))).toEqual({ tone: 'wrong', text: 'Keep the reason to 500 characters (now 501).' });
  });
});
