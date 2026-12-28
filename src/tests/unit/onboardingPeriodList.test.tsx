import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ApiError } from '../../api/client.js';
import type { DatedTask, OnboardingGroup } from '../../api/staffOnboarding.js';

// Onboarding tasks by period (components/onboarding/PeriodList.tsx; FB-109; ADR 0043; staff-onboarding.md BR-ONB-12 to 15,
// 21; UI-CONVENTIONS §5 "Staff onboarding"), on HR's page and My onboarding. A tick saves that one task at once: it shows
// straight away, a second press waits for the answer, a failed save puts it back with "Try again", and a 409 (the steps
// changed, or onboarding finished) loads the latest list. Nothing moves or folds under the finger. The list renders for
// real; the save is a promise each test controls.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: PeriodList } = await import('../../components/onboarding/PeriodList.js');

const TODAY = '2027-01-12'; // Day 9: J started on Monday 4 January 2027
const task = (name: string, list: 'hr' | 'own', index: number, over: Partial<DatedTask> = {}): DatedTask =>
  ({ task: name, done: false, list, index, overdue: false, ...over });
const GROUPS: OnboardingGroup[] = [
  { key: 'week1', state: 'overdue', start: '2027-01-04', due: '2027-01-10', tasks: [task('Read the handbook', 'own', 0, { overdue: true }), task('Set up payroll', 'hr', 0, { done: true })] },
  { key: 'week2', state: 'open', start: '2027-01-11', due: '2027-01-17', tasks: [task('Meet your buddy', 'own', 1), task('Order a name tag', 'hr', 1)] },
  { key: 'month1', state: 'later', start: '2027-01-18', due: '2027-02-03', tasks: [task('Shadow a class', 'own', 2)] },
  { key: 'day1', state: 'done', start: '2027-01-04', due: '2027-01-04', tasks: [task('Collect keys', 'own', 3, { done: true })] },
  { key: 'any', state: 'any', start: null, due: null, tasks: [task('Read the How-To Guides', 'own', 4)] },
];

/** Each save waits until the test answers it. */
let saves: { task: DatedTask; done: boolean; ok: () => Promise<void>; fail: (e: unknown) => Promise<void> }[];
const onTick = vi.fn((t: DatedTask, done: boolean) => new Promise<void>((res, rej) => {
  saves.push({
    task: t, done,
    ok: async () => { await act(async () => { res(); }); },
    fail: async e => { await act(async () => { rej(e); }); },
  });
}));
const onReload = vi.fn();
const show = (groups = GROUPS, more: { listHeadings?: boolean; readOnly?: boolean } = {}) =>
  render(<PeriodList groups={groups} today={TODAY} accent="#7c3aed" onTick={onTick} onReload={onReload} {...more} />);
const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;
const heading = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

beforeEach(() => { saves = []; onTick.mockClear(); onReload.mockClear(); });

describe('Onboarding periods — what shows', () => {
  it('opens overdue, open and Any time periods with their dates and counts; later and finished ones start folded (AC-ONB-12)', () => {
    show();
    expect(['Week 1', 'Week 2', 'Month 1', 'First day', 'Any time'].map(n => [heading(n).textContent, heading(n).getAttribute('aria-expanded')])).toEqual([
      ['Week 1Was due 10 Jan1 overdue', 'true'],
      ['Week 211 – 17 Jan0 of 2 done', 'true'],
      ['Month 118 Jan – 3 Feb0 of 1 done', 'false'],
      ['First dayDue 4 JanDone', 'false'],
      ['Any timeNo due date0 of 1 done', 'true'],
    ]);
    expect(screen.queryByRole('checkbox', { name: /Shadow a class/ })).toBeNull();
    fireEvent.click(heading('Month 1'));
    expect(screen.getByText('Shadow a class')).toBeTruthy();
  });

  it('reads an overdue task with the day it was due', () => {
    show();
    expect(screen.getByRole('checkbox', { name: 'Read the handbook, overdue, was due 10 January' })).toBeTruthy();
  });

  it('splits each period into “HR tasks” and “Their own tasks” on HR’s page', () => {
    show(GROUPS, { listHeadings: true });
    const week2 = document.getElementById('period-week2-tasks')!;
    expect([...week2.querySelectorAll('h3, label')].map(e => e.textContent)).toEqual(['HR tasks', 'Order a name tag', 'Their own tasks', 'Meet your buddy']);
  });

  it('can’t be ticked when read only', () => {
    show(GROUPS, { readOnly: true });
    expect(box('Meet your buddy').disabled).toBe(true);
    fireEvent.click(box('Meet your buddy'));
    expect(onTick).not.toHaveBeenCalled();
  });
});

describe('Onboarding periods — a tick saves that one task', () => {
  it('shows the tick at once, before the server answers, and the period’s count follows — nothing moves or folds', async () => {
    show();
    fireEvent.click(box('Meet your buddy'));
    expect(box('Meet your buddy').checked).toBe(true);
    expect(heading('Week 2').textContent).toContain('1 of 2 done');
    expect(onTick).toHaveBeenCalledWith(expect.objectContaining({ task: 'Meet your buddy', list: 'own', index: 1 }), true);
    await saves[0].ok();
    fireEvent.click(box('Order a name tag'));
    await saves[1].ok();
    // All done: green, but still open where it was.
    expect(heading('Week 2').textContent).toContain('All 2 done');
    expect(heading('Week 2').getAttribute('aria-expanded')).toBe('true');
  });

  it('ignores a second press on the same task while its save is on its way', async () => {
    show();
    fireEvent.click(box('Meet your buddy'));
    fireEvent.click(box('Meet your buddy'));
    expect(onTick).toHaveBeenCalledTimes(1);
    expect(box('Meet your buddy').checked).toBe(true);
    await saves[0].ok();
    fireEvent.click(box('Meet your buddy'));
    expect(onTick).toHaveBeenCalledTimes(2);
    expect(saves[1].done).toBe(false);
  });

  it('puts a failed tick back with “Couldn’t save that tick.” — and Try again sends what was meant', async () => {
    show();
    fireEvent.click(box('Meet your buddy'));
    await saves[0].fail(new ApiError('Something went wrong', 500));
    expect(box('Meet your buddy').checked).toBe(false);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(' Couldn’t save that tick.Try again');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(saves[1].done).toBe(true);
    expect(box('Meet your buddy').checked).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
    await saves[1].ok();
    expect(onReload).not.toHaveBeenCalled();
  });

  it('on a 409 — the steps changed, or onboarding finished — puts the tick back and loads the latest list, with no Try again', async () => {
    show();
    fireEvent.click(box('Meet your buddy'));
    await saves[0].fail(new ApiError('The steps have changed. Here is the latest list.', 409, 'STEPS_CHANGED'));
    expect(box('Meet your buddy').checked).toBe(false);
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('two quick ticks don’t flicker: a fresh list arriving after the first keeps the second shown while it’s still saving', async () => {
    const { rerender } = show();
    fireEvent.click(box('Meet your buddy'));
    fireEvent.click(box('Order a name tag'));
    await saves[0].ok();
    // The server's list after the first tick: Meet your buddy done, Order a name tag not yet.
    const fresh = GROUPS.map(g => (g.key === 'week2' ? { ...g, tasks: [{ ...g.tasks[0], done: true }, g.tasks[1]] } : g));
    rerender(<PeriodList groups={fresh} today={TODAY} accent="#7c3aed" onTick={onTick} onReload={onReload} />);
    expect([box('Meet your buddy').checked, box('Order a name tag').checked]).toEqual([true, true]);
    await saves[1].ok();
  });

  it('a failed row keeps its Try again when another tick brings a fresh list', async () => {
    const { rerender } = show();
    fireEvent.click(box('Meet your buddy'));
    await saves[0].fail(new Error('Failed to fetch'));
    fireEvent.click(box('Order a name tag'));
    await saves[1].ok();
    const fresh = GROUPS.map(g => (g.key === 'week2' ? { ...g, tasks: [g.tasks[0], { ...g.tasks[1], done: true }] } : g));
    rerender(<PeriodList groups={fresh} today={TODAY} accent="#7c3aed" onTick={onTick} onReload={onReload} />);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('Onboarding periods — the tick box', () => {
  /** The box drawn beside a task's real checkbox. */
  const drawn = (name: string) => box(name).nextElementSibling as HTMLElement;

  it('keeps the real checkbox, invisible over the drawn box, so a tap or a keyboard still ticks it and a screen reader reads it', async () => {
    show();
    const input = box('Meet your buddy');
    expect(input.type).toBe('checkbox');
    expect(input.style.opacity).toBe('0');
    expect(drawn('Meet your buddy').getAttribute('aria-hidden')).toBe('true');
    expect(drawn('Meet your buddy').classList.contains('kc-tick-box')).toBe(true);
    fireEvent.click(input);
    expect(onTick).toHaveBeenCalledWith(expect.objectContaining({ task: 'Meet your buddy' }), true);
    expect(box('Meet your buddy').checked).toBe(true);
    await saves[0].ok();
  });

  it('strikes through a done task’s words, and only a done task’s', () => {
    show();
    expect(screen.getByText('Set up payroll').style.textDecoration).toBe('line-through');
    expect(screen.getByText('Meet your buddy').style.textDecoration).toBe('none');
  });

  it('bounces the tick only when it’s tapped — never on a list that just loaded', async () => {
    const view = show();
    expect(view.container.querySelectorAll('.kc-tick-pop, .kc-tick-mark')).toHaveLength(0);
    fireEvent.click(box('Meet your buddy'));
    expect(drawn('Meet your buddy').classList.contains('kc-tick-pop')).toBe(true);
    expect(drawn('Meet your buddy').querySelector('.kc-tick-mark')).not.toBeNull();
    expect(drawn('Set up payroll').classList.contains('kc-tick-pop')).toBe(false);
    await saves[0].ok();
  });
});
