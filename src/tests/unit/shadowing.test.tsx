import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  MAX_SHADOWED_NOTE, halfSavedText, namesInWords, samePeople, shadowEmpty, shadowItems, shadowLine, shadowedByLine, shadowersOf,
  shadowingOptions, shadowsOf, teachesWithYou, type ShadowPerson,
} from '../../pages/timetable/shadowing';
import { MAX_SHADOWED, type MyTimetableBlock, type ShadowLesson, type ShadowingRow } from '../../api/staffTimetable';

// Shadowing (operations-planner.md §14; ADR 0079; UI-CONVENTIONS §5 "Shadowing"): the words and small rules the Timetable,
// the staff record and the Planner share, and the picker's cap of 3 (MultiSearchSelect's `max`).

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: MultiSearchSelect } = await import('../../components/common/MultiSearchSelect.js');

const ROWS: ShadowingRow[] = [
  { teacherId: 'a1', shadowed: [{ teacherId: 'b1', addedByName: 'HR', addedAt: '2026-12-30T00:00:00Z' }, { teacherId: 'b2', addedByName: 'HR', addedAt: '2026-12-30T00:00:00Z' }] },
  { teacherId: 'a2', shadowed: [{ teacherId: 'b1', addedByName: 'HR', addedAt: '2026-12-30T00:00:00Z' }] },
];

describe('Shadowing — the shared words and rules', () => {
  it('reads whom someone shadows, and who shadows them, from the setters’ list', () => {
    expect(shadowsOf(ROWS, 'a1')).toEqual(['b1', 'b2']);
    expect(shadowsOf(ROWS, 'b1')).toEqual([]);
    expect(shadowsOf(undefined, 'a1')).toEqual([]);
    expect(shadowersOf(ROWS, 'b1')).toEqual(['a1', 'a2']);
    expect(shadowersOf(ROWS, 'a1')).toEqual([]);
  });

  it('counts only a change of people, never a change of order', () => {
    expect(samePeople(['b1', 'b2'], ['b2', 'b1'])).toBe(true);
    expect(samePeople(['b1'], ['b1', 'b2'])).toBe(false);
    expect(samePeople([], [])).toBe(true);
  });

  it('names every shadower in the “Shadowed by” line, with no colon — and no line with nobody (BR-PLAN-140)', () => {
    expect(shadowedByLine(['Mei'])).toBe('Shadowed by Mei');
    expect(shadowedByLine(['Mei', 'Siti'])).toBe('Shadowed by Mei and Siti');
    expect(shadowedByLine(['Mei', 'Siti', 'Aisyah', 'Lee'])).toBe('Shadowed by Mei, Siti, Aisyah and Lee');
    expect(shadowedByLine([])).toBeNull();
    expect(namesInWords(['A', 'B', 'C'])).toBe('A, B and C');
  });

  it('offers current staff A to Z with their position, never the person themselves; leavers only on a search, disabled, “Left 30 Nov”', () => {
    const options = shadowingOptions([
      { id: 'z', name: 'Zara', position: 'Teacher' }, { id: 'me', name: 'Aisyah' }, { id: 'b', name: 'Ben', position: null },
      { id: 'old', name: 'Mei', leftOn: '2026-11-30' }, { id: 'older', name: 'Lim', leftOn: '2025-06-01T00:00:00.000Z' },
    ], 'me', '2026-12-30');
    expect(options.map(o => o.label)).toEqual(['Ben', 'Lim', 'Mei', 'Zara']);
    expect(options.find(o => o.value === 'z')).toEqual({ value: 'z', label: 'Zara', hint: 'Teacher' });
    expect(options.find(o => o.value === 'b')?.hint).toBeUndefined();
    expect(options.find(o => o.value === 'old')).toEqual({ value: 'old', label: 'Mei', hint: 'Left 30 Nov', disabled: true, searchOnly: true });
    expect(options.find(o => o.value === 'older')?.hint).toBe('Left 1 Jun 2025');
  });

  it('says what was kept when the record saved and shadowing didn’t (ADR 0079)', () => {
    expect(halfSavedText('Aisyah', 'Aisyah already shadows 3 people. Remove one first.'))
      .toBe('Aisyah’s details were saved. Shadowing wasn’t: Aisyah already shadows 3 people. Remove one first.');
  });

  it('says whom the Timetable shows, and that it’s lessons only — and their empty day without saying why', () => {
    const alicia: ShadowPerson = { teacherId: 'b1', name: 'Alicia', color: '#f00', photo: null, lessons: [] };
    expect(shadowLine('Alicia')).toBe('You shadow Alicia · lessons only');
    expect(shadowEmpty(alicia, 1)).toBe('Alicia has no published lessons yet.');
    const lesson: ShadowLesson = { dayOfWeek: 0, startMinute: 510, durationMinutes: 60, title: 'Malay', color: '#f00', classId: 'n1', className: 'N1', branchName: 'North' };
    expect(shadowEmpty({ ...alicia, lessons: [lesson] }, 1)).toBe('Alicia has no lessons on Tuesday.');
  });

  it('draws their lessons that weekday in time order, read-only, with the branch only when they span two, and “With you” on one you teach together', () => {
    const malay: ShadowLesson = { dayOfWeek: 0, startMinute: 600, durationMinutes: 60, title: 'Malay', color: '#f00', classId: 'n1', className: 'N1', branchName: 'North' };
    const maths: ShadowLesson = { ...malay, startMinute: 510, title: 'Maths' };
    const person = (lessons: ShadowLesson[]): ShadowPerson => ({ teacherId: 'b1', name: 'Alicia', color: '#f00', photo: null, lessons });
    const mine: MyTimetableBlock[] = [{ ...malay, kind: 'lesson', icon: null }];
    const items = shadowItems(person([malay, maths, { ...malay, dayOfWeek: 2 }]), 0, mine);
    expect(items.map(i => [i.name, i.withYou, i.where, i.sub, i.onOpen])).toEqual([['Maths', false, null, 'N1', undefined], ['Malay', true, null, 'N1', undefined]]);
    const twoBranches = shadowItems(person([malay, { ...maths, branchName: 'Skudai' }]), 0, []);
    expect(twoBranches.map(i => i.sub)).toEqual(['N1 · Skudai', 'N1 · North']);
  });

  it('marks a lesson as taught together only when day, start, length, class and subject all match one of yours', () => {
    const lesson: ShadowLesson = { dayOfWeek: 0, startMinute: 510, durationMinutes: 60, title: 'Malay', color: '#f00', classId: 'n1', className: 'N1', branchName: 'North' };
    const mine = (over: Partial<MyTimetableBlock>): MyTimetableBlock[] => [{ ...lesson, kind: 'lesson', icon: null, ...over }];
    expect(teachesWithYou(lesson, mine({}))).toBe(true);
    expect(teachesWithYou(lesson, mine({ classId: 'n2' }))).toBe(false);
    expect(teachesWithYou(lesson, mine({ title: 'Maths' }))).toBe(false);
    expect(teachesWithYou(lesson, mine({ durationMinutes: 30 }))).toBe(false);
    expect(teachesWithYou(lesson, mine({ kind: 'task' }))).toBe(false);
  });
});

describe('Shadowing — the picker stops at 3 (MultiSearchSelect `max`)', () => {
  const STAFF = ['Amy', 'Ben', 'Cal', 'Dee'].map(n => ({ value: n.toLowerCase(), label: n }));
  function Picker({ start }: { start: string[] }) {
    const [values, setValues] = useState(start);
    return (
      <>
        <label htmlFor="sh">Shadowing</label>
        <MultiSearchSelect id="sh" placeholder="Choose staff" options={STAFF} values={values} onChange={setValues} max={MAX_SHADOWED} maxNote={MAX_SHADOWED_NOTE} />
      </>
    );
  }
  const open = () => fireEvent.focus(screen.getByRole('combobox', { name: 'Shadowing' }));
  const option = (name: string) => within(screen.getByRole('listbox')).getAllByRole('option').find(o => o.textContent?.startsWith(name))!;

  it('at 3 picked, turns the rest disabled, ends the list with “Up to 3 people”, and never offers “Select all shown”', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 300, top: 100, bottom: 140, right: 300, height: 40, x: 0, y: 100, toJSON: () => ({}) } as DOMRect);
    render(<Picker start={['amy', 'ben', 'cal']} />);
    open();
    expect(screen.queryByText(/Select all shown/)).toBeNull();
    expect(option('Dee').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Up to 3 people')).toBeTruthy();
    fireEvent.mouseDown(option('Dee'));
    expect(option('Dee').getAttribute('aria-selected')).toBe('false');
    // Unticking one frees the rest again.
    fireEvent.mouseDown(option('Amy'));
    expect(option('Dee').getAttribute('aria-disabled')).toBeNull();
    expect(screen.queryByText('Up to 3 people')).toBeNull();
  });
});
