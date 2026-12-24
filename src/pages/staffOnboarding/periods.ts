// Staff onboarding by period (FB-109; ADR 0043; UI-CONVENTIONS §5 "Staff onboarding"): the words for a period's name,
// its dates and its count, shared by HR's page, My onboarding, the Home card and HR's list. The server works out the
// periods and dates; this only says them. Pure, unit-tested.

import type { CurrentPeriod, DatedTask, GroupKey, MyOnboardingPageData, OnboardingGroup, OnboardingSummary, When } from '../../api/staffOnboarding.js';
import { WHEN_UNITS, type WhenUnit } from '../checklistItems.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const UNIT_NAMES: Record<WhenUnit, string> = { day: 'Day', week: 'Week', month: 'Month' };
const GROUP_KEY = /^(day|week|month)(\d+)$/;

/** "Before start", "First day" (Day 1), "Day 45", "Week 6", "Month 9", "Any time" (BR-ONB-52, 56). */
export function periodName(key: GroupKey): string {
  if (key === 'any') return 'Any time';
  if (key === 'beforeStart') return 'Before start';
  const match = GROUP_KEY.exec(key);
  if (!match) return 'Any time';
  const unit = match[1] as WhenUnit;
  const n = Number(match[2]);
  return unit === 'day' && n === 1 ? 'First day' : `${UNIT_NAMES[unit]} ${n}`;
}

const parts = (day: string) => { const [y, m, d] = day.split('-').map(Number); return { y, m: m - 1, d }; };
const yearOf = (day: string) => Number(day.slice(0, 4));

/** "10 Jan", or "10 Jan 2028" when it isn't this year (no `today`: always with the year). */
export function shortDay(day: string, today?: string): string {
  const p = parts(day);
  return `${p.d} ${MONTHS[p.m].slice(0, 3)}${!today || p.y !== yearOf(today) ? ` ${p.y}` : ''}`;
}

/** "17 January", or "17 January 2028" when it isn't this year. */
export function longDay(day: string, today: string): string {
  const p = parts(day);
  return `${p.d} ${MONTHS[p.m]}${p.y !== yearOf(today) ? ` ${p.y}` : ''}`;
}

/** "4 January 2027" — always with the year (start dates). */
export function fullDay(day: string): string {
  const p = parts(day);
  return `${p.d} ${MONTHS[p.m]} ${p.y}`;
}

/** "11 – 17 Jan", "28 Jan – 3 Feb", "28 Dec 2026 – 3 Jan 2027" (the year only when it isn't this year). */
function range(start: string, end: string, today: string): string {
  const a = parts(start), b = parts(end);
  const thisYear = yearOf(today);
  if (a.y !== b.y) return `${shortDay(start)} – ${shortDay(end)}`;
  const year = b.y !== thisYear ? ` ${b.y}` : '';
  if (a.m === b.m) return `${a.d} – ${b.d} ${MONTHS[b.m].slice(0, 3)}${year}`;
  return `${a.d} ${MONTHS[a.m].slice(0, 3)} – ${b.d} ${MONTHS[b.m].slice(0, 3)}${year}`;
}

/**
 * The dates beside a period's name: overdue "Was due 10 Jan"; Any time "No due date"; Before start and a Day (First day
 * too) "Due 3 Jan"; a one-day period "4 Jan"; a span "11 – 17 Jan".
 */
export function periodDates(g: Pick<OnboardingGroup, 'key' | 'state' | 'start' | 'due'>, today: string): string {
  if (!g.due) return 'No due date';
  if (g.state === 'overdue') return `Was due ${shortDay(g.due, today)}`;
  if (g.key === 'beforeStart' || g.key.startsWith('day')) return `Due ${shortDay(g.due, today)}`;
  if (!g.start || g.start === g.due) return shortDay(g.due, today);
  return range(g.start, g.due, today);
}

/** The count at a period's right: "2 overdue", "All 3 done", "1 of 3 done". */
export function periodCount(g: Pick<OnboardingGroup, 'state' | 'tasks'>): string {
  const total = g.tasks.length;
  const done = g.tasks.filter(t => t.done).length;
  if (g.state === 'done') return total === 1 ? 'Done' : `All ${total} done`;
  if (g.state === 'overdue') return `${g.tasks.filter(t => t.overdue).length} overdue`;
  return `${done} of ${total} done`;
}

/** Overdue, open now and Any time start open; later and all-ticked periods start folded (settled when the page opens). */
export const opensOpen = (g: Pick<OnboardingGroup, 'state'>) => g.state === 'overdue' || g.state === 'open' || g.state === 'any';

/** A stable id for a period on the page. */
export const groupId = (key: GroupKey) => `period-${String(key)}`;

/** HR's list and page (BR-ONB-57): "Starts on 4 Jan 2027", "First day", "Week 29", "After Month 3", "After Week 8". */
export function currentPeriodLabel(p: CurrentPeriod): string {
  if (p.kind === 'startsOn') return `Starts on ${shortDay(p.day)}`;
  if (p.kind === 'firstDay') return 'First day';
  if (p.kind === 'week') return `Week ${p.n}`;
  return `After ${periodName(p.key)}`;
}

/** Onboarding has begun and isn't over: the period line can say when it started. */
export const isUnderway = (p: CurrentPeriod) => p.kind === 'firstDay' || p.kind === 'week';

/** "1 HR task, 2 of their own" — or null when nothing is overdue. */
export function overdueLine(s: Pick<OnboardingSummary, 'overdue'>): string | null {
  const { hr, own } = s.overdue;
  const bits = [hr ? `${hr} HR ${hr === 1 ? 'task' : 'tasks'}` : null, own ? `${own} of their own` : null].filter(Boolean);
  return bits.length ? bits.join(', ') : null;
}

/** What's left before onboarding can be completed: "2 HR tasks and 1 of their own left." / "Set up the HR tasks first." / null. */
export function leftToComplete(s: Pick<OnboardingSummary, 'done' | 'total'>): string | null {
  if (s.total.hr === 0) return 'Set up the HR tasks first.';
  const hr = s.total.hr - s.done.hr;
  const own = s.total.own - s.done.own;
  const bits = [hr ? `${hr} HR ${hr === 1 ? 'task' : 'tasks'}` : null, own ? `${own} of their own` : null].filter(Boolean);
  return bits.length ? `${bits.join(' and ')} left.` : null;
}

/** Both lists done (and HR's isn't empty): ready to complete. */
export const readyToComplete = (s: Pick<OnboardingSummary, 'done' | 'total'>) => leftToComplete(s) === null;

/** "HR tasks: 2 added, 1 removed." / "HR tasks: only the order, descriptions or links changed." */
export function updateLine(label: string, u: { added: number; removed: number }): string {
  const bits = [u.added ? `${u.added} added` : null, u.removed ? `${u.removed} removed` : null].filter(Boolean);
  return bits.length ? `${label}: ${bits.join(', ')}.` : `${label}: only the order, descriptions, links or times changed.`;
}

// ── The When control in Settings (FB-141; ADR 0062; BR-ONB-49 to 51) ─────────────────────────────────────────────

/** The When control's first part: Any time, Before start (HR's list only), or a unit followed by its number. */
export type WhenChoice = 'any' | 'beforeStart' | WhenUnit;

/** The unit select's options, in order. No First day: Day 1 is it (BR-ONB-52). */
export const WHEN_CHOICES: { value: WhenChoice; label: string }[] = [
  { value: 'any', label: 'Any time' },
  { value: 'beforeStart', label: 'Before start' },
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

export const isWhenUnit = (c: WhenChoice): c is WhenUnit => c === 'day' || c === 'week' || c === 'month';

/** What the control shows for a stored When — an old `'firstDay'` is Day 1. */
export function whenChoiceOf(w: When | undefined): 'any' | 'beforeStart' | { unit: WhenUnit; n: number } {
  if (w === undefined) return 'any';
  if (w === 'beforeStart') return w;
  if (w === 'firstDay') return { unit: 'day', n: 1 };
  if (typeof w === 'number') return { unit: 'day', n: w };
  const match = GROUP_KEY.exec(w);
  return match ? { unit: match[1] as WhenUnit, n: Number(match[2]) } : 'any';
}

export interface WhenNumberProblem { kind: 'empty' | 'wrong'; message: string }

/**
 * Why a typed number can't be saved for this unit — or null. Empty and wrong are told apart; what was typed is never
 * changed ("06" is 6). The server refuses the same (checklist.logic.ts parseWhen) with the same words.
 */
export function whenNumberProblem(text: string, unit: WhenUnit): WhenNumberProblem | null {
  const t = text.trim();
  if (!t) return { kind: 'empty', message: 'Enter a number.' };
  if (!/^\d+$/.test(t) || Number(t) < 1 || Number(t) > WHEN_UNITS[unit]) return { kind: 'wrong', message: `Use a whole number from 1 to ${WHEN_UNITS[unit]}.` };
  return null;
}

/** The When to save for a unit and a valid number: Day N is the number N, the others `weekN` / `monthN`. */
export const whenOf = (unit: WhenUnit, n: number): When => (unit === 'day' ? n : `${unit}${n}`);

/**
 * The line beside "Save changes" while steps' Whens can't be saved (`steps`: 1-based step numbers with their problem):
 * "Step 3 needs a number." (grey) · "Step 3: Use a whole number from 1 to 52." (red) · "Steps 3 and 5 need fixing."
 * (red when any is wrong). Null when nothing is wrong.
 */
export function whenProblemsLine(steps: { step: number; problem: WhenNumberProblem }[]): { text: string; wrong: boolean } | null {
  if (!steps.length) return null;
  const wrong = steps.some(s => s.problem.kind === 'wrong');
  if (steps.length === 1) {
    const [{ step, problem }] = steps;
    return { text: problem.kind === 'empty' ? `Step ${step} needs a number.` : `Step ${step}: ${problem.message}`, wrong };
  }
  const numbers = steps.map(s => s.step);
  return { text: `Steps ${numbers.slice(0, -1).join(', ')} and ${numbers[numbers.length - 1]} need fixing.`, wrong };
}

/** One row on the Home card: the task, and the line under it ("Was due 10 Jan" / "Due 17 Jan"; Any time: none). */
export interface HomeCardRow { task: DatedTask; overdue: boolean; dueLine: string | null; dueLong: string | null }

/**
 * The Home card (BR-ONB-35; UI-CONVENTIONS §5 "Home card"): what's due now and unticked — overdue and open periods,
 * earliest due first (the server's order), then Any time. Before the start nothing is due yet, so everything unticked is
 * "more later". `laterCount` is every unticked task not shown.
 */
export function homeCardTasks(d: Pick<MyOnboardingPageData, 'groups' | 'today' | 'started' | 'dayOne'>): { rows: HomeCardRow[]; laterCount: number; startsOn: string } {
  const unticked = d.groups.flatMap(g => g.tasks.filter(t => !t.done));
  const now = d.started ? d.groups.filter(g => g.state === 'overdue' || g.state === 'open' || g.state === 'any') : [];
  const ordered = [...now.filter(g => g.key !== 'any'), ...now.filter(g => g.key === 'any')];
  const rows = ordered.flatMap(g => g.tasks.filter(t => !t.done).map(t => ({
    task: t,
    overdue: t.overdue,
    dueLine: !g.due ? null : t.overdue ? `Was due ${shortDay(g.due, d.today)}` : `Due ${shortDay(g.due, d.today)}`,
    dueLong: g.due ? `was due ${longDay(g.due, d.today)}` : null,
  })));
  return { rows, laterCount: unticked.length - rows.length, startsOn: fullDay(d.dayOne) };
}
