import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ClassLessonsRows from '../../pages/planner/ClassLessonsRows.js';
import { DAYS } from '../../pages/planner/timeline.js';
import type { PreferredDays } from '../../pages/planner/preferredDays.js';

// A subject's "Each class" rows (FB-121; operations-planner.md BR-PLAN-78, 79; AC-PLAN-107; UI-CONVENTIONS §5 "Preferred
// days for a subject"): lessons a week and preferred days for each class, and "All classes", which sets each class. The
// one component both editors use (Settings → Timetable → Subjects and the Planner's Details → Subjects).

const CLASSES = [{ id: 'n1', name: 'N1' }, { id: 'n2', name: 'N2' }, { id: 'n3', name: 'N3' }, { id: 'n4', name: 'N4' }];

let latest: PreferredDays = {};
function Rows({ lessons = { n1: '2', n2: '1', n3: '1', n4: '0' }, start = {} as PreferredDays }) {
  const [perClass, setPerClass] = useState<Record<string, string>>(lessons);
  const [preferred, setPreferred] = useState<PreferredDays>(start);
  latest = preferred;
  return <ClassLessonsRows classes={CLASSES} perClass={perClass} onLessons={(id, v) => setPerClass(p => ({ ...p, [id]: v }))}
    preferred={preferred} onPreferred={setPreferred} max={10} total="4 lessons · 4 h a week" />;
}
const strip = (name: string) => screen.getByRole('group', { name: `${name}: preferred days` });
const day = (name: string, d: number) => within(strip(name)).getByRole('button', { name: DAYS[d] });
const pressed = (name: string) => DAYS.slice(0, 5).map((_, d) => day(name, d).getAttribute('aria-pressed'));

describe('Each class — preferred days', () => {
  it('picks days for each class separately — Monday and Thursday for N1, Tuesday for N2 — and leaves N3 with none (AC-PLAN-107)', () => {
    render(<Rows />);
    fireEvent.click(day('N1', 3));
    fireEvent.click(day('N1', 0));
    fireEvent.click(day('N2', 1));
    expect(latest).toEqual({ n1: [0, 3], n2: [1] });
    expect(pressed('N1')).toEqual(['true', 'false', 'false', 'true', 'false']);
    expect(pressed('N3')).toEqual(['false', 'false', 'false', 'false', 'false']);
    // Pressed again, a day goes off.
    fireEvent.click(day('N1', 3));
    expect(latest.n1).toEqual([0]);
  });

  it('keeps a class with no lessons a week off, with the reason on screen, and changes nothing when pressed (BR-PLAN-78)', () => {
    render(<Rows />);
    expect(strip('N4')).toHaveAttribute('title', 'Give N4 lessons first');
    expect(strip('N4')).toHaveAccessibleDescription('Days can be picked for a class with lessons.');
    expect(day('N4', 0)).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(day('N4', 0));
    expect(latest).toEqual({});
    // Given lessons, its days can be set.
    fireEvent.change(within(screen.getByRole('group', { name: 'N4: lessons a week' })).getByRole('textbox'), { target: { value: '1' } });
    expect(day('N4', 0)).not.toHaveAttribute('aria-disabled');
    fireEvent.click(day('N4', 0));
    expect(latest).toEqual({ n4: [0] });
  });

  it('keeps a class’s days when its lessons go to 0 — shown, off — rather than dropping them (BR-PLAN-78)', () => {
    render(<Rows start={{ n2: [1] }} />);
    fireEvent.change(within(screen.getByRole('group', { name: 'N2: lessons a week' })).getByRole('textbox'), { target: { value: '0' } });
    expect(day('N2', 1)).toHaveAttribute('aria-pressed', 'true');
    expect(day('N2', 1)).toHaveAttribute('aria-disabled', 'true');
    expect(latest).toEqual({ n2: [1] });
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
