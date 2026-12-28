import { describe, it, expect } from 'vitest';
import { MIN_FREE_MINUTES, PLAN_MAX_MINUTES, TALL_FREE_MINUTES, columnTime, dayAgenda, durationText, shortRange } from '../../pages/timetable/dayAgenda.js';

// Staff app → Timetable on a phone → the Planner (the list; user's mock-ups, 2026-12-27 / 28): one day as an agenda — every block in
// start-time order, the free time inside their working hours between them (only 15 min or more), and the end of the day
// last. Pure logic; the screen has its own tests (staffTimetableList.test.tsx).

const at = (h: number, m = 0) => h * 60 + m;
const block = (name: string, start: number, minutes: number) => ({ name, startMinute: start, durationMinutes: minutes });
type B = ReturnType<typeof block>;
/** The rows as words: "8:00 Science", "9:00 free 60", "5:00 end". */
const said = (items: B[], work: { from: number; to: number } | null) => dayAgenda(items, work).map(r => {
  const t = `${Math.floor(r.startMinute / 60)}:${String(r.startMinute % 60).padStart(2, '0')}`;
  return r.kind === 'item' ? `${t} ${r.item.name}` : r.kind === 'free' ? `${t} free ${r.durationMinutes}` : `${t} end`;
});
const WORK = { from: at(8), to: at(17) };

describe('Timetable list — the day’s rows', () => {
  it('lists the blocks by start time with the free time between them inside working hours, and the end of the day last', () => {
    expect(said([block('Lunch', at(12), 30), block('Science', at(8), 60), block('Maths', at(10), 60)], WORK)).toEqual([
      '8:00 Science', '9:00 free 60', '10:00 Maths', '11:00 free 60', '12:00 Lunch', '12:30 free 270', '17:00 end',
    ]);
  });

  it('shows free time only inside working hours — never before they start or after they finish — while blocks outside them still show', () => {
    expect(said([block('Early duty', at(7, 30), 30), block('Science', at(9), 60), block('Late meeting', at(17, 30), 30)], WORK)).toEqual([
      '7:30 Early duty', '8:00 free 60', '9:00 Science', '10:00 free 420', '17:30 Late meeting', '18:00 end',
    ]);
  });

  it('shows free time of 15 minutes, never 14 — the shortest worth planning', () => {
    expect(MIN_FREE_MINUTES).toBe(15);
    expect(said([block('Science', at(8), 60), block('Maths', at(9, 15), 465)], WORK)).toEqual(['8:00 Science', '9:00 free 15', '9:15 Maths', '17:00 end']);
    expect(said([block('Science', at(8), 60), block('Maths', at(9, 14), 466)], WORK)).toEqual(['8:00 Science', '9:14 Maths', '17:00 end']);
    // At the start and the end of the day too.
    expect(said([block('Science', at(8, 14), 60), block('Maths', at(9, 14), 452)], WORK)).toEqual(['8:14 Science', '9:14 Maths', '17:00 end']);
    expect(said([block('Science', at(8), 525)], WORK)).toEqual(['8:00 Science', '16:45 free 15', '17:00 end']);
  });

  it('keeps an hour as the line between the tall box and the slim row, and as the longest task a free time’s “Add task” opens', () => {
    expect([TALL_FREE_MINUTES, PLAN_MAX_MINUTES]).toEqual([60, 60]);
  });

  it('follows overlapping blocks one after another by start — the free time counted from the later end — and keeps the given order for two at the same time', () => {
    expect(said([
      block('Assembly', at(9), 30), block('Science', at(8), 120), block('Duty', at(9), 15), block('Maths', at(11), 60),
    ], WORK)).toEqual(['8:00 Science', '9:00 Assembly', '9:00 Duty', '10:00 free 60', '11:00 Maths', '12:00 free 300', '17:00 end']);
  });

  it('shows the whole working day as free time when nothing is planned, and nothing but the blocks for a class or a day off', () => {
    expect(said([], WORK)).toEqual(['8:00 free 540', '17:00 end']);
    expect(said([block('Science', at(9), 60), block('Art', at(14), 60)], null)).toEqual(['9:00 Science', '14:00 Art', '15:00 end']);
    expect(said([], null)).toEqual([]);
    // Hours that make no sense (end not after start) give no free time.
    expect(said([block('Science', at(9), 60)], { from: at(17), to: at(8) })).toEqual(['9:00 Science', '10:00 end']);
  });

  it('ends the day at the later of the last block’s end and the end of work', () => {
    expect(said([block('Science', at(8), 60)], { from: at(8), to: at(9) })).toEqual(['8:00 Science', '9:00 end']);
    expect(said([block('Meeting', at(16, 30), 90)], WORK)).toEqual(['8:00 free 510', '16:30 Meeting', '18:00 end']);
  });
});

describe('Timetable list — the words', () => {
  it('says lengths as “30 min”, “1 hour”, “1 hour 30 min” and “2 hours”', () => {
    expect([15, 30, 60, 90, 120, 135].map(durationText)).toEqual(['15 min', '30 min', '1 hour', '1 hour 30 min', '2 hours', '2 hours 15 min']);
  });

  it('writes the time column as “8:30” over “AM”, noon as 12 PM and midnight as 12 AM', () => {
    expect([at(8, 30), at(12), at(0), at(13, 5)].map(columnTime)).toEqual([
      { hm: '8:30', half: 'AM' }, { hm: '12:00', half: 'PM' }, { hm: '12:00', half: 'AM' }, { hm: '1:05', half: 'PM' },
    ]);
  });

  it('writes a block’s time as “8:30–9:30 AM”, whole hours without “:00”, and both halves across noon', () => {
    expect(shortRange(at(8, 30), 60)).toBe('8:30–9:30 AM');
    expect(shortRange(at(9), 60)).toBe('9–10 AM');
    expect(shortRange(at(11, 30), 60)).toBe('11:30 AM–12:30 PM');
    expect(shortRange(at(14), 45)).toBe('2–2:45 PM');
  });
});
