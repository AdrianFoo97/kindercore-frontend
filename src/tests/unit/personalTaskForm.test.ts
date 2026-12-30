import { describe, it, expect } from 'vitest';
import {
  allowedHours, clashLines, draftProblems, hoursHint, isOffDay, isValid, offDaysText, outsideHours, outsideTheirHoursText,
  type TaskDraft, type WorkHours,
} from '../../pages/timetable/personalTaskForm';

// Staff app → Timetable → the personal-task form's rules (personal-tasks.md BR-PTASK-1 to 3, 8, 10, 11, 16, 27): what's wrong
// beside each field — grey when still to fill in, red when it must be fixed — the hours said before typing, the days off,
// the mark on a task HR's change left outside, and what a task clashes with. The server checks the same rules
// (backend personalTasks.parity.test.ts runs both side by side). Days are 0 = Monday … 4 = Friday.

const at = (h: number, m = 0) => h * 60 + m;
const NINE_TO_FIVE: WorkHours = { startMinute: at(8), endMinute: at(17), days: [] };
const MON_TO_THU: WorkHours = { startMinute: at(8), endMinute: at(17), days: [0, 1, 2, 3] };
const NOTHING_SET: WorkHours = { startMinute: null, endMinute: null, days: [] };
/** "Prepare art materials", Wednesday 2–3 PM. */
const draft = (over: Partial<TaskDraft> = {}): TaskDraft => ({ title: 'Prepare art materials', dayOfWeek: 2, startMinute: at(14), endMinute: at(15), ...over });
const problems = (over: Partial<TaskDraft> = {}, work = NINE_TO_FIVE, others = 0, touched = true) => draftProblems(draft(over), work, others, touched);

describe('Personal-task form — what’s wrong, beside its field (AC-PTASK-2)', () => {
  it('has nothing to say about a valid task', () => {
    expect(problems()).toEqual({});
    expect(isValid(problems())).toBe(true);
    expect(problems({ title: 'x'.repeat(80) })).toEqual({});
    expect(problems({ endMinute: at(14, 15) })).toEqual({}); // 15 minutes, the shortest (user, 2026-12-30)
  });

  it('asks for a title only once one was typed and cleared (grey), and says a title of 81 is too long (red)', () => {
    expect(problems({ title: '' }, NINE_TO_FIVE, 0, false)).toEqual({}); // a new form: no nagging yet
    expect(problems({ title: '  ' }).title).toEqual({ tone: 'missing', text: 'Add a title.' });
    expect(problems({ title: 'x'.repeat(81) }).title).toEqual({ tone: 'wrong', text: 'Keep it to 80 characters — it’s 81.' });
  });

  it('says an end at or before the start, under 15 minutes, or off the 5-minute steps is wrong — and asks for a missing time', () => {
    const time = (over: Partial<TaskDraft>) => problems(over).time;
    expect(time({ endMinute: at(13) })).toEqual({ tone: 'wrong', text: 'Ends before it starts.' });
    expect(time({ endMinute: at(14) })).toEqual({ tone: 'wrong', text: 'Ends when it starts.' });
    expect(time({ endMinute: at(14, 4) })).toEqual({ tone: 'wrong', text: 'Make it at least 15 minutes.' });
    expect(time({ endMinute: at(14, 10) })).toEqual({ tone: 'wrong', text: 'Make it at least 15 minutes.' });
    expect(time({ startMinute: at(14, 2), endMinute: at(15, 2) })).toEqual({ tone: 'wrong', text: 'Use 5-minute steps, like 10:00 or 10:05.' });
    expect(time({ startMinute: null })).toEqual({ tone: 'missing', text: 'Choose a start time.' });
    expect(time({ endMinute: null })).toEqual({ tone: 'missing', text: 'Choose an end time.' });
  });

  it('draws the shortest task at 15 minutes — 14 minutes is wrong, 15 minutes is fine (user, 2026-12-30)', () => {
    expect(problems({ endMinute: at(14, 14) }).time).toEqual({ tone: 'wrong', text: 'Make it at least 15 minutes.' });
    expect(isValid(problems({ endMinute: at(14, 14) }))).toBe(false);
    expect(problems({ endMinute: at(14, 15) })).toEqual({});
    expect(problems({ endMinute: at(14, 20) })).toEqual({});
  });

  it('never changes what was typed', () => {
    const typed = draft({ title: ` ${'x'.repeat(90)}`, dayOfWeek: 4, startMinute: at(7, 2), endMinute: at(6) });
    const copy = structuredClone(typed);
    expect(isValid(draftProblems(typed, MON_TO_THU, 25, true))).toBe(false);
    expect(typed).toEqual(copy);
  });
});

describe('Personal-task form — inside working hours, on a working day (AC-PTASK-7, 30)', () => {
  it('with 8 AM–5 PM, names the hour passed: “Ends after your hours (5 PM).”, “Starts before your hours (8 AM).”, both: “Outside your hours, 8 AM–5 PM.”', () => {
    expect(problems({ dayOfWeek: 3, startMinute: at(16, 30), endMinute: at(17, 30) }, MON_TO_THU).time).toEqual({ tone: 'wrong', text: 'Ends after your hours (5 PM).' });
    expect(problems({ dayOfWeek: 3, startMinute: at(7, 30), endMinute: at(8, 30) }, MON_TO_THU).time).toEqual({ tone: 'wrong', text: 'Starts before your hours (8 AM).' });
    expect(problems({ startMinute: at(7), endMinute: at(18) }).time).toEqual({ tone: 'wrong', text: 'Outside your hours, 8 AM–5 PM.' });
    expect(problems({ dayOfWeek: 3, startMinute: at(16), endMinute: at(17) }, MON_TO_THU)).toEqual({}); // 4–5 PM on Thursday saves
  });

  it('with no hours set, allows 7 AM–7 PM and names the school day when outside it', () => {
    expect(problems({ startMinute: at(7), endMinute: at(19) }, NOTHING_SET)).toEqual({});
    expect(problems({ startMinute: at(6, 30), endMinute: at(7, 30) }, NOTHING_SET).time).toEqual({ tone: 'wrong', text: 'Starts before the school day (7 AM).' });
    expect(problems({ startMinute: at(18, 30), endMinute: at(19, 30) }, NOTHING_SET).time).toEqual({ tone: 'wrong', text: 'Ends after the school day (7 PM).' });
  });

  it('with working days Monday to Wednesday, a saved Thursday task is red “You don’t work on Thursdays any more.”; with no days set every weekday is fine', () => {
    const monToWed = { ...NOTHING_SET, days: [0, 1, 2] };
    expect(problems({ dayOfWeek: 0, startMinute: at(9), endMinute: at(10) }, monToWed)).toEqual({});
    expect(problems({ dayOfWeek: 3 }, monToWed).day).toEqual({ tone: 'wrong', text: 'You don’t work on Thursdays any more.' });
    for (const day of [0, 1, 2, 3, 4]) expect(problems({ dayOfWeek: day }), `day ${day}`).toEqual({});
  });

  it('asks for a day (grey) when none is chosen — as when Add is pressed on a day off (AC-PTASK-32)', () => {
    expect(problems({ dayOfWeek: null }, MON_TO_THU).day).toEqual({ tone: 'missing', text: 'Choose a day.' });
    expect(isValid(problems({ dayOfWeek: null }, MON_TO_THU))).toBe(false);
    expect(isValid(problems({ dayOfWeek: 3 }, MON_TO_THU))).toBe(true); // picking Thursday turns it on
  });

  it('after HR ends the day at 3 PM, the saved 4–5 PM task says “Ends after your hours (3 PM).”, and fits at 2–3 PM (AC-PTASK-31)', () => {
    const shortened = { ...NINE_TO_FIVE, endMinute: at(15) };
    expect(problems({ startMinute: at(16), endMinute: at(17) }, shortened).time).toEqual({ tone: 'wrong', text: 'Ends after your hours (3 PM).' });
    expect(problems({ startMinute: at(14), endMinute: at(15) }, shortened)).toEqual({});
  });

  it('says the hours before they type: “Your hours: 8:30 AM–5:30 PM.”, or “Any time 7 AM–7 PM.” with none set or an end not after the start', () => {
    expect(hoursHint({ startMinute: at(8, 30), endMinute: at(17, 30), days: [] })).toBe('Your hours: 8:30 AM–5:30 PM.');
    expect(hoursHint(NINE_TO_FIVE)).toBe('Your hours: 8 AM–5 PM.');
    for (const w of [NOTHING_SET, { ...NINE_TO_FIVE, endMinute: null }, { ...NINE_TO_FIVE, startMinute: null }, { ...NINE_TO_FIVE, endMinute: at(8) }]) {
      expect(hoursHint(w), JSON.stringify(w)).toBe('Any time 7 AM–7 PM.');
      expect(allowedHours(w)).toEqual({ startMinute: at(7), endMinute: at(19) });
    }
  });

  it('names the days they don’t work under the day choice: one, two, or three — nothing when they work every weekday (BR-PTASK-11 c)', () => {
    expect(offDaysText(MON_TO_THU)).toBe('You don’t work on Fridays.');
    expect(offDaysText({ ...NOTHING_SET, days: [0, 1, 3] })).toBe('You don’t work on Wednesdays or Fridays.');
    expect(offDaysText({ ...NOTHING_SET, days: [1, 3] })).toBe('You don’t work on Mondays, Wednesdays or Fridays.');
    expect(offDaysText(NINE_TO_FIVE)).toBeNull(); // no days set = every day
    expect(offDaysText({ ...NOTHING_SET, days: [0, 1, 2, 3, 4] })).toBeNull();
    expect([0, 1, 2, 3, 4].map(d => isOffDay(MON_TO_THU, d))).toEqual([false, false, false, false, true]);
    expect([0, 1, 2, 3, 4].map(d => isOffDay(NINE_TO_FIVE, d))).toEqual([false, false, false, false, false]);
  });
});

describe('Personal-task form — at most 20 a day (AC-PTASK-14)', () => {
  it('turns Save off on a Tuesday that already has 20, naming it — 19 others still leave room', () => {
    expect(problems({ dayOfWeek: 1 }, NINE_TO_FIVE, 20).day).toEqual({ tone: 'wrong', text: 'Tuesday already has 20 tasks, the most for a day.' });
    expect(problems({ dayOfWeek: 1 }, NINE_TO_FIVE, 19)).toEqual({});
  });
});

describe('Personal-task form — a saved task outside their hours (BR-PTASK-27, AC-PTASK-31)', () => {
  const task = (over: Partial<{ dayOfWeek: number; startMinute: number; durationMinutes: number }> = {}) => ({ dayOfWeek: 2, startMinute: at(16), durationMinutes: 60, ...over });

  it('marks a task that no longer fits — later than the hours, earlier, or on a day taken away — and not one that fits', () => {
    expect(outsideHours(task(), NINE_TO_FIVE)).toBe(false); // 4–5 PM inside 8–5
    expect(outsideHours(task(), { ...NINE_TO_FIVE, endMinute: at(15) })).toBe(true);
    expect(outsideHours(task({ startMinute: at(7, 30) }), NINE_TO_FIVE)).toBe(true);
    expect(outsideHours(task(), { ...NINE_TO_FIVE, days: [0, 1, 3, 4] })).toBe(true);
    expect(outsideHours(task({ startMinute: at(18) }), NOTHING_SET)).toBe(false); // 6–7 PM, no hours set
  });

  it('tells their manager why it’s marked: “They don’t work on Wednesdays any more.” / “Outside their working hours (8 AM–3 PM).” / “Outside 7 AM–7 PM.”', () => {
    expect(outsideTheirHoursText(task(), { ...NINE_TO_FIVE, days: [0, 1, 3, 4] })).toBe('They don’t work on Wednesdays any more.');
    expect(outsideTheirHoursText(task(), { ...NINE_TO_FIVE, endMinute: at(15) })).toBe('Outside their working hours (8 AM–3 PM).');
    expect(outsideTheirHoursText(task({ startMinute: at(6, 30) }), NOTHING_SET)).toBe('Outside 7 AM–7 PM.');
    expect(outsideTheirHoursText(task(), NINE_TO_FIVE)).toBeNull();
  });
});

describe('Personal-task form — what it clashes with (AC-PTASK-3 to 6)', () => {
  const day = [
    { startMinute: at(9, 30), durationMinutes: 60, label: 'Science · N1' },
    { startMinute: at(12, 30), durationMinutes: 30, label: 'Lunch Break' },
    { startMinute: at(14), durationMinutes: 60, label: 'Mark workbooks' },
  ];

  it('names Science · N1 with its time for 10–10:45 AM, and nothing for 10:30–11 AM (touching isn’t a clash)', () => {
    expect(clashLines(draft({ startMinute: at(10), endMinute: at(10, 45) }), day)).toEqual(['Science · N1, 9:30 AM–10:30 AM']);
    expect(clashLines(draft({ startMinute: at(10, 30), endMinute: at(11) }), day)).toEqual([]);
  });

  it('names the striped Lunch Break and their own task, in time order, for one task across both', () => {
    expect(clashLines(draft({ startMinute: at(12, 45), endMinute: at(13, 15) }), day)).toEqual(['Lunch Break, 12:30 PM–1 PM']);
    expect(clashLines(draft({ startMinute: at(9), endMinute: at(15) }), [...day].reverse())).toEqual([
      'Science · N1, 9:30 AM–10:30 AM', 'Lunch Break, 12:30 PM–1 PM', 'Mark workbooks, 2 PM–3 PM',
    ]);
  });

  it('names nothing until both times make sense', () => {
    expect(clashLines(draft({ startMinute: null, endMinute: at(11) }), day)).toEqual([]);
    expect(clashLines(draft({ startMinute: at(10), endMinute: null }), day)).toEqual([]);
    expect(clashLines(draft({ startMinute: at(11), endMinute: at(9) }), day)).toEqual([]);
  });
});
