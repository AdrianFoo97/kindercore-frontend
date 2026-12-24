import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DAYS } from '../../pages/planner/timeline.js';
import type { PreferredDays } from '../../pages/planner/preferredDays.js';

// A subject's "Each class" rows (FB-121; operations-planner.md BR-PLAN-78, 79; AC-PLAN-107, 164; UI-CONVENTIONS §5
// "Preferred days for a subject"): lessons a week and preferred days for each class. The one component both editors use
// (Settings → Timetable → Subjects and the Planner's Details → Subjects). On a computer: one table, Mon to Fri once at the
// top, each day's name a button that ticks or unticks that day for every class with lessons — no "All classes" row. On a
// phone: a day strip per class, with "All classes" first. The screen width is faked; the component runs for real.

const view = vi.hoisted(() => ({ mobile: false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: view.mobile, isTablet: view.mobile, width: view.mobile ? 375 : 1280 }) }));
const { default: ClassLessonsRows } = await import('../../pages/planner/ClassLessonsRows.js');

const CLASSES = [{ id: 'n1', name: 'N1' }, { id: 'n2', name: 'N2' }, { id: 'n3', name: 'N3' }, { id: 'n4', name: 'N4' }];
const WHY_OFF = 'Days can be picked for a class with lessons.';

let latest: PreferredDays = {};
let lessonsNow: Record<string, string> = {};
function Rows({ lessons = { n1: '2', n2: '1', n3: '1', n4: '0' }, start = {} as PreferredDays }) {
  const [perClass, setPerClass] = useState<Record<string, string>>(lessons);
  const [preferred, setPreferred] = useState<PreferredDays>(start);
  latest = preferred;
  lessonsNow = perClass;
  return <ClassLessonsRows classes={CLASSES} perClass={perClass} onLessons={(id, v) => setPerClass(p => ({ ...p, [id]: v }))}
    preferred={preferred} onPreferred={setPreferred} max={10} total="4 lessons · 4 h a week" />;
}
const lessonsBox = (name: string) => within(screen.getByRole('group', { name: `${name}: lessons a week` })).getByRole('textbox');

beforeEach(() => { view.mobile = false; latest = {}; });

describe('Each class — preferred days on a computer: one table (AC-PLAN-107, 164)', () => {
  const box = (name: string, d: number) => screen.getByRole('checkbox', { name: `${name}: ${DAYS[d]}` });
  const ticks = (name: string) => DAYS.map((_, d) => (box(name, d) as HTMLInputElement).checked);
  const head = (d: number) => screen.getByRole('button', { name: new RegExp(`^(Tick|Untick) ${DAYS[d]} for every class$`) });

  it('writes Mon to Fri once at the top, a box per class and day, with the week’s total beside “Each class” and no “All classes” row', () => {
    render(<Rows />);
    expect(screen.getAllByRole('columnheader').map(th => th.getAttribute('aria-label') ?? th.textContent)).toEqual(['Class', 'Lessons a week', ...DAYS]);
    expect(screen.getAllByRole('rowheader').map(th => th.textContent)).toEqual(['N1', 'N2', 'N3', 'N4']);
    expect(screen.getAllByRole('checkbox')).toHaveLength(4 * 5);
    expect(screen.getByText('4 lessons · 4 h a week')).toBeTruthy();
    expect(screen.queryByText('All classes')).toBeNull();
    expect(screen.queryByRole('group', { name: /preferred days/ })).toBeNull();
  });

  it('picks days for each class separately — Monday and Thursday for N1, Tuesday for N2 — and leaves N3 with none (AC-PLAN-107)', () => {
    render(<Rows />);
    fireEvent.click(box('N1', 3));
    fireEvent.click(box('N1', 0));
    fireEvent.click(box('N2', 1));
    expect(latest).toEqual({ n1: [0, 3], n2: [1] });
    expect(ticks('N1')).toEqual([true, false, false, true, false]);
    expect(ticks('N3')).toEqual([false, false, false, false, false]);
    // Pressed again, a day goes off.
    fireEvent.click(box('N1', 3));
    expect(latest.n1).toEqual([0]);
  });

  it('keeps a class with no lessons a week off, with the reason on screen, and changes nothing when pressed (BR-PLAN-78)', () => {
    render(<Rows />);
    expect(box('N4', 0)).toHaveAttribute('aria-disabled', 'true');
    expect(box('N4', 0).closest('label')).toHaveAttribute('title', 'Give N4 lessons first');
    expect(box('N4', 0)).toHaveAccessibleDescription(WHY_OFF);
    expect(screen.getByText(WHY_OFF)).toBeTruthy();
    fireEvent.click(box('N4', 0));
    expect(latest).toEqual({});
    // Given lessons, its days can be set — and the reason goes once every class has lessons.
    fireEvent.change(lessonsBox('N4'), { target: { value: '1' } });
    expect(box('N4', 0)).not.toHaveAttribute('aria-disabled');
    expect(screen.queryByText(WHY_OFF)).toBeNull();
    fireEvent.click(box('N4', 0));
    expect(latest).toEqual({ n4: [0] });
  });

  it('keeps a class’s days when its lessons go to 0 — shown, off — rather than dropping them (BR-PLAN-78)', () => {
    render(<Rows start={{ n2: [1] }} />);
    fireEvent.change(lessonsBox('N2'), { target: { value: '0' } });
    expect((box('N2', 1) as HTMLInputElement).checked).toBe(true);
    expect(box('N2', 1)).toHaveAttribute('aria-disabled', 'true');
    expect(latest).toEqual({ n2: [1] });
  });

  it('ticks Monday for every class with lessons from the Monday header — not the class with 0 — and the same header then unticks it (AC-PLAN-164)', () => {
    render(<Rows />);
    expect(head(0)).toHaveAccessibleName('Tick Monday for every class');
    fireEvent.click(head(0));
    expect(latest).toEqual({ n1: [0], n2: [0], n3: [0] });
    expect((box('N4', 0) as HTMLInputElement).checked).toBe(false);
    expect(head(0)).toHaveAccessibleName('Untick Monday for every class');
    fireEvent.click(head(0));
    expect(latest).toEqual({ n1: [], n2: [], n3: [] });
    expect(head(0)).toHaveAccessibleName('Tick Monday for every class');
  });

  it('offers “Tick Friday for every class” while only some classes have Friday, and adds it to the rest, keeping their other days', () => {
    render(<Rows start={{ n1: [4], n2: [1] }} />);
    expect(head(4)).toHaveAccessibleName('Tick Friday for every class');
    fireEvent.click(head(4));
    expect(latest).toEqual({ n1: [4], n2: [1, 4], n3: [4] });
  });

  it('names each day column by the day alone, whatever its button says (screen readers read “Monday”, not the action)', () => {
    render(<Rows />);
    expect(screen.getByRole('columnheader', { name: 'Monday' })).toBeTruthy();
    fireEvent.click(head(0));
    expect(screen.getByRole('columnheader', { name: 'Monday' })).toBeTruthy();
  });

  it('keeps every day header off, with the reason, while no class has lessons', () => {
    render(<Rows lessons={{ n1: '0', n2: '', n3: '0', n4: '0' }} />);
    expect(head(0)).toHaveAttribute('aria-disabled', 'true');
    expect(head(0)).toHaveAttribute('title', 'Give a class lessons first');
    expect(head(0)).toHaveAccessibleDescription(WHY_OFF);
    fireEvent.click(head(0));
    expect(latest).toEqual({});
  });

  it('has one stepper per class: − stops at 0 and + at the most allowed, and a typed number is kept as typed', () => {
    render(<Rows lessons={{ n1: '9', n2: '0', n3: '1', n4: '0' }} />);
    const n1 = screen.getByRole('group', { name: 'N1: lessons a week' });
    fireEvent.click(within(n1).getByRole('button', { name: 'One more' }));
    expect(lessonsNow.n1).toBe('10');
    expect(within(n1).getByRole('button', { name: 'One more' })).toBeDisabled();
    expect(within(screen.getByRole('group', { name: 'N2: lessons a week' })).getByRole('button', { name: 'One fewer' })).toBeDisabled();
    fireEvent.change(lessonsBox('N3'), { target: { value: '12' } });
    expect(lessonsNow.n3).toBe('12');
    expect(screen.getAllByRole('group', { name: /: lessons a week$/ })).toHaveLength(4);
  });
});

describe('Each class — preferred days on a phone: a strip per class, “All classes” first', () => {
  const strip = (name: string) => screen.getByRole('group', { name: `${name}: preferred days` });
  const day = (name: string, d: number) => within(strip(name)).getByRole('button', { name: DAYS[d] });
  const pressed = (name: string) => DAYS.map((_, d) => day(name, d).getAttribute('aria-pressed'));
  beforeEach(() => { view.mobile = true; });

  it('lists “All classes” first, then each class with its own strip, and no table', () => {
    render(<Rows />);
    expect(screen.getAllByRole('group', { name: /: preferred days$/ }).map(g => g.getAttribute('aria-label')))
      .toEqual(['All classes: preferred days', 'N1: preferred days', 'N2: preferred days', 'N3: preferred days', 'N4: preferred days']);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('picks days for each class separately, and keeps a class with no lessons off with the reason (AC-PLAN-107; BR-PLAN-78)', () => {
    render(<Rows />);
    fireEvent.click(day('N1', 0));
    fireEvent.click(day('N2', 1));
    expect(latest).toEqual({ n1: [0], n2: [1] });
    expect(pressed('N1')).toEqual(['true', 'false', 'false', 'false', 'false']);
    expect(strip('N4')).toHaveAttribute('title', 'Give N4 lessons first');
    expect(strip('N4')).toHaveAccessibleDescription(WHY_OFF);
    fireEvent.click(day('N4', 0));
    expect(latest).toEqual({ n1: [0], n2: [1] });
  });

  it('sets a day on “All classes” for every class with lessons, shows it mixed when only some have it, and takes it off them all', () => {
    render(<Rows start={{ n1: [4] }} />);
    expect(day('All classes', 4)).toHaveAttribute('aria-pressed', 'mixed');
    fireEvent.click(day('All classes', 4));
    expect(latest).toEqual({ n1: [4], n2: [4], n3: [4] });
    expect(day('All classes', 4)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(day('All classes', 4));
    expect(latest).toEqual({ n1: [], n2: [], n3: [] });
    expect(day('All classes', 4)).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps “All classes” off, with the reason, while no class has lessons', () => {
    render(<Rows lessons={{ n1: '0', n2: '', n3: '0', n4: '0' }} />);
    expect(strip('All classes')).toHaveAttribute('title', 'Give a class lessons first');
    fireEvent.click(day('All classes', 0));
    expect(latest).toEqual({});
  });
});
